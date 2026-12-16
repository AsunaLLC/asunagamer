/**
 * Bake real Wikipedia traffic into a Wiki Pulse puzzle.
 *
 * The game runs in a sandboxed iframe with no network, so every series is
 * fetched here, when the content is authored, and committed with the puzzle.
 * Data: Wikimedia REST pageviews API, per-article daily counts, all access
 * methods, `user` agent (bots and spiders excluded).
 * https://wikimedia.org/api/rest_v1/#/Pageviews%20data
 *
 * Usage (from the repo root):
 *   pnpm --filter @purrhaps/game-wiki-pulse pageviews <file.json>          # fill views + peak
 *   pnpm --filter @purrhaps/game-wiki-pulse pageviews <file.json> --check  # re-fetch and compare
 *
 * <file.json> is a content file (`{ "game": "wiki-pulse", "puzzle": {...} }`)
 * or a bare puzzle (like src/demo-data.json). Write the subjects (one more
 * than graphs: the decoy), graphs, stories, notes and decoy text by hand; this script owns `views`, `peak` and
 * `source.fetched`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { addDays } from "../src/dates";
import { busiestDay, weeklyAverages } from "./series";

const API = "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article";
const USER_AGENT = "PurrhapsWikiPulse/0.1 (https://github.com/AsunaLLC/asunagamer; puzzle authoring)";

interface Source {
  project: string;
  agent: string;
  start: string;
  weeks: number;
  fetched?: string;
}

interface PuzzleFile {
  source: Source;
  subjects: { article: string }[];
  graphs: { subject: number; views?: (number | null)[]; peak?: { date: string; views: number } }[];
}

const compact = (iso: string) => iso.replaceAll("-", "");

async function fetchDaily(source: Source, article: string, end: string): Promise<Map<string, number>> {
  const title = encodeURIComponent(article.replaceAll(" ", "_"));
  const url = `${API}/${source.project}/all-access/${source.agent}/${title}/daily/${compact(source.start)}00/${compact(end)}00`;
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  // The API answers 404 when an article has no views at all in the range.
  if (response.status === 404) return new Map();
  if (!response.ok) throw new Error(`${article}: HTTP ${response.status} from ${url}`);
  const body = (await response.json()) as { items?: { timestamp: string; views: number }[] };
  const daily = new Map<string, number>();
  for (const item of body.items ?? []) {
    const t = item.timestamp;
    daily.set(`${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`, item.views);
  }
  return daily;
}

/** JSON with numeric arrays kept on one line, so a series is one line in diffs. */
function format(value: unknown): string {
  return `${JSON.stringify(value, null, 2).replace(/\[\s*((?:-?\d+|null)(?:,\s*(?:-?\d+|null))*)\s*\]/g, (_, items: string) => `[${items.split(/,\s*/).join(", ")}]`)}\n`;
}

async function main() {
  const [file, flag] = process.argv.slice(2);
  if (!file) throw new Error("usage: pageviews <file.json> [--check]");
  const path = resolve(process.env.INIT_CWD ?? process.cwd(), file);
  const raw = JSON.parse(readFileSync(path, "utf8")) as { puzzle?: PuzzleFile } & PuzzleFile;
  const puzzle = raw.puzzle ?? raw;
  const { source } = puzzle;
  const end = addDays(source.start, source.weeks * 7 - 1);
  const check = flag === "--check";
  let mismatches = 0;

  for (const [i, graph] of puzzle.graphs.entries()) {
    const article = puzzle.subjects[graph.subject]?.article;
    if (!article) throw new Error(`graph ${i}: unknown subject ${graph.subject}`);
    const daily = await fetchDaily(source, article, end);
    const views = weeklyAverages(daily, source.start, source.weeks);
    const peak = busiestDay(daily, source.start, end);
    if (!peak) throw new Error(`${article}: no pageviews between ${source.start} and ${end}`);
    const label = `${String.fromCharCode(65 + i)} ${article}`;
    if (check) {
      const same = JSON.stringify(views) === JSON.stringify(graph.views) && JSON.stringify(peak) === JSON.stringify(graph.peak);
      if (!same) mismatches++;
      console.log(`${same ? "ok      " : "MISMATCH"} ${label}: peak ${peak.views} on ${peak.date}`);
    } else {
      graph.views = views;
      graph.peak = peak;
      console.log(`fetched ${label}: ${daily.size} days, peak ${peak.views} on ${peak.date}`);
    }
  }

  if (check) {
    if (mismatches > 0) throw new Error(`${mismatches} series differ from the Wikimedia API`);
    console.log(`All series match ${source.project} pageviews ${source.start}..${end}.`);
    return;
  }
  source.fetched = new Date().toISOString().slice(0, 10);
  writeFileSync(path, format(raw));
  console.log(`Wrote ${path} (${source.start}..${end}).`);
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});
