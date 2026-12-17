/**
 * `pnpm speedrun`: play every game back to back on fresh playtest levels.
 *
 * Builds the site (or reuses the last build when HEAD hasn't moved and the
 * tree is clean), serves apps/web/out like GitHub Pages on 0.0.0.0, and
 * prints the localhost and LAN addresses of /speedrun/, so a phone on the same
 * network can play too. On top of the static site it answers:
 *
 *   GET  /__speedrun/status     { ok, file, markdown }
 *   POST /__speedrun/feedback   { kind: "response" | "report", run, gameId? }
 *
 * Every response (and the final report) goes to .speedrun/feedback.json,
 * with the run as Markdown in .speedrun/feedback.md. Both are gitignored.
 *
 * Usage: pnpm speedrun [--port 3200] [--build | --reuse]
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import {
  parsePlaytestCatalog,
  parseSpeedrunRun,
  playtestCatalogPath,
  type SpeedrunEntry,
  type SpeedrunRun,
  speedrunReport,
} from "../packages/core/src/index";
import { root } from "./content-lib";
import { createStaticHandler } from "./serve-static.mjs";

const DEFAULT_PORT = 3200;
const MAX_BODY = 2 * 1024 * 1024;

const outDir = join(root, "apps/web/out");
const dataDir = join(root, ".speedrun");
const feedbackFile = join(dataDir, "feedback.json");
const markdownFile = join(dataDir, "feedback.md");
const stampFile = join(dataDir, "build.json");

interface Response {
  at: string;
  runId: string;
  gameId: string;
  entry: SpeedrunEntry;
}

interface FeedbackFile {
  updatedAt: string;
  /** The latest run, as the page last sent it. */
  run: SpeedrunRun | null;
  /** The last report: sent when the tester reaches (or opens) the summary. */
  report: { at: string; runId: string; markdown: string } | null;
  /** Every feedback response, oldest first, across runs. */
  responses: Response[];
}

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
function portArg(): number {
  const i = args.indexOf("--port");
  if (i === -1) return DEFAULT_PORT;
  const n = Number(args[i + 1]);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error("--port expects a port number");
  return n;
}

