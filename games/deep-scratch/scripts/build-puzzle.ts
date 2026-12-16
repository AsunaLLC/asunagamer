/**
 * Build today's Deep Scratch payload from data/snapshot.json (see
 * fetch-snapshot.ts) plus the small curation below. Writes data/puzzle.json;
 * the mewtex-daily skill puts it into a day in content/daily/. Never change a
 * puzzle after its day has been published.
 *
 * Usage: pnpm --filter @purrhaps/game-deep-scratch build-puzzle
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isValidPuzzle, pointsTable, type Puzzle } from "../src/logic";
import { countryEntries, displayName, periodOf, resolveEntries } from "./entries";
import type { Snapshot } from "./fetch-snapshot";

const here = dirname(fileURLToPath(import.meta.url));

const PROMPT = "Countries that drive on the left";
const DETAIL = "UN member states only";
const PICKS = 5;
const DEEP_CUTS = 10;

function main() {
  const snapshot = JSON.parse(readFileSync(join(here, "../data/snapshot.json"), "utf8")) as Snapshot;

  const views = new Map<string, number>();
  for (const m of snapshot.members) {
    if (m.side !== "left") continue;
    if (m.views === undefined) throw new Error(`${m.label}: missing pageviews`);
    views.set(displayName(m), m.views);
  }
  const entries = countryEntries(snapshot, {
    views,
    wrongNote: () => ({ note: "drives on the right", costly: true }),
    otherNote: (o) => (o.side === "left" ? "drives on the left, but isn't a UN member state" : "isn't a UN member state"),
  });
  const { answers, others, keys, clashes } = resolveEntries(entries);

  const puzzle: Puzzle = {
    prompt: PROMPT,
    detail: DETAIL,
    picks: PICKS,
    deepCuts: DEEP_CUTS,
    period: periodOf(snapshot.window),
    answers,
    others,
  };
  if (!isValidPuzzle(puzzle)) throw new Error("Built an invalid puzzle");

  writeFileSync(join(here, "../data/puzzle.json"), JSON.stringify(puzzle, null, 2) + "\n");
  console.log("Wrote data/puzzle.json. Schedule it in a day with the mewtex-daily skill (content/daily/).");

  const points = pointsTable(puzzle);
  const rows = answers.map((a, n) => ({ a, p: points[n]! })).sort((x, y) => y.a.views - x.a.views);
  for (const { a, p } of rows) console.log(`${String(p).padStart(3)}  ${String(a.views).padStart(9)}  ${a.name}`);
  console.log(`${answers.length} answers, ${others.length} other places, ${keys} keys`);
  if (clashes.length) console.log(`Shared names resolved:\n  ${clashes.join("\n  ")}`);
}

main();
