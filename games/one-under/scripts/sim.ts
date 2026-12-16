/**
 * Re-measure the playtest holes: `pnpm --filter @purrhaps/game-one-under sim [runs]`.
 * Seeded, so the same runs print the same numbers as PLAYTEST.md (a few minutes:
 * the strong bot searches about 18,000 putts per stroke).
 */
import { readFileSync } from "node:fs";
import { parsePuzzle } from "../src/content";
import { naiveBot, randomBot, simulate, skipperBot, strongBot, type Summary } from "../src/sim";

const playtest = JSON.parse(readFileSync(new URL("../../../content/playtest/one-under.json", import.meta.url), "utf8")) as {
  levels: { name: string; puzzle: unknown }[];
};
const scale = Number(process.argv[2] ?? 1);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const line = (s: Summary) =>
  `${pct(s.winRate)} win · ${pct(s.parOrBetter)} par or better · median ${s.medianStrokes > 6 ? "miss" : s.medianStrokes} · ${JSON.stringify(s.tiers)}`;

for (const { name, puzzle } of playtest.levels) {
  const p = parsePuzzle(puzzle);
  console.log(`\n${name}`);
  console.log("  random ", line(simulate(p, () => randomBot, 4000 * scale, 21)));
  console.log("  naive  ", line(simulate(p, () => naiveBot, 2000 * scale, 22)));
  console.log("  skipper", line(simulate(p, () => skipperBot, 300 * scale, 23)));
  console.log("  strong ", line(simulate(p, () => strongBot(1, 2), 100 * scale, 24)));
  console.log("  sloppy ", line(simulate(p, () => strongBot(2.5, 5), 60 * scale, 25)));
}
