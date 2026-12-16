/**
 * Playtest feedback. After finishing a game a tester rates it on the host's
 * results screen; the answers stay on the device, and "Send" opens a
 * prefilled GitHub issue (.github/ISSUE_TEMPLATE/game-feedback.yml).
 * `pnpm feedback` reads those issues back (see feedback-report.ts).
 *
 * The field ids and labels below are the contract with the issue form: GitHub
 * prefills a form field from the query parameter named after its `id`, and
 * renders the submitted issue body as `### <label>` sections.
 */
import { PUZZLES_PER_DAY } from "./queue";
import { type KeyValueStore, type Outcome, puzzleKey, slotOf } from "./results";

export type FunRating = 1 | 2 | 3 | 4 | 5;
export const FUN_RATINGS: readonly FunRating[] = [1, 2, 3, 4, 5];
export const FUN_LABELS: Record<FunRating, string> = {
  1: "Not fun",
  2: "Meh",
  3: "OK",
  4: "Fun",
  5: "Loved it",
};

export type Difficulty = "too-easy" | "about-right" | "too-hard";
export const DIFFICULTIES: readonly Difficulty[] = ["too-easy", "about-right", "too-hard"];
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  "too-easy": "Too easy",
  "about-right": "About right",
  "too-hard": "Too hard",
};

export type Verdict = "keep" | "fix" | "cut";
export const VERDICTS: readonly Verdict[] = ["keep", "fix", "cut"];
export const VERDICT_LABELS: Record<Verdict, string> = { keep: "Keep", fix: "Fix", cut: "Cut" };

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
  verdict: { id: "verdict", label: "Verdict" },
  fun: { id: "fun", label: "Fun (1-5)" },
  again: { id: "again", label: "Play again tomorrow?" },
  difficulty: { id: "difficulty", label: "Difficulty" },
  rulesClear: { id: "rules", label: "Rules clear?" },
  note: { id: "note", label: "Note" },
  gameId: { id: "game", label: "Game id" },
  gameTitle: { id: "game_title", label: "Game" },
  gameVersion: { id: "version", label: "Game version" },
  puzzleNumber: { id: "puzzle", label: "Puzzle number" },
  outcome: { id: "outcome", label: "Outcome" },
  resultLabel: { id: "result", label: "Result" },
  score: { id: "score", label: "Score (0-100)" },
  siteCommit: { id: "commit", label: "Site commit" },
} as const;

export type FeedbackFieldKey = keyof typeof FEEDBACK_FIELDS;

/** What a tester answers. Everything is optional until they send it. */
export interface FeedbackAnswers {
  fun?: FunRating;
  again?: boolean;
  difficulty?: Difficulty;
  rulesClear?: boolean;
  verdict?: Verdict;
  note?: string;
}

export type CompleteFeedbackAnswers = Required<Omit<FeedbackAnswers, "note">> & Pick<FeedbackAnswers, "note">;

/** Feedback for one finished puzzle, as kept on the device. */
export interface SavedFeedback extends FeedbackAnswers {
  puzzleNumber: number;
  /** Which of the day's puzzles (1..3); absent means 1. */
  slot?: number;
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
  puzzleNumber: number;
  outcome: Outcome;
  /** The game's own result headline (its spoiler-free scoreLabel). */
  resultLabel: string;
  /** Normalized 0..100 score. */
  score: number;
  /** Commit the site was built from, when known. */
  siteCommit?: string;
}

