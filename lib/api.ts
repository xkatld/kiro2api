import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { ROOT } from "./config.ts"
import { account_full, is_suspended_message } from "./pool.ts"
import { check_login, clear_cookie, session_cookie, sign_session } from "./auth.ts"
import { models_of, send_json } from "./proxy.ts"
import { public_proxy } from "./proxies.ts"
import type { Account, ApiKey, Ctx, Req, Res } from "./types.ts"

export function plugin_version(): string {
  try {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, "vendor/kiro/package.json"), "utf8"))
    return pkg.version ?? ""
  } catch {
    return ""
  }
}

export function public_account(account: Account) {
  const usage = account.usage ?? null
  return {
    id: account.id,
    account_id: account.account_id,
    uid: account.uid ?? "",
    enabled: !!account.enabled,
    state: account.state ?? "ok",
    error: account.error ?? "",
    plan: account.auth?.plan ?? usage?.plan ?? "",
    region: account.auth?.region ?? "",
    login_provider: account.auth?.loginProvider ?? "",
    method: account.auth?.method ?? "",
    expires: account.auth?.expires ?? 0,
    usage,
    usage_at: account.usage_at ?? 0,
    created_at: account.created_at ?? 0,
    updated_at: account.updated_at ?? 0,
    cooldown_until: account.cooldown_until ?? 0,
    concurrency_limit: account.concurrency_limit ?? 0,
    full: account_full(account),
    stats: account.stats ?? { requests: 0, errors: 0, last_used: 0, last_error: "" },
  }
}

export function public_key(key: ApiKey) {
  return {
    id: key.id,
    name: key.name,
    key: key.key,
    enabled: !!key.enabled,
    created_at: key.created_at ?? 0,
    last_used_at: key.last_used_at ?? 0,
    rpm: key.rpm ?? 0,
    daily_limit: key.daily_limit ?? 0,
    concurrency: key.concurrency ?? 0,
    models: key.models ?? [],
    requests: key.requests ?? 0,
    errors: key.errors ?? 0,
  }
}

const LOGIN_MAX_FAILS = 5
const LOGIN_WINDOW_MS = 15 * 60_000
const login_failures = new Map<string, { count: number; until: number }>()

export function api_login(ctx: Ctx, req: Req, body: any, res: Res) {
  const ip = String(req?.socket?.remoteAddress ?? "unknown")
  const now = Date.now()
  const entry = login_failures.get(ip)
  if (entry && entry.until > now && entry.count >= LOGIN_MAX_FAILS) {
    return send_json(res, 429, { error: "too many attempts" })
  }
  const username = String(body?.username ?? "")
  const password = String(body?.password ?? "")
  if (!check_login(ctx.config, username, password)) {
    const next = entry && entry.until > now ? entry : { count: 0, until: now + LOGIN_WINDOW_MS }
    next.count += 1
    login_failures.set(ip, next)
    if (login_failures.size > 1000) login_failures.delete(login_failures.keys().next().value!)
    return send_json(res, 401, { error: "invalid username or password" })
  }
  login_failures.delete(ip)
  const token = sign_session(ctx.config, username)
  const text = JSON.stringify({ username, token })
  res.writeHead(200, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(text),
    "set-cookie": session_cookie(token),
  })
  res.end(text)
}

export function api_logout(ctx: Ctx, req: Req, res: Res) {
  const text = JSON.stringify({ ok: true })
  res.writeHead(200, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(text),
    "set-cookie": clear_cookie(),
  })
  res.end(text)
}

export function api_me(ctx: Ctx, req: Req, res: Res) {
  send_json(res, 200, { username: req.session?.u ?? "" })
}

