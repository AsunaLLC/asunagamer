/**
 * The local speedrun (`/speedrun/`): every game back to back on playtest
 * levels, with a quick feedback step after each. Every game counts as a keep
 * unless the tester says something is off. The run lives on the device, apart
 * from the player's real results, and `pnpm speedrun` also saves it to
 * `.speedrun/feedback.json` (and a Markdown report) in the repo.
 *
 * DOM-free: the page and the local server both use it.
 */
import { FEEDBACK_NOTE_MAX, type FeedbackProblem, normalizeProblems, PROBLEM_LABELS } from "./feedback";
import { LEVEL_SOURCES, type LevelSource } from "./playtest";
import { type Outcome, SCORE_TIERS, type ScoreTier } from "./results";

export const SPEEDRUN_SCHEMA_VERSION = 1;

/** What should happen to a game. Keep is the default. */
export type SpeedrunVerdict = "keep" | "fix" | "cut";
export const SPEEDRUN_VERDICTS: readonly SpeedrunVerdict[] = ["keep", "fix", "cut"];
export const SPEEDRUN_VERDICT_LABELS: Record<SpeedrunVerdict, string> = { keep: "Keep", fix: "Fix", cut: "Cut" };

export const TIER_LABELS: Record<ScoreTier, string> = {
  purrfect: "Purrfect",
  great: "Great",
  good: "Good",
  cleared: "Cleared",
  missed: "Knocked off",
};

/** One finished level. */
export interface SpeedrunPlay {
  levelId: string;
  levelName: string;
  source: LevelSource;
  outcome: Outcome;
  tries: number;
  maxTries: number;
  scoreLabel?: string;
  /** Normalized 0..100. */
  score: number;
  tier: ScoreTier;
  completedAt: string;
}

export interface SpeedrunFeedback {
  verdict: SpeedrunVerdict;
  problems: FeedbackProblem[];
  note?: string;
  updatedAt: string;
}

export interface SpeedrunEntry {
  gameId: string;
  gameVersion: string;
  title: string;
  /** The level on screen for this game, by id. Absent means level 1. */
  level?: string;
  /** Finished levels, in the order they were finished, one per level. */
  plays: SpeedrunPlay[];
  /** Moved on without finishing a level. */
  skipped?: boolean;
  /** Set when the tester moves on: Keep unless they said otherwise. */
  feedback?: SpeedrunFeedback;
}

