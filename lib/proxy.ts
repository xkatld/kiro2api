import { createHash } from "node:crypto"
import { candidates, cooldown_until, is_expired_message, is_suspended_message } from "./pool.ts"
import type { Account, Ctx, KeyLike, LogEntry, Req, Res } from "./types.ts"

const SKIP_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "keep-alive",
  "upgrade",
  "te",
  "trailer",
  "proxy-connection",
  "accept-encoding",
  "authorization",
  "x-api-key",
  "cookie",
])

const RESPONSE_SKIP = new Set([
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
  "keep-alive",
  "x-magpie-sign-in",
])

const ERROR_TYPES: Record<number, string> = {
  400: "invalid_request_error",
  401: "authentication_error",
  402: "billing_error",
  403: "permission_error",
  404: "not_found_error",
  413: "request_too_large",
  429: "rate_limit_error",
  503: "overloaded_error",
  504: "timeout_error",
  529: "overloaded_error",
}

export function error_type(status: number): string {
  return ERROR_TYPES[status] ?? "api_error"
}

export function error_body(status: number, type: string | null, message: unknown) {
  return { type: "error", error: { type: type ?? error_type(status), message: String(message ?? "") } }
}

export function send_json(res: Res, status: number, data: unknown) {
  if (res.headersSent) return res.end()
  const text = JSON.stringify(data)
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(text) })
  res.end(text)
}

export function read_body(req: Req, limit = 64 * 1024 * 1024): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on("data", (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error("request body too large"))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}

export function request_secret(req: Req): string {
  const direct = req.headers["x-api-key"]
  const bearer = String(req.headers["authorization"] ?? "").replace(/^Bearer\s+/i, "")
  return String(direct ?? bearer ?? "").trim()
}

export function resolve_key(ctx: Ctx, req: Req): KeyLike | null {
  const secret = request_secret(req)
  if (!secret) return null
  if (ctx.config.api_keys.includes(secret)) {
    return { id: "config", name: "config", key: secret, enabled: true, models: [], rpm: 0, daily_limit: 0, concurrency: 0 }
  }
  return ctx.keys.find(secret)
}

function affinity_of(req: Req, key: KeyLike, parsed: any): string {
  const h = req.headers
  const direct = h["x-magpie-conversation"] || h["x-magpie-session"] || h["x-opencode-session"]
  if (direct) return String(direct)
  const user_id = parsed?.metadata?.user_id
  if (typeof user_id === "string" && user_id) return user_id
  const first = Array.isArray(parsed?.messages) ? parsed.messages.find((m: any) => m?.role === "user") : null
  const text = typeof first?.content === "string"
    ? first.content
    : Array.isArray(first?.content)
      ? first.content.map((c: any) => (typeof c === "string" ? c : c?.text ?? "")).join("")
      : ""
  if (!text) return String(key.id ?? "")
  return `${key.id ?? ""}:${createHash("sha1").update(text.slice(0, 4000)).digest("hex").slice(0, 16)}`
}

function upstream_headers(req: Req): Record<string, string> {
  const headers: Record<string, string> = {}
  for (const [name, value] of Object.entries(req.headers)) {
    if (SKIP_HEADERS.has(name)) continue
    if (value === undefined) continue
    headers[name] = Array.isArray(value) ? value.join(", ") : String(value)
  }
  headers["content-type"] = "application/json"
  return headers
}

function error_message(text: unknown, status: number): string {
  const raw = String(text ?? "").trim()
  try {
    const parsed = JSON.parse(raw)
    if (parsed?.error?.message) return String(parsed.error.message)
    if (parsed?.message) return String(parsed.message)
  } catch {}
  return raw || `upstream answered ${status}`
}

function retry_after_ms(headers: Headers): number {
  const value = headers.get("retry-after")
  if (!value) return 0
  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000
  const at = Date.parse(value)
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : 0
}

function extract_usage(text: string) {
  let input_tokens = 0
  let output_tokens = 0
  const input = /"input_tokens":\s*(\d+)/g
  const output = /"output_tokens":\s*(\d+)/g
  for (const m of text.matchAll(input)) input_tokens = Math.max(input_tokens, Number(m[1]))
  for (const m of text.matchAll(output)) output_tokens = Math.max(output_tokens, Number(m[1]))
  return { input_tokens, output_tokens }
}