export function api_accounts(ctx: Ctx, query: URLSearchParams, res: Res) {
  const page = Math.max(1, Number(query.get("page")) || 1)
  const page_size = Math.min(200, Math.max(1, Number(query.get("page_size")) || 10))
  const search = String(query.get("search") ?? "").trim().toLowerCase()
  const status = String(query.get("status") ?? "").trim()
  const view = ctx.proxies.binding_view()
  let items: any[] = ctx.store.list().map((a) => ({
    ...public_account(a),
    proxy: view[a.id] ?? null,
    active: ctx.concurrency.active_of(a.id),
    limit: ctx.concurrency.limit_of(a, ctx.config),
  }))
  if (search) items = items.filter((a) => a.account_id.toLowerCase().includes(search) || a.id.toLowerCase().includes(search))
  if (status) items = items.filter((a) => a.state === status)
  const total = items.length
  const start = (page - 1) * page_size
  send_json(res, 200, { items: items.slice(start, start + page_size), total, page, page_size })
}

export async function api_import(ctx: Ctx, body: any, res: Res) {
  const texts: string[] = []
  if (typeof body?.json === "string" && body.json.trim()) texts.push(body.json)
  if (typeof body?.text === "string" && body.text.trim()) texts.push(body.text)
  if (Array.isArray(body?.texts)) {
    for (const t of body.texts) if (typeof t === "string" && t.trim()) texts.push(t)
  }
  if (!texts.length) return send_json(res, 400, { error: "json text required" })
  let results: any[]
  try {
    results = await ctx.plugin.auth.import(texts, {})
  } catch (e: any) {
    return send_json(res, 500, { error: e?.message ?? String(e) })
  }
  const out = []
  for (const r of results ?? []) {
    if (r?.type === "success") {
      const account = ctx.store.upsert(r)
      out.push({ ok: true, id: account.id, account_id: account.account_id })
    } else {
      out.push({ ok: false, id: "", account_id: r?.accountId ?? "", error: r?.error ?? "import failed" })
    }
  }
  send_json(res, 200, {
    results: out,
    imported: out.filter((x) => x.ok).length,
    failed: out.filter((x) => !x.ok).length,
  })
}

async function refresh_one(ctx: Ctx, account: Account) {
  const auth = ctx.store.auth_of(account.id)
  const result: any = await ctx.proxies.run_with(account.id, () =>
    ctx.plugin.auth.usage(async () => ctx.store.auth_of(account.id) ?? auth, "kiro", { asked: true })
  )
  if (result?.error) {
    const patch: Partial<Account> = { error: String(result.error), usage_at: Date.now() }
    if (result.signIn === "expired") patch.state = "expired"
    else if (is_suspended_message(result.error)) patch.state = "suspended"
    ctx.store.patch(account.id, patch)
    return { id: account.id, account_id: account.account_id, ok: false, error: String(result.error) }
  }
  const usage = { ...result }
  delete usage.signIn
  ctx.store.patch(account.id, { usage, usage_at: Date.now(), state: "ok", error: "", cooldown_until: 0 })
  return { id: account.id, account_id: account.account_id, ok: true, usage }
}

export async function api_usage_refresh(ctx: Ctx, id: string, res: Res) {
  const account = ctx.store.get(id)
  if (!account) return send_json(res, 404, { error: "account not found" })
  try {
    const result = await refresh_one(ctx, account)
    send_json(res, 200, result)
  } catch (e: any) {
    send_json(res, 500, { error: e?.message ?? String(e) })
  }
}

async function map_limit<T, R>(items: T[], limit: number, fn: (item: T, idx: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let cursor = 0
  const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    for (;;) {
      const idx = cursor++
      if (idx >= items.length) return
      out[idx] = await fn(items[idx], idx)
    }
  })
  await Promise.all(workers)
  return out
}

export async function refresh_all_accounts(ctx: Ctx) {
  const accounts = ctx.store.list()
  const results = await map_limit(accounts, 4, async (account) => {
    try {
      return await refresh_one(ctx, account)
    } catch (e: any) {
      return { id: account.id, account_id: account.account_id, ok: false, error: e?.message ?? String(e) }
    }
  })
  return {
    results,
    ok: results.filter((x) => x.ok).length,
    failed: results.filter((x) => !x.ok).length,
  }
}

