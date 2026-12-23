import { mkdirSync, appendFileSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"

export class RequestLogs {
  constructor(log_dir, keep_days = 14) {
    this.dir = join(log_dir, "requests")
    this.keep_days = keep_days
    mkdirSync(this.dir, { recursive: true })
  }

  day(ts = Date.now()) {
    return new Date(ts).toISOString().slice(0, 10)
  }

  file(day) {
    return join(this.dir, `${day}.jsonl`)
  }

  append(entry) {
    try {
      appendFileSync(this.file(this.day(entry.ts)), JSON.stringify(entry) + "\n")
    } catch {}
  }

  files() {
    try {
      return readdirSync(this.dir)
        .filter((name) => name.endsWith(".jsonl"))
        .sort()
        .reverse()
    } catch {
      return []
    }
  }

  query({ page = 1, page_size = 20, status = "", model = "", account = "", key_id = "", search = "" } = {}) {
    const items = []
    const needle = String(search ?? "").toLowerCase()
    for (const name of this.files().slice(0, this.keep_days)) {
      let text = ""
      try {
        text = readFileSync(join(this.dir, name), "utf8")
      } catch {
        continue
      }
      const lines = text.split("\n")
      for (let i = lines.length - 1; i >= 0; i--) {
        if (!lines[i]) continue
        let entry
        try {
          entry = JSON.parse(lines[i])
        } catch {
          continue
        }
        if (status === "ok" && !entry.ok) continue
        if (status === "error" && entry.ok) continue
        if (model && entry.model !== model) continue
        if (account && entry.account_id !== account) continue
        if (key_id && entry.key_id !== key_id) continue
        if (needle && !JSON.stringify(entry).toLowerCase().includes(needle)) continue
        items.push(entry)
        if (items.length >= 5000) break
      }
      if (items.length >= 5000) break
    }
    const total = items.length
    const start = (Math.max(1, page) - 1) * page_size
    return { items: items.slice(start, start + page_size), total, page, page_size }
  }

  clear() {
    for (const name of this.files()) {
      try {
        rmSync(join(this.dir, name))
      } catch {}
    }
  }

  cleanup() {
    const cutoff = Date.now() - this.keep_days * 86400_000
    for (const name of this.files()) {
      const day = name.replace(".jsonl", "")
      const at = Date.parse(day + "T00:00:00Z")
      if (Number.isFinite(at) && at < cutoff) {
        try {
          rmSync(join(this.dir, name))
        } catch {}
      }
    }
  }
}
