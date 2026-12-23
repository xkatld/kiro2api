export function account_full(account) {
  const usage = account?.usage
  if (!usage || !Array.isArray(usage.windows)) return false
  return usage.windows.some((w) => !w.aside && typeof w.used === "number" && w.used >= 100)
}

export function account_usable(account, now = Date.now()) {
  if (!account || !account.enabled) return false
  if (account.state === "expired") return false
  if (account.cooldown_until && account.cooldown_until > now) return false
  return true
}

export function candidates(store, now = Date.now()) {
  return store
    .list()
    .filter((a) => account_usable(a, now))
    .sort((a, b) => {
      const fa = account_full(a) ? 1 : 0
      const fb = account_full(b) ? 1 : 0
      if (fa !== fb) return fa - fb
      const la = a.stats?.last_used ?? 0
      const lb = b.stats?.last_used ?? 0
      if (la !== lb) return la - lb
      return (a.stats?.requests ?? 0) - (b.stats?.requests ?? 0)
    })
}

export function cooldown_until(config, wait_ms) {
  const ms = wait_ms && wait_ms > 0 ? Math.min(wait_ms, 3600_000) : config.cooldown_seconds * 1000
  return Date.now() + ms
}

export function is_expired_message(message) {
  const text = String(message ?? "")
  return text.includes("sign-in is gone") || text.includes("turned down the API key") || text.includes("isn't signed in")
}