export async function api_usage_refresh_all(ctx: Ctx, res: Res) {
  const result = await refresh_all_accounts(ctx)
  send_json(res, 200, result)
}

export function api_account_patch(ctx: Ctx, id: string, body: any, res: Res) {
  const account = ctx.store.get(id)
  if (!account) return send_json(res, 404, { error: "account not found" })
  const patch: Partial<Account> = {}
  if (typeof body?.enabled === "boolean") patch.enabled = body.enabled
  if (typeof body?.reset === "boolean" && body.reset) {
    patch.state = "ok"
    patch.error = ""
    patch.cooldown_until = 0
  }
  if (body?.concurrency_limit !== undefined) {
    const value = Number(body.concurrency_limit)
    if (!Number.isFinite(value) || value < 0 || value > 1000) {
      return send_json(res, 400, { error: "concurrency_limit must be between 0 and 1000" })
    }
    patch.concurrency_limit = Math.floor(value)
  }
  const next = ctx.store.patch(id, patch)
  send_json(res, 200, { account: next ? public_account(next) : null })
}

export function api_account_delete(ctx: Ctx, id: string, res: Res) {
  const removed = ctx.store.remove(id)
  if (!removed) return send_json(res, 404, { error: "account not found" })
  send_json(res, 200, { ok: true })
}

export function api_keys(ctx: Ctx, query: URLSearchParams, res: Res) {
  const page = Math.max(1, Number(query.get("page")) || 1)
  const page_size = Math.min(200, Math.max(1, Number(query.get("page_size")) || 10))
  const search = String(query.get("search") ?? "").trim().toLowerCase()
  let items = ctx.keys.list().map(public_key)
  if (search) items = items.filter((k) => k.name.toLowerCase().includes(search) || k.key.toLowerCase().includes(search))
  const total = items.length
  const start = (page - 1) * page_size
  send_json(res, 200, { items: items.slice(start, start + page_size), total, page, page_size })
}

export function api_key_create(ctx: Ctx, body: any, res: Res) {
  const record = ctx.keys.create({
    name: body?.name,
    rpm: body?.rpm,
    daily_limit: body?.daily_limit,
    concurrency: body?.concurrency,
    models: body?.models,
  })
  send_json(res, 200, { key: public_key(record) })
}

export function api_key_patch(ctx: Ctx, id: string, body: any, res: Res) {
  const record = ctx.keys.patch(id, body ?? {})
  if (!record) return send_json(res, 404, { error: "key not found" })
  send_json(res, 200, { key: public_key(record) })
}

export function api_key_rotate(ctx: Ctx, id: string, res: Res) {
  const record = ctx.keys.rotate(id)
  if (!record) return send_json(res, 404, { error: "key not found" })
  send_json(res, 200, { key: public_key(record) })
}

export function api_key_delete(ctx: Ctx, id: string, res: Res) {
  const removed = ctx.keys.remove(id)
  if (!removed) return send_json(res, 404, { error: "key not found" })
  send_json(res, 200, { ok: true })
}

export function api_logs(ctx: Ctx, query: URLSearchParams, res: Res) {
  const page = Math.max(1, Number(query.get("page")) || 1)
  const page_size = Math.min(200, Math.max(1, Number(query.get("page_size")) || 20))
  const data = ctx.logs.query({
    page,
    page_size,
    status: String(query.get("status") ?? ""),
    model: String(query.get("model") ?? ""),
    account: String(query.get("account") ?? ""),
    key_id: String(query.get("key_id") ?? ""),
    search: String(query.get("search") ?? ""),
  })
  send_json(res, 200, data)
}

export function api_logs_clear(ctx: Ctx, res: Res) {
  ctx.logs.clear()
  send_json(res, 200, { ok: true })
}

