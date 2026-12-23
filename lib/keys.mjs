import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs"
import { join } from "node:path"
import { randomBytes } from "node:crypto"

function new_secret() {
  return "sk-kiro-" + randomBytes(24).toString("hex")
}

function new_id() {
  return "k" + randomBytes(4).toString("hex")
}

export class Keys {
  constructor(data_dir) {
    this.file = join(data_dir, "keys.json")
    mkdirSync(data_dir, { recursive: true })
    this.keys = []
    this.load()
  }

  load() {
    if (!existsSync(this.file)) return
    try {
      const raw = JSON.parse(readFileSync(this.file, "utf8"))
      this.keys = Array.isArray(raw) ? raw : Array.isArray(raw.keys) ? raw.keys : []
    } catch {
      this.keys = []
    }
  }

  flush() {
    const tmp = this.file + ".tmp"
    writeFileSync(tmp, JSON.stringify({ keys: this.keys }, null, 2), { mode: 0o600 })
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
    return this.keys
  }

  get(id) {
    return this.keys.find((k) => k.id === id) ?? null
  }

  find(secret) {
    if (!secret) return null
    const found = this.keys.find((k) => k.key === secret)
    if (!found || !found.enabled) return null
    return found
  }

  create({ name, rpm, daily_limit, concurrency, models }) {
    const now = Date.now()
    const record = {
      id: new_id(),
      name: String(name ?? "").trim() || "default",
      key: new_secret(),
      enabled: true,
      created_at: now,
      last_used_at: 0,
      rpm: Math.max(0, Number(rpm) || 0),
      daily_limit: Math.max(0, Number(daily_limit) || 0),
      concurrency: Math.max(0, Number(concurrency) || 0),
      models: Array.isArray(models) ? models.map(String).filter(Boolean) : [],
      requests: 0,
      errors: 0,
    }
    this.keys.push(record)
    this.flush()
    return record
  }

  patch(id, fields) {
    const record = this.get(id)
    if (!record) return null
    if (typeof fields.name === "string" && fields.name.trim()) record.name = fields.name.trim()
    if (typeof fields.enabled === "boolean") record.enabled = fields.enabled
    if (fields.rpm !== undefined) record.rpm = Math.max(0, Number(fields.rpm) || 0)
    if (fields.daily_limit !== undefined) record.daily_limit = Math.max(0, Number(fields.daily_limit) || 0)
    if (fields.concurrency !== undefined) record.concurrency = Math.max(0, Number(fields.concurrency) || 0)
    if (Array.isArray(fields.models)) record.models = fields.models.map(String).filter(Boolean)
    this.flush()
    return record
  }

  rotate(id) {
    const record = this.get(id)
    if (!record) return null
    record.key = new_secret()
    this.flush()
    return record
  }

  remove(id) {
    const idx = this.keys.findIndex((k) => k.id === id)
    if (idx < 0) return false
    this.keys.splice(idx, 1)
    this.flush()
    return true
  }

  touch(id, { ok, ts = Date.now() }) {
    const record = this.get(id)
    if (!record) return null
    record.requests = (record.requests ?? 0) + 1
    if (!ok) record.errors = (record.errors ?? 0) + 1
    record.last_used_at = ts
    this.schedule_flush()
    return record
  }
}
