/**
 * Mewtex's desk: the tool behind the mewtex-daily skill.
 *
 *   pnpm mewtex status   what to write next: the next day, recent days, which
 *                        games are eligible, and every answer already used
 *   pnpm mewtex check    every rule a day must pass (part of `pnpm check`)
 *
 * `check` enforces, on top of what `pnpm assemble` checks (payloads valid,
 * no repeated answer or content within a game):
 *   - every scheduled game is `testing`, `live` or `fix` in docs/game-ledger.json
 *   - a day's three puzzles come from three different mechanic families
 *   - a game rests for COOLDOWN_DAYS days after it is played
 *   - each game's slow quality gate (`qualityProblems`, where it has one)
 *     passes, for today's day and every later one
 *   - every testing, live or fix game has at least MIN_LEVELS levels in
 *     content/levels/ (games in LEVELS_PENDING are let off until they do),
 *     and no level shares an answer or content with a daily puzzle or
 *     another level
 *   - every day has its free random game, and later ones still fit the queue
 *     and the levels (`pnpm free-games` fixes both)
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dateForPuzzleNumber, type LevelFile, MIN_LEVELS, PUZZLES_PER_DAY, puzzleNumberAt, type ScheduledDay } from "../packages/core/src/index";
import { type GameMeta, loadContentModule, planFree, readCheckedLevels, readCheckedSchedule, readGames, root } from "./content-lib";

/** Days a game sits out after it is played: used on #n, it may return on #n + COOLDOWN_DAYS + 1. */
export const COOLDOWN_DAYS = 2;
const SCHEDULABLE = new Set(["testing", "live", "fix"]);

/**
 * TEMPORARY: live games that don't have their MIN_LEVELS levels yet. Remove a
 * game from here in the change that adds its content/levels/<id>.json; new
 * games never go on this list.
 */
export const LEVELS_PENDING: ReadonlySet<string> = new Set<string>();

interface LedgerEntry {
  id: string;
  name: string;
  status: string;
  mechanic: string;
}

function readLedger(): Map<string, LedgerEntry> {
  const json = JSON.parse(readFileSync(join(root, "docs/game-ledger.json"), "utf8")) as { entries: LedgerEntry[] };
  return new Map(json.entries.map((e) => [e.id, e]));
}

function ruleProblems(schedule: ScheduledDay[], ledger: Map<string, LedgerEntry>): string[] {
  const problems: string[] = [];
  const lastPlayed = new Map<string, number>();
  for (const day of schedule) {
    const where = `#${day.puzzleNumber}`;
    const families = new Map<string, string>();
    for (const { game } of day.puzzles) {
      const entry = ledger.get(game);
      if (!entry) {
        problems.push(`${where}: "${game}" has no entry in docs/game-ledger.json`);
        continue;
      }
      if (!SCHEDULABLE.has(entry.status)) {
        problems.push(`${where}: "${game}" is ${entry.status} in the game ledger; only testing, live or fix games can be scheduled`);
      }
      const twin = families.get(entry.mechanic);
      if (twin) problems.push(`${where}: "${twin}" and "${game}" are both ${entry.mechanic} games; a day needs three different families`);
      families.set(entry.mechanic, game);
      const last = lastPlayed.get(game);
      if (last !== undefined && day.puzzleNumber - last <= COOLDOWN_DAYS) {
        problems.push(`${where}: "${game}" was played on #${last}; it rests ${COOLDOWN_DAYS} days before returning`);
      }
      lastPlayed.set(game, day.puzzleNumber);
    }
  }
  return problems;
}

async function qualityChecks(schedule: ScheduledDay[], games: Map<string, GameMeta>, from: number): Promise<string[]> {
  const problems: string[] = [];
  for (const day of schedule.filter((d) => d.puzzleNumber >= from)) {
    for (const [i, slot] of day.puzzles.entries()) {
      const mod = await loadContentModule(games.get(slot.game)!);
      if (!mod.qualityProblems) continue;
      for (const problem of mod.qualityProblems(mod.parsePuzzle(slot.puzzle) as never)) {
        problems.push(`#${day.puzzleNumber} puzzle ${i + 1} (${slot.game}): ${problem}`);
      }
    }
  }
  return problems;
}

/** Every playable game has its levels; only playable games have levels. */
function levelProblems(games: Map<string, GameMeta>, ledger: Map<string, LedgerEntry>, files: Map<string, LevelFile>): string[] {
  const problems: string[] = [];
  for (const id of [...games.keys()].sort()) {
    const status = ledger.get(id)?.status;
    const count = files.get(id)?.levels.length ?? 0;
    if (status && SCHEDULABLE.has(status)) {
      if (LEVELS_PENDING.has(id)) {
        if (count) problems.push(`${id} has its levels now: remove it from LEVELS_PENDING in scripts/mewtex.ts`);
      } else if (count < MIN_LEVELS) {
        problems.push(`${id} is ${status} but has no content/levels/${id}.json; every playable game needs at least ${MIN_LEVELS} levels`);
      }
    } else if (count) {
      problems.push(`content/levels/${id}.json: "${id}" is ${status ?? "not in the game ledger"}; only testing, live or fix games have levels`);
    }
  }
  for (const id of LEVELS_PENDING) if (!games.has(id)) problems.push(`LEVELS_PENDING lists "${id}", which has no games/ folder`);
  return problems;
}