/** True once every quick question has an answer (the note stays optional). */
export function isFeedbackComplete(answers: FeedbackAnswers): answers is CompleteFeedbackAnswers {
  return (
    answers.fun !== undefined &&
    answers.again !== undefined &&
    answers.difficulty !== undefined &&
    answers.rulesClear !== undefined &&
    answers.verdict !== undefined
  );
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

const yesNo = (v: boolean) => (v ? "Yes" : "No");
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** Title convention: `[feedback] <game-id> #<puzzle>: <Verdict>, fun <n>/5`. */
export function feedbackIssueTitle(answers: CompleteFeedbackAnswers, context: FeedbackContext): string {
  return `[${FEEDBACK_LABEL}] ${context.gameId} #${context.puzzleNumber}: ${VERDICT_LABELS[answers.verdict]}, fun ${answers.fun}/5`;
}

/**
 * URL of a new issue on `repo` (owner/name) using the feedback form, prefilled
 * with the answers and context. It never sets `labels`: GitHub answers 404 when
 * someone without triage rights passes it, and the form applies the label itself.
 */
export function feedbackIssueUrl(repo: string, answers: CompleteFeedbackAnswers, context: FeedbackContext): string {
  if (!REPO.test(repo)) throw new Error(`Invalid feedback repository: ${repo}`);
  const f = FEEDBACK_FIELDS;
  const params = new URLSearchParams({ template: FEEDBACK_TEMPLATE, title: feedbackIssueTitle(answers, context) });
  const set = (key: FeedbackFieldKey, value: string) => {
    if (value) params.set(f[key].id, value);
  };
  set("verdict", VERDICT_LABELS[answers.verdict]);
  set("fun", `${answers.fun}/5`);
  set("again", yesNo(answers.again));
  set("difficulty", DIFFICULTY_LABELS[answers.difficulty]);
  set("rulesClear", yesNo(answers.rulesClear));
  set("note", fitFeedbackNote((answers.note ?? "").trim()));
  set("gameId", context.gameId);
  set("gameTitle", context.gameTitle);
  set("gameVersion", context.gameVersion);
  set("puzzleNumber", String(context.puzzleNumber));
  set("outcome", context.outcome === "won" ? "Won" : "Lost");
  set("resultLabel", context.resultLabel);
  set("score", String(context.score));
  set("siteCommit", context.siteCommit ?? "");
  return `https://github.com/${repo}/issues/new?${params.toString()}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const isFun = (v: unknown): v is FunRating => FUN_RATINGS.includes(v as FunRating);
const isDifficulty = (v: unknown): v is Difficulty => DIFFICULTIES.includes(v as Difficulty);
const isVerdict = (v: unknown): v is Verdict => VERDICTS.includes(v as Verdict);

/** Validate stored JSON into SavedFeedback, dropping unknown or malformed answers. */
export function parseSavedFeedback(json: unknown): SavedFeedback | null {
  if (!isRecord(json)) return null;
  const { puzzleNumber, slot, gameId, gameVersion, updatedAt, sentAt, fun, again, difficulty, rulesClear, verdict, note } =
    json;
  if (!Number.isInteger(puzzleNumber) || (puzzleNumber as number) < 1) return null;
  if (slot !== undefined && !(Number.isInteger(slot) && (slot as number) >= 1 && (slot as number) <= PUZZLES_PER_DAY)) return null;
  if (typeof gameId !== "string" || typeof gameVersion !== "string" || typeof updatedAt !== "string") return null;
  return {
    puzzleNumber: puzzleNumber as number,
    ...(slot !== undefined && slot !== 1 ? { slot: slot as number } : {}),
    gameId,
    gameVersion,
    updatedAt,
    ...(typeof sentAt === "string" ? { sentAt } : {}),
    ...(isFun(fun) ? { fun } : {}),
    ...(typeof again === "boolean" ? { again } : {}),
    ...(isDifficulty(difficulty) ? { difficulty } : {}),
    ...(typeof rulesClear === "boolean" ? { rulesClear } : {}),
    ...(isVerdict(verdict) ? { verdict } : {}),
    ...(typeof note === "string" ? { note: fitFeedbackNote(note) } : {}),
  };
}

/** Playtest feedback kept on the device, one entry per puzzle (number and slot, keyed like results). */
export class FeedbackStore {
  constructor(
    private readonly store: KeyValueStore,
    private readonly key = "dg:v2:feedback",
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

  save(feedback: SavedFeedback): SavedFeedback {
    const clean = parseSavedFeedback(feedback);
    if (!clean) throw new Error("Invalid feedback");
    const map = this.readMap();
    map[puzzleKey(clean.puzzleNumber, slotOf(clean))] = clean;
    this.store.setItem(this.key, JSON.stringify(map));
    return clean;
  }
}
