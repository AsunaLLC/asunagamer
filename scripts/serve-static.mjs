#!/usr/bin/env node
/**
 * Zero-dependency static server that mimics GitHub Pages, for local
 * "production" previews and e2e tests:
 *   - /path/      → /path/index.html
 *   - /path       → 301 to /path/ when it is a directory
 *   - otherwise the exact file, else 404.html with status 404
 *   - optional --base /repo to serve under a base path like a project site
 *
 * Usage: node scripts/serve-static.mjs <dir> [--port 3000] [--base /asunagamer]
 */
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const root = resolve(args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--")) ?? ".");
const port = Number(opt("--port", "3000"));
const base = (opt("--base", "") ?? "").replace(/\/$/, "");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const statOrNull = (p) => {
  try {
    return statSync(p);
  } catch {
    return null;
  }
};

function send(res, status, file) {
  // GitHub Pages sends this too; sandboxed (opaque-origin) game frames need it.
  res.writeHead(status, {
    "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-cache",
  });
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  let path = decodeURIComponent(url.pathname);

  if (base) {
    if (path === base) return res.writeHead(301, { Location: `${base}/${url.search}` }).end();
    if (!path.startsWith(`${base}/`)) return res.writeHead(404).end("Not found");
    path = path.slice(base.length);
  }

  const file = normalize(join(root, path));
  if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();

  const stat = statOrNull(file);
  if (stat?.isDirectory()) {
    if (!url.pathname.endsWith("/")) {
      return res.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end();
    }
    const index = join(file, "index.html");
    if (statOrNull(index)?.isFile()) return send(res, 200, index);
  } else if (stat?.isFile()) {
    return send(res, 200, file);
  }

  const notFound = join(root, "404.html");
  if (statOrNull(notFound)?.isFile()) return send(res, 404, notFound);
  res.writeHead(404).end("Not found");
}).listen(port, () => {
  console.log(`Serving ${root} at http://localhost:${port}${base}/`);
});
