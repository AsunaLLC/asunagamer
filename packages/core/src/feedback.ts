/**
 * Playtest feedback. Every game counts as a keep unless a tester says
 * otherwise: the host's results screen shows a small "Something off?" control
 * that opens a short negative-feedback form. Answers are kept on the device as
 * they go, and "Send" inserts one row into the `feedback` table
 * (supabase/migrations/20261221120000_feedback.sql) with `feedbackRow()`.
 *
 * Manual reports still use the GitHub issue form
 * (.github/ISSUE_TEMPLATE/game-feedback.yml). The field ids and labels below
 * are the contract with it: GitHub prefills a form field from the query
 * parameter named after its `id`, and renders the submitted issue body as
 * `### <label>` sections. `pnpm feedback` reads both back (feedback-report.ts).
 */
import { PUZZLES_PER_DAY } from "./queue";
import { type KeyValueStore, type Outcome, puzzleKey, slotOf } from "./results";

export type FeedbackProblem =
  | "not-fun"
  | "confusing-rules"
  | "too-easy"
  | "too-hard"
  | "bugs"
  | "clone"
  | "too-long";
export const FEEDBACK_PROBLEMS: readonly FeedbackProblem[] = [
  "not-fun",
  "confusing-rules",
  "too-easy",
  "too-hard",
  "bugs",
  "clone",
  "too-long",
];
export const PROBLEM_LABELS: Record<FeedbackProblem, string> = {
  "not-fun": "Not fun",
  "confusing-rules": "Confusing rules",
  "too-easy": "Too easy",
  "too-hard": "Too hard",
  bugs: "Bugs or controls",
  clone: "Feels like a clone",
  "too-long": "Too long",
};

/** What a tester wants done. Keep is implicit: a game nobody complains about stays. */
export type Verdict = "fix" | "cut";
export const VERDICTS: readonly Verdict[] = ["fix", "cut"];
export const VERDICT_LABELS: Record<Verdict, string> = { fix: "Fix", cut: "Cut" };
export const DEFAULT_VERDICT: Verdict = "fix";

/** Longest note the panel accepts, in characters (code points). The table's `comment` check agrees. */
export const FEEDBACK_NOTE_MAX = 500;
/**
 * Most URL-encoded characters a note may take. GitHub rejects issue URLs past
 * roughly 7k characters, and a non-ASCII character can encode to 9.
 */
export const FEEDBACK_NOTE_URL_BUDGET = 3000;

/** File name of the issue form under .github/ISSUE_TEMPLATE/. */
export const FEEDBACK_TEMPLATE = "game-feedback.yml";
/** Label the issue form applies to every feedback issue. */
export const FEEDBACK_LABEL = "feedback";

/** Issue form field ids (URL prefill keys) and labels (issue body headings). */
export const FEEDBACK_FIELDS = {
  problems: { id: "problems", label: "What's off?" },
  verdict: { id: "verdict", label: "Fix or cut?" },
  note: { id: "note", label: "Note" },
  gameId: { id: "game", label: "Game id" },
  gameTitle: { id: "game_title", label: "Game" },
  gameVersion: { id: "version", label: "Game version" },
  puzzleNumber: { id: "puzzle", label: "Puzzle number" },
  level: { id: "level", label: "Random spin level" },
  outcome: { id: "outcome", label: "Outcome" },
  resultLabel: { id: "result", label: "Result" },
  score: { id: "score", label: "Score (0-100)" },
  siteCommit: { id: "commit", label: "Site commit" },
} as const;

export type FeedbackFieldKey = keyof typeof FEEDBACK_FIELDS;

/** What a tester says is wrong. */
export interface FeedbackAnswers {
  problems?: FeedbackProblem[];
  verdict?: Verdict;
  note?: string;
}

/**
 * Feedback for one finished puzzle, as kept on the device: a daily puzzle
 * (`puzzleNumber`, `slot`) or a random spin level (`level`), never both.
 */
export interface SavedFeedback extends FeedbackAnswers {
  puzzleNumber?: number;
  /** Which of the day's puzzles (1..3); absent means 1. */
  slot?: number;
  /** A random spin level's full id (`<game-id>/<level-id>`, see `levelKey`). */
  level?: string;
  gameId: string;
  gameVersion: string;
  updatedAt: string;
  /** When it was sent. A device sends one per puzzle; the answers are then final. */
  submittedAt?: string;
}

/** Spoiler-free facts about the finished game that travel with the feedback. */
export interface FeedbackContext {
  gameId: string;
  gameTitle: string;
  gameVersion: string;
  /** The daily puzzle number; absent for a random spin level. */
  puzzleNumber?: number;
  /** A random spin level's full id (`<game-id>/<level-id>`); absent for a daily puzzle. */
  level?: string;
  outcome: Outcome;
  /** The game's own result headline (its spoiler-free scoreLabel). */
  resultLabel: string;
  /** Normalized 0..100 score. */
  score: number;
  /** Commit the site was built from, when known. */
  siteCommit?: string;
}