function git(...gitArgs: string[]): string | null {
  const r = spawnSync("git", gitArgs, { cwd: root, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function writeAtomic(file: string, text: string) {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(`${file}.tmp`, text);
  renameSync(`${file}.tmp`, file);
}

/** Reuse the last build only when it is of this exact commit and nothing is uncommitted. */
function ensureBuild() {
  const head = git("rev-parse", "HEAD");
  const dirty = (git("status", "--porcelain") ?? "x") !== "";
  const built = existsSync(join(outDir, "speedrun/index.html")) && existsSync(join(outDir, "cdn", playtestCatalogPath()));
  const stamp = readJson(stampFile) as { head?: unknown } | null;
  const fresh = built && !dirty && head !== null && stamp?.head === head;
  if (flag("--reuse") ? built : fresh && !flag("--build")) {
    console.log(`Reusing the build in apps/web/out${flag("--reuse") ? "" : ` (${head?.slice(0, 7)})`}. Pass --build to rebuild.`);
    return;
  }
  console.log(built ? "Rebuilding: the code or content changed since the last speedrun build." : "Building the site…");
  const r = spawnSync("pnpm", ["build"], { cwd: root, stdio: "inherit" });
  if (r.status !== 0) {
    console.error("pnpm build failed: fix it and run pnpm speedrun again.");
    process.exit(r.status ?? 1);
  }
  writeAtomic(stampFile, JSON.stringify({ head, dirty, builtAt: new Date().toISOString() }, null, 2) + "\n");
}

function loadFeedback(): FeedbackFile {
  const json = readJson(feedbackFile) as Partial<FeedbackFile> | null;
  return {
    updatedAt: typeof json?.updatedAt === "string" ? json.updatedAt : new Date().toISOString(),
    run: parseSpeedrunRun(json?.run),
    report: json?.report && typeof json.report.markdown === "string" ? json.report : null,
    responses: Array.isArray(json?.responses) ? json.responses : [],
  };
}

const feedback = loadFeedback();

function save(kind: "response" | "report", run: SpeedrunRun, gameId: string | undefined) {
  const at = new Date().toISOString();
  feedback.updatedAt = at;
  feedback.run = run;
  const entry = gameId ? run.entries[gameId] : undefined;
  if (kind === "response" && gameId && entry) feedback.responses.push({ at, runId: run.id, gameId, entry });
  const markdown = speedrunReport(run);
  if (kind === "report") feedback.report = { at, runId: run.id, markdown };
  writeAtomic(feedbackFile, JSON.stringify(feedback, null, 2) + "\n");
  writeAtomic(markdownFile, markdown);
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("too large"));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function onFeedback(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "POST only" });
  // A JSON content type keeps plain cross-site form posts out.
  if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) {
    return sendJson(res, 415, { ok: false, error: "expected application/json" });
  }
  let json: { kind?: unknown; run?: unknown; gameId?: unknown };
  try {
    json = JSON.parse(await readBody(req)) as typeof json;
  } catch {
    return sendJson(res, 400, { ok: false, error: "invalid JSON" });
  }
  const run = parseSpeedrunRun(json?.run);
  const kind = json?.kind;
  const gameId = typeof json?.gameId === "string" ? json.gameId : undefined;
  if (!run || (kind !== "response" && kind !== "report")) return sendJson(res, 400, { ok: false, error: "invalid run" });
  try {
    save(kind, run, gameId);
  } catch (err) {
    console.error(`Could not write ${feedbackFile}: ${err instanceof Error ? err.message : String(err)}`);
    return sendJson(res, 500, { ok: false, error: "could not write the feedback file" });
  }
  const entry = gameId ? run.entries[gameId] : undefined;
  const verdict = entry?.feedback?.verdict ?? (entry?.skipped ? "skipped" : "");
  console.log(kind === "report" ? `Report saved (${run.id}): ${markdownFile}` : `Feedback: ${entry?.title ?? gameId}: ${verdict}`);
  sendJson(res, 200, { ok: true });
}

function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((a) => a && a.family === "IPv4" && !a.internal)
    .map((a) => a!.address);
}

function describeCatalog(): string {
  try {
    const catalog = parsePlaytestCatalog(readJson(join(outDir, "cdn", playtestCatalogPath())));
    const fresh = catalog.games.filter((g) => g.levels[0]?.source === "fresh").map((g) => g.game.id);
    const daily = catalog.games.filter((g) => g.levels[0]?.source === "daily").map((g) => g.game.id);
    return [
      `${catalog.games.length} games:`,
      `  fresh levels (${fresh.length}): ${fresh.join(", ") || "none yet"}`,
      `  daily, seen (${daily.length}): ${daily.join(", ") || "none"}`,
    ].join("\n");
  } catch (err) {
    return `Could not read the playtest catalog (${err instanceof Error ? err.message : String(err)}).`;
  }
}

function main() {
  const port = portArg();
  ensureBuild();
  const serveStatic = createStaticHandler({ dir: outDir });
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (path === "/__speedrun/status") return sendJson(res, 200, { ok: true, file: feedbackFile, markdown: markdownFile });
    if (path === "/__speedrun/feedback") {
      onFeedback(req, res).catch(() => sendJson(res, 400, { ok: false, error: "bad request" }));
      return;
    }
    serveStatic(req, res);
  });
  server.on("error", (err: NodeJS.ErrnoException) => {
    console.error(err.code === "EADDRINUSE" ? `Port ${port} is busy: is another pnpm speedrun running? Try --port.` : err.message);
    process.exit(1);
  });
  server.listen(port, "0.0.0.0", () => {
    console.log("");
    console.log(describeCatalog());
    console.log("");
    console.log(`Speedrun on this computer: http://localhost:${port}/speedrun/`);
    for (const ip of lanAddresses()) console.log(`Speedrun on your phone (same network): http://${ip}:${port}/speedrun/`);
    console.log(`Feedback file: ${feedbackFile} (report: ${markdownFile})`);
    console.log("Ctrl+C to stop.");
  });
  const stop = () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main();
