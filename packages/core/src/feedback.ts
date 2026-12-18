/**
 * Playtest feedback. Every game counts as a keep unless a tester says
 * otherwise: the host's results screen shows a small "Something off?" control
 * that opens a short negative-feedback form. Answers stay on the device, and
 * "Send" opens a prefilled GitHub issue (.github/ISSUE_TEMPLATE/game-feedback.yml).
 * `pnpm feedback` reads those issues back (see feedback-report.ts).
 *
 * The field ids and labels below are the contract with the issue form: GitHub
 * prefills a form field from the query parameter named after its `id`, and
 * renders the submitted issue body as `### <label>` sections.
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

/** Longest note the panel accepts, in characters. */
export const FEEDBACK_NOTE_MAX = 1000;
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
  /** When the tester last opened the prefilled GitHub issue. */
  sentAt?: string;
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

/** Cut a note to FEEDBACK_NOTE_MAX characters and the URL budget, never splitting a character. */
export function fitFeedbackNote(note: string): string {
  const chars = Array.from(note).slice(0, FEEDBACK_NOTE_MAX);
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
 * URL of a new issue on `repo` (owner/name) using the feedback form, prefilled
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
  set("note", fitFeedbackNote((answers.note ?? "").trim()));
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
  const { puzzleNumber, slot, level, gameId, gameVersion, updatedAt, sentAt, problems, verdict, note } = json;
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
    ...(typeof sentAt === "string" ? { sentAt } : {}),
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
