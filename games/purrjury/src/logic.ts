/**
 * Pure rules for Purrjury. No DOM here, so it is easy to test.
 *
 * Something got knocked off the counter, and exactly one cat did it. Each cat
 * makes two statements. A truthful cat's statements are both true; a lying
 * cat's are both false. Some statements are about the scene ("I saw fur on
 * the curtain"), and the player can sniff a clue to learn whether it's really
 * there, for a paw. There are only par + 1 sniffs, never enough to sniff
 * everything. Then they accuse once: the culprit and every liar. Get it all
 * right to win.
 *
 * Every puzzle is checked by the solver (`worldsFitting`): the statements alone
 * must leave at least four answers open (so guessing fails), every clue
 * sniffed must leave exactly one, and par, the fewest sniffs that guarantee
 * one answer (`parOf`), must leave at least two clues unsniffed, so choosing
 * what to sniff matters.
 */
import { grade } from "@purrhaps/play/grade";
import { countLabel, OUT_OF_PAWS, parLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import type { CompleteResult } from "@purrhaps/sdk";

export const MIN_CATS = 4;
export const MAX_CATS = 5;
export const MIN_CLUES = 3;
export const MAX_CLUES = 5;
/** The statements alone must leave at least this many answers. */
export const MIN_OPEN = 4;

export type Claim =
  | { kind: "culprit"; cat: number; is: boolean }
  | { kind: "honest"; cat: number; is: boolean }
  | { kind: "clue"; clue: number; is: boolean }
  | { kind: "liars"; count: number };

export interface Clue {
  /** A noun phrase with no article, read as "I saw (no) …": "fur on the curtain". */
  text: string;
  there: boolean;
}

export interface Puzzle {
  /** What happened: "Someone knocked the vase off the counter." */
  scene: string;
  cats: string[];
  clues: Clue[];
  /** Two per cat, in cat order: statements[2i], statements[2i + 1] are cat i's. */
  statements: Claim[];
  culprit: number;
  liars: number[];
}

/** One possible answer: who did it, and who lies (bitmask). */
export interface Answer {
  culprit: number;
  liars: number;
}

export interface Notes {
  /** Per cat: true = lying, false = truthful, null = not marked yet. */
  lying: (boolean | null)[];
  culprit: number | null;
}

export interface State {
  sniffs: number[];
  accusation: Answer | null;
  /** The player's marks before accusing. Free, saved so a reload keeps them. */
  notes?: Notes;
}

export type Status = "playing" | "won" | "lost";

const bit = (mask: number, i: number) => ((mask >> i) & 1) === 1;
export const popcount = (m: number) => {
  let n = 0;
  for (let x = m; x; x >>= 1) n += x & 1;
  return n;
};

/** Is the claim true in this world? */
export function holds(claim: Claim, culprit: number, liars: number, there: (clue: number) => boolean): boolean {
  switch (claim.kind) {
    case "culprit":
      return (culprit === claim.cat) === claim.is;
    case "honest":
      return !bit(liars, claim.cat) === claim.is;
    case "clue":
      return there(claim.clue) === claim.is;
    case "liars":
      return popcount(liars) === claim.count;
  }
}

/** Every answer that fits the statements, given the clues known so far (clue → there?). */
export function worldsFitting(p: Puzzle, known: ReadonlyMap<number, boolean>): Answer[] {
  const n = p.cats.length;
  const unknown = p.clues.map((_, i) => i).filter((i) => !known.has(i));
  const seen = new Set<string>();
  const out: Answer[] = [];
  for (let culprit = 0; culprit < n; culprit++) {
    for (let liars = 0; liars < 1 << n; liars++) {
      for (let v = 0; v < 1 << unknown.length; v++) {
        const there = (c: number) => known.get(c) ?? bit(v, unknown.indexOf(c));
        const fits = p.statements.every((s, k) => holds(s, culprit, liars, there) === !bit(liars, Math.floor(k / 2)));
        if (fits) {
          const key = `${culprit}:${liars}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push({ culprit, liars });
          }
          break;
        }
      }
    }
  }
  return out;
}

export function knownClues(p: Puzzle, sniffs: readonly number[]): Map<number, boolean> {
  return new Map(sniffs.map((c) => [c, p.clues[c]!.there]));
}

const parCache = new WeakMap<Puzzle, number>();

/** Fewest sniffs that guarantee a single answer, whatever the clues turn out to be. */
export function parOf(p: Puzzle): number {
  let par = parCache.get(p);
  if (par === undefined) {
    par = computePar(p);
    parCache.set(p, par);
  }
  return par;
}

/**
 * Paws for the case: par sniffs, one spare, and one for the verdict. Sniffing
 * every clue is never possible (par leaves at least two unsniffed), so each
 * sniff has to be chosen.
 */
export function pawsFor(p: Puzzle, maxTries: number): number {
  return Math.min(maxTries, parOf(p) + 2);
}

function computePar(p: Puzzle): number {
  const clues = p.clues.map((_, i) => i);
  function need(known: Map<number, boolean>, depth: number): boolean {
    if (worldsFitting(p, known).length <= 1) return true;
    if (depth === 0) return false;
    return clues.some(
      (c) =>
        !known.has(c) &&
        [true, false].every((v) => {
          const next = new Map(known).set(c, v);
          // A clue value no world allows can't happen; skip it.
          return worldsFitting(p, next).length === 0 || need(next, depth - 1);
        }),
    );
  }
  for (let d = 0; d <= clues.length; d++) if (need(new Map(), d)) return d;
  return clues.length;
}

export function puzzleProblem(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null) return "puzzle must be an object";
  const p = raw as Puzzle;
  if (typeof p.scene !== "string" || !p.scene.trim() || p.scene.length > 90) return "scene must be 1–90 characters";
  if (!Array.isArray(p.cats) || p.cats.length < MIN_CATS || p.cats.length > MAX_CATS) return `cats must be ${MIN_CATS}–${MAX_CATS} names`;
  if (!p.cats.every((c) => typeof c === "string" && /^[A-Z][a-z]{1,9}$/.test(c))) return "cat names must be one capitalised word of 2–10 letters";
  if (new Set(p.cats).size !== p.cats.length) return "cat names must be different";
  if (!Array.isArray(p.clues) || p.clues.length < MIN_CLUES || p.clues.length > MAX_CLUES) return `clues must be ${MIN_CLUES}–${MAX_CLUES}`;
  for (const c of p.clues as unknown[]) {
    const clue = c as Partial<Clue> | null;
    if (!clue || typeof clue.text !== "string" || !/^[a-z][a-z ,'-]{2,40}$/.test(clue.text) || /^(a|an|the) /.test(clue.text) || typeof clue.there !== "boolean") {
      return "each clue needs a lowercase noun phrase with no article (3–41 characters) and whether it's there";
    }
  }
  const n = p.cats.length;
  if (!Array.isArray(p.statements) || p.statements.length !== 2 * n) return "every cat makes exactly two statements";
  for (const [k, s] of (p.statements as unknown[]).entries()) {
    const c = s as Partial<{ kind: string; cat: number; clue: number; is: boolean; count: number }> | null;
    const speaker = Math.floor(k / 2);
    const okCat = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
    const ok =
      c &&
      ((c.kind === "culprit" && okCat(c.cat) && typeof c.is === "boolean") ||
        (c.kind === "honest" && okCat(c.cat) && c.cat !== speaker && typeof c.is === "boolean") ||
        (c.kind === "clue" && Number.isInteger(c.clue) && c.clue! >= 0 && c.clue! < p.clues.length && typeof c.is === "boolean") ||
        (c.kind === "liars" && Number.isInteger(c.count) && c.count! >= 0 && c.count! <= n));
    if (!ok) return `statement ${k + 1} is not a valid claim`;
  }
  for (let i = 0; i < n; i++) {
    if (JSON.stringify(p.statements[2 * i]) === JSON.stringify(p.statements[2 * i + 1])) return `${p.cats[i]} says the same thing twice`;
  }
  if (!Number.isInteger(p.culprit) || p.culprit < 0 || p.culprit >= n) return "culprit must be one of the cats";
  if (!Array.isArray(p.liars) || !p.liars.every((i) => Number.isInteger(i) && i >= 0 && i < n) || new Set(p.liars).size !== p.liars.length) {
    return "liars must be a list of different cats";
  }
  const liars = p.liars.reduce((m, i) => m | (1 << i), 0);
  const there = (c: number) => p.clues[c]!.there;
  if (!p.statements.every((s, k) => holds(s, p.culprit, liars, there) === !bit(liars, Math.floor(k / 2)))) {
    return "the answer doesn't fit the statements: truthful cats must say true things, liars false ones";
  }
  if (!p.clues.some((_, c) => p.statements.some((s) => s.kind === "clue" && s.clue === c))) return "some statement must mention a clue";
  const all = worldsFitting(p, knownClues(p, p.clues.map((_, i) => i)));
  if (all.length !== 1) return "with every clue sniffed there must be exactly one answer";
  if (worldsFitting(p, new Map()).length < MIN_OPEN) return `the statements alone must leave at least ${MIN_OPEN} answers open`;
  // Choosing what to sniff must matter: sniffing everything can't be the only way.
  if (parOf(p) > p.clues.length - 2) return `par must leave at least two clues unsniffed (it is ${parOf(p)})`;
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

export const answerOf = (p: Puzzle): Answer => ({ culprit: p.culprit, liars: p.liars.reduce((m, i) => m | (1 << i), 0) });

/** Cats whose truthfulness the accusation got right. */
export function judgedRight(accusation: Answer, p: Puzzle): number {
  const wrong = accusation.liars ^ answerOf(p).liars;
  return p.cats.filter((_, i) => ((wrong >> i) & 1) === 0).length;
}

/**
 * The right culprit and every liar wins outright. The right culprit with one
 * cat misjudged is close: it clears the case, Cleared. Random verdicts are close
 * or right about 4% of the time; the right culprit alone, 20%, so that isn't enough.
 */
export function verdictOf(accusation: Answer, p: Puzzle): "right" | "close" | "wrong" {
  if (accusation.culprit !== answerOf(p).culprit) return "wrong";
  const right = judgedRight(accusation, p);
  return right === p.cats.length ? "right" : right === p.cats.length - 1 ? "close" : "wrong";
}

/** The score for a close verdict: Cleared. */
export const CLOSE_SCORE = 20;

export function statusOf(state: State, p: Puzzle): Status {
  if (!state.accusation) return "playing";
  return verdictOf(state.accusation, p) === "wrong" ? "lost" : "won";
}

export type SniffProblem = "over" | "clue" | "sniffed" | "paws" | null;

/** Sniffs are capped at par + 1; the last paw is kept for the accusation. */
export function sniffProblem(state: State, p: Puzzle, maxTries: number, clue: number): SniffProblem {
  if (statusOf(state, p) !== "playing") return "over";
  if (!Number.isInteger(clue) || clue < 0 || clue >= p.clues.length) return "clue";
  if (state.sniffs.includes(clue)) return "sniffed";
  if (state.sniffs.length >= pawsFor(p, maxTries) - 1) return "paws";
  return null;
}

export function sniff(state: State, p: Puzzle, maxTries: number, clue: number): State {
  if (sniffProblem(state, p, maxTries, clue)) return state;
  return { sniffs: [...state.sniffs, clue], accusation: null };
}

export function accuse(state: State, p: Puzzle, answer: Answer): State {
  if (statusOf(state, p) !== "playing") return state;
  if (!Number.isInteger(answer.culprit) || answer.culprit < 0 || answer.culprit >= p.cats.length) return state;
  if (!Number.isInteger(answer.liars) || answer.liars < 0 || answer.liars >= 1 << p.cats.length) return state;
  return { sniffs: [...state.sniffs], accusation: { culprit: answer.culprit, liars: answer.liars } };
}

/** Attempts model: par is Purrfect; the one spare sniff drops the case to Good. */
export function scoreFor(sniffs: number, par: number): number {
  return Math.max(40, 100 - 35 * Math.max(0, sniffs - par));
}

export function shareBody(state: State, p: Puzzle): string {
  const verdict = state.accusation ? verdictOf(state.accusation, p) : "wrong";
  const sniffs = state.sniffs.map(() => SHARE_EMOJI.near).join("");
  const mark = verdict === "right" ? SHARE_EMOJI.hit : verdict === "close" ? SHARE_EMOJI.near : SHARE_EMOJI.miss;
  return `${PAW} ${p.cats.length} suspects, Purrfect in ${parOf(p)} sniffs\n${sniffs}${mark}`;
}

export function resultOf(state: State, p: Puzzle, maxTries: number): CompleteResult | null {
  if (!state.accusation) return null;
  const n = state.sniffs.length;
  const tries = Math.min(maxTries, n + 1);
  const share = shareBody(state, p);
  const verdict = verdictOf(state.accusation, p);
  if (verdict === "wrong") return { ...grade({ score: 0 }), tries, shareBody: share, scoreLabel: OUT_OF_PAWS };
  // A close verdict scores from the cats judged right; a right one from the sniffs.
  if (verdict === "close") {
    return { ...grade({ score: CLOSE_SCORE }), tries, shareBody: share, scoreLabel: countLabel(judgedRight(state.accusation, p), p.cats.length, "cats right") };
  }
  const par = parOf(p);
  return { ...grade({ score: scoreFor(n, par) }), tries, shareBody: share, scoreLabel: parLabel(n, ["sniff", "sniffs"], par) };
}

export function restoreState(saved: unknown, p: Puzzle, maxTries: number): State {
  const s = saved as Partial<State> | null;
  let state: State = { sniffs: [], accusation: null };
  for (const c of Array.isArray(s?.sniffs) ? (s.sniffs as unknown[]) : []) {
    const next = sniff(state, p, maxTries, c as number);
    if (next === state) break;
    state = next;
  }
  const a = s?.accusation as Partial<Answer> | null | undefined;
  if (a && typeof a.culprit === "number" && typeof a.liars === "number") state = accuse(state, p, { culprit: a.culprit, liars: a.liars });
  const n = s?.notes as Partial<Notes> | undefined;
  if (
    n &&
    Array.isArray(n.lying) &&
    n.lying.length === p.cats.length &&
    n.lying.every((x) => x === null || typeof x === "boolean") &&
    (n.culprit === null || (Number.isInteger(n.culprit) && n.culprit! >= 0 && n.culprit! < p.cats.length))
  ) {
    state = { ...state, notes: { lying: [...n.lying], culprit: n.culprit ?? null } };
  }
  return state;
}

/** How a claim reads, spoken by `speaker`. */
export function sentence(p: Puzzle, speaker: number, c: Claim): string {
  const who = (i: number) => (i === speaker ? "I" : p.cats[i]!);
  const words = ["none", "one", "two", "three", "four", "five"];
  switch (c.kind) {
    case "culprit":
      return c.is ? `${who(c.cat)} did it.` : `${who(c.cat)} didn't do it.`;
    case "honest":
      return c.is ? `${p.cats[c.cat]} is telling the truth.` : `${p.cats[c.cat]} is lying.`;
    case "clue":
      return c.is ? `I saw ${p.clues[c.clue]!.text}.` : `I saw no ${p.clues[c.clue]!.text}.`;
    case "liars":
      return c.count === 0 ? "None of us is lying." : `Exactly ${words[c.count]} of us ${c.count === 1 ? "is" : "are"} lying.`;
  }
}

/** The how-to-play demo (not a real puzzle). */
export const DEMO: Puzzle = {
  scene: "Someone knocked the plant pot off the shelf.",
  cats: ["Tofu", "Clementine", "Rascal", "Nori"],
  clues: [
    { text: "soil on the sofa", there: true },
    { text: "paw prints on the shelf", there: false },
    { text: "leaves in the water bowl", there: true },
  ],
  statements: [
    { kind: "culprit", cat: 2, is: true },
    { kind: "clue", clue: 0, is: true },
    { kind: "culprit", cat: 2, is: false },
    { kind: "clue", clue: 1, is: true },
    { kind: "honest", cat: 0, is: false },
    { kind: "clue", clue: 2, is: false },
    { kind: "culprit", cat: 3, is: true },
    { kind: "honest", cat: 1, is: true },
  ],
  culprit: 2,
  liars: [1, 2, 3],
};
