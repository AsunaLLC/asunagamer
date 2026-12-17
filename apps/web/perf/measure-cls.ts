/**
 * Does the page jump while it loads? Records every layout shift (Chrome's
 * `layout-shift` entries, in the host page and in the game frame) on a
 * throttled phone, and reports Cumulative Layout Shift per page with the
 * elements that moved:
 *
 *   landing          cold load of "/"
 *   /games/          cold load of the day list
 *   play: intro      landing → tap Play → today's first game's intro → Start
 *   play: results    Time Warp served as today's first puzzle: Start, lock in
 *                    an order, the results sheet docks under the game
 *   play: reopen     reload the finished puzzle (the sheet opens on load)
 *   landing: back    the landing page again, with puzzle 1 done
 *
 * CLS follows Chrome's definition: shifts within 500 ms of a tap or key don't
 * count, and the score is the worst burst (shifts less than 1 s apart, at most
 * 5 s long). Shifts inside the game frame are reported on their own line.
 *
 * Usage (from the repo root):
 *   pnpm measure:cls                               # local static export (pnpm build first)
 *   pnpm measure:cls --url https://asunallc.github.io/asunagamer
 *   pnpm measure:cls --viewports 390x844,320x560 --video /tmp/cls-video --out /tmp/cls.json --no-throttle
 */
import { writeFileSync } from "node:fs";
import {
  catalogPath,
  type DailyCatalog,
  type DailyManifest,
  manifestPath,
  puzzleNumberAt,
} from "@purrhaps/core";
import { type Browser, type BrowserContext, devices, type Page } from "@playwright/test";
import { flag, launch, opt, startLocalServer, throttle } from "./harness";

const VIEWPORTS = (opt("--viewports") ?? "390x844,320x560").split(",").map((v) => {
  const [width, height] = v.split("x").map(Number);
  return { width: width!, height: height! };
});
const THROTTLE = !flag("--no-throttle");
const OUT = opt("--out");
const VIDEO = opt("--video");
const LOCAL_DIR = opt("--dir") ?? "apps/web/out";
const SETTLE_MS = Number(opt("--settle") ?? 2500);
const TIMEOUT_MS = 60_000;

interface Shift {
  /** "host /play/" or "game /cdn/games/…". */
  doc: string;
  /** Epoch ms. */
  at: number;
  value: number;
  input: boolean;
  sources: string[];
}

/** Runs in every document, the sandboxed game frame included. */
const INSTRUMENT = `(() => {
  if (location.href === "about:blank") return;
  const top = window.top === window;
  const doc = (top ? "host " : "game ") + location.pathname.replace(/^.*\\/cdn\\/games\\//, "/");
  const describe = (node) => {
    let el = node && node.nodeType === 1 ? node : node && node.parentElement;
    if (!el) return "(gone)";
    const name = (e) => {
      const cls = typeof e.className === "string" ? e.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2) : [];
      return e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (cls.length ? "." + cls.join(".") : "");
    };
    const path = [name(el)];
    for (let p = el.parentElement; p && path.length < 3 && p !== document.body; p = p.parentElement) path.unshift(name(p));
    const text = (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 28);
    return path.join(" > ") + (text ? ' "' + text + '"' : "");
  };
  const rect = (r) => Math.round(r.y) + "+" + Math.round(r.height);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      const sources = (e.sources || []).map((s) => describe(s.node) + " y " + rect(s.previousRect) + " -> " + rect(s.currentRect));
      try { window.__ppShift({ doc, at: performance.timeOrigin + e.startTime, value: e.value, input: e.hadRecentInput, sources }); } catch {}
    }
  }).observe({ type: "layout-shift", buffered: true });
})();`;

interface Session {
  context: BrowserContext;
  page: Page;
  shifts: Shift[];
  /** Shifts since the last call. */
  take(): Shift[];
  close(): Promise<void>;
}

async function newSession(browser: Browser, viewport: { width: number; height: number }, label: string): Promise<Session> {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    viewport,
    ...(VIDEO ? { recordVideo: { dir: `${VIDEO}/${label}`, size: viewport } } : {}),
  });
  const shifts: Shift[] = [];
  let taken = 0;
  await context.exposeBinding("__ppShift", (_source, shift: Shift) => {
    shifts.push(shift);
  });
  await context.addInitScript(INSTRUMENT);
  const page = await context.newPage();
  if (THROTTLE) await throttle(context, page);
  return {
    context,
    page,
    shifts,
    take: () => shifts.slice(taken, (taken = shifts.length)),
    close: () => context.close(),
  };
}

/** Wait until the network is quiet and nothing has moved for a while. */
async function settle(s: Session) {
  await s.page.waitForLoadState("networkidle", { timeout: TIMEOUT_MS }).catch(() => {});
  let count = -1;
  while (count !== s.shifts.length) {
    count = s.shifts.length;
    await s.page.waitForTimeout(SETTLE_MS);
  }
}

/** Chrome's CLS: the worst session window of shifts without recent input. */
function cls(shifts: Shift[]): number {
  let best = 0;
  let sum = 0;
  let first = 0;
  let last = 0;
  for (const s of shifts.filter((x) => !x.input).sort((a, b) => a.at - b.at)) {
    if (sum > 0 && s.at - last < 1000 && s.at - first < 5000) sum += s.value;
    else {
      sum = s.value;
      first = s.at;
    }
    last = s.at;
    best = Math.max(best, sum);
  }
  return best;
}

interface Step {
  step: string;
  viewport: string;
  doc: string;
  cls: number;
  /** Shifts right after a tap: they don't count, but are listed. */
  afterInput: number;
  shifts: Shift[];
}