type RecordEntry = {
  key_id: string
  key_name: string
  account_id: string
  account_name?: string
  model: string
  requested_model: string
  status: number
  ok: boolean
  duration_ms: number
  error: string
  input_tokens?: number
  output_tokens?: number
  charge?: boolean
}

function record(ctx: Ctx, entry: RecordEntry) {
  const full: LogEntry = { ts: Date.now(), account_name: "", ...entry }
  ctx.logs.append(full)
  if (full.key_id && full.key_id !== "config") ctx.keys.touch(full.key_id, { ok: full.ok, ts: full.ts })
  ctx.stats.record({
    ok: full.ok,
    model: full.model,
    account_id: full.account_id,
    key_id: full.key_id,
    input_tokens: full.input_tokens ?? 0,
    output_tokens: full.output_tokens ?? 0,
    charge: full.charge !== false,
  })
}

async function call_account(ctx: Ctx, account: Account, headers: Record<string, string>, raw_body: Buffer, signal: AbortSignal): Promise<Response> {
  const auth = ctx.store.auth_of(account.id)
  const loader = await ctx.plugin.auth.loader(async () => ctx.store.auth_of(account.id) ?? auth)
  return ctx.proxies.run_with(account.id, () =>
    loader.fetch("https://runtime.us-east-1.kiro.dev/v1/messages", {
      method: "POST",
      headers,
      body: raw_body,
      signal,
    })
  )
}

async function pipe_success(
  ctx: Ctx,
  res: Res,
  response: Response,
  account: Account,
  key: KeyLike,
  model: string,
  requested_model: string,
  started: number,
  estimate: { key: string; body: any; stream: boolean } | null
) {
  const headers: Record<string, string> = {}
  response.headers.forEach((value, name) => {
    if (RESPONSE_SKIP.has(name.toLowerCase())) return
    headers[name] = value
  })
  res.writeHead(response.status, headers)
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  const ct = response.headers.get("content-type") ?? ""
  const is_sse = estimate?.stream || ct.includes("text/event-stream")
  const use_est = !!estimate && ctx.config.cache_estimated !== false

  let logged_in = 0
  let logged_out = 0
  let sample = ""

  const apply_usage = (u: any) => {
    if (!u) return u
    const total_in = Number(u.input_tokens) || 0
    logged_in = total_in
    logged_out = Number(u.output_tokens) || 0
    if (!use_est || total_in <= 0) return u
    const r = ctx.cache_estimator.estimate(estimate.key, account.id, estimate.body, total_in)
    if (!r) return u
    return {
      ...u,
      input_tokens: r.input_tokens,
      cache_read_input_tokens: r.cache_read_input_tokens,
      cache_creation_input_tokens: r.cache_creation_input_tokens,
    }
  }

  try {
    if (is_sse) {
      let buf = ""
      const flush_blocks = (tail: boolean) => {
        let idx
        while ((idx = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, idx)
          buf = buf.slice(idx + 2)
          emit_block(block)
        }
        if (tail && buf.trim()) {
          emit_block(buf)
          buf = ""
        }
      }
      const emit_block = (block: string) => {
        if (!block.trim()) return
        const lines = block.split("\n")
        const ev = lines.find((l) => l.startsWith("event:"))?.slice(6).trim()
        const data_idx = lines.findIndex((l) => l.startsWith("data:"))
        if (ev === "message_delta" && data_idx >= 0) {
          const raw = lines[data_idx].slice(5).trim()
          try {
            const d = JSON.parse(raw)
            if (d?.usage) {
              d.usage = apply_usage(d.usage)
              lines[data_idx] = "data: " + JSON.stringify(d)
              res.write(Buffer.from(lines.join("\n") + "\n\n"))
              return
            }
          } catch {}
        }
        res.write(Buffer.from(block + "\n\n"))
      }
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        const text = decoder.decode(value, { stream: true })
        sample = (sample + text).slice(-65536)
        buf += text
        flush_blocks(false)
      }
      const rest = decoder.decode()
      sample = (sample + rest).slice(-65536)
      buf += rest
      flush_blocks(true)
      res.end()
    } else {
      let text = ""
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        text += decoder.decode(value, { stream: true })
      }
      text += decoder.decode()
      try {
        const j = JSON.parse(text)
        if (j?.usage) {
          const before = j.usage
          j.usage = apply_usage(before)
          res.end(Buffer.from(JSON.stringify(j)))
        } else {
          res.end(Buffer.from(text))
        }
      } catch {
        res.end(Buffer.from(text))
      }
    }
  } catch (e: any) {
    if (e?.name !== "AbortError") throw e
    res.end()
    return
  }
  const fallback = extract_usage(sample)
  record(ctx, {
    key_id: key.id,
    key_name: key.name,
    account_id: account.id,
    account_name: account.account_id,
    model,
    requested_model,
    status: 200,
    ok: true,
    input_tokens: logged_in || fallback.input_tokens,
    output_tokens: logged_out || fallback.output_tokens,
    duration_ms: Date.now() - started,
    error: "",
  })
}