/** Problems in their canonical order, without duplicates or unknown values. */
export function normalizeProblems(problems: readonly unknown[] | undefined): FeedbackProblem[] {
  return FEEDBACK_PROBLEMS.filter((p) => problems?.includes(p));
}

/** True once there is something to send: at least one problem or a note. */
export function hasFeedback(answers: FeedbackAnswers): boolean {
  return normalizeProblems(answers.problems).length > 0 || (answers.note ?? "").trim().length > 0;
}

/** Cut a note to FEEDBACK_NOTE_MAX characters, never splitting one; a lone surrogate becomes U+FFFD. */
export function fitFeedbackNote(note: string): string {
  const chars: string[] = [];
  for (let i = 0; i < note.length && chars.length < FEEDBACK_NOTE_MAX; i++) {
    const unit = note.charCodeAt(i);
    const next = note.charCodeAt(i + 1);
    if (unit >= 0xd800 && unit <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) {
      chars.push(note.slice(i, i + 2));
      i++;
    } else {
      chars.push(unit >= 0xd800 && unit <= 0xdfff ? "\uFFFD" : note.charAt(i));
    }
  }
  return chars.join("");
}

/** A note cut to fit GitHub's URL limit as well, never splitting a character. */
function fitNoteForUrl(note: string): string {
  const chars = Array.from(fitFeedbackNote(note));
  let used = 0;
  let end = 0;
  for (; end < chars.length; end++) {
    let cost = 9; // a lone surrogate becomes U+FFFD
    try {
      cost = encodeURIComponent(chars[end] ?? "").length;
    } catch {
      // keep the U+FFFD cost
    }
    if (used + cost > FEEDBACK_NOTE_URL_BUDGET) break;
    used += cost;
  }
  return chars.slice(0, end).join("");
}

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/**
 * Title convention: `[feedback] <game-id> #<puzzle>: <Fix|Cut>: <problems>`, or
 * `[feedback] <game-id> spin <level-id>: ...` for a random spin level.
 */
export function feedbackIssueTitle(answers: FeedbackAnswers, context: FeedbackContext): string {
  const problems = normalizeProblems(answers.problems).map((p) => PROBLEM_LABELS[p]);
  const verdict = VERDICT_LABELS[answers.verdict ?? DEFAULT_VERDICT];
  const where = context.level ? `spin ${context.level.slice(context.level.indexOf("/") + 1)}` : `#${context.puzzleNumber ?? "?"}`;
  return `[${FEEDBACK_LABEL}] ${context.gameId} ${where}: ${verdict}${problems.length ? `: ${problems.join(", ")}` : ""}`;
}

/**
 * URL of a new issue on `repo` (owner/name) using the feedback form (for manual reports), prefilled
 * with the answers and context. It never sets `labels`: GitHub answers 404 when
 * someone without triage rights passes it, and the form applies the label itself.
 */
export function feedbackIssueUrl(repo: string, answers: FeedbackAnswers, context: FeedbackContext): string {
  if (!REPO.test(repo)) throw new Error(`Invalid feedback repository: ${repo}`);
  const f = FEEDBACK_FIELDS;
  const params = new URLSearchParams({ template: FEEDBACK_TEMPLATE, title: feedbackIssueTitle(answers, context) });
  const set = (key: FeedbackFieldKey, value: string) => {
    if (value) params.set(f[key].id, value);
  };
  set("problems", normalizeProblems(answers.problems).map((p) => PROBLEM_LABELS[p]).join(", "));
  set("verdict", VERDICT_LABELS[answers.verdict ?? DEFAULT_VERDICT]);
  set("note", fitNoteForUrl((answers.note ?? "").trim()));
  set("gameId", context.gameId);
  set("gameTitle", context.gameTitle);
  set("gameVersion", context.gameVersion);
  set("puzzleNumber", context.puzzleNumber === undefined ? "" : String(context.puzzleNumber));
  set("level", context.level ?? "");
  set("outcome", context.outcome === "won" ? "Won" : "Lost");
  set("resultLabel", context.resultLabel);
  set("score", String(context.score));
  set("siteCommit", context.siteCommit ?? "");
  return `https://github.com/${repo}/issues/new?${params.toString()}`;
}

/** Which deployment sent the feedback. */
export type FeedbackBuild = "production" | "staging";

/** Where the feedback is about: the game, its bundle version and the puzzle. */
export interface FeedbackWhere {
  gameId: string;
  gameVersion: string;
  /** A daily puzzle id (`<game-id>` or `<game-id>@<queued>`) or a random spin level (`<game-id>/<level-id>`). */
  puzzleId: string;
}

/** One row of the `feedback` table as the site inserts it. Column names match the table. */
export interface FeedbackRow {
  build: FeedbackBuild;
  game_id: string;
  game_version: string;
  puzzle_id: string;
  problems: FeedbackProblem[];
  verdict: Verdict;
  comment: string | null;
}

