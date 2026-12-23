export class RateLimiter {
  constructor(config, stats) {
    this.config = config
    this.stats = stats
    this.windows = new Map()
    this.active = new Map()
  }

  limits(key) {
    return {
      rpm: Number(key?.rpm) || this.config.key_default_rpm,
      daily: Number(key?.daily_limit) || this.config.key_default_daily,
      concurrency: Number(key?.concurrency) || this.config.key_default_concurrency,
    }
  }

  check(key) {
    const { rpm, daily, concurrency } = this.limits(key)
    const now = Date.now()
    if (rpm > 0) {
      const list = (this.windows.get(key.id) ?? []).filter((t) => now - t < 60000)
      this.windows.set(key.id, list)
      if (list.length >= rpm) {
        return { ok: false, status: 429, message: `rate limit exceeded: ${rpm} requests per minute` }
      }
    }
    if (daily > 0) {
      const used = this.stats.key_day_count(key.id)
      if (used >= daily) {
        return { ok: false, status: 429, message: `daily limit reached: ${daily} requests` }
      }
    }
    if (concurrency > 0) {
      const active = this.active.get(key.id) ?? 0
      if (active >= concurrency) {
        return { ok: false, status: 429, message: `concurrency limit reached: ${concurrency}` }
      }
    }
    return { ok: true }
  }

  begin(key) {
    const list = this.windows.get(key.id) ?? []
    list.push(Date.now())
    this.windows.set(key.id, list)
    this.active.set(key.id, (this.active.get(key.id) ?? 0) + 1)
  }

  end(key) {
    const next = (this.active.get(key.id) ?? 1) - 1
    if (next <= 0) this.active.delete(key.id)
    else this.active.set(key.id, next)
  }
}
