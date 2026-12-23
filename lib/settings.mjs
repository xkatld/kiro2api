export class Settings {
  constructor(db) {
    this.db = db
    this.get_stmt = db.prepare("SELECT value FROM settings WHERE key = ?")
    this.set_stmt = db.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
  }

  get(key) {
    const row = this.get_stmt.get(key)
    return row ? row.value : null
  }

  set(key, value) {
    this.set_stmt.run(key, String(value))
  }

  apply_to_config(config) {
    const username = this.get("admin_user")
    if (username) config.admin_user = username
    const password = this.get("admin_password")
    if (password) config.admin_password = password
    const hours = Number(this.get("session_hours"))
    if (Number.isFinite(hours) && hours >= 1) config.session_hours = hours
  }
}
