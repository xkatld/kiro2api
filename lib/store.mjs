import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs"
import { join } from "node:path"
import { createHash } from "node:crypto"

const AUTH_KEYS = ["access", "refresh", "expires", "profileArn", "region", "profiles", "uid", "accountId", "clientId", "clientSecret", "plan", "loginProvider", "method"]

export class Store {
  constructor(data_dir) {
    this.dir = data_dir
    this.file = join(data_dir, "accounts.json")
    mkdirSync(data_dir, { recursive: true })
    this.accounts = []
    this.load()
  }

  load() {
    if (!existsSync(this.file)) {
      this.accounts = []
      return
    }
    try {
      const raw = JSON.parse(readFileSync(this.file, "utf8"))
      this.accounts = Array.isArray(raw) ? raw : Array.isArray(raw.accounts) ? raw.accounts : []
    } catch {
      this.accounts = []
    }
  }

  flush() {
    const tmp = this.file + ".tmp"
    writeFileSync(tmp, JSON.stringify({ accounts: this.accounts }, null, 2), { mode: 0o600 })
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
    return this.accounts
  }

  get(id) {
    return this.accounts.find((a) => a.id === id) ?? null
  }

  auth_of(id) {
    const account = this.get(id)
    return account ? { ...account.auth } : null
  }

  upsert(result) {
    const auth = { ...result }
    delete auth.provider
    auth.type = auth.key ? "api" : "oauth"
    const account_id = auth.accountId || (auth.key ? "Kiro API key " + String(auth.key).slice(-6) : "Kiro account")
    const id = createHash("sha256").update(`${account_id}|${auth.uid ?? ""}|${auth.key ?? ""}`).digest("hex").slice(0, 12)
    const now = Date.now()
    const existing = this.accounts.find((a) => a.id === id)
    if (existing) {
      existing.auth = { ...existing.auth, ...auth }
      existing.account_id = account_id
      existing.uid = auth.uid ?? ""
      existing.state = "ok"
      existing.error = ""
      existing.cooldown_until = 0
      existing.updated_at = now
      this.flush()
      return existing
    }
    const account = {
      id,
      account_id,
      uid: auth.uid ?? "",
      enabled: true,
      auth,
      state: "ok",
      cooldown_until: 0,
      error: "",
      usage: null,
      usage_at: 0,
      created_at: now,
      updated_at: now,
      stats: { requests: 0, errors: 0, last_used: 0, last_error: "" },
    }
    this.accounts.push(account)
    this.flush()
    return account
  }

  save_auth(body) {
    if (!body || typeof body !== "object") return null
    const account = this.accounts.find((a) => a.auth.accountId && a.auth.accountId === body.accountId)
      ?? this.accounts.find((a) => a.account_id === body.accountId)
      ?? this.accounts.find((a) => a.auth.refresh && a.auth.refresh === body.refresh)
    if (!account) return null
    const next = { ...account.auth }
    for (const key of AUTH_KEYS) if (body[key] !== undefined) next[key] = body[key]
    next.type = body.key ? "api" : "oauth"
    account.auth = next
    account.updated_at = Date.now()
    this.flush()
    return account
  }

  patch(id, fields) {
    const account = this.get(id)
    if (!account) return null
    Object.assign(account, fields)
    account.updated_at = Date.now()
    this.flush()
    return account
  }

  remove(id) {
    const idx = this.accounts.findIndex((a) => a.id === id)
    if (idx < 0) return false
    this.accounts.splice(idx, 1)
    this.flush()
    return true
  }

  touch(id, patch) {
    const account = this.get(id)
    if (!account) return null
    account.stats = { ...account.stats, ...patch }
    account.updated_at = Date.now()
    this.schedule_flush()
    return account
  }

  apply(id, fields, stats) {
    const account = this.get(id)
    if (!account) return null
    if (fields) Object.assign(account, fields)
    if (stats) account.stats = { ...account.stats, ...stats }
    account.updated_at = Date.now()
    this.schedule_flush()
    return account
  }
}
