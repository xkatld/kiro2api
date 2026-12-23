import { candidates, cooldown_until, is_expired_message } from "./pool.mjs"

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

const ERROR_TYPES = {
  400: "invalid_request_error",
  401: "authentication_error",
  402: "billing_error",
  403: "permission_error",
  404: "not_found_error",
  413: "request_too_large",
  429: "rate_limit_error",
  503: "overloaded_error",
  529: "overloaded_error",
}

export function error_type(status) {
  return ERROR_TYPES[status] ?? "api_error"
}

export function error_body(status, type, message) {
  return { type: "error", error: { type: type ?? error_type(status), message: String(message ?? "") } }
}

export function send_json(res, status, data) {
  if (res.headersSent) return res.end()
  const text = JSON.stringify(data)
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(text) })
  res.end(text)
}

export function read_body(req, limit = 64 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on("data", (chunk) => {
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

export function check_api_key(config, req) {
  if (!config.api_keys.length) return true
  const direct = req.headers["x-api-key"]
  const bearer = String(req.headers["authorization"] ?? "").replace(/^Bearer\s+/i, "")
  const key = String(direct ?? bearer ?? "")
  return config.api_keys.includes(key)
}

function upstream_headers(req) {
  const headers = {}
  for (const [name, value] of Object.entries(req.headers)) {
    if (SKIP_HEADERS.has(name)) continue
    if (value === undefined) continue
    headers[name] = Array.isArray(value) ? value.join(", ") : value
  }
  headers["content-type"] = "application/json"
  return headers
}

function error_message(text, status) {
  const raw = String(text ?? "").trim()
  try {
    const parsed = JSON.parse(raw)
    if (parsed?.error?.message) return String(parsed.error.message)
    if (parsed?.message) return String(parsed.message)
  } catch {}
  return raw || `upstream answered ${status}`
}

function retry_after_ms(headers) {
  const value = headers.get("retry-after")
  if (!value) return 0
  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000
  const at = Date.parse(value)
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : 0
}

function extract_usage(text) {
  let input_tokens = 0
  let output_tokens = 0
  const input = /"input_tokens":\s*(\d+)/g
  const output = /"output_tokens":\s*(\d+)/g
  for (const m of text.matchAll(input)) input_tokens = Math.max(input_tokens, Number(m[1]))
  for (const m of text.matchAll(output)) output_tokens = Math.max(output_tokens, Number(m[1]))
  return { input_tokens, output_tokens }
}

async function call_account(ctx, account, headers, raw_body, signal) {
  const auth = ctx.store.auth_of(account.id)
  const loader = await ctx.plugin.auth.loader(async () => ctx.store.auth_of(account.id) ?? auth)
  return loader.fetch("https://runtime.us-east-1.kiro.dev/v1/messages", {
    method: "POST",
    headers,
    body: raw_body,
    signal,
  })
}

async function pipe_success(ctx, res, response, account, model) {
  const headers = {}
  response.headers.forEach((value, name) => {
    if (RESPONSE_SKIP.has(name.toLowerCase())) return
    headers[name] = value
  })
  res.writeHead(response.status, headers)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let sample = ""
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    res.write(Buffer.from(value))
    if (sample.length < 65536) sample += decoder.decode(value, { stream: true })
  }
  res.end()
  const usage = extract_usage(sample)
  ctx.stats.record({ ok: true, model, account_id: account.id, ...usage })
  ctx.store.touch(account.id, { requests: (account.stats?.requests ?? 0) + 1, last_used: Date.now() })
}

export async function handle_messages(ctx, req, res) {
  const { config, store, stats, log } = ctx
  let raw_body
  try {
    raw_body = await read_body(req)
  } catch (e) {
    return send_json(res, 413, error_body(413, null, e.message))
  }
  let parsed
  try {
    parsed = JSON.parse(raw_body.toString("utf8"))
  } catch {
    return send_json(res, 400, error_body(400, null, "a request that isn't JSON"))
  }
  const model = typeof parsed?.model === "string" ? parsed.model : ""
  const list = candidates(store)
  if (!list.length) {
    stats.record({ ok: false, model })
    return send_json(res, 503, error_body(503, null, "no enabled Kiro account is available"))
  }
  const controller = new AbortController()
  res.on("close", () => {
    if (!res.writableEnded) controller.abort()
  })
  const headers = upstream_headers(req)
  let last = null
  for (const account of list.slice(0, config.max_retries)) {
    let response
    try {
      response = await call_account(ctx, account, headers, raw_body, controller.signal)
    } catch (e) {
      if (e?.name === "AbortError") return
      const message = e?.message ?? String(e)
      last = { status: 502, message, wait_ms: 0 }
      store.patch(account.id, { cooldown_until: cooldown_until(config, 0), error: message })
      store.touch(account.id, { errors: (account.stats?.errors ?? 0) + 1, last_error: message })
      log.warn(`account ${account.account_id} request failed: ${message}`)
      continue
    }
    if (response.status === 200) {
      store.patch(account.id, { state: "ok", error: "", cooldown_until: 0 })
      return pipe_success(ctx, res, response, account, model)
    }
    const text = await response.text()
    const message = error_message(text, response.status)
    const wait_ms = retry_after_ms(response.headers)
    last = { status: response.status, message, wait_ms }
    store.touch(account.id, { errors: (account.stats?.errors ?? 0) + 1, last_error: message })
    if (response.status === 400 || response.status === 404 || response.status === 413) break
    if (response.status === 401 || is_expired_message(message)) {
      store.patch(account.id, { state: "expired", error: message })
    } else {
      store.patch(account.id, { cooldown_until: cooldown_until(config, wait_ms), error: message })
    }
    log.warn(`account ${account.account_id} answered ${response.status}: ${message}`)
  }
  stats.record({ ok: false, model })
  if (res.headersSent) return res.end()
  const status = last?.status && last.status !== 401 ? last.status : 503
  return send_json(res, status, error_body(status, null, last?.message ?? "all Kiro accounts failed"))
}

export async function models_of(ctx) {
  const cfg = { provider: {} }
  await ctx.plugin.config(cfg)
  const provider = cfg.provider?.kiro ?? { models: {} }
  const list = candidates(ctx.store)
  if (list.length) {
    try {
      const auth = ctx.store.auth_of(list[0].id)
      const got = await ctx.plugin.provider.models(provider, { auth })
      const models = {}
      for (const [id, meta] of Object.entries(got ?? {})) {
        if (meta && typeof meta === "object") models[id] = meta
      }
      if (Object.keys(models).length) return models
    } catch {}
  }
  return provider.models ?? {}
}

export async function handle_models(ctx, req, res) {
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
