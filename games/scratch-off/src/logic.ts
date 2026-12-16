/** Pure rules for Scratch Off. No DOM here, so it is easy to test. */
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

/**
 * A puzzle is a real Wikipedia intro written with two kinds of redaction:
 *   {word}      a paw sticker the player may scratch off (costs a paw)
 *   {{word}}    a mention of the answer, locked until the game ends
 */
export interface Puzzle {
  text: string;
  /** The article title, shown in the results review. */
  answer: string;
  /** Other names that also count as correct (case, accents and punctuation are ignored anyway). */
  aliases: string[];
  source: Source;
}

/** CC BY-SA attribution for the paragraph, shown once the game is over. */
export interface Source {
  title: string;
  url: string;
  revisionId: number;
  /** YYYY-MM-DD of that revision. */
  revisionDate: string;
  license: string;
  licenseUrl: string;
  /** How the text was changed, e.g. "First three sentences; words covered with stickers." */
  changes: string;
}

export type Token =
  | { kind: "text"; text: string }
  | { kind: "blank"; text: string; index: number }
  | { kind: "answer"; text: string };

export interface Board {
  puzzle: Puzzle;
  tokens: Token[];
  /** The hidden word of each blank, in reading order. */
  blanks: string[];
}

export type Action = { kind: "scratch"; blank: number } | { kind: "pounce"; guess: string };

export interface State {
  actions: Action[];
}

export type Status = "playing" | "won" | "lost";

const MAX_TEXT = 2000;
const MAX_NAME = 80;
export const MAX_GUESS = 80;
const MIN_BLANKS = 3;
const MAX_BLANKS = 40;

const isStr = (s: unknown, max: number): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= max;

/** Split the markup into tokens, or null if it is malformed (stray or nested braces). */
export function tokenize(text: string): Token[] | null {
  const tokens: Token[] = [];
  const re = /\{\{([^{}]+)\}\}|\{([^{}]+)\}/g;
  let last = 0;
  let blanks = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const before = text.slice(last, m.index);
    if (/[{}]/.test(before)) return null;
    if (before) tokens.push({ kind: "text", text: before });
    const [, answer, blank] = m;
    if (answer !== undefined) {
      if (!answer.trim()) return null;
      tokens.push({ kind: "answer", text: answer });
    } else if (blank !== undefined) {
      if (!blank.trim()) return null;
      tokens.push({ kind: "blank", text: blank, index: blanks++ });
    }
    last = m.index + m[0].length;
  }
  const rest = text.slice(last);
  if (/[{}]/.test(rest)) return null;
  if (rest) tokens.push({ kind: "text", text: rest });
  return tokens;
}

function isSource(s: unknown): s is Source {
  if (typeof s !== "object" || s === null) return false;
  const x = s as Record<string, unknown>;
  return (
    isStr(x.title, 200) &&
    isStr(x.url, 300) &&
    (x.url as string).startsWith("https://") &&
    Number.isSafeInteger(x.revisionId) &&
    (x.revisionId as number) > 0 &&
    typeof x.revisionDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.revisionDate) &&
    isStr(x.license, 60) &&
    isStr(x.licenseUrl, 300) &&
    (x.licenseUrl as string).startsWith("https://") &&
    isStr(x.changes, 200)
  );
}

/** Validate an untrusted puzzle payload and prepare it for play. */
export function parsePuzzle(p: unknown): Board | null {
  if (typeof p !== "object" || p === null) return null;
  const x = p as Record<string, unknown>;
  if (!isStr(x.text, MAX_TEXT) || !isStr(x.answer, MAX_NAME) || !isSource(x.source)) return null;
  if (!Array.isArray(x.aliases) || x.aliases.length > 30 || !x.aliases.every((a) => isStr(a, MAX_NAME))) return null;
  if (!normalize(x.answer)) return null;
  const tokens = tokenize(x.text);
  if (!tokens) return null;
  const blanks = tokens.flatMap((t) => (t.kind === "blank" ? [t.text] : []));
  if (blanks.length < MIN_BLANKS || blanks.length > MAX_BLANKS) return null;
  if (!tokens.some((t) => t.kind === "answer")) return null;
  const puzzle: Puzzle = {
    text: x.text,
    answer: x.answer,
    aliases: [...(x.aliases as string[])],
    source: { ...(x.source as Source) },
  };
  return { puzzle, tokens, blanks };
}

