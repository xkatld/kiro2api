type Entry = {
  account_id: string
  history_text: string
  at: number
}

const TTL_MS = 30 * 60_000
const MAX_ENTRIES = 2000
const MAX_TEXT_LEN = 240_000

export class CacheUsageEstimator {
  sessions: Map<string, Entry>

  constructor() {
    this.sessions = new Map()
  }

  prune(now = Date.now()) {
    for (const [k, v] of this.sessions) {
      if (now - v.at > TTL_MS) this.sessions.delete(k)
    }
    while (this.sessions.size > MAX_ENTRIES) {
      const oldest = this.sessions.keys().next().value
      if (oldest === undefined) break
      this.sessions.delete(oldest)
    }
  }

  text_of(value: any): string {
    if (typeof value === "string") return value
    if (Array.isArray(value)) {
      return value.map((p) => (typeof p === "string" ? p : p?.type === "text" ? String(p.text ?? "") : "")).filter(Boolean).join("\n")
    }
    return ""
  }

  estimate(key: string, account_id: string, body: any, total_input: number) {
    const total = Math.max(0, Math.floor(Number(total_input) || 0))
    if (!total) return null
    const sys = this.text_of(body?.system)
    const msgs = Array.isArray(body?.messages) ? body.messages : []
    const msg_texts = msgs.map((m: any) => this.text_of(m?.content))
    const full_text = [sys, ...msg_texts].filter(Boolean).join("\n\n").slice(0, MAX_TEXT_LEN)
    const full_len = full_text.length || 1

    let last_user = -1
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i]?.role === "user") { last_user = i; break }
    }
    const prefix_text = last_user >= 0
      ? [sys, ...msg_texts.slice(0, last_user)].filter(Boolean).join("\n\n")
      : full_text
    const cacheable_tokens = Math.min(total, Math.round((total * prefix_text.length) / full_len))

    const now = Date.now()
    const prev = this.sessions.get(key)
    const usable_prev = prev && prev.account_id === account_id && now - prev.at < TTL_MS ? prev : null
    const common_len = usable_prev ? common_prefix(usable_prev.history_text, prefix_text) : 0
    const read_tokens = usable_prev && common_len > 0
      ? Math.min(cacheable_tokens, Math.round((total * common_len) / full_len))
      : 0
    const write_tokens = Math.max(0, cacheable_tokens - read_tokens)
    const uncached = Math.max(0, total - read_tokens - write_tokens)

    this.prune(now)
    this.sessions.set(key, { account_id, history_text: full_text, at: now })
    return {
      input_tokens: uncached,
      cache_read_input_tokens: read_tokens,
      cache_creation_input_tokens: write_tokens,
      total_input_tokens: total,
    }
  }
}

function common_prefix(a: string, b: string): number {
  const max = Math.min(a.length, b.length)
  let i = 0
  while (i < max && a[i] === b[i]) i++
  return i
}