type Failure = { status: number; message: string; wait_ms?: number; account_id?: string; account_name?: string }


const CACHE_EPHEMERAL = { type: "ephemeral" }

function is_marked(parts: any[]): boolean {
  return parts.some((p) => p?.cache_control)
}

function mark_parts(parts: any[]): boolean {
  if (is_marked(parts)) return false
  const text = [...parts].reverse().find((p) => p?.type === "text")
  if (!text) return false
  text.cache_control = CACHE_EPHEMERAL
  return true
}

export function inject_cache_control(body: any): boolean {
  if (!body || typeof body !== "object") return false
  const tools = Array.isArray(body.tools) ? body.tools : []
  const sys_parts = typeof body.system === "string"
    ? body.system
      ? [{ type: "text", text: body.system }]
      : []
    : Array.isArray(body.system) ? body.system : []
  const msg_list = Array.isArray(body.messages) ? body.messages : []

  let count = tools.filter((t: any) => t?.cache_control).length
  count += sys_parts.filter((p: any) => p?.cache_control).length
  for (const m of msg_list) {
    const parts = typeof m?.content === "string" ? [{ type: "text", text: m.content }] : Array.isArray(m?.content) ? m.content : []
    count += parts.filter((p: any) => p?.cache_control).length
  }
  let remaining = 4 - count
  if (remaining <= 0) return false

  let changed = false
  if (sys_parts.length && !is_marked(sys_parts) && remaining > 0) {
    if (typeof body.system === "string") {
      body.system = sys_parts
    }
    if (mark_parts(body.system)) {
      remaining -= 1
      changed = true
    }
  }

  const is_plain_user = (m: any) =>
    m?.role === "user" &&
    Array.isArray(m.content) &&
    m.content.length > 0 &&
    m.content.every((p: any) => p?.type === "text")

  const users = msg_list.map((m: any, i: number) => ({ m, i }))
  const user_indices: number[] = []
  const non_tool = users.filter(({ m }: any) => m.role === "user" && !is_marked(normalize_parts(m)))
  const pure = non_tool.filter(({ m }: any) => is_plain_user(m))
  const rest = non_tool.filter(({ m }: any) => !is_plain_user(m))
  const ordered = [...pure.slice(0, -1).reverse(), ...pure.slice(-1), ...rest.reverse()]
  for (const { i } of ordered) {
    if (remaining <= 0) break
    user_indices.push(i)
    if (add_msg_mark(msg_list, i)) {
      remaining -= 1
      changed = true
    }
  }
  return changed
}

function normalize_parts(m: any): any[] {
  return typeof m?.content === "string" ? [{ type: "text", text: m.content }] : Array.isArray(m?.content) ? m.content : []
}

function add_msg_mark(list: any[], idx: number): boolean {
  const m = list[idx]
  if (typeof m.content === "string") {
    const parts = [{ type: "text", text: m.content, cache_control: CACHE_EPHEMERAL }]
    m.content = parts
    return true
  }
  return mark_parts(m.content)
}