export function api_overview(ctx: Ctx, res: Res) {
  const accounts = ctx.store.list()
  const now = Date.now()
  const stats = ctx.stats.overview()
  const keys = ctx.keys.list()
  send_json(res, 200, {
    accounts: {
      total: accounts.length,
      enabled: accounts.filter((a) => a.enabled).length,
      ok: accounts.filter((a) => a.state === "ok" && a.enabled).length,
      expired: accounts.filter((a) => a.state === "expired").length,
      suspended: accounts.filter((a) => a.state === "suspended").length,
      cooling: accounts.filter((a) => (a.cooldown_until ?? 0) > now).length,
      full: accounts.filter((a) => account_full(a)).length,
    },
    keys: {
      total: keys.length,
      enabled: keys.filter((k) => k.enabled).length,
    },
    stats: {
      total: stats.total,
      ok: stats.ok,
      errors: stats.errors,
      input_tokens: stats.input_tokens,
      output_tokens: stats.output_tokens,
      days: stats.days,
      models: stats.models,
    },
    plugin_version: plugin_version(),
    listen: ctx.config.listen,
    api_keys: ctx.config.api_keys.length,
    started_at: stats.started_at,
  })
}

export async function api_models(ctx: Ctx, res: Res) {
  const models = await models_of(ctx)
  const items = Object.entries(models).map(([id, meta]: [string, any]) => ({
    id,
    name: meta?.name ?? id,
    context: meta?.limit?.context ?? 0,
    output: meta?.limit?.output ?? 0,
    reasoning: !!(meta?.reasoning ?? meta?.capabilities?.reasoning),
    attachment: !!(meta?.attachment ?? meta?.capabilities?.attachment),
    rate: meta?.rate ?? null,
    variants: Object.keys(meta?.variants ?? {}),
  }))
  send_json(res, 200, { items })
}

export function api_stats(ctx: Ctx, query: URLSearchParams, res: Res) {
  const days = Math.min(90, Math.max(1, Number(query.get("days")) || 14))
  send_json(res, 200, ctx.stats.overview(days))
}

export function api_config_view(ctx: Ctx, res: Res) {
  send_json(res, 200, {
    listen: ctx.config.listen,
    admin_user: ctx.config.admin_user,
    max_retries: ctx.config.max_retries,
    cooldown_seconds: ctx.config.cooldown_seconds,
    refresh_interval_minutes: ctx.config.refresh_interval_minutes,
    log_keep_days: ctx.config.log_keep_days,
    key_default_rpm: ctx.config.key_default_rpm,
    key_default_daily: ctx.config.key_default_daily,
    key_default_concurrency: ctx.config.key_default_concurrency,
    model_aliases: ctx.config.model_aliases,
    plugin_version: plugin_version(),
  })
}

function proxy_counts(ctx: Ctx): Map<string, number> {
  const counts = new Map<string, number>()
  for (const info of Object.values(ctx.proxies.binding_view())) {
    counts.set(info.proxy_id, (counts.get(info.proxy_id) ?? 0) + 1)
  }
  return counts
}

export function api_proxies(ctx: Ctx, res: Res) {
  const counts = proxy_counts(ctx)
  send_json(res, 200, {
    items: ctx.proxies.list().map((p) => public_proxy(p, counts.get(p.id) ?? 0)),
  })
}

export function api_proxies_add(ctx: Ctx, body: any, res: Res) {
  const { added, invalid } = ctx.proxies.add(body?.text ?? "")
  const counts = proxy_counts(ctx)
  send_json(res, 200, {
    added: added.map((p) => public_proxy(p, counts.get(p.id) ?? 0)),
    invalid,
  })
}

export function api_proxy_delete(ctx: Ctx, id: string, res: Res) {
  const removed = ctx.proxies.remove(id)
  if (!removed) return send_json(res, 404, { error: "proxy not found" })
  ctx.proxies.rebind(ctx.store)
  send_json(res, 200, { ok: true })
}

