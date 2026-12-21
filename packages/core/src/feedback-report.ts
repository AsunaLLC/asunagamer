/**
 * Reading playtest feedback back: rows of the `feedback` table (what the site
 * sends) and the issue bodies GitHub renders from the feedback form (manual
 * reports), summarized per game for `pnpm feedback`. Every published game
 * without a report counts as an implicit keep.
 */
import {
  DEFAULT_VERDICT,
  type FeedbackBuild,
  FEEDBACK_FIELDS,
  FEEDBACK_PROBLEMS,
  type FeedbackFieldKey,
  type FeedbackProblem,
  PROBLEM_LABELS,
  type Verdict,
  VERDICTS,
  isFeedbackLevel,
  normalizeProblems,
} from "./feedback";
import type { Outcome } from "./results";

/** One feedback issue's answers and context. Only the game id is required. */
export interface FeedbackReport {
  gameId: string;
  gameTitle?: string;
  gameVersion?: string;
  puzzleNumber?: number;
  /** A random spin level (`<game-id>/<level-id>`), when the feedback came from a spin. */
  level?: string;
  /** The puzzle id, for feedback from the table. */
  puzzleId?: string;
  /** Which deployment sent it, for feedback from the table. */
  build?: FeedbackBuild;
  outcome?: Outcome;
  resultLabel?: string;
  score?: number;
  siteCommit?: string;
  problems: FeedbackProblem[];
  verdict?: Verdict;
  note?: string;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const NO_RESPONSE = "_No response_";

const keyByLabel = new Map<string, FeedbackFieldKey>(
  (Object.keys(FEEDBACK_FIELDS) as FeedbackFieldKey[]).map((key) => [FEEDBACK_FIELDS[key].label.toLowerCase(), key]),
);

/**
 * Split an issue-form body into its `### <label>` sections. Only the form's own
 * labels start a section, so a note containing other headings stays intact.
 */
export function feedbackSections(body: string): Partial<Record<FeedbackFieldKey, string>> {
  const sections: Partial<Record<FeedbackFieldKey, string[]>> = {};
  let current: string[] | null = null;
  for (const line of body.replace(/\r\n?/g, "\n").split("\n")) {
    const heading = /^###\s+(.+?)\s*$/.exec(line);
    const key = heading?.[1] ? keyByLabel.get(heading[1].toLowerCase()) : undefined;
    if (key) {
      current = [];
      sections[key] = current;
    } else {
      current?.push(line);
    }
  }
  const out: Partial<Record<FeedbackFieldKey, string>> = {};
  for (const key of Object.keys(sections) as FeedbackFieldKey[]) {
    const text = (sections[key] ?? []).join("\n").trim();
    if (text && text !== NO_RESPONSE) out[key] = text;
  }
  return out;
}

const word = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

const problemByWord = new Map<string, FeedbackProblem>([
  ...FEEDBACK_PROBLEMS.flatMap((p): [string, FeedbackProblem][] => [
    [word(p), p],
    [word(PROBLEM_LABELS[p]), p],
  ]),
  ["boring", "not-fun"],
  ["confusing", "confusing-rules"],
  ["bug", "bugs"],
  ["controls", "bugs"],
  ["easy", "too-easy"],
  ["hard", "too-hard"],
  ["long", "too-long"],
]);

/** Problems from a comma- or line-separated list of labels; unknown items are ignored. */
export function parseProblems(s: string | undefined): FeedbackProblem[] {
  if (s === undefined) return [];
  const found = s
    .split(/[,;\n]+/)
    .map((item) => problemByWord.get(word(item.replace(/^\s*(?:[-*]|\[[ xX]\])\s*/, ""))))
    .filter((p): p is FeedbackProblem => p !== undefined);
  return FEEDBACK_PROBLEMS.filter((p) => found.includes(p));
}

function parseVerdict(s: string | undefined): Verdict | undefined {
  const first = s === undefined ? "" : word(s.trim().split(/\s+/)[0] ?? "");
  return VERDICTS.find((v) => v === first);
}

function parseInteger(s: string | undefined, min: number, max: number): number | undefined {
  const m = s === undefined ? null : /^#?\s*(\d+)\s*$/.exec(s);
  if (!m) return undefined;
  const n = Number(m[1]);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : undefined;
}

const clean = (s: string | undefined) => s?.replace(/^`+|`+$/g, "").trim() || undefined;

/** Parse a feedback issue body. Returns null when it names no valid game id. */
export function parseFeedbackIssueBody(body: string): FeedbackReport | null {
  const s = feedbackSections(body);
  const gameId = clean(s.gameId)?.toLowerCase();
  if (!gameId || !SLUG.test(gameId)) return null;
  const outcome = s.outcome === undefined ? "" : word(s.outcome);
  const optional: Omit<FeedbackReport, "gameId" | "problems"> = {
    gameTitle: clean(s.gameTitle),
    gameVersion: clean(s.gameVersion),
    puzzleNumber: parseInteger(s.puzzleNumber, 1, Number.MAX_SAFE_INTEGER),
    level: isFeedbackLevel(clean(s.level), gameId) ? clean(s.level) : undefined,
    outcome: outcome === "won" || outcome === "lost" ? outcome : undefined,
    resultLabel: clean(s.resultLabel),
    score: parseInteger(s.score, 0, 100),
    siteCommit: clean(s.siteCommit),
    verdict: parseVerdict(s.verdict),
    note: s.note,
  };
  const report: FeedbackReport = { gameId, problems: parseProblems(s.problems) };
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined) Object.assign(report, { [key]: value });
  }
  return report;
}