export async function handle_messages(ctx: Ctx, req: Req, res: Res) {
  const started = Date.now()
  const { config, store, log } = ctx
  const key = resolve_key(ctx, req)
  if (!key) {
    record(ctx, { key_id: "", key_name: "", account_id: "", model: "", requested_model: "", status: 401, ok: false, duration_ms: Date.now() - started, error: "invalid api key" })
    return send_json(res, 401, error_body(401, null, "invalid api key"))
  }
  const limit = ctx.limiter.check(key)
  if (!limit.ok) {
    record(ctx, { key_id: key.id, key_name: key.name, account_id: "", model: "", requested_model: "", status: limit.status, ok: false, duration_ms: Date.now() - started, error: limit.message, charge: false })
    return send_json(res, limit.status, error_body(limit.status, null, limit.message))
  }
  ctx.limiter.begin(key)
  let released = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const release = () => {
    if (released) return
    released = true
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    ctx.limiter.end(key)
  }
  res.on("close", release)
  let raw_body: Buffer
  try {
    raw_body = await read_body(req)
  } catch (e: any) {
    release()
    record(ctx, { key_id: key.id, key_name: key.name, account_id: "", model: "", requested_model: "", status: 413, ok: false, duration_ms: Date.now() - started, error: e.message })
    return send_json(res, 413, error_body(413, null, e.message))
  }
  let parsed: any
  try {
    parsed = JSON.parse(raw_body.toString("utf8"))
  } catch {
    release()
    record(ctx, { key_id: key.id, key_name: key.name, account_id: "", model: "", requested_model: "", status: 400, ok: false, duration_ms: Date.now() - started, error: "a request that isn't JSON" })
    return send_json(res, 400, error_body(400, null, "a request that isn't JSON"))
  }
  const requested_model = typeof parsed?.model === "string" ? parsed.model : ""
  const model = config.model_aliases[requested_model] ?? requested_model
  if (model !== requested_model) {
    parsed.model = model
  }
  const injected = config.cache_inject !== false && inject_cache_control(parsed)
  if (model !== requested_model || injected) {
    raw_body = Buffer.from(JSON.stringify(parsed))
  }
  if (Array.isArray(key.models) && key.models.length && !key.models.includes(requested_model) && !key.models.includes(model)) {
    release()
    record(ctx, { key_id: key.id, key_name: key.name, account_id: "", model, requested_model, status: 403, ok: false, duration_ms: Date.now() - started, error: "model not allowed for this key" })
    return send_json(res, 403, error_body(403, null, `model ${requested_model} is not allowed for this key`))
  }
  const affinity = affinity_of(req, key, parsed)
  const controller = new AbortController()
  let timed_out = false
  timer = setTimeout(() => {
    timed_out = true
    controller.abort()
  }, config.request_timeout_seconds * 1000)
  timer.unref?.()
  res.on("close", () => {
    if (!res.writableEnded) controller.abort()
  })
  let list = candidates(store, Date.now(), affinity, ctx.concurrency, config)
  if (!list.length) {
    if (!candidates(store, Date.now(), affinity).length) {
      release()
      record(ctx, { key_id: key.id, key_name: key.name, account_id: "", model, requested_model, status: 503, ok: false, duration_ms: Date.now() - started, error: "no enabled Kiro account is available" })
      return send_json(res, 503, error_body(503, null, "no enabled Kiro account is available"))
    }
    const queue_ms = Math.max(0, Number(config.account_queue_timeout) || 0) * 1000
    const deadline = Date.now() + queue_ms
    while (!list.length && Date.now() < deadline && !controller.signal.aborted) {
      await ctx.concurrency.sleep(200, controller.signal)
      list = candidates(store, Date.now(), affinity, ctx.concurrency, config)
    }
    if (!list.length) {
      if (!timed_out && !controller.signal.aborted) {
        release()
        const message = "account concurrency limit reached, please retry later"
        res.setHeader("retry-after", "5")
        record(ctx, { key_id: key.id, key_name: key.name, account_id: "", model, requested_model, status: 429, ok: false, duration_ms: Date.now() - started, error: message, charge: false })
        return send_json(res, 429, error_body(429, null, message))
      }
      release()
      return
    }
  }
  const headers = upstream_headers(req)
  if (!headers["x-magpie-conversation"]) headers["x-magpie-conversation"] = affinity
  let last: Failure | null = null
  for (const account of list.slice(0, config.max_retries)) {
    if (!ctx.concurrency.try_acquire(account, config)) continue
    let response: Response
    try {
      response = await call_account(ctx, account, headers, raw_body, controller.signal)
    } catch (e: any) {
      ctx.concurrency.release(account.id)
      if (e?.name === "AbortError") {
        if (timed_out) {
          last = { status: 504, message: "upstream request timed out", wait_ms: 0, account_id: account.id, account_name: account.account_id }
          break
        }
        release()
        return
      }
      const message = e?.message ?? String(e)
      last = { status: 502, message, wait_ms: 0, account_id: account.id, account_name: account.account_id }
      store.apply(account.id, { cooldown_until: cooldown_until(config, 0), error: message }, { errors: (account.stats?.errors ?? 0) + 1, last_error: message })
      log.warn(`account ${account.account_id} request failed: ${message}`)
      continue
    }
    if (response.status === 200) {
      store.apply(account.id, { state: "ok", error: "", cooldown_until: 0 }, { requests: (account.stats?.requests ?? 0) + 1, last_used: Date.now() })
      try {
        return await pipe_success(ctx, res, response, account, key, model, requested_model, started, { key: `${model}:${affinity}`, body: parsed, stream: parsed.stream === true })
      } finally {
        ctx.concurrency.release(account.id)
        release()
      }
    }
    const text = await response.text()
    ctx.concurrency.release(account.id)
    const message = error_message(text, response.status)
    const wait_ms = retry_after_ms(response.headers)
    last = { status: response.status, message, wait_ms, account_id: account.id, account_name: account.account_id }
    const errors = (account.stats?.errors ?? 0) + 1
    if (response.status === 400 || response.status === 404 || response.status === 413) {
      store.apply(account.id, null, { errors, last_error: message })
      break
    }
    if (response.status === 401 || is_expired_message(message)) {
      store.apply(account.id, { state: "expired", error: message }, { errors, last_error: message })
    } else if (response.status === 403 && is_suspended_message(message)) {
      store.apply(account.id, { state: "suspended", cooldown_until: 0, error: message }, { errors, last_error: message })
    } else {
      store.apply(account.id, { cooldown_until: cooldown_until(config, wait_ms), error: message }, { errors, last_error: message })
    }
    log.warn(`account ${account.account_id} answered ${response.status}: ${message}`)
  }
  release()
  const status = last?.status && last.status !== 401 ? last.status : 503
  record(ctx, {
    key_id: key.id,
    key_name: key.name,
    account_id: last?.account_id ?? "",
    account_name: last?.account_name ?? "",
    model,
    requested_model,
    status,
    ok: false,
    duration_ms: Date.now() - started,
    error: last?.message ?? "all Kiro accounts failed",
  })
  if (res.headersSent) return res.end()
  return send_json(res, status, error_body(status, null, last?.message ?? "all Kiro accounts failed"))
}

export async function models_of(ctx: Ctx): Promise<Record<string, any>> {
  const cfg: any = { provider: {} }
  await ctx.plugin.config(cfg)
  const provider = cfg.provider?.kiro ?? { models: {} }
  const list = candidates(ctx.store)
  if (list.length) {
    try {
      const auth = ctx.store.auth_of(list[0].id)
      const got = await ctx.plugin.provider.models(provider, { auth })
      const models: Record<string, any> = {}
      for (const [id, meta] of Object.entries(got ?? {})) {
        if (meta && typeof meta === "object") models[id] = meta
      }
      if (Object.keys(models).length) return models
    } catch {}
  }
  return provider.models ?? {}
}

export async function handle_models(ctx: Ctx, req: Req, res: Res) {
  const key = resolve_key(ctx, req)
  if (!key) return send_json(res, 401, error_body(401, null, "invalid api key"))
  const models = await models_of(ctx)
  const data = Object.entries(models).map(([id, meta]) => ({
    id,
    type: "model",
    display_name: meta?.name ?? id,
    created_at: "2025-01-01T00:00:00Z",
  }))
  send_json(res, 200, {
    data,
    has_more: false,
    first_id: data[0]?.id ?? null,
    last_id: data[data.length - 1]?.id ?? null,
  })
}