function report(step: string, viewport: string, shifts: Shift[], into: Step[]) {
  const docs = [...new Set(shifts.map((s) => s.doc))];
  if (docs.length === 0) docs.push("host");
  for (const doc of docs) {
    const mine = shifts.filter((s) => s.doc === doc);
    into.push({
      step,
      viewport,
      doc,
      cls: cls(mine),
      afterInput: mine.filter((s) => s.input).reduce((a, s) => a + s.value, 0),
      shifts: mine,
    });
  }
}

/** Today's manifest with Time Warp (a one-try game) as puzzle 1, so a run can finish it. */
async function timeWarpToday(base: string, today: number): Promise<{ manifest: DailyManifest; catalog: DailyCatalog } | null> {
  const catalog = (await (await fetch(`${base}/cdn/${catalogPath()}`)).json()) as DailyCatalog;
  const day = catalog.days.find((d) => d.puzzles.some((p) => p.game.id === "time-warp"));
  if (!day) return null;
  const source = (await (await fetch(`${base}/cdn/${manifestPath(day.puzzleNumber)}`)).json()) as DailyManifest;
  const real = (await (await fetch(`${base}/cdn/${manifestPath(today)}`)).json()) as DailyManifest;
  const target = source.puzzles.find((p) => p.game.id === "time-warp")!;
  const puzzles = [target, ...real.puzzles.filter((p) => p.game.id !== "time-warp")].slice(0, 3).map((p, i) => ({ ...p, slot: i + 1 }));
  const days = catalog.days.map((d) =>
    d.puzzleNumber === today ? { ...d, puzzles: puzzles.map(({ rules: _r, puzzle: _p, ...summary }) => summary) } : d,
  );
  return { manifest: { ...real, puzzles }, catalog: { ...catalog, days } };
}

async function run(browser: Browser, base: string, viewport: { width: number; height: number }, steps: Step[]) {
  const vp = `${viewport.width}x${viewport.height}`;
  const game = (page: Page) => page.frameLocator('iframe[title="Daily puzzle"]');

  {
    const s = await newSession(browser, viewport, `${vp}-landing`);
    await s.page.goto(`${base}/`);
    await settle(s);
    report("landing", vp, s.take(), steps);
    await s.page.locator(".today a.primary-button").tap();
    const start = game(s.page).getByRole("button", { name: "Start" });
    await start.waitFor({ timeout: TIMEOUT_MS });
    await settle(s);
    report("play: intro", vp, s.take(), steps);
    await start.tap();
    await settle(s);
    report("play: after Start", vp, s.take(), steps);
    await s.close();
  }

  {
    const s = await newSession(browser, viewport, `${vp}-games`);
    await s.page.goto(`${base}/games/`);
    await settle(s);
    report("/games/", vp, s.take(), steps);
    await s.close();
  }

  const today = puzzleNumberAt(new Date());
  const served = await timeWarpToday(base, today);
  if (!served) {
    console.warn("Time Warp is not published: skipping the results steps.");
    return;
  }
  {
    const s = await newSession(browser, viewport, `${vp}-results`);
    await s.page.route(`**/cdn/${manifestPath(today)}`, (route) => route.fulfill({ json: served.manifest }));
    await s.page.route(`**/cdn/${catalogPath()}`, (route) => route.fulfill({ json: served.catalog }));
    await s.page.goto(`${base}/play/?p=1`);
    await game(s.page).getByRole("button", { name: "Start" }).tap({ timeout: TIMEOUT_MS });
    await settle(s);
    report("play: Time Warp to Start", vp, s.take(), steps);
    await game(s.page).getByText("Lock in order").tap();
    await s.page.getByRole("region", { name: "Results", exact: true }).waitFor({ timeout: TIMEOUT_MS });
    await settle(s);
    report("play: results sheet", vp, s.take(), steps);
    await s.page.reload();
    await s.page.getByRole("region", { name: "Results", exact: true }).waitFor({ timeout: TIMEOUT_MS });
    await settle(s);
    report("play: reopen finished", vp, s.take(), steps);
    await s.page.goto(`${base}/`);
    await settle(s);
    report("landing: puzzle 1 done", vp, s.take(), steps);
    await s.close();
  }
}

async function main() {
  const url = opt("--url")?.replace(/\/$/, "");
  const local = url ? null : await startLocalServer(LOCAL_DIR);
  const base = url ?? local!.base;
  const browser = await launch();
  const steps: Step[] = [];
  console.log(`Layout shift on ${base}: ${THROTTLE ? "Lighthouse mobile throttling" : "no throttling"}`);
  try {
    for (const viewport of VIEWPORTS) await run(browser, base, viewport, steps);
  } finally {
    await browser.close();
    local?.server.kill();
  }
  for (const s of steps) {
    const flagged = s.cls >= 0.1 ? "  <-- over 0.1" : "";
    const extra = s.afterInput > 0 ? ` (+${s.afterInput.toFixed(3)} right after a tap)` : "";
    console.log(`\n${s.viewport}  ${s.step}  [${s.doc}]  CLS ${s.cls.toFixed(3)}${extra}${flagged}`);
    for (const shift of s.shifts.filter((x) => x.value >= 0.001)) {
      console.log(`  ${shift.value.toFixed(3)}${shift.input ? " (input)" : ""}`);
      for (const source of shift.sources) console.log(`      ${source}`);
    }
  }
  if (OUT) writeFileSync(OUT, JSON.stringify({ base, throttle: THROTTLE, at: new Date().toISOString(), steps }, null, 2) + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
