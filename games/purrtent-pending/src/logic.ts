/**
 * Pure rules for Purrtent Pending: follow the motion through old patent
 * machines. No DOM here, so it is easy to test.
 *
 * Each puzzle is two or three machines drawn from expired US patents. Every machine
 * has lettered parts: one you work (the start), a chain of parts the motion
 * passes through in order, and decoys that never move. The player lays out
 * the chain and runs it; the machine either works or jams at the first wrong
 * part, so a run says how far the motion got and nothing more.
 */
import { grade, SLOWEST_SOLVE } from "@purrhaps/play/grade";
import { countLabel, OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import { PAW } from "@purrhaps/theme";

export const MIN_MACHINES = 2;
export const MAX_MACHINES = 3;
export const MIN_LINKS = 2;
export const MAX_LINKS = 4;
export const MIN_DECOYS = 2;
/** Every machine brings three paws, so a puzzle of three machines has nine. */
export const PAWS_PER_MACHINE = 3;
export const MAX_PARTS = 8;
const PART_IDS = "ABCDEFGH";
const MAX_NAME_LENGTH = 32;
const MAX_TEXT_LENGTH = 160;
const MAX_IMAGE_LENGTH = 60_000;
const IMAGE_PATTERN = /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/;

export type Status = "playing" | "won" | "lost";

/** One lettered part, placed at x/y percent of the drawing. */
export interface Part {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface Machine {
  /** The cropped patent drawing, as a WebP data URL. */
  image: string;
  /** The title the patent was filed under. */
  title: string;
  /** US patent number as printed, e.g. "351,290". */
  patent: string;
  /** Year the patent was granted. */
  year: number;
  inventors: string;
  /** Which figures of the sheet are shown. */
  figure: string;
  /** What the player does to the start part, e.g. "Turn the crank". */
  action: string;
  /** What the machine does once the motion gets through, e.g. "grind the beans". */
  job: string;
  parts: Part[];
  /** The part the player works. */
  start: string;
  /** The parts the motion passes through after the start, in order. Every other part is a decoy that never moves. */
  chain: string[];
  /** One line on how it works, from the patent text. */
  note: string;
}

export interface Puzzle {
  machines: Machine[];
  /** Where the drawings and facts come from, shown in the review. */
  source: string;
}

/** One run of one machine: the parts laid out after the start. */
export interface Run {
  machine: number;
  links: string[];
}

export interface State {
  runs: Run[];
  /** Each machine's chain in progress, kept so a reload doesn't lose it. */
  drafts?: string[][];
}

function isText(s: unknown, max: number): s is string {
  return typeof s === "string" && s.trim() === s && s.length > 0 && s.length <= max && !/[\r\n]/.test(s);
}

const isPercent = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;

function isPart(p: unknown): p is Part {
  if (typeof p !== "object" || p === null) return false;
  const x = p as Record<string, unknown>;
  return typeof x.id === "string" && x.id.length === 1 && PART_IDS.includes(x.id) && isText(x.name, MAX_NAME_LENGTH) && isPercent(x.x) && isPercent(x.y);
}

/** Why a machine is malformed, or null when it is fine. */
export function machineProblem(m: unknown): string | null {
  if (typeof m !== "object" || m === null) return "not an object";
  const x = m as Record<string, unknown>;
  if (typeof x.image !== "string" || x.image.length > MAX_IMAGE_LENGTH || !IMAGE_PATTERN.test(x.image)) return "image must be a WebP data URL";
  for (const key of ["title", "inventors", "action", "job", "note"] as const) {
    if (!isText(x[key], MAX_TEXT_LENGTH)) return `${key} is missing`;
  }
  if (!isText(x.figure, MAX_NAME_LENGTH)) return "figure is missing";
  if (typeof x.patent !== "string" || !/^[1-9]\d{0,2}(,\d{3}){0,2}$/.test(x.patent)) return "patent must look like 351,290";
  if (!Number.isInteger(x.year) || (x.year as number) < 1790 || (x.year as number) > 2100) return "year is out of range";
  const parts = x.parts;
  if (!Array.isArray(parts) || parts.length > MAX_PARTS || !parts.every(isPart)) return "parts are malformed";
  const ids = parts.map((p) => p.id);
  if (new Set(ids).size !== ids.length) return "part ids repeat";
  if (new Set(parts.map((p) => p.name.toLowerCase())).size !== parts.length) return "part names repeat";
  if (typeof x.start !== "string" || !ids.includes(x.start)) return "start is not a part";
  const chain = x.chain;
  if (!Array.isArray(chain) || chain.length < MIN_LINKS || chain.length > MAX_LINKS) return `chain needs ${MIN_LINKS} to ${MAX_LINKS} parts`;
  if (!chain.every((c) => typeof c === "string" && ids.includes(c) && c !== x.start) || new Set(chain).size !== chain.length) {
    return "chain must use distinct parts other than the start";
  }
  if (parts.length - 1 - chain.length < MIN_DECOYS) return `needs at least ${MIN_DECOYS} decoys`;
  return null;
}

/** Why a puzzle is malformed, or null when it is fine. */
export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "not an object";
  const { machines, source } = p as Record<string, unknown>;
  if (!Array.isArray(machines) || machines.length < MIN_MACHINES || machines.length > MAX_MACHINES) {
    return `needs ${MIN_MACHINES} to ${MAX_MACHINES} machines`;
  }
  for (const [i, m] of machines.entries()) {
    const problem = machineProblem(m);
    if (problem) return `machine ${i + 1}: ${problem}`;
  }
  const ms = machines as Machine[];
  if (new Set(ms.map((m) => m.patent)).size !== ms.length) return "machines repeat a patent";
  if (new Set(ms.map((m) => m.image)).size !== ms.length) return "machines repeat a drawing";
  if (!isText(source, MAX_TEXT_LENGTH)) return "source is missing";
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

export function partOf(machine: Machine, id: string): Part | undefined {
  return machine.parts.find((p) => p.id === id);
}

/** Parts the player can lay out: everything but the start. */
export function choicesOf(machine: Machine): string[] {
  return machine.parts.map((p) => p.id).filter((id) => id !== machine.start);
}

export function decoysOf(machine: Machine): string[] {
  return choicesOf(machine).filter((id) => !machine.chain.includes(id));
}

/** How far the motion gets: the number of leading links that are right. */
export function reach(machine: Machine, links: readonly (string | null)[]): number {
  let n = 0;
  while (n < machine.chain.length && links[n] === machine.chain[n]) n++;
  return n;
}

export function works(machine: Machine, links: readonly (string | null)[]): boolean {
  return links.length === machine.chain.length && reach(machine, links) === machine.chain.length;
}

export interface Knowledge {
  /** The machine has run. */
  solved: boolean;
  /** Leading links every run so far has confirmed. */
  known: number;
  /** For each slot, parts that jammed there (so they are not that link). */
  jammed: string[][];
  /** Runs spent on this machine. */
  runs: number;
}

export function knowledgeOf(state: State, puzzle: Puzzle, machine: number): Knowledge {
  const m = puzzle.machines[machine]!;
  const jammed: string[][] = m.chain.map(() => []);
  let known = 0;
  let runs = 0;
  let solved = false;
  for (const run of state.runs) {
    if (run.machine !== machine) continue;
    runs++;
    const r = reach(m, run.links);
    known = Math.max(known, r);
    if (r === m.chain.length) solved = true;
    else {
      const part = run.links[r]!;
      if (!jammed[r]!.includes(part)) jammed[r]!.push(part);
    }
  }
  return { solved, known, jammed, runs };
}

export function isValidRun(run: unknown, puzzle: Puzzle): run is Run {
  if (typeof run !== "object" || run === null) return false;
  const { machine, links } = run as Record<string, unknown>;
  if (!Number.isInteger(machine) || (machine as number) < 0 || (machine as number) >= puzzle.machines.length) return false;
  const m = puzzle.machines[machine as number]!;
  const choices = choicesOf(m);
  return (
    Array.isArray(links) &&
    links.length === m.chain.length &&
    links.every((l) => typeof l === "string" && choices.includes(l)) &&
    new Set(links).size === links.length
  );
}

/** Running this layout would teach nothing: the machine already works, or this exact layout already ran. */
export function isWasted(run: Run, state: State, puzzle: Puzzle): boolean {
  if (knowledgeOf(state, puzzle, run.machine).solved) return true;
  return state.runs.some((r) => r.machine === run.machine && r.links.every((l, i) => l === run.links[i]));
}

export function solvedCount(state: State, puzzle: Puzzle): number {
  return puzzle.machines.filter((_, i) => knowledgeOf(state, puzzle, i).solved).length;
}

/** Paws for this puzzle: three per machine, never more than the host allows. */
export function pawsOf(puzzle: Puzzle, maxTries: number): number {
  return Math.min(maxTries, PAWS_PER_MACHINE * puzzle.machines.length);
}

/**
 * Machines that must work, when the paws run out, to clear the puzzle: more
 * than half of them. Random layouts get one of three working 17% of the time,
 * two under 2%.
 */
export function clearLine(machines: number): number {
  return Math.floor(machines / 2) + 1;
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  const solved = solvedCount(state, puzzle);
  if (solved === puzzle.machines.length) return "won";
  if (state.runs.length < pawsOf(puzzle, maxTries)) return "playing";
  return solved >= clearLine(puzzle.machines.length) ? "won" : "lost";
}

/** A fresh layout for a machine: the confirmed links, then blanks. */
export function startingDraft(state: State, puzzle: Puzzle, machine: number): string[] {
  const m = puzzle.machines[machine]!;
  return m.chain.slice(0, knowledgeOf(state, puzzle, machine).known);
}

/**
 * Tap a part: add it to the end of the layout, or take it out (and close the
 * gap) if it is already there. Confirmed links stay put, and a full layout
 * takes nothing more.
 */
export function togglePart(draft: readonly string[], part: string, machine: Machine, locked: number): string[] {
  if (part === machine.start || !choicesOf(machine).includes(part)) return [...draft];
  const at = draft.indexOf(part);
  if (at >= 0) return at < locked ? [...draft] : draft.filter((p) => p !== part);
  return draft.length < machine.chain.length ? [...draft, part] : [...draft];
}

/**
 * Every machine working: 100 on one run each, stepping down to 40 on the last
 * paw. Out of paws with more than half working: Cleared, below 40, more for
 * more machines. Fewer: 0.
 */
export function scoreOf(runs: number, paws: number, solved: number, machines: number): number {
  if (solved >= machines) {
    if (runs <= machines) return 100;
    return Math.round(100 - (60 * (runs - machines)) / Math.max(1, paws - machines));
  }
  const line = clearLine(machines);
  if (solved < line) return 0;
  return Math.max(1, Math.round(((SLOWEST_SOLVE - 1) * (solved - line + 1)) / (machines - line + 1)));
}

export interface Result {
  outcome: "won" | "lost";
  tries: number;
  score: number;
  perfect: boolean;
  scoreLabel: string;
  shareBody: string;
}

/** Emoji only (the host forwards only known share formats): one row per machine, a square per run. */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const rows = puzzle.machines.map((m, i) => {
    const runs = state.runs.filter((r) => r.machine === i);
    return `⚙️${runs.map((r) => (works(m, r.links) ? "🟪" : "⬛")).join("") || "⬜"}`;
  });
  const left = pawsOf(puzzle, maxTries) - state.runs.length;
  const won = statusOf(state, puzzle, maxTries) === "won";
  return [...rows, !won ? "😼" : left > 0 ? PAW.repeat(left) : "🙀"].join("\n");
}

export function resultOf(state: State, puzzle: Puzzle, maxTries: number): Result | null {
  const status = statusOf(state, puzzle, maxTries);
  if (status === "playing") return null;
  const tries = state.runs.length;
  const solved = solvedCount(state, puzzle);
  const count = puzzle.machines.length;
  const paws = pawsOf(puzzle, maxTries);
  const all = solved === count;
  return {
    ...grade({ score: scoreOf(tries, paws, solved, count), perfect: all && tries === count }),
    tries,
    // Every machine working: one run per machine is par, and the score comes
    // from runs over par. Otherwise the score comes from machines working.
    scoreLabel: all ? parLabel(tries, ["run", "runs"], count) : status === "won" ? countLabel(solved, count, "machines") : OUT_OF_TRIES,
    shareBody: shareBody(state, puzzle, maxTries),
  };
}

function isValidDraft(draft: unknown, machine: Machine): draft is string[] {
  const choices = choicesOf(machine);
  return (
    Array.isArray(draft) &&
    draft.length <= machine.chain.length &&
    draft.every((p) => typeof p === "string" && choices.includes(p)) &&
    new Set(draft).size === draft.length
  );
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const { runs, drafts } = (typeof saved === "object" && saved !== null ? saved : {}) as Record<string, unknown>;
  const state: State = { runs: [] };
  if (Array.isArray(runs)) {
    for (const r of runs as unknown[]) {
      if (statusOf(state, puzzle, maxTries) !== "playing") break;
      if (isValidRun(r, puzzle) && !isWasted(r, state, puzzle)) state.runs.push({ machine: r.machine, links: [...r.links] });
    }
  }
  if (statusOf(state, puzzle, maxTries) === "playing") {
    state.drafts = puzzle.machines.map((m, i) => {
      const saved = Array.isArray(drafts) ? (drafts as unknown[])[i] : undefined;
      const base = startingDraft(state, puzzle, i);
      // A saved layout must keep every confirmed link in place.
      return isValidDraft(saved, m) && base.every((p, j) => saved[j] === p) ? [...saved] : base;
    });
  }
  return state;
}
