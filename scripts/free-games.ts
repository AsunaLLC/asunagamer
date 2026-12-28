/**
 * Chooses each day's free random game (packages/core/src/freeLevel.ts has the
 * rules) and saves the picks in content/free.json, in the private content repo.
 *
 *   pnpm free-games
 *
 * Run it after adding or moving days, or changing the levels: it fills in
 * missing days, redraws later ones that no longer fit and never touches today
 * or earlier. `pnpm mewtex check` fails until it has been run. It never prints
 * which games it chose, so its output is safe anywhere.
 */
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { freeFile, planFree, readCheckedLevels, readCheckedSchedule, readGames } from "./content-lib";

async function main(): Promise<void> {
  const games = readGames();
  const { schedule, keyed } = await readCheckedSchedule(games);
  const levels = await readCheckedLevels(games, keyed);
  // Real randomness: nobody can work out a pick from this public code.
  const { picks, changes } = planFree(schedule, levels, () => randomInt(2 ** 32) / 2 ** 32);
  if (!changes.length) {
    console.log(`Every one of the ${schedule.length} queued days already has its free random game.`);
    return;
  }
  writeFileSync(freeFile, JSON.stringify({ picks }, null, 2) + "\n");
  console.log(`Chose the free random game for ${changes.length} day(s): ${changes.map((c) => `#${c.puzzleNumber} (${c.reason})`).join(", ")}.`);
  console.log("Saved content/free.json: commit it in the content repo with the days.");
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
