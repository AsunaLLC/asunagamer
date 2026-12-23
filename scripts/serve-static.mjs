#!/usr/bin/env node
/**
 * Zero-dependency static server that mimics the static host, for local
 * "production" previews and e2e tests:
 *   - /path/      → /path/index.html
 *   - /path       → 301 to /path/ when it is a directory
 *   - otherwise the exact file, else 404.html with status 404
 *   - optional --base /repo to serve under a base path like a project site
 *   - gzip for text files, like Pages
 *   - Cache-Control: no-cache, or --cache "max-age=600" to match Pages exactly
 *
 * Usage: node scripts/serve-static.mjs <dir> [--port 3000] [--base /asunagamer] [--cache max-age=600]

 */
import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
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

const COMPRESSIBLE = new Set([".html", ".js", ".css", ".json", ".txt", ".svg"]);

function readHeaders(dir) {
  try {
    const rules = [];
    let rule;
    for (const line of readFileSync(join(dir, "_headers"), "utf8").split(/\r?\n/)) {
      if (!line.trim() || line.trimStart().startsWith("#")) continue;
      if (!/^\s/.test(line)) {
        rule = { pattern: line.trim(), headers: {} };
        rules.push(rule);
      } else if (rule) {
        const match = line.trim().match(/^([^:]+):\s*(.*)$/);
        if (match) rule.headers[match[1]] = match[2];
      }
    }
    return rules;
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

function pageHeaders(rules, path) {
  const headers = {};
  for (const rule of rules) {
    const pattern = rule.pattern;
    if (pattern === "/*" || pattern === path || (pattern.endsWith("*") && path.startsWith(pattern.slice(0, -1)))) {
      Object.assign(headers, rule.headers);
    }
  }
  return headers;
}

function send(req, res, status, file, cacheControl, headers) {
  const gzip = COMPRESSIBLE.has(extname(file)) && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
  // Cloudflare Pages sends this too; sandboxed (opaque-origin) game frames need it.
  res.writeHead(status, {
    "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": cacheControl,
    Vary: "Accept-Encoding",
    ...headers,
    ...(gzip ? { "Content-Encoding": "gzip" } : {}),
  });
  const stream = createReadStream(file);
  if (gzip) stream.pipe(createGzip()).pipe(res);
  else stream.pipe(res);
}

/** A request handler serving `dir` the way the static host would (see the top of this file). */
export function createStaticHandler({ dir, base = "", cacheControl = "no-cache" }) {
  const root = resolve(dir);
  const prefix = base.replace(/\/$/, "");
  const rules = readHeaders(root);
  return (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    let path = decodeURIComponent(url.pathname);

    if (prefix) {
      if (path === prefix) return res.writeHead(301, { Location: `${prefix}/${url.search}` }).end();
      if (!path.startsWith(`${prefix}/`)) return res.writeHead(404).end("Not found");
      path = path.slice(prefix.length);
    }

    const file = normalize(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();
    const headers = pageHeaders(rules, path);

    const stat = statOrNull(file);
    if (stat?.isDirectory()) {
      if (!url.pathname.endsWith("/")) {
        return res.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end();
      }
      const index = join(file, "index.html");
      if (statOrNull(index)?.isFile()) return send(req, res, 200, index, cacheControl, headers);
    } else if (stat?.isFile()) {
      return send(req, res, 200, file, cacheControl, headers);
    }

    const notFound = join(root, "404.html");
    if (statOrNull(notFound)?.isFile()) return send(req, res, 404, notFound, cacheControl, headers);
    res.writeHead(404).end("Not found");
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = args.indexOf(name);
    return i === -1 ? fallback : args[i + 1];
  };
  const dir = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--")) ?? ".";
  const port = Number(opt("--port", "3000"));
  const base = (opt("--base", "") ?? "").replace(/\/$/, "");
  const cacheControl = opt("--cache", "no-cache");
  createServer(createStaticHandler({ dir, base, cacheControl })).listen(port, () => {
    console.log(`Serving ${resolve(dir)} at http://localhost:${port}${base}/`);
  });
}
