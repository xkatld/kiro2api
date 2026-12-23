import { createServer } from "node:http"
import { createReadStream, existsSync, statSync } from "node:fs"
import { resolve, extname, sep } from "node:path"
import { load_config } from "./lib/config.mjs"
import { create_logger } from "./lib/log.mjs"
import { Store } from "./lib/store.mjs"
import { Stats } from "./lib/stats.mjs"
import { create_plugin } from "./lib/plugin.mjs"
import * as api from "./lib/api.mjs"
import { check_api_key, error_body, handle_messages, handle_models, read_body, send_json } from "./lib/proxy.mjs"

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
}

async function json_body(req) {
  const raw = await read_body(req, 4 * 1024 * 1024)
  if (!raw.length) return {}
  try {
    return JSON.parse(raw.toString("utf8"))
  } catch {
    return {}
  }
}

function serve_static(ctx, req, res, pathname) {
  const root = ctx.config.web_dir
  const rel = pathname === "/" ? "/index.html" : pathname
  const target = resolve(root, "." + rel)
  if (!target.startsWith(root + sep) && target !== root) {
    res.writeHead(403)
    return res.end()
  }
  let file = target
  if (!existsSync(file) || statSync(file).isDirectory()) file = resolve(root, "index.html")
  if (!existsSync(file)) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" })
    return res.end("web ui is not built: run pnpm --dir web build")
  }
  const stat = statSync(file)
  res.writeHead(200, {
    "content-type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream",
    "content-length": stat.size,
    "cache-control": file.includes(`${sep}assets${sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
  })
  createReadStream(file).pipe(res)
}

async function handle_api(ctx, req, res, url) {
  const path = url.pathname
  const method = req.method
  if (path === "/api/overview" && method === "GET") return api.api_overview(ctx, res)
  if (path === "/api/accounts" && method === "GET") return api.api_accounts(ctx, url.searchParams, res)
  if (path === "/api/accounts/import" && method === "POST") {
    const body = await json_body(req)
    return api.api_import(ctx, body, res)
  }
  if (path === "/api/accounts/refresh" && method === "POST") return api.api_usage_refresh_all(ctx, res)
  if (path === "/api/models" && method === "GET") return api.api_models(ctx, res)
  if (path === "/api/stats" && method === "GET") return api.api_stats(ctx, url.searchParams, res)
  const match = /^\/api\/accounts\/([^/]+)(\/refresh)?$/.exec(path)
  if (match) {
    const id = decodeURIComponent(match[1])
    if (match[2] && method === "POST") return api.api_usage_refresh(ctx, id, res)
    if (method === "PATCH") {
      const body = await json_body(req)
      return api.api_account_patch(ctx, id, body, res)
    }
    if (method === "DELETE") return api.api_account_delete(ctx, id, res)
  }
  send_json(res, 404, { error: "not found" })
}

const config = load_config()
const log = create_logger(config.log_dir)
const store = new Store(config.data_dir)
const stats = new Stats(config.data_dir)
const plugin = await create_plugin({ store, log })
const ctx = { config, log, store, stats, plugin }

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost")
    const path = url.pathname
    if (path === "/v1/messages" && req.method === "POST") {
      if (!check_api_key(config, req)) return send_json(res, 401, error_body(401, null, "invalid api key"))
      return await handle_messages(ctx, req, res)
    }
    if (path === "/v1/models" && req.method === "GET") {
      if (!check_api_key(config, req)) return send_json(res, 401, error_body(401, null, "invalid api key"))
      return await handle_models(ctx, req, res)
    }
    if (path.startsWith("/api/")) return await handle_api(ctx, req, res, url)
    return serve_static(ctx, req, res, path)
  } catch (e) {
    log.error(e?.stack ?? String(e))
    if (!res.headersSent) send_json(res, 500, { error: e?.message ?? String(e) })
    else res.end()
  }
})

server.listen(config.port, config.host, () => {
  log.info(`kiro2api listening on ${config.host}:${config.port}`)
  process.stdout.write(`kiro2api listening on http://${config.host}:${config.port}\n`)
})

process.on("SIGINT", () => {
  server.close(() => process.exit(0))
})
process.on("SIGTERM", () => {
  server.close(() => process.exit(0))
})
