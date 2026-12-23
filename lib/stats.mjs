import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs"
import { join } from "node:path"

function empty_bucket() {
  return { total: 0, ok: 0, errors: 0, input_tokens: 0, output_tokens: 0 }
}

export class Stats {
  constructor(data_dir) {
    this.file = join(data_dir, "stats.json")
    mkdirSync(data_dir, { recursive: true })
    this.data = { started_at: Date.now(), ...empty_bucket(), days: {}, models: {}, accounts: {} }
    this.load()
  }

  load() {
    if (!existsSync(this.file)) return
    try {
      const raw = JSON.parse(readFileSync(this.file, "utf8"))
      this.data = { ...this.data, ...raw }
    } catch {}
  }

  flush() {
    const tmp = this.file + ".tmp"
    writeFileSync(tmp, JSON.stringify(this.data, null, 2))
    renameSync(tmp, this.file)
  }

  day_key(ts = Date.now()) {
    return new Date(ts).toISOString().slice(0, 10)
  }

  bump(bucket, ok, input_tokens, output_tokens) {
    bucket.total += 1
    if (ok) bucket.ok += 1
    else bucket.errors += 1
    bucket.input_tokens += input_tokens
    bucket.output_tokens += output_tokens
  }

  record({ ok, model, account_id, input_tokens = 0, output_tokens = 0 }) {
    const day = this.day_key()
    this.bump(this.data, ok, input_tokens, output_tokens)
    const daily = (this.data.days[day] ??= empty_bucket())
    this.bump(daily, ok, input_tokens, output_tokens)
    if (model) {
      const mb = (this.data.models[model] ??= empty_bucket())
      this.bump(mb, ok, input_tokens, output_tokens)
    }
    if (account_id) {
      const ab = (this.data.accounts[account_id] ??= empty_bucket())
      this.bump(ab, ok, input_tokens, output_tokens)
    }
    this.flush()
  }

  overview(days = 14) {
    const list = []
    const now = new Date()
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400_000)
      const key = this.day_key(d.getTime())
      list.push({ date: key, ...(this.data.days[key] ?? empty_bucket()) })
    }
    return {
      started_at: this.data.started_at,
      total: this.data.total,
      ok: this.data.ok,
      errors: this.data.errors,
      input_tokens: this.data.input_tokens,
      output_tokens: this.data.output_tokens,
      days: list,
      models: Object.entries(this.data.models)
        .map(([id, b]) => ({ id, ...b }))
        .sort((a, b) => b.total - a.total),
      accounts: this.data.accounts,
    }
  }
}