const GAME_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const GAME_VERSION = /^[0-9A-Za-z.+-]+$/;
const FEEDBACK_PUZZLE_ID = /^([a-z0-9]+(?:-[a-z0-9]+)*)(?:@\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z|\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/;

/**
 * The row to send, or null when there is nothing to say or the ids are
 * malformed. Mirrors the table's checks, so a row built here is accepted
 * (short of the database's rate limits).
 */
export function feedbackRow(answers: FeedbackAnswers, where: FeedbackWhere, build: FeedbackBuild): FeedbackRow | null {
  if (!hasFeedback(answers)) return null;
  const { gameId, gameVersion, puzzleId } = where;
  if (!GAME_ID.test(gameId) || gameId.length > 64) return null;
  if (!GAME_VERSION.test(gameVersion) || gameVersion.length > 32) return null;
  if (puzzleId.length > 120 || FEEDBACK_PUZZLE_ID.exec(puzzleId)?.[1] !== gameId) return null;
  const comment = fitFeedbackNote((answers.note ?? "").trim()).trim();
  return {
    build,
    game_id: gameId,
    game_version: gameVersion,
    puzzle_id: puzzleId,
    problems: normalizeProblems(answers.problems),
    verdict: answers.verdict ?? DEFAULT_VERDICT,
    comment: comment || null,
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const isVerdict = (v: unknown): v is Verdict => VERDICTS.includes(v as Verdict);

const LEVEL = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A random spin level id (`<game-id>/<level-id>`), of `gameId` when given. */
export function isFeedbackLevel(level: unknown, gameId?: string): level is string {
  if (typeof level !== "string" || level.length > 100) return false;
  const m = LEVEL.exec(level);
  return !!m && (gameId === undefined || m[1] === gameId);
}

/** Validate stored JSON into SavedFeedback, dropping unknown or malformed answers. */
export function parseSavedFeedback(json: unknown): SavedFeedback | null {
  if (!isRecord(json)) return null;
  // `sentAt` (when the GitHub issue was opened) is dropped: those drafts can still be sent.
  const { puzzleNumber, slot, level, gameId, gameVersion, updatedAt, submittedAt, problems, verdict, note } = json;
  if (typeof gameId !== "string" || typeof gameVersion !== "string" || typeof updatedAt !== "string") return null;
  let where: Pick<SavedFeedback, "puzzleNumber" | "slot" | "level">;
  if (level !== undefined) {
    if (puzzleNumber !== undefined || slot !== undefined || !isFeedbackLevel(level, gameId)) return null;
    where = { level };
  } else {
    if (!Number.isInteger(puzzleNumber) || (puzzleNumber as number) < 1) return null;
    if (slot !== undefined && !(Number.isInteger(slot) && (slot as number) >= 1 && (slot as number) <= PUZZLES_PER_DAY)) return null;
    where = { puzzleNumber: puzzleNumber as number, ...(slot !== undefined && slot !== 1 ? { slot: slot as number } : {}) };
  }
  return {
    ...where,
    gameId,
    gameVersion,
    updatedAt,
    ...(typeof submittedAt === "string" ? { submittedAt } : {}),
    ...(Array.isArray(problems) ? { problems: normalizeProblems(problems) } : {}),
    ...(isVerdict(verdict) ? { verdict } : {}),
    ...(typeof note === "string" ? { note: fitFeedbackNote(note) } : {}),
  };
}

/**
 * Playtest feedback kept on the device, one entry per puzzle (number and slot,
 * keyed like results) or random spin level (keyed `spin:<level>`).
 */
export class FeedbackStore {
  constructor(
    private readonly store: KeyValueStore,
    private readonly key = "dg:v2:playtest",
  ) {}

  private readMap(): Record<string, unknown> {
    const raw = this.store.getItem(this.key);
    if (raw === null) return {};
    try {
      const parsed: unknown = JSON.parse(raw);
      return isRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  get(puzzleNumber: number, slot = 1): SavedFeedback | null {
    const entry = parseSavedFeedback(this.readMap()[puzzleKey(puzzleNumber, slot)]);
    return entry && entry.puzzleNumber === puzzleNumber && slotOf(entry) === slot ? entry : null;
  }

  /** Feedback on a random spin level (`<game-id>/<level-id>`). */
  getLevel(level: string): SavedFeedback | null {
    const entry = parseSavedFeedback(this.readMap()[`spin:${level}`]);
    return entry && entry.level === level ? entry : null;
  }

  save(feedback: SavedFeedback): SavedFeedback {
    const clean = parseSavedFeedback(feedback);
    if (!clean) throw new Error("Invalid feedback");
    const map = this.readMap();
    map[clean.level !== undefined ? `spin:${clean.level}` : puzzleKey(clean.puzzleNumber!, slotOf(clean))] = clean;
    this.store.setItem(this.key, JSON.stringify(map));
    return clean;
  }
}
