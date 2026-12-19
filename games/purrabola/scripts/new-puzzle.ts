/**
 * Print a fresh daily-grade Purrabola payload for Mewtex to schedule:
 *   pnpm --filter @purrhaps/game-purrabola puzzle [--seed <n>] [--count <n>]
 * Each passes parsePuzzle and qualityProblems; check `pnpm mewtex status` for
 * answers already used before you copy one into a day.
 */
import { canonicalRotation, solutionOf } from "../src/logic";
import { generateDaily, rng } from "../src/generate";

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : Number(process.argv[i + 1]);
};
const r = rng(arg("--seed", Date.now() % 2 ** 31));
for (let i = 0; i < arg("--count", 1); i++) {
  const p = generateDaily(r);
  console.log(JSON.stringify(p));
  console.log(`  answer ${canonicalRotation(solutionOf(p))}`);
}