/** Lowercase, strip accents and punctuation, drop a leading article. */
export function normalize(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’ʼ`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(the|a|an) /, "");
}

const compact = (s: string) => normalize(s).replace(/ /g, "");

/** Optimal string alignment distance (Levenshtein plus adjacent swaps). */
export function editDistance(a: string, b: string): number {
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  const at = (i: number, j: number) => rows[i]?.[j] ?? Infinity;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, at(i - 2, j - 2) + 1);
      rows[i]![j] = d;
    }
  }
  return at(a.length, b.length);
}

/** Typos forgiven: none for short names, one from six letters, two from twelve. */
function typoAllowance(length: number): number {
  return length >= 12 ? 2 : length >= 6 ? 1 : 0;
}

export function acceptedNames(puzzle: Puzzle): string[] {
  return [puzzle.answer, ...puzzle.aliases];
}

/** Forgiving match: ignores case, accents, punctuation, spacing, "the", a plural s, and small typos. */
export function isMatch(guess: string, puzzle: Puzzle): boolean {
  const g = compact(guess);
  if (!g) return false;
  return acceptedNames(puzzle).some((name) => {
    const c = compact(name);
    if (!c) return false;
    if (g === c || g === `${c}s` || g === `${c}es`) return true;
    return editDistance(g, c) <= typoAllowance(c.length);
  });
}

export const scratchedBlanks = (state: State): number[] =>
  state.actions.flatMap((a) => (a.kind === "scratch" ? [a.blank] : []));

export const pounces = (state: State): string[] => state.actions.flatMap((a) => (a.kind === "pounce" ? [a.guess] : []));

export function statusOf(state: State, board: Board, maxTries: number): Status {
  if (pounces(state).some((g) => isMatch(g, board.puzzle))) return "won";
  return state.actions.length >= maxTries ? "lost" : "playing";
}

export const livesLeft = (state: State, maxTries: number) => Math.max(0, maxTries - state.actions.length);

export type ScratchCheck = "ok" | "over" | "last-paw" | "already" | "invalid";

/** Scratching can't spend the last paw: that one is saved for a pounce. */
export function checkScratch(state: State, board: Board, maxTries: number, blank: number): ScratchCheck {
  if (statusOf(state, board, maxTries) !== "playing") return "over";
  if (!Number.isInteger(blank) || blank < 0 || blank >= board.blanks.length) return "invalid";
  if (scratchedBlanks(state).includes(blank)) return "already";
  if (livesLeft(state, maxTries) <= 1) return "last-paw";
  return "ok";
}

export type PounceCheck = "ok" | "over" | "empty" | "repeat" | "too-long";

/** Blank or repeated guesses are turned away before they cost a paw. */
export function checkPounce(state: State, board: Board, maxTries: number, guess: string): PounceCheck {
  if (statusOf(state, board, maxTries) !== "playing") return "over";
  if (guess.length > MAX_GUESS) return "too-long";
  const g = compact(guess);
  if (!g) return "empty";
  if (pounces(state).some((p) => compact(p) === g)) return "repeat";
  return "ok";
}

export interface Score {
  /** 0..100: a pounce before any scratch is 100, stepping down to 40 on the last paw; missing it is 0. */
  score: number;
  /** Won with the very first paw: no scratches, no wrong pounces. */
  perfect: boolean;
  /** Single line, spoiler-free, e.g. "Pounced in 3/5 · 2 scratches". */
  scoreLabel: string;
}

/** Attempts model from the Purrhaps Game Standard. Any correct pounce within the paws is a pass. */
export function scoreOf(state: State, board: Board, maxTries: number): Score {
  const status = statusOf(state, board, maxTries);
  const used = state.actions.length;
  if (status !== "won") return { score: 0, perfect: false, scoreLabel: `Out of paws · X/${maxTries}` };
  const score = maxTries <= 1 ? 100 : Math.round(40 + (60 * (maxTries - used)) / (maxTries - 1));
  const scratches = scratchedBlanks(state).length;
  const detail =
    scratches === 0 ? (used === 1 ? "no scratches!" : "no scratches") : `${scratches} ${scratches === 1 ? "scratch" : "scratches"}`;
  return { score, perfect: used === 1, scoreLabel: `Pounced in ${used}/${maxTries} · ${detail}` };
}

/**
 * Cat-themed and spoiler-free: the paragraph's stickers in reading order (🐾 still stuck on,
 * 🟧 scratched off), then one square per pounce. Which words were scratched stays secret.
 *
 *   🐾🐾🟧🐾🐾🐾🟧🐾🐾🐾🐾🐾
 *   Pounces ⬛🟪
 */
export function shareBody(state: State, board: Board, maxTries: number): string {
  const scratched = new Set(scratchedBlanks(state));
  const stickers = board.blanks.map((_, i) => (scratched.has(i) ? SHARE_EMOJI.near : PAW)).join("");
  const marks = pounces(state)
    .map((g) => (isMatch(g, board.puzzle) ? SHARE_EMOJI.hit : SHARE_EMOJI.miss))
    .join("");
  const lost = statusOf(state, board, maxTries) === "lost";
  return `${stickers}\nPounces ${marks || "none"}${lost ? " 😿" : ""}`;
}

/** Everything the host needs once the game is over. */
export function resultOf(state: State, board: Board, maxTries: number): CompleteResult {
  return {
    outcome: statusOf(state, board, maxTries) === "won" ? "won" : "lost",
    tries: Math.max(1, state.actions.length),
    shareBody: shareBody(state, board, maxTries),
    ...scoreOf(state, board, maxTries),
  };
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, board: Board, maxTries: number): State {
  const actions = (saved as State | null)?.actions;
  const state: State = { actions: [] };
  if (!Array.isArray(actions)) return state;
  for (const a of actions as unknown[]) {
    if (statusOf(state, board, maxTries) !== "playing") break;
    if (typeof a !== "object" || a === null) continue;
    const x = a as Record<string, unknown>;
    if (x.kind === "scratch" && typeof x.blank === "number" && checkScratch(state, board, maxTries, x.blank) === "ok") {
      state.actions.push({ kind: "scratch", blank: x.blank });
    } else if (x.kind === "pounce" && typeof x.guess === "string" && checkPounce(state, board, maxTries, x.guess) === "ok") {
      state.actions.push({ kind: "pounce", guess: x.guess.trim() });
    }
  }
  return state;
}

/**
 * Content check: the answer must not show through the visible text or hide inside a scratchable
 * blank, or the puzzle gives itself away. Returns the offending names (empty when clean).
 */
export function leaks(board: Board): string[] {
  const visible = ` ${normalize(board.tokens.map((t) => (t.kind === "text" ? t.text : " | ")).join(""))} `;
  const blanks = board.blanks.map((b) => ` ${normalize(b)} `);
  return acceptedNames(board.puzzle).filter((name) => {
    const n = ` ${normalize(name)} `;
    return visible.includes(n) || blanks.some((b) => b.includes(n));
  });
}
