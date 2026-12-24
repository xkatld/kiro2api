import type { Account, Config } from "./types.ts"

export class AccountLimiter {
  active: Map<string, number>

  constructor() {
    this.active = new Map()
  }

  active_of(id: string): number {
    return this.active.get(id) ?? 0
  }

  limit_of(account: Account, config: Config): number {
    const own = Number(account.concurrency_limit) || 0
    if (own > 0) return own
    return Math.max(1, Number(config.account_concurrency) || 2)
  }

  has_slot(account: Account, config: Config): boolean {
    return this.active_of(account.id) < this.limit_of(account, config)
  }

  try_acquire(account: Account, config: Config): boolean {
    if (!this.has_slot(account, config)) return false
    this.active.set(account.id, this.active_of(account.id) + 1)
    return true
  }

  release(id: string) {
    const next = this.active_of(id) - 1
    if (next <= 0) this.active.delete(id)
    else this.active.set(id, next)
  }

  sleep(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      if (signal.aborted) return resolve()
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", on_abort)
        resolve()
      }, ms)
      const on_abort = () => {
        clearTimeout(timer)
        resolve()
      }
      signal.addEventListener("abort", on_abort, { once: true })
    })
  }
}
