/**
 * How long does a game take to open? Drives the two real paths into a game on
 * a throttled phone and reports medians over several cold runs:
 *
 *   landing → play   load "/", wait for the Play button, linger, tap Play
 *   /games/ → game   load "/games/", wait for the list, linger, tap a game
 *   direct /play/    cold load of /play/ (a shared link)
 *
 * For each tap it reports when the game frame starts loading, its first
 * contentful paint, and its first visible button (the how-to-play "Start"),
 * which is when the game can be played. Every run uses a fresh browser context, so the HTTP cache is
 * cold; the CDN (GitHub Pages / Fastly) is whatever state it is in.
 *
 * The phone is Lighthouse's mobile profile: Pixel 7 viewport, 150 ms RTT,
 * 1.6 Mbps down, 750 Kbps up, 4x CPU slowdown.
 *
 * Usage (from the repo root):
 *   pnpm measure                                   # local static export (pnpm build first),
 *                                                  # served gzipped with Pages' max-age=600
 *   pnpm measure --url https://asunallc.github.io/asunagamer
 *   pnpm measure --runs 7 --dwell 1000 --game 3 --out /tmp/load.json --no-throttle
 */
import { type ChildProcess, spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, devices, type Page } from "@playwright/test";

const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const flag = (name: string) => args.includes(name);

const RUNS = Number(opt("--runs") ?? 5);
const DWELL_MS = Number(opt("--dwell") ?? 1000);
const BROWSE_PUZZLE = Number(opt("--game") ?? 2);
const THROTTLE = !flag("--no-throttle");
const OUT = opt("--out");
const LOCAL_DIR = opt("--dir") ?? "apps/web/out";

const NETWORK = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};
const CPU_SLOWDOWN = 4;
const TIMEOUT_MS = 60_000;

/**
 * Runs in every document. The top page records taps; a game frame records its
 * first contentful paint and the first frame after a button becomes visible.
 * Times are epoch milliseconds so the two documents can be compared.
 */
const INSTRUMENT = `(() => {
  const now = () => performance.timeOrigin + performance.now();
  const mark = (name, t) => { try { window.__ppMark(name, t); } catch {} };
  if (window.top === window) {
    addEventListener("click", () => mark("tap", now()), true);
    return;
  }
  if (location.href === "about:blank") return;
  mark("frame", performance.timeOrigin);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if (e.name === "first-contentful-paint") mark("paint", performance.timeOrigin + e.startTime);
  }).observe({ type: "paint", buffered: true });
  const poll = () => {
    const ready = [...document.querySelectorAll("button")].some((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (ready) requestAnimationFrame(() => mark("ready", now()));
    else requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
})();`;

type Run = Record<string, number>;
type Marks = Map<string, number>;

interface Session {
  page: Page;
  marks: Marks;
  kb(): Promise<number>;
  close(): Promise<void>;
}

async function newSession(browser: Browser): Promise<Session> {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const marks: Marks = new Map();
  await context.exposeBinding("__ppMark", (_source, name: string, t: number) => {
    if (!marks.has(name)) marks.set(name, t);
  });
  await context.addInitScript(INSTRUMENT);
  const page = await context.newPage();
  if (THROTTLE) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", NETWORK);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });
  }
  const sizes: Promise<number>[] = [];
  page.on("requestfinished", (request) => {
    sizes.push(request.sizes().then((s) => s.responseBodySize + s.responseHeadersSize, () => 0));
  });
  return {
    page,
    marks,
    kb: async () => {
      await page.waitForLoadState("networkidle").catch(() => {});
      return Math.round((await Promise.all(sizes)).reduce((a, b) => a + b, 0) / 1024);
    },
    close: () => context.close(),
  };
}

async function waitForMark(marks: Marks, name: string): Promise<number> {
  const start = Date.now();
  while (!marks.has(name)) {
    if (Date.now() - start > TIMEOUT_MS) throw new Error(`timed out waiting for "${name}"`);
    await new Promise((r) => setTimeout(r, 10));
  }
  return marks.get(name)!;
}

/** ms from the document's navigation start until `selector` exists. */
async function timeToSelector(page: Page, selector: string): Promise<number> {
  const handle = await page.waitForFunction((sel) => (document.querySelector(sel) ? performance.now() : 0), selector, {
    polling: "raf",
    timeout: TIMEOUT_MS,
  });
  return handle.jsonValue();
}

async function tapIntoGame(s: Session, selector: string): Promise<Run> {
  await s.page.waitForTimeout(DWELL_MS);
  await s.page.locator(selector).click();
  const tap = await waitForMark(s.marks, "tap");
  const { frame, paint, ready } = await gameMarks(s.marks);
  return { "tap → frame starts": frame - tap, "tap → game paint": paint - tap, "tap → game ready": ready - tap };
}

