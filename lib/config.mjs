import { readFileSync, existsSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")

function scalar(v) {
  const s = String(v).trim()
  if (s === "true") return true
  if (s === "false") return false
  if (s === "null" || s === "~") return null
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s)
  if (s.length > 1 && s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1)
  if (s.length > 1 && s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1)
  if (s.startsWith("[") && s.endsWith("]")) {
    const inner = s.slice(1, -1).trim()
    if (!inner) return []
    return inner.split(",").map((x) => scalar(x))
  }
  return s
}

export function parse_yaml(text) {
  const out = {}
  let key = null
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "")
    if (!line.trim()) continue
    const item = /^\s*-\s+(.*)$/.exec(line)
    if (item && key) {
      if (!Array.isArray(out[key])) out[key] = []
      out[key].push(scalar(item[1]))
      continue
    }
    const kv = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(line)
    if (!kv) continue
    key = kv[1]
    out[key] = kv[2] === "" ? null : scalar(kv[2])
  }
  return out
}

const defaults = {
  listen: "0.0.0.0:8317",
  data_dir: "./data",
  log_dir: "./logs",
  web_dir: "./web/dist",
  api_keys: [],
  max_retries: 3,
  cooldown_seconds: 60,
  request_timeout_seconds: 600,
}

export function load_config(path = resolve(ROOT, "config.yaml")) {
  const raw = existsSync(path) ? parse_yaml(readFileSync(path, "utf8")) : {}
  const cfg = { ...defaults, ...raw }
  cfg.data_dir = resolve(ROOT, cfg.data_dir)
  cfg.log_dir = resolve(ROOT, cfg.log_dir)
  cfg.web_dir = resolve(ROOT, cfg.web_dir)
  cfg.api_keys = Array.isArray(cfg.api_keys) ? cfg.api_keys.map(String).filter(Boolean) : []
  cfg.max_retries = Math.max(1, Number(cfg.max_retries) || 1)
  cfg.cooldown_seconds = Math.max(0, Number(cfg.cooldown_seconds) || 0)
  cfg.request_timeout_seconds = Math.max(1, Number(cfg.request_timeout_seconds) || 600)
  const idx = String(cfg.listen).lastIndexOf(":")
  cfg.host = idx > 0 ? String(cfg.listen).slice(0, idx) : "0.0.0.0"
  cfg.port = Number(idx > 0 ? String(cfg.listen).slice(idx + 1) : cfg.listen) || 8317
  return cfg
}
