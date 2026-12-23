const INSERT_SQL = `INSERT INTO request_logs (ts, key_id, key_name, account_id, account_name, model, requested_model, status, ok, input_tokens, output_tokens, duration_ms, error, payload_json)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

export class RequestLogs {
  constructor(db, keep_days = 14) {
    this.db = db
    this.keep_days = keep_days
    this.insert_stmt = db.prepare(INSERT_SQL)
    this.clear_stmt = db.prepare("DELETE FROM request_logs")
    this.cleanup_stmt = db.prepare("DELETE FROM request_logs WHERE ts < ?")
  }

  append(entry) {
    try {
      this.insert_stmt.run(
        Number(entry.ts) || Date.now(),
        String(entry.key_id ?? ""),
        String(entry.key_name ?? ""),
        String(entry.account_id ?? ""),
        String(entry.account_name ?? ""),
        String(entry.model ?? ""),
        String(entry.requested_model ?? ""),
        Number(entry.status) || 0,
        entry.ok ? 1 : 0,
        Number(entry.input_tokens) || 0,
        Number(entry.output_tokens) || 0,
        Number(entry.duration_ms) || 0,
        String(entry.error ?? ""),
        JSON.stringify(entry)
      )
    } catch {}
  }

  query({ page = 1, page_size = 20, status = "", model = "", account = "", key_id = "", search = "" } = {}) {
    const where = []
    const params = []
    if (status === "ok") where.push("ok = 1")
    if (status === "error") where.push("ok = 0")
    if (model) {
      where.push("model = ?")
      params.push(model)
    }
    if (account) {
      where.push("account_id = ?")
      params.push(account)
    }
    if (key_id) {
      where.push("key_id = ?")
      params.push(key_id)
    }
    const needle = String(search ?? "").trim().toLowerCase()
    if (needle) {
      where.push("LOWER(payload_json) LIKE ? ESCAPE '\\'")
      params.push("%" + needle.replace(/[\\%_]/g, (c) => "\\" + c) + "%")
    }
    const clause = where.length ? "WHERE " + where.join(" AND ") : ""
    const total = this.db.prepare(`SELECT COUNT(*) AS n FROM request_logs ${clause}`).get(...params).n
    const start = (Math.max(1, page) - 1) * page_size
    const rows = this.db
      .prepare(`SELECT payload_json FROM request_logs ${clause} ORDER BY ts DESC, id DESC LIMIT ? OFFSET ?`)
      .all(...params, page_size, start)
    const items = []
    for (const row of rows) {
      try {
        items.push(JSON.parse(row.payload_json))
      } catch {}
    }
    return { items, total, page, page_size }
  }

  clear() {
    this.clear_stmt.run()
  }

  cleanup() {
    const cutoff = Date.now() - this.keep_days * 86400_000
    this.cleanup_stmt.run(cutoff)
  }
}