export interface SpeedrunRun {
  schemaVersion: typeof SPEEDRUN_SCHEMA_VERSION;
  id: string;
  startedAt: string;
  updatedAt: string;
  /** When the tester first reached the end. */
  finishedAt?: string;
  /** Game ids, in run order. */
  order: string[];
  /** The game on screen, by id. */
  current?: string;
  entries: Record<string, SpeedrunEntry>;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_TEXT = 200;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const isText = (v: unknown, max = MAX_TEXT): v is string => typeof v === "string" && v.length <= max;
const isTime = (v: unknown): v is string => isText(v, 40) && Number.isFinite(Date.parse(v));

function parsePlay(json: unknown): SpeedrunPlay | null {
  if (!isRecord(json)) return null;
  const { levelId, levelName, source, outcome, tries, maxTries, scoreLabel, score, tier, completedAt } = json;
  if (!isText(levelId, 120) || !levelId || !isText(levelName) || !LEVEL_SOURCES.includes(source as LevelSource)) return null;
  if (outcome !== "won" && outcome !== "lost") return null;
  if (!Number.isInteger(tries) || !Number.isInteger(maxTries) || (tries as number) < 0 || (maxTries as number) < 1) return null;
  if (scoreLabel !== undefined && !isText(scoreLabel, 80)) return null;
  if (!Number.isInteger(score) || (score as number) < 0 || (score as number) > 100) return null;
  if (!SCORE_TIERS.includes(tier as ScoreTier) || !isTime(completedAt)) return null;
  return {
    levelId,
    levelName,
    source: source as LevelSource,
    outcome,
    tries: tries as number,
    maxTries: maxTries as number,
    ...(scoreLabel !== undefined ? { scoreLabel } : {}),
    score: score as number,
    tier: tier as ScoreTier,
    completedAt,
  };
}

function parseFeedback(json: unknown): SpeedrunFeedback | null {
  if (!isRecord(json)) return null;
  const { verdict, problems, note, updatedAt } = json;
  if (!SPEEDRUN_VERDICTS.includes(verdict as SpeedrunVerdict) || !isTime(updatedAt)) return null;
  if (note !== undefined && !isText(note, FEEDBACK_NOTE_MAX)) return null;
  return {
    verdict: verdict as SpeedrunVerdict,
    problems: normalizeProblems(Array.isArray(problems) ? problems : []),
    ...(note ? { note } : {}),
    updatedAt,
  };
}

function parseEntry(json: unknown, gameId: string): SpeedrunEntry | null {
  if (!isRecord(json) || json.gameId !== gameId) return null;
  const { gameVersion, title, level, plays, skipped, feedback } = json;
  if (!isText(gameVersion, 40) || !isText(title) || !title) return null;
  const parsedPlays = (Array.isArray(plays) ? plays : []).map(parsePlay).filter((p): p is SpeedrunPlay => p !== null);
  const parsedFeedback = feedback === undefined ? null : parseFeedback(feedback);
  return {
    gameId,
    gameVersion,
    title,
    ...(isText(level, 120) && level ? { level } : {}),
    plays: parsedPlays.filter((p, i) => parsedPlays.findIndex((q) => q.levelId === p.levelId) === i),
    ...(skipped === true ? { skipped: true } : {}),
    ...(parsedFeedback ? { feedback: parsedFeedback } : {}),
  };
}

/** Validate a stored or posted run. Null when it isn't one; malformed entries are dropped. */
export function parseSpeedrunRun(json: unknown): SpeedrunRun | null {
  if (!isRecord(json) || json.schemaVersion !== SPEEDRUN_SCHEMA_VERSION) return null;
  const { id, startedAt, updatedAt, finishedAt, order, current, entries } = json;
  if (!isText(id, 64) || !id || !isTime(startedAt) || !isTime(updatedAt)) return null;
  if (!Array.isArray(order) || order.length > 500 || !order.every((g) => typeof g === "string" && SLUG.test(g))) return null;
  const ids = [...new Set(order as string[])];
  const parsed: Record<string, SpeedrunEntry> = {};
  if (isRecord(entries)) {
    for (const [gameId, raw] of Object.entries(entries)) {
      if (!SLUG.test(gameId)) continue;
      const entry = parseEntry(raw, gameId);
      if (entry) parsed[gameId] = entry;
    }
  }
  return {
    schemaVersion: SPEEDRUN_SCHEMA_VERSION,
    id,
    startedAt,
    updatedAt,
    ...(isTime(finishedAt) ? { finishedAt } : {}),
    order: ids,
    ...(typeof current === "string" && ids.includes(current) ? { current } : {}),
    entries: parsed,
  };
}

/** A game of the run, as the playtest catalog describes it. */
export interface SpeedrunGameRef {
  id: string;
  version: string;
  title: string;
}

/**
 * The run over `games`, in their order, with this run's answers: every game
 * has an entry (games added since join it, titles and versions follow the
 * catalog), and the game on screen stays on screen.
 */
export function alignRun(run: SpeedrunRun, games: readonly SpeedrunGameRef[]): SpeedrunRun {
  const order = [...new Set(games.map((g) => g.id))];
  const entries: Record<string, SpeedrunEntry> = { ...run.entries };
  for (const g of games) {
    const entry = entries[g.id];
    entries[g.id] = entry
      ? { ...entry, gameVersion: g.version, title: g.title }
      : { gameId: g.id, gameVersion: g.version, title: g.title, plays: [] };
  }
  const current = run.current && order.includes(run.current) ? run.current : order[0];
  return { ...run, order, ...(current ? { current } : {}), entries };
}

export type SpeedrunStatus = "keep" | "fix" | "cut" | "skipped" | "played" | "not-reached";

/** Where one game of the run stands, for lists and the report. */
export function entryStatus(entry: SpeedrunEntry | undefined): SpeedrunStatus {
  if (!entry) return "not-reached";
  if (entry.feedback) return entry.feedback.verdict;
  if (entry.skipped) return "skipped";
  return entry.plays.length ? "played" : "not-reached";
}

export interface SpeedrunTally {
  games: number;
  keep: number;
  fix: number;
  cut: number;
  /** Finished at least one level. */
  played: number;
  skipped: number;
  /** Not finished or answered yet. */
  notReached: number;
}

export function speedrunTally(run: SpeedrunRun): SpeedrunTally {
  const tally: SpeedrunTally = { games: run.order.length, keep: 0, fix: 0, cut: 0, played: 0, skipped: 0, notReached: 0 };
  for (const id of run.order) {
    const entry = run.entries[id];
    const verdict = entry?.feedback?.verdict;
    if (verdict) tally[verdict]++;
    if (entry?.plays.length) tally.played++;
    else if (entry?.skipped) tally.skipped++;
    else if (!verdict) tally.notReached++;
  }
  return tally;
}

/** "Great 85 · Pounced in 2/6": a play's tier, score and the game's own label. */
export function playSummary(play: SpeedrunPlay): string {
  const label = play.scoreLabel?.trim() || `${play.outcome === "won" ? play.tries : "X"}/${play.maxTries}`;
  return `${TIER_LABELS[play.tier]} ${play.score} · ${label}`;
}

/** "Fix: Not fun, Too long". */
export function feedbackSummary(feedback: SpeedrunFeedback | undefined): string {
  if (!feedback) return "";
  const problems = normalizeProblems(feedback.problems).map((p) => PROBLEM_LABELS[p]).join(", ");
  return `${SPEEDRUN_VERDICT_LABELS[feedback.verdict]}${problems ? `: ${problems}` : ""}`;
}

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
const when = (iso: string) => `${iso.slice(0, 16).replace("T", " ")} UTC`;
const levelLabel = (play: SpeedrunPlay) => `${play.levelName} (${play.source === "fresh" ? "fresh" : "daily, seen"})`;

/** The run as a Markdown report: needs-attention games first, then every game. */
export function speedrunReport(run: SpeedrunRun): string {
  const t = speedrunTally(run);
  const lines = [
    "# Purrhaps speedrun report",
    "",
    `Run ${run.id} · started ${when(new Date(run.startedAt).toISOString())}${run.finishedAt ? ` · finished ${when(new Date(run.finishedAt).toISOString())}` : " · not finished"}`,
    "",
    `${t.games} games: ${t.keep} keep, ${t.fix} fix, ${t.cut} cut · ${t.played} played, ${t.skipped} skipped, ${t.notReached} not reached`,
    "",
    "## Fix or cut",
    "",
  ];
  const flagged = run.order.filter((id) => {
    const v = run.entries[id]?.feedback?.verdict;
    return v === "fix" || v === "cut";
  });
  if (!flagged.length) lines.push("Nothing flagged: every game played is a keep.", "");
  for (const id of flagged) {
    const entry = run.entries[id]!;
    const fb = entry.feedback!;
    lines.push(`### ${entry.title} (${id} ${entry.gameVersion}): ${SPEEDRUN_VERDICT_LABELS[fb.verdict]}`, "");
    if (fb.problems.length) lines.push(`- Problems: ${normalizeProblems(fb.problems).map((p) => PROBLEM_LABELS[p]).join(", ")}`);
    if (fb.note) lines.push(`- Note: ${fb.note.trim().replace(/\s*\n\s*/g, " ")}`);
    if (entry.plays.length) {
      for (const play of entry.plays) lines.push(`- Played ${levelLabel(play)}: ${playSummary(play)}`);
    } else {
      lines.push("- Skipped without finishing a level");
    }
    lines.push("");
  }
  lines.push("## All games", "", "| # | Game | Level | Result | Feedback |", "| --- | --- | --- | --- | --- |");
  run.order.forEach((id, i) => {
    const entry = run.entries[id];
    const status = entryStatus(entry);
    const plays = entry?.plays ?? [];
    const level = plays.length ? plays.map(levelLabel).join("; ") : status === "not-reached" ? "-" : "skipped";
    const result = plays.length ? plays.map(playSummary).join("; ") : "-";
    const feedback = entry?.feedback ? feedbackSummary(entry.feedback) : status === "not-reached" ? "Not reached" : "-";
    lines.push(`| ${i + 1} | ${cell(entry?.title ?? id)} | ${cell(level)} | ${cell(result)} | ${cell(feedback)} |`);
  });
  return `${lines.join("\n")}\n`;
}
