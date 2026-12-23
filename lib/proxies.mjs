import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs"
import { join } from "node:path"
import { randomBytes } from "node:crypto"
import { AsyncLocalStorage } from "node:async_hooks"
import { ProxyAgent } from "undici"
import { account_usable } from "./pool.mjs"

const TEST_URL = "https://runtime.us-east-1.kiro.dev/"
const TEST_TIMEOUT_MS = 10_000

export const proxy_context = new AsyncLocalStorage()

let installed = false

export function install_proxy_fetch() {
  if (installed) return
  installed = true
  const original = globalThis.fetch
  globalThis.fetch = (input, init = {}) => {
    const dispatcher = proxy_context.getStore()
    if (!dispatcher || init.dispatcher) return original(input, init)
    return original(input, { ...init, dispatcher })
  }
}

export function normalize_proxy_url(raw) {
  const text = String(raw ?? "").trim()
  if (!text) return null
  const with_scheme = /^[a-z]+:\/\//i.test(text) ? text : `http://${text}`
  let url
  try {
    url = new URL(with_scheme)
  } catch {
    return null
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null
  if (!url.hostname) return null
  url.pathname = ""
  url.search = ""
  url.hash = ""
  return url.href.replace(/\/$/, "")
}

export function mask_proxy_url(raw) {
  try {
    const url = new URL(raw)
    const auth = url.username ? "****@" : ""
    return `${url.protocol}//${auth}${url.host}`
  } catch {
    return raw
  }
}

export class Proxies {
  constructor(data_dir) {
    this.file = join(data_dir, "proxies.json")
    mkdirSync(data_dir, { recursive: true })
    this.proxies = []
    this.agents = new Map()
    this.bindings = new Map()
    this.cursor = 0
    this.load()
  }

  load() {
    if (!existsSync(this.file)) return
    try {
      const raw = JSON.parse(readFileSync(this.file, "utf8"))
      this.proxies = Array.isArray(raw) ? raw : Array.isArray(raw.proxies) ? raw.proxies : []
    } catch {
      this.proxies = []
    }
  }

  flush() {
    const tmp = this.file + ".tmp"
    writeFileSync(tmp, JSON.stringify({ proxies: this.proxies }, null, 2), { mode: 0o600 })
    renameSync(tmp, this.file)
  }

  schedule_flush() {
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = null
      this.flush()
    }, 1000)
    this.timer.unref?.()
  }

  flush_now() {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.flush()
  }

  list() {
    return this.proxies
  }

  get(id) {
    return this.proxies.find((p) => p.id === id) ?? null
  }

  add(text) {
    const lines = String(text ?? "").split(/\r?\n/)
    const seen = new Set(this.proxies.map((p) => p.url))
    const added = []
    const invalid = []
    for (const line of lines) {
      if (!line.trim()) continue
      const url = normalize_proxy_url(line)
      if (!url) {
        invalid.push(line.trim())
        continue
      }
      if (seen.has(url)) continue
      seen.add(url)
      const record = {
        id: "p" + randomBytes(4).toString("hex"),
        url,
        ok: false,
        latency_ms: 0,
        error: "",
        tested_at: 0,
        created_at: Date.now(),
      }
      this.proxies.push(record)
      added.push(record)
    }
    if (added.length) this.schedule_flush()
    return { added, invalid }
  }

  remove(id) {
    const idx = this.proxies.findIndex((p) => p.id === id)
    if (idx < 0) return false
    this.proxies.splice(idx, 1)
    this.agent_of_id(id)?.close().catch(() => {})
    this.agents.delete(id)
    this.schedule_flush()
    return true
  }

  agent_of_id(id) {
    return this.agents.get(id) ?? null
  }

  agent_for(record) {
    let agent = this.agents.get(record.id)
    if (!agent) {
      agent = new ProxyAgent({ uri: record.url, connectTimeout: TEST_TIMEOUT_MS })
      this.agents.set(record.id, agent)
    }
    return agent
  }

  async test_one(record) {
    const started = Date.now()
    try {
      const res = await fetch(TEST_URL, {
        method: "HEAD",
        dispatcher: this.agent_for(record),
        signal: AbortSignal.timeout(TEST_TIMEOUT_MS),
      })
      await res.body?.cancel().catch(() => {})
      record.ok = true
      record.latency_ms = Date.now() - started
      record.error = ""
    } catch (e) {
      record.ok = false
      record.latency_ms = 0
      record.error = e?.cause?.message ?? e?.message ?? String(e)
    }
    record.tested_at = Date.now()
    this.schedule_flush()
    return record
  }

  async test_all() {
    await Promise.all(this.proxies.map((p) => this.test_one(p)))
    return this.proxies
  }

  usable() {
    return this.proxies.filter((p) => p.ok)
  }

  rebind(store) {
    this.bindings.clear()
    const usable = this.usable()
    if (!usable.length) return this.bindings
    const accounts = store.list().filter((a) => account_usable(a))
    for (const account of accounts) {
      const proxy = usable[this.cursor % usable.length]
      this.cursor++
      this.bindings.set(account.id, proxy.id)
    }
    return this.bindings
  }

  binding_of(account_id) {
    const proxy_id = this.bindings.get(account_id)
    if (!proxy_id) return null
    const record = this.get(proxy_id)
    return record?.ok ? record : null
  }

  dispatcher_for(account_id) {
    const record = this.binding_of(account_id)
    return record ? this.agent_for(record) : null
  }

  run_with(account_id, fn) {
    const dispatcher = this.dispatcher_for(account_id)
    if (!dispatcher) return fn()
    return proxy_context.run(dispatcher, fn)
  }

  binding_view() {
    const out = {}
    for (const [account_id, proxy_id] of this.bindings) {
      const record = this.get(proxy_id)
      if (record?.ok) out[account_id] = { proxy_id, url: mask_proxy_url(record.url) }
    }
    return out
  }
}

export function public_proxy(record, binding_count = 0) {
  return {
    id: record.id,
    url: mask_proxy_url(record.url),
    ok: record.ok,
    latency_ms: record.latency_ms,
    error: record.error,
    tested_at: record.tested_at,
    created_at: record.created_at,
    bindings: binding_count,
  }
}