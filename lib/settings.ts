import type { Database } from "bun:sqlite"
import type { Config } from "./types.ts"

export class Settings {
  db: Database
  get_stmt: ReturnType<Database["prepare"]>
  set_stmt: ReturnType<Database["prepare"]>

  constructor(db: Database) {
    this.db = db
    this.get_stmt = db.prepare("SELECT value FROM settings WHERE key = ?")
    this.set_stmt = db.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
  }

  get(key: string): string | null {
    const row = this.get_stmt.get(key) as { value: string } | null
    return row ? row.value : null
  }

  set(key: string, value: string | number) {
    this.set_stmt.run(key, String(value))
  }

  apply_to_config(config: Config) {
    const username = this.get("admin_user")
    if (username) config.admin_user = username
    const password = this.get("admin_password")
    if (password) config.admin_password = password
    const hours = Number(this.get("session_hours"))
    if (Number.isFinite(hours) && hours >= 1) config.session_hours = hours
    const acc_conc = Number(this.get("account_concurrency"))
    if (Number.isFinite(acc_conc) && acc_conc >= 1) config.account_concurrency = Math.floor(acc_conc)
    const queue_timeout = this.get("account_queue_timeout")
    if (queue_timeout !== null && Number.isFinite(Number(queue_timeout))) {
      config.account_queue_timeout = Math.max(0, Math.floor(Number(queue_timeout)))
    }
    const cache_inject = this.get("cache_inject")
    if (cache_inject === "true") config.cache_inject = true
    if (cache_inject === "false") config.cache_inject = false
    const cache_estimated = this.get("cache_estimated")
    if (cache_estimated === "true") config.cache_estimated = true
    if (cache_estimated === "false") config.cache_estimated = false
  }
}
