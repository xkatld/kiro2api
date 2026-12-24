import { createHash } from "node:crypto"
import type { Account, Config } from "./types.ts"
import type { Store } from "./store.ts"
import type { AccountLimiter } from "./concurrency.ts"

export function account_full(account: Account | null): boolean {
  const usage = account?.usage
  if (!usage || !Array.isArray(usage.windows)) return false
  return usage.windows.some((w) => !w.aside && typeof w.used === "number" && w.used >= 100)
}

export function account_usable(account: Account | null, now = Date.now()): boolean {
  if (!account || !account.enabled) return false
  if (account.state !== "ok") return false
  if (account.cooldown_until && account.cooldown_until > now) return false
  return true
}

export function candidates(
  store: Store,
  now = Date.now(),
  affinity = "",
  limiter?: AccountLimiter,
  config?: Config
): Account[] {
  const usable = store.list().filter((a) => account_usable(a, now))
  let preferred_id = ""
  if (affinity && usable.length >= 2) {
    const sorted = [...usable].sort((a, b) => String(a.id).localeCompare(String(b.id)))
    const digest = createHash("sha1").update(String(affinity)).digest()
    preferred_id = sorted[digest.readUInt32BE(0) % sorted.length].id
  }
  const list = limiter && config ? usable.filter((a) => limiter.has_slot(a, config)) : usable
  return list.sort((a, b) => {
    const fa = account_full(a) ? 1 : 0
    const fb = account_full(b) ? 1 : 0
    if (fa !== fb) return fa - fb
    if (affinity) {
      const ma = a.id === preferred_id ? 0 : 1
      const mb = b.id === preferred_id ? 0 : 1
      if (ma !== mb) return ma - mb
    }
    if (limiter) {
      const aa = limiter.active_of(a.id)
      const ab = limiter.active_of(b.id)
      if (aa !== ab) return aa - ab
    }
    const la = a.stats?.last_used ?? 0
    const lb = b.stats?.last_used ?? 0
    if (la !== lb) return la - lb
    return (a.stats?.requests ?? 0) - (b.stats?.requests ?? 0)
  })
}

export function cooldown_until(config: Config, wait_ms: number): number {
  const ms = wait_ms && wait_ms > 0 ? Math.min(wait_ms, 3600_000) : config.cooldown_seconds * 1000
  return Date.now() + ms
}

export function is_suspended_message(message: unknown): boolean {
  const text = String(message ?? "").toLowerCase()
  return text.includes("temporarily_suspended") || text.includes("is temporarily suspended") || text.includes("unusual user activity")
}

export function is_expired_message(message: unknown): boolean {
  const text = String(message ?? "")
  return text.includes("sign-in is gone") || text.includes("turned down the API key") || text.includes("isn't signed in")
}