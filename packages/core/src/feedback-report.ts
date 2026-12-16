/**
 * Reading playtest feedback back: parse the issue bodies GitHub renders from
 * the feedback form, then summarize them per game for `pnpm feedback`.
 */
import {
  DIFFICULTIES,
  type Difficulty,
  FEEDBACK_FIELDS,
  type FeedbackFieldKey,
  type FunRating,
  type Verdict,
  VERDICTS,
} from "./feedback";
import type { Outcome } from "./results";

/** One feedback issue's answers and context. Only the game id is required. */
export interface FeedbackReport {
  gameId: string;
  gameTitle?: string;
  gameVersion?: string;
  puzzleNumber?: number;
  outcome?: Outcome;
  resultLabel?: string;
  score?: number;
  siteCommit?: string;
  fun?: FunRating;
  again?: boolean;
  difficulty?: Difficulty;
  rulesClear?: boolean;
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

function parseYesNo(s: string | undefined): boolean | undefined {
  const w = s === undefined ? "" : word(s);
  if (w === "yes" || w === "y" || w === "true") return true;
  if (w === "no" || w === "n" || w === "false") return false;
  return undefined;
}

function parseFun(s: string | undefined): FunRating | undefined {
  const m = s === undefined ? null : /^\s*([1-5])(?![0-9])/.exec(s);
  return m ? (Number(m[1]) as FunRating) : undefined;
}

function parseDifficulty(s: string | undefined): Difficulty | undefined {
  const w = s === undefined ? "" : word(s);
  if (w === "tooeasy" || w === "easy") return "too-easy";
  if (w === "aboutright" || w === "justright" || w === "right") return "about-right";
  if (w === "toohard" || w === "hard") return "too-hard";
  return DIFFICULTIES.find((d) => d === s);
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
  const fields: Omit<FeedbackReport, "gameId"> = {
    gameTitle: clean(s.gameTitle),
    gameVersion: clean(s.gameVersion),
    puzzleNumber: parseInteger(s.puzzleNumber, 1, Number.MAX_SAFE_INTEGER),
    outcome: outcome === "won" || outcome === "lost" ? outcome : undefined,
    resultLabel: clean(s.resultLabel),
    score: parseInteger(s.score, 0, 100),
    siteCommit: clean(s.siteCommit),
    fun: parseFun(s.fun),
    again: parseYesNo(s.again),
    difficulty: parseDifficulty(s.difficulty),
    rulesClear: parseYesNo(s.rulesClear),
    verdict: parseVerdict(s.verdict),
    note: s.note,
  };
  const report: FeedbackReport = { gameId };
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) Object.assign(report, { [key]: value });
  }
  return report;
}

/** A feedback issue as fetched from GitHub, with its parsed report. */
export interface FeedbackIssue {
  number: number;
  url: string;
  author: string;
  createdAt: string;
  report: FeedbackReport;
}

export interface FeedbackNote {
  text: string;
  author: string;
  issue: number;
  url: string;
  version?: string;
}

/** Everything testers said about one game. */
export interface GameFeedbackSummary {
  gameId: string;
  gameTitle?: string;
  puzzleNumber?: number;
  /** Game versions the counted responses were about, oldest first. */
  versions: string[];
  /** Responses counted: each tester's latest issue for the game. */
  responses: number;
  testers: string[];
  /** Every feedback issue number for the game, including superseded ones. */
  issues: number[];
  /** Average fun rating (1–5, one decimal), or null with no ratings. */
  funAverage: number | null;
  /** Share (0–100) who would play it again tomorrow, or null. */
  playAgainPct: number | null;
  /** Share (0–100) who found the rules clear, or null. */
  rulesClearPct: number | null;
  verdicts: Record<Verdict, number>;
  difficulty: Record<Difficulty, number>;
  /** Most common verdict; "split" on a tie; null with no verdicts. */
  leaning: Verdict | "split" | null;
  notes: FeedbackNote[];
  /** createdAt of the newest counted response. */
  lastAt: string;
}

const pct = (yes: number, total: number) => (total === 0 ? null : Math.round((100 * yes) / total));

function compareVersions(a: string, b: string): number {
  return a.localeCompare(b, "en", { numeric: true });
}

/**
 * Summarize feedback per game. A tester who sends feedback for the same game
 * more than once counts once, with their latest issue.
 */
export function summarizeFeedback(issues: FeedbackIssue[]): GameFeedbackSummary[] {
  const byGame = new Map<string, FeedbackIssue[]>();
  for (const issue of issues) {
    const list = byGame.get(issue.report.gameId) ?? [];
    list.push(issue);
    byGame.set(issue.report.gameId, list);
  }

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
    const newest = counted[counted.length - 1];

    const funs = reports.flatMap((r) => (r.fun === undefined ? [] : [r.fun]));
    const again = reports.flatMap((r) => (r.again === undefined ? [] : [r.again]));
    const rules = reports.flatMap((r) => (r.rulesClear === undefined ? [] : [r.rulesClear]));
    const verdicts: Record<Verdict, number> = { keep: 0, fix: 0, cut: 0 };
    const difficulty: Record<Difficulty, number> = { "too-easy": 0, "about-right": 0, "too-hard": 0 };
    for (const r of reports) {
      if (r.verdict) verdicts[r.verdict] += 1;
      if (r.difficulty) difficulty[r.difficulty] += 1;
    }
    const top = Math.max(...VERDICTS.map((v) => verdicts[v]));
    const leaders = VERDICTS.filter((v) => verdicts[v] === top);

    const titled = [...reports].reverse().find((r) => r.gameTitle);
    const numbered = [...reports].reverse().find((r) => r.puzzleNumber !== undefined);
    summaries.push({
      gameId,
      ...(titled?.gameTitle ? { gameTitle: titled.gameTitle } : {}),
      ...(numbered?.puzzleNumber !== undefined ? { puzzleNumber: numbered.puzzleNumber } : {}),
      versions: [...new Set(reports.flatMap((r) => (r.gameVersion ? [r.gameVersion] : [])))].sort(compareVersions),
      responses: counted.length,
      testers: counted.map((i) => i.author),
      issues: all.map((i) => i.number).sort((a, b) => a - b),
      funAverage: funs.length === 0 ? null : Math.round((funs.reduce((a, b) => a + b, 0) / funs.length) * 10) / 10,
      playAgainPct: pct(again.filter(Boolean).length, again.length),
      rulesClearPct: pct(rules.filter(Boolean).length, rules.length),
      verdicts,
      difficulty,
      leaning: top === 0 ? null : leaders.length > 1 ? "split" : (leaders[0] ?? null),
      notes: counted.flatMap((i) =>
        i.report.note
          ? [
              {
                text: i.report.note,
                author: i.author,
                issue: i.number,
                url: i.url,
                ...(i.report.gameVersion ? { version: i.report.gameVersion } : {}),
              },
            ]
          : [],
      ),
      lastAt: newest?.createdAt ?? "",
    });
  }

  return summaries.sort(
    (a, b) =>
      (a.puzzleNumber ?? Number.MAX_SAFE_INTEGER) - (b.puzzleNumber ?? Number.MAX_SAFE_INTEGER) ||
      a.gameId.localeCompare(b.gameId),
  );
}