/** A button can't be seen before the frame's first paint, so ready is never earlier. */
async function gameMarks(marks: Marks): Promise<{ frame: number; paint: number; ready: number }> {
  const paint = await waitForMark(marks, "paint");
  const ready = await waitForMark(marks, "ready");
  return { frame: await waitForMark(marks, "frame"), paint, ready: Math.max(paint, ready) };
}

async function landingToPlay(browser: Browser, base: string): Promise<Run> {
  const s = await newSession(browser);
  try {
    await s.page.goto(`${base}/`);
    const play = ".today a.primary-button";
    const shown = await timeToSelector(s.page, play);
    return { "Play button shown": shown, ...(await tapIntoGame(s, play)), "KB transferred": await s.kb() };
  } finally {
    await s.close();
  }
}

async function browseToGame(browser: Browser, base: string): Promise<Run> {
  const s = await newSession(browser);
  try {
    await s.page.goto(`${base}/games/`);
    const row = `.game-row[data-puzzle-number="${BROWSE_PUZZLE}"]`;
    const shown = await timeToSelector(s.page, row);
    return { "game list shown": shown, ...(await tapIntoGame(s, row)), "KB transferred": await s.kb() };
  } finally {
    await s.close();
  }
}

async function directPlay(browser: Browser, base: string): Promise<Run> {
  const s = await newSession(browser);
  try {
    await s.page.goto(`${base}/play/`, { waitUntil: "commit" });
    const origin = await s.page.evaluate(() => performance.timeOrigin);
    const { frame, paint, ready } = await gameMarks(s.marks);
    return {
      "nav → frame starts": frame - origin,
      "nav → game paint": paint - origin,
      "nav → game ready": ready - origin,
      "KB transferred": await s.kb(),
    };
  } finally {
    await s.close();
  }
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

type Summary = Record<string, { median: number; min: number; max: number }>;

function summarize(runs: Run[]): Summary {
  const out: Summary = {};
  for (const key of Object.keys(runs[0] ?? {})) {
    const values = runs.map((r) => r[key]!);
    out[key] = { median: Math.round(median(values)), min: Math.round(Math.min(...values)), max: Math.round(Math.max(...values)) };
  }
  return out;
}

/** A port nothing else is listening on (other checkouts may run servers too). */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => (typeof address === "object" && address ? resolve(address.port) : reject(new Error("no port"))));
    });
  });
}

async function startLocalServer(): Promise<{ base: string; server: ChildProcess }> {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const port = await freePort();
  const server = spawn("node", ["scripts/serve-static.mjs", LOCAL_DIR, "--port", String(port), "--cache", "max-age=600"], {
    cwd: root,
    stdio: "ignore",
  });
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) break;
    try {
      if ((await fetch(`${base}/`)).ok) return { base, server };
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  server.kill();
  throw new Error("local server did not start; run `pnpm build` first");
}

async function main() {
  const url = opt("--url")?.replace(/\/$/, "");
  const local = url ? null : await startLocalServer();
  const base = url ?? local!.base;
  // Keep the sandboxed game frame in the page's process so the page's network
  // and CPU throttling also apply to it.
  const browser = await chromium.launch({ args: ["--disable-features=IsolateSandboxedIframes", "--disable-site-isolation-trials"] });
  const scenarios = { "landing → play": landingToPlay, "/games/ → game": browseToGame, "direct /play/": directPlay };
  const report: Record<string, Summary> = {};
  console.log(`Measuring ${base}: ${RUNS} cold runs, ${THROTTLE ? "Lighthouse mobile throttling" : "no throttling"}, ${DWELL_MS} ms dwell`);
  try {
    for (const [name, scenario] of Object.entries(scenarios)) {
      const runs: Run[] = [];
      for (let i = 0; i < RUNS; i++) {
        try {
          runs.push(await scenario(browser, base));
        } catch (err) {
          console.warn(`  ${name} run ${i + 1} failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      const summary = summarize(runs);
      report[name] = summary;
      console.log(`\n${name} (${runs.length} runs, median [min-max] ms)`);
      for (const [metric, v] of Object.entries(summary)) {
        console.log(`  ${metric.padEnd(20)} ${String(v.median).padStart(6)}  [${v.min}-${v.max}]`);
      }
    }
  } finally {
    await browser.close();
    local?.server.kill();
  }
  if (OUT) {
    const body = { base, runs: RUNS, dwellMs: DWELL_MS, throttle: THROTTLE, at: new Date().toISOString(), report };
    writeFileSync(OUT, JSON.stringify(body, null, 2) + "\n");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