/**
 * One piece of feedback with its parsed report: a GitHub issue (`number` is
 * the issue number) or a row of the feedback table (`number` is the row id).
 */
export interface FeedbackIssue {
  /** Where it came from; absent means a GitHub issue. */
  source?: "github" | "supabase";
  number: number;
  url: string;
  /** Who sent it: a GitHub login, `account:<user id>` or, for a guest's row, `guest:<row id>`. */
  author: string;
  createdAt: string;
  report: FeedbackReport;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROW_PUZZLE_ID = /^([a-z0-9]+(?:-[a-z0-9]+)*)(@\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z|\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/;

/**
 * A row of the feedback table, as the service role reads it, or null when it
 * isn't one. A guest's rows each count as their own tester; a signed-in
 * player's latest row per game counts once, like a GitHub login's issues.
 */
export function parseFeedbackRow(row: unknown): FeedbackIssue | null {
  if (typeof row !== "object" || row === null || Array.isArray(row)) return null;
  const r = row as Record<string, unknown>;
  const { id, created_at, build, game_id, game_version, puzzle_id, problems, verdict, comment, user_id } = r;
  if (!Number.isSafeInteger(id) || (id as number) < 1 || typeof created_at !== "string") return null;
  if (typeof game_id !== "string" || !SLUG.test(game_id) || typeof puzzle_id !== "string") return null;
  const m = ROW_PUZZLE_ID.exec(puzzle_id);
  if (m?.[1] !== game_id) return null;
  const report: FeedbackReport = {
    gameId: game_id,
    puzzleId: puzzle_id,
    problems: Array.isArray(problems) ? normalizeProblems(problems) : [],
  };
  if (m[2]?.startsWith("/")) report.level = puzzle_id;
  if (build === "production" || build === "staging") report.build = build;
  if (typeof game_version === "string" && game_version) report.gameVersion = game_version;
  if (VERDICTS.includes(verdict as Verdict)) report.verdict = verdict as Verdict;
  if (typeof comment === "string" && comment.trim()) report.note = comment;
  const signedIn = typeof user_id === "string" && UUID.test(user_id);
  return {
    source: "supabase",
    number: id as number,
    url: "",
    author: signedIn ? `account:${user_id.toLowerCase()}` : `guest:${id as number}`,
    createdAt: created_at,
    report,
  };
}

/** A published game, so one nobody complained about still shows up as a keep. */
export interface KnownGame {
  gameId: string;
  gameTitle?: string;
  puzzleNumber?: number;
}

export interface FeedbackNote {
  text: string;
  author: string;
  /** The GitHub issue it came from. */
  issue?: number;
  /** The feedback table row it came from (its comment isn't public: keep it out of committed files). */
  row?: number;
  url: string;
  version?: string;
  /** The random spin level it was about, when not a daily puzzle. */
  level?: string;
}

/** What testers flagged about one game. No reports means an implicit keep. */
export interface GameFeedbackSummary {
  gameId: string;
  gameTitle?: string;
  puzzleNumber?: number;
  /** Reports counted: each tester's latest issue for the game. */
  reports: number;
  testers: string[];
  /** Every feedback issue number for the game, including superseded ones. */
  issues: number[];
  /** Every feedback table row id for the game, including superseded ones. */
  rows: number[];
  /** Game versions the counted reports were about, oldest first. */
  versions: string[];
  /** How many reports flagged each problem. */
  problems: Record<FeedbackProblem, number>;
  /** Fix or cut, per report (a report without one counts as fix). */
  verdicts: Record<Verdict, number>;
  /** keep with no reports; otherwise the more common of fix and cut, or split on a tie. */
  leaning: "keep" | Verdict | "split";
  notes: FeedbackNote[];
  /** createdAt of the newest counted report, or null with none. */
  lastAt: string | null;
}

function compareVersions(a: string, b: string): number {
  return a.localeCompare(b, "en", { numeric: true });
}

const emptyProblems = () =>
  Object.fromEntries(FEEDBACK_PROBLEMS.map((p) => [p, 0])) as Record<FeedbackProblem, number>;

/**
 * Summarize feedback per game: every known game, plus any game that was
 * reported. A tester who reports the same game more than once counts once,
 * with their latest issue.
 */
export function summarizeFeedback(issues: FeedbackIssue[], games: KnownGame[] = []): GameFeedbackSummary[] {
  const byGame = new Map<string, FeedbackIssue[]>(games.map((g) => [g.gameId, []]));
  for (const issue of issues) {
    const list = byGame.get(issue.report.gameId) ?? [];
    list.push(issue);
    byGame.set(issue.report.gameId, list);
  }
  const known = new Map(games.map((g) => [g.gameId, g]));

  const summaries: GameFeedbackSummary[] = [];
  for (const [gameId, all] of byGame) {
    const latest = new Map<string, FeedbackIssue>();
    for (const issue of all) {
      const prev = latest.get(issue.author);
      if (!prev || issue.createdAt > prev.createdAt || (issue.createdAt === prev.createdAt && issue.number > prev.number)) {
        latest.set(issue.author, issue);
      }
    }
    const counted = [...latest.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.number - b.number);
    const reports = counted.map((i) => i.report);

    const problems = emptyProblems();
    const verdicts: Record<Verdict, number> = { fix: 0, cut: 0 };
    for (const r of reports) {
      for (const p of r.problems) problems[p] += 1;
      verdicts[r.verdict ?? DEFAULT_VERDICT] += 1;
    }
    const leaning: GameFeedbackSummary["leaning"] =
      reports.length === 0 ? "keep" : verdicts.cut > verdicts.fix ? "cut" : verdicts.fix > verdicts.cut ? "fix" : "split";

    const game = known.get(gameId);
    const title = game?.gameTitle ?? [...reports].reverse().find((r) => r.gameTitle)?.gameTitle;
    const puzzleNumber = game?.puzzleNumber ?? [...reports].reverse().find((r) => r.puzzleNumber !== undefined)?.puzzleNumber;
    summaries.push({
      gameId,
      ...(title ? { gameTitle: title } : {}),
      ...(puzzleNumber !== undefined ? { puzzleNumber } : {}),
      reports: counted.length,
      testers: counted.map((i) => i.author),
      issues: all.filter((i) => i.source !== "supabase").map((i) => i.number).sort((a, b) => a - b),
      rows: all.filter((i) => i.source === "supabase").map((i) => i.number).sort((a, b) => a - b),
      versions: [...new Set(reports.flatMap((r) => (r.gameVersion ? [r.gameVersion] : [])))].sort(compareVersions),
      problems,
      verdicts,
      leaning,
      notes: counted.flatMap((i) =>
        i.report.note
          ? [
              {
                text: i.report.note,
                author: i.author,
                ...(i.source === "supabase" ? { row: i.number } : { issue: i.number }),
                url: i.url,
                ...(i.report.gameVersion ? { version: i.report.gameVersion } : {}),
                ...(i.report.level ? { level: i.report.level } : {}),
              },
            ]
          : [],
      ),
      lastAt: counted[counted.length - 1]?.createdAt ?? null,
    });
  }

  return summaries.sort(
    (a, b) =>
      (a.puzzleNumber ?? Number.MAX_SAFE_INTEGER) - (b.puzzleNumber ?? Number.MAX_SAFE_INTEGER) ||
      a.gameId.localeCompare(b.gameId),
  );
}