export async function api_proxies_test(ctx: Ctx, res: Res) {
  await ctx.proxies.test_all()
  ctx.proxies.rebind(ctx.store)
  const counts = proxy_counts(ctx)
  send_json(res, 200, {
    items: ctx.proxies.list().map((p) => public_proxy(p, counts.get(p.id) ?? 0)),
  })
}

export async function api_proxy_test(ctx: Ctx, id: string, res: Res) {
  const record = ctx.proxies.get(id)
  if (!record) return send_json(res, 404, { error: "proxy not found" })
  await ctx.proxies.test_one(record)
  ctx.proxies.rebind(ctx.store)
  const counts = proxy_counts(ctx)
  send_json(res, 200, { proxy: public_proxy(record, counts.get(record.id) ?? 0) })
}

export function api_admin_view(ctx: Ctx, res: Res) {
  send_json(res, 200, {
    username: ctx.config.admin_user,
    session_hours: ctx.config.session_hours,
    account_concurrency: ctx.config.account_concurrency,
    account_queue_timeout: ctx.config.account_queue_timeout,
    cache_inject: ctx.config.cache_inject,
    cache_estimated: ctx.config.cache_estimated,
  })
}

export function api_admin_update(ctx: Ctx, body: any, res: Res) {
  const username = String(body?.username ?? "").trim()
  const password = String(body?.password ?? "")
  const hours = Number(body?.session_hours)
  if (!username) return send_json(res, 400, { error: "username required" })
  if (password && password.length < 6) return send_json(res, 400, { error: "password must be at least 6 characters" })
  if (!Number.isFinite(hours) || hours < 1 || hours > 720) return send_json(res, 400, { error: "session_hours must be between 1 and 720" })
  const account_concurrency = body?.account_concurrency !== undefined ? Number(body.account_concurrency) : ctx.config.account_concurrency
  const account_queue_timeout = body?.account_queue_timeout !== undefined ? Number(body.account_queue_timeout) : ctx.config.account_queue_timeout
  if (!Number.isFinite(account_concurrency) || account_concurrency < 1 || account_concurrency > 100) {
    return send_json(res, 400, { error: "account_concurrency must be between 1 and 100" })
  }
  if (!Number.isFinite(account_queue_timeout) || account_queue_timeout < 0 || account_queue_timeout > 300) {
    return send_json(res, 400, { error: "account_queue_timeout must be between 0 and 300" })
  }
  const session_hours = Math.floor(hours)
  ctx.settings.set("admin_user", username)
  ctx.config.admin_user = username
  ctx.settings.set("session_hours", String(session_hours))
  ctx.config.session_hours = session_hours
  ctx.settings.set("account_concurrency", String(Math.floor(account_concurrency)))
  ctx.config.account_concurrency = Math.floor(account_concurrency)
  ctx.settings.set("account_queue_timeout", String(Math.floor(account_queue_timeout)))
  ctx.config.account_queue_timeout = Math.floor(account_queue_timeout)
  if (typeof body?.cache_inject === "boolean") {
    ctx.settings.set("cache_inject", String(body.cache_inject))
    ctx.config.cache_inject = body.cache_inject
  }
  if (typeof body?.cache_estimated === "boolean") {
    ctx.settings.set("cache_estimated", String(body.cache_estimated))
    ctx.config.cache_estimated = body.cache_estimated
  }
  if (password) {
    ctx.settings.set("admin_password", password)
    ctx.config.admin_password = password
    const text = JSON.stringify({ ok: true, relogin: true })
    res.writeHead(200, {
      "content-type": "application/json; charset=utf-8",
      "content-length": Buffer.byteLength(text),
      "set-cookie": clear_cookie(),
    })
    res.end(text)
    return
  }
  send_json(res, 200, { ok: true, relogin: false })
}