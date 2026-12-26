/**
 * Lighthouse scoreboard. Runs Lighthouse's mobile profile (Moto G Power, slow
 * 4G, 4x CPU, simulated throttling) several times per route against the local
 * static export, served locally (gzip, `max-age=600`), and reports
 * the median of every number:
 *
 *   landing   /
 *   games     /games/                          the day list
 *   play      /play/?n=1                       a daily puzzle with its game loaded
 *   spin-*    /spin/?game=<id>&level=l1        heavy game bundles in the frame
 *
 * Scores (Performance, Accessibility, Best Practices, SEO), LCP, TBT, CLS, FCP,
 * Speed Index and transfer sizes go to a markdown scoreboard and a JSON file.
 *
 * `/` and `/games/` prefetch the game bundles of whichever days are current,
 * so their weight changes with the date. For them, "Worst day KB" is the
 * total with the largest bundle in the build (every game ships, for the
 * spin) in each slot they fetched: the budget on it holds on any day the
 * queue could bring, without reading the queue. Their size budget is on it,
 * not on today's total.
 * With `--assert`, the medians are checked against perf/lighthouse-budgets.json
 * and the command fails on any regression (CI runs this).
 *
 * Usage (from the repo root, after `pnpm build`):
 *   pnpm perf                                   # 5 runs per route
 *   pnpm perf --runs 3 --routes landing,play --assert
 *   pnpm perf --url https://purrhaps.io
 *   pnpm perf --out /tmp/lh                     # where results go (default apps/web/perf/results)
 *   pnpm perf --baseline                        # also save the medians as perf/lighthouse-baseline.json
 *   pnpm perf --now 2027-01-30T20:00:00Z        # pin the pages' clock (pair with `pnpm assemble --through <n>`)
 *
 * Needs Chrome (chrome-launcher finds it, or set CHROME_PATH).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";
import puppeteer, { type Page } from "puppeteer-core";
import { flag, opt, startLocalServer } from "./harness";

const PERF_DIR = fileURLToPath(new URL(".", import.meta.url));
const RUNS = Number(opt("--runs") ?? 5);
const OUT = opt("--out") ?? join(PERF_DIR, "results");
const REMOTE = opt("--url")?.replace(/\/$/, "");
const LOCAL_DIR = opt("--dir") ?? "apps/web/out";
const BUDGETS = join(PERF_DIR, "lighthouse-budgets.json");
const BASELINE = join(PERF_DIR, "lighthouse-baseline.json");
/** Pin the pages' clock (`--now 2027-01-30T20:00:00Z`): which days exist and what /games/ lists depend on it. */
const NOW = opt("--now");
const nowMs = NOW === undefined ? null : Date.parse(NOW);
if (nowMs !== null && Number.isNaN(nowMs)) throw new Error(`--now: not a date: ${NOW}`);

/** Runs in every document before its scripts: Date (and so Intl formatting) starts at `now` and keeps ticking. */
function pinClock(now: number) {
  const offset = now - Date.now();
  const Real = Date;
  class Pinned extends Real {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(Real.now() + offset);
      else super(...(args as [number]));
    }
    static override now() {
      return Real.now() + offset;
    }
  }
  globalThis.Date = Pinned as DateConstructor;
}

const ROUTES: Record<string, string> = {
  landing: "/",
  games: "/games/",
  play: "/play/?n=1",
  "spin-curiosity": "/spin/?game=curiosity&level=l1",
  "spin-shelf-esteem": "/spin/?game=shelf-esteem&level=l1",
};
/** Routes whose game bundles depend on the day (see the top of this file). */
const VARIES_BY_DAY = new Set(["landing", "games"]);
const only = opt("--routes")?.split(",");
const routes = Object.entries(ROUTES).filter(([name]) => !only || only.includes(name));

const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"] as const;
const METRICS = {
  fcp: "first-contentful-paint",
  lcp: "largest-contentful-paint",
  tbt: "total-blocking-time",
  cls: "cumulative-layout-shift",
  si: "speed-index",
} as const;
const SIZES = ["total", "script", "stylesheet", "font", "image", "document"] as const;

type Row = Record<string, number>;

interface Lhr {
  categories: Record<string, { score: number | null }>;
  audits: Record<
    string,
    {
      id: string;
      title: string;
      score: number | null;
      numericValue?: number;
      displayValue?: string;
      details?: { type?: string; items?: Array<Record<string, unknown>>; overallSavingsMs?: number };
      metricSavings?: Record<string, number>;
    }
  >;
  runtimeError?: { message: string };
}

/** Scores 0..100, times in ms, CLS raw, sizes in KB. */
function rowOf(lhr: Lhr): Row {
  const row: Row = {};
  for (const c of CATEGORIES) row[c] = Math.round((lhr.categories[c]?.score ?? 0) * 100);
  for (const [key, id] of Object.entries(METRICS)) row[key] = lhr.audits[id]?.numericValue ?? Number.NaN;
  const items = lhr.audits["resource-summary"]?.details?.items ?? [];
  for (const size of SIZES) {
    const item = items.find((i) => i.resourceType === size);
    row[`${size}KB`] = typeof item?.transferSize === "number" ? item.transferSize / 1024 : 0;
  }
  return row;
}

/** Gzipped size of every game bundle in a local export, keyed by its URL path. */
function bundleSizes(dir: string): Map<string, number> {
  const sizes = new Map<string, number>();
  const root = join(dir, "cdn/games");
  if (!existsSync(root)) return sizes;
  for (const id of readdirSync(root))
    for (const version of readdirSync(join(root, id))) {
      const file = join(root, id, version, "index.html");
      if (existsSync(file)) sizes.set(`/cdn/games/${id}/${version}/index.html`, gzipSync(readFileSync(file)).length);
    }
  return sizes;
}

/** KB the page would add if every game bundle it downloaded were the build's largest. */
function worstDayExtraKB(lhr: Lhr, sizes: Map<string, number>): number {
  const largest = Math.max(0, ...sizes.values());
  let extra = 0;
  for (const item of lhr.audits["network-requests"]?.details?.items ?? []) {
    const size = typeof item.url === "string" ? sizes.get(new URL(item.url).pathname) : undefined;
    if (size !== undefined && typeof item.transferSize === "number" && item.transferSize > 0) extra += largest - size;
  }
  return extra / 1024;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** The failing audits with the most estimated savings, to pick the next fix from. */
function opportunities(lhr: Lhr): string[] {
  return Object.values(lhr.audits)
    .filter((a) => a.score !== null && a.score < 0.9 && (a.details?.type === "opportunity" || a.metricSavings))
    .map((a) => ({ a, ms: Math.max(a.details?.overallSavingsMs ?? 0, a.metricSavings?.LCP ?? 0, a.metricSavings?.TBT ?? 0, a.metricSavings?.FCP ?? 0) }))
    .filter(({ ms, a }) => ms > 0 || (a.metricSavings?.CLS ?? 0) > 0)
    .sort((x, y) => y.ms - x.ms)
    .slice(0, 6)
    .map(({ a, ms }) => `${a.title}${ms ? ` (~${Math.round(ms)} ms)` : ""}${a.displayValue ? `: ${a.displayValue}` : ""}`);
}

/** Failing accessibility / best-practices / SEO audits (score 0, weighted). */
function failures(lhr: Lhr, ids: Set<string>): string[] {
  return [...ids].map((id) => lhr.audits[id]).filter((a) => a && a.score === 0).map((a) => a!.title);
}

function categoryAuditIds(lhr: Lhr & { categories: Record<string, { auditRefs?: Array<{ id: string; weight: number }> }> }) {
  const ids = new Set<string>();
  for (const c of ["accessibility", "best-practices", "seo"])
    for (const ref of lhr.categories[c]?.auditRefs ?? []) if (ref.weight > 0) ids.add(ref.id);
  return ids;
}

const fmt = {
  ms: (v: number) => (Number.isFinite(v) ? `${Math.round(v)}` : "-"),
  cls: (v: number) => (Number.isFinite(v) ? v.toFixed(3) : "-"),
  kb: (v: number) => `${Math.round(v)}`,
};

function table(results: Record<string, Row>): string {
  const head =
    "| Route | Perf | A11y | BP | SEO | FCP ms | LCP ms | TBT ms | CLS | SI ms | Total KB | Worst day KB | JS KB | CSS KB | Font KB | Img KB |\n" +
    "|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|";
  const rows = Object.entries(results).map(
    ([name, r]) =>
      `| ${name} | ${r.performance} | ${r.accessibility} | ${r["best-practices"]} | ${r.seo} | ${fmt.ms(r.fcp!)} | ${fmt.ms(r.lcp!)} | ${fmt.ms(r.tbt!)} | ${fmt.cls(r.cls!)} | ${fmt.ms(r.si!)} | ${fmt.kb(r.totalKB!)} | ${r.worstDayKB === undefined ? "-" : fmt.kb(r.worstDayKB)} | ${fmt.kb(r.scriptKB!)} | ${fmt.kb(r.stylesheetKB!)} | ${fmt.kb(r.fontKB!)} | ${fmt.kb(r.imageKB!)} |`,
  );
  return [head, ...rows].join("\n");
}

interface Budget {
  min?: Partial<Record<string, number>>;
  max?: Partial<Record<string, number>>;
}

function assertBudgets(results: Record<string, Row>): string[] {
  const budgets = JSON.parse(readFileSync(BUDGETS, "utf8")) as { routes: Record<string, Budget> };
  const problems: string[] = [];
  for (const [name, row] of Object.entries(results)) {
    const b = budgets.routes[name];
    if (!b) continue;
    // A number the run couldn't measure (worstDayKB with --url) is skipped, not failed.
    for (const [key, min] of Object.entries(b.min ?? {}))
      if (min !== undefined && row[key] !== undefined && !(row[key] >= min)) problems.push(`${name}: ${key} ${row[key]} < ${min}`);
    for (const [key, max] of Object.entries(b.max ?? {}))
      if (max !== undefined && row[key] !== undefined && !(row[key] <= max)) problems.push(`${name}: ${key} ${row[key]} > ${max}`);
  }
  return problems;
}

async function main() {
  const local = REMOTE ? null : await startLocalServer(LOCAL_DIR);
  const sizes = REMOTE ? new Map<string, number>() : bundleSizes(resolve(fileURLToPath(new URL("../../../", import.meta.url)), LOCAL_DIR));
  const base = REMOTE ?? local!.base;
  mkdirSync(OUT, { recursive: true });
  const results: Record<string, Row> = {};
  const notes: string[] = [];
  const chrome = await chromeLauncher.launch({ chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"] });
  const browser = nowMs === null ? null : await puppeteer.connect({ browserURL: `http://127.0.0.1:${chrome.port}` });
  try {
    for (const [name, path] of routes) {
      const runs: Row[] = [];
      let medianLhr: { lhr: Lhr; perf: number } | null = null;
      const lhrs: Lhr[] = [];
      for (let i = 0; i < RUNS; i++) {
        let page: Page | undefined;
        if (browser && nowMs !== null) {
          page = await browser.newPage();
          await page.evaluateOnNewDocument(pinClock, nowMs);
        }
        const result = await lighthouse(
          `${base}${path}`,
          { port: chrome.port, output: "json", logLevel: "error", onlyCategories: [...CATEGORIES] },
          undefined,
          page,
        );
        await page?.close();
        const lhr = result?.lhr as unknown as Lhr | undefined;
        if (!lhr || lhr.runtimeError) throw new Error(`${name}: ${lhr?.runtimeError?.message ?? "no result"}`);
        const row = rowOf(lhr);
        if (VARIES_BY_DAY.has(name) && sizes.size > 0) row.worstDayKB = row.totalKB! + worstDayExtraKB(lhr, sizes);
        runs.push(row);
        lhrs.push(lhr);
        process.stdout.write(`${name} run ${i + 1}/${RUNS}: perf ${runs.at(-1)!.performance}\n`);
      }
      const row: Row = {};
      for (const key of Object.keys(runs[0]!)) row[key] = median(runs.map((r) => r[key]!));
      results[name] = row;
      // The run whose performance score is the median, for its opportunities and the saved report.
      const order = lhrs.map((lhr, i) => ({ lhr, perf: runs[i]!.performance! })).sort((a, b) => a.perf - b.perf);
      medianLhr = order[order.length >> 1]!;
      writeFileSync(join(OUT, `${name}.json`), JSON.stringify(medianLhr.lhr));
      const ops = opportunities(medianLhr.lhr);
      const fails = failures(medianLhr.lhr, categoryAuditIds(medianLhr.lhr as never));
      notes.push(
        `### ${name} (\`${path}\`)\n\n` +
          (ops.length ? `Opportunities:\n${ops.map((o) => `- ${o}`).join("\n")}\n\n` : "") +
          (fails.length ? `Failing audits:\n${fails.map((f) => `- ${f}`).join("\n")}\n\n` : ""),
      );
    }
  } finally {
    await browser?.disconnect();
    await chrome.kill();
    local?.server.kill();
  }

  const md =
    `# Lighthouse scoreboard\n\n` +
    `Median of ${RUNS} runs per route, Lighthouse mobile profile, ${REMOTE ?? "local static export"}, ${new Date().toISOString()}.\n\n` +
    `${table(results)}\n\n` +
    notes.join("");
  writeFileSync(join(OUT, "scoreboard.md"), md);
  writeFileSync(join(OUT, "scoreboard.json"), JSON.stringify(results, null, 2));
  if (flag("--baseline")) writeFileSync(BASELINE, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`\n${table(results)}\n\nScoreboard: ${join(OUT, "scoreboard.md")}`);

  if (flag("--assert")) {
    const problems = assertBudgets(results);
    if (problems.length) {
      console.error(`\nLighthouse budgets broken (perf/lighthouse-budgets.json):\n${problems.map((p) => `  ${p}`).join("\n")}`);
      process.exitCode = 1;
    } else console.log("\nAll Lighthouse budgets met.");
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