async function levelQualityChecks(files: Map<string, LevelFile>, games: Map<string, GameMeta>): Promise<string[]> {
  const problems: string[] = [];
  for (const file of files.values()) {
    const mod = await loadContentModule(games.get(file.game)!);
    if (!mod.qualityProblems) continue;
    for (const level of file.levels) {
      for (const problem of mod.qualityProblems(mod.parsePuzzle(level.puzzle) as never)) {
        problems.push(`content/levels/${file.game}.json level ${level.id}: ${problem}`);
      }
    }
  }
  return problems;
}

async function check(): Promise<void> {
  const games = readGames();
  const ledger = readLedger();
  const { schedule, keyed } = await readCheckedSchedule(games);
  const levels = await readCheckedLevels(games, keyed);
  const today = puzzleNumberAt(new Date());
  const problems = [
    ...ruleProblems(schedule, ledger),
    ...(await qualityChecks(schedule, games, today)),
    ...levelProblems(games, ledger, levels.files),
    ...(await levelQualityChecks(levels.files, games)),
    // Which game it is stays out of the message: CI logs are public.
    ...planFree(schedule, levels, Math.random).changes.slice(0, 5).map((c) => `#${c.puzzleNumber}'s free random game: ${c.reason}. Run pnpm free-games.`),
  ];
  if (problems.length) {
    console.error(`Mewtex check failed:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(
    `Mewtex check OK: ${schedule.length} day(s), ${schedule.length * PUZZLES_PER_DAY} puzzles, ${levels.keyed.length} levels in ${levels.files.size} games, no repeats.`,
  );
}

async function status(): Promise<void> {
  const games = readGames();
  const ledger = readLedger();
  const { schedule, keyed, files } = await readCheckedSchedule(games);
  const levels = await readCheckedLevels(games, keyed);
  const today = puzzleNumberAt(new Date());
  const next = schedule.length + 1;
  const lines: string[] = [];

  lines.push(`Today (Seattle) is #${today}. The queue holds #1–#${schedule.length}.`);
  lines.push(`Next day to write: #${next} (${dateForPuzzleNumber(next)}).`);
  if (next <= today) lines.push(`WARNING: #${next}–#${today} have no puzzles yet; players see "not ready yet" today.`);

  lines.push("", "Recent days:");
  for (const day of schedule.slice(-5)) {
    const slots = day.puzzles.map((p) => `${p.game} (${ledger.get(p.game)?.mechanic ?? "?"})`).join(", ");
    lines.push(`  #${day.puzzleNumber}  ${slots}  [${files.get(day.puzzleNumber)}]`);
  }

  const lastPlayed = new Map<string, number>();
  for (const day of schedule) for (const p of day.puzzles) lastPlayed.set(p.game, day.puzzleNumber);
  lines.push("", `Games for #${next} (a game rests ${COOLDOWN_DAYS} days after it plays):`);
  for (const game of [...games.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    const entry = ledger.get(game.id);
    const last = lastPlayed.get(game.id);
    const resting = last !== undefined && next - last <= COOLDOWN_DAYS;
    const eligible = entry && SCHEDULABLE.has(entry.status) && !resting;
    const why = !entry ? "no ledger entry" : !SCHEDULABLE.has(entry.status) ? entry.status : resting ? `resting (played #${last})` : "ok";
    lines.push(`  ${eligible ? "+" : "-"} ${game.id.padEnd(16)} ${(entry?.mechanic ?? "?").padEnd(12)} last #${last ?? "never"}  ${why}`);
  }

  lines.push("", "Answers already used by days and levels (never reuse them in the same game):");
  const byGame = new Map<string, string[]>();
  for (const k of keyed) byGame.set(k.game, [...(byGame.get(k.game) ?? []), `${k.label ?? `#${k.puzzleNumber}`}: ${k.keys.answer}`]);
  for (const k of levels.keyed) byGame.set(k.game, [...(byGame.get(k.game) ?? []), `${k.where.replace(/^content\/levels\/\S+ /, "")}: ${k.keys.answer}`]);
  for (const [game, answers] of [...byGame].sort()) {
    lines.push(`  ${game}`);
    for (const a of answers) lines.push(`    ${a.length > 150 ? `${a.slice(0, 147)}...` : a}`);
  }
  console.log(lines.join("\n"));
}

const command = process.argv[2];
const run = command === "check" ? check : command === "status" ? status : null;
if (!run) {
  console.error("Usage: pnpm mewtex <status|check>");
  process.exit(2);
}
run().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
