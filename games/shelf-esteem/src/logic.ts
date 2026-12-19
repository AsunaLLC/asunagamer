/**
 * Pure rules for Shelf Esteem. No DOM here, so it is easy to test.
 *
 * Mewtex shows its shelf (3 shelves of 4 cubbies) once, for a few seconds.
 * Then the cat knocks everything onto the floor and drags in a few things
 * that were never on the shelf. The player drags the right things back into
 * the right cubbies and checks the shelf, which costs a paw. Each placed thing
 * comes back as right cubby (it locks), right shelf, or wrong (another shelf,
 * or never on the shelf at all: the player can't tell which). Restore the
 * whole shelf within four checks. The score rewards what was remembered
 * outright: each thing earns less the later it lands.
 *
 * Design notes (from the difficulty simulation, see difficulty.test.ts):
 * - Decoys are what make memory necessary. Without them a player who never
 *   looks can still sort the things into cubbies from the marks alone.
 * - The win is the whole shelf, not a count: "6 of 8 back by the last check"
 *   let a random player win 10% and a casual glance 80%, because the marks
 *   alone recover most things in four checks.
 * - "Wrong" covers both "other shelf" and "never there", so one check can't
 *   expose every decoy.
 * - Some decoys are colour twins of real things, so remembering "a mug, top
 *   shelf" isn't enough: which mug?
 */
import { bandScore, grade } from "@purrhaps/play/grade";
import { percentLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const ROWS = 3;
export const COLS = 4;
export const CUBBIES = ROWS * COLS;
export const MIN_THINGS = 6;
export const MAX_THINGS = 9;
export const MIN_DECOYS = 2;
/** Everything on the floor at once: things plus decoys. */
export const MAX_FLOOR = 12;
export const MIN_SECONDS = 8;
export const MAX_SECONDS = 30;
/** Credit for a thing by the check it first sat right on: 1st, 2nd, 3rd, 4th (and later). */
export const CREDIT = [1, 0.5, 0.25, 0.1] as const;

export const KINDS = {
  mug: "cat mug",
  yarn: "ball of yarn",
  catnip: "catnip pot",
  bowl: "food bowl",
  clock: "alarm clock",
  fish: "toy fish",
  bell: "collar bell",
  brush: "brush",
  sock: "sock",
  teapot: "teapot",
  mouse: "toy mouse",
  vase: "vase",
  feather: "feather wand",
  post: "scratching post",
  milk: "milk carton",
  box: "cardboard box",
} as const;
export type Kind = keyof typeof KINDS;

/** Colours, each with its own finish so twins never differ by colour alone. */
export const COLORS = {
  tangerine: "orange",
  pink: "pink spotted",
  purple: "purple striped",
  lilac: "lilac",
} as const;
export type Color = keyof typeof COLORS;

export type Status = "playing" | "won" | "lost";
export type Mark = "right" | "shelf" | "wrong";

/** The payload. Things are `<kind>-<color>` ids, e.g. "mug-pink". */
export interface Puzzle {
  /** How long the one look at the shelf lasts. */
  seconds: number;
  /** ROWS shelves of COLS cubbies, top shelf first; null is an empty cubby. */
  shelf: (string | null)[][];
  /** Things the cat drags in that were never on the shelf. */
  decoys: string[];
}

/** Cubby index → thing id, or null when empty. Always CUBBIES long. */
export type Layout = (string | null)[];

export interface Board {
  seconds: number;
  /** How many things were on the shelf. */
  things: number;
  /** The real shelf, flat (cubby index → thing). */
  shelf: Layout;
  /** Thing → its cubby. Decoys have none. */
  home: ReadonlyMap<string, number>;
  /** Every thing and decoy, in the order they land on the floor. */
  floor: string[];
}

export interface State {
  /** The one look has started. It is never shown again, even after a reload. */
  looked: boolean;
  /** The shelf as it was at each check. */
  checks: Layout[];
  /** The shelf being arranged now. */
  draft: Layout;
}

export const rowOf = (c: number) => Math.floor(c / COLS);
export const colOf = (c: number) => c % COLS;

export function parseThing(id: string): { kind: Kind; color: Color } | null {
  const at = id.lastIndexOf("-");
  const kind = id.slice(0, at);
  const color = id.slice(at + 1);
  if (at < 1 || !Object.hasOwn(KINDS, kind) || !Object.hasOwn(COLORS, color)) return null;
  return { kind: kind as Kind, color: color as Color };
}

/** "pink spotted mug". */
export function nameOf(id: string): string {
  const t = parseThing(id);
  return t ? `${COLORS[t.color]} ${KINDS[t.kind]}` : id;
}

export function shelfName(row: number): string {
  return ["top shelf", "middle shelf", "bottom shelf"][row] ?? `shelf ${row + 1}`;
}

/** Why a payload is unusable, or null if it's fine. */
export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const { seconds, shelf, decoys } = p as Puzzle;
  if (!Number.isInteger(seconds) || seconds < MIN_SECONDS || seconds > MAX_SECONDS) {
    return `seconds must be a whole number from ${MIN_SECONDS} to ${MAX_SECONDS}`;
  }
  if (!Array.isArray(shelf) || shelf.length !== ROWS || !shelf.every((r) => Array.isArray(r) && r.length === COLS)) {
    return `shelf must be ${ROWS} shelves of ${COLS} cubbies`;
  }
  if (!Array.isArray(decoys)) return "decoys must be a list";
  const flat = (shelf as unknown[][]).flat();
  if (!flat.every((x) => x === null || typeof x === "string")) return "each cubby must hold a thing id or null";
  if (!(decoys as unknown[]).every((x) => typeof x === "string")) return "each decoy must be a thing id";
  const things = flat.filter((x): x is string => x !== null);
  const all = [...things, ...decoys];
  const unknown = all.find((id) => parseThing(id) === null);
  if (unknown !== undefined) return `unknown thing "${unknown}"`;
  if (new Set(all).size !== all.length) return "every thing and decoy must be different";
  if (things.length < MIN_THINGS || things.length > MAX_THINGS) return `the shelf must hold ${MIN_THINGS}–${MAX_THINGS} things`;
  if (decoys.length < MIN_DECOYS) return `there must be at least ${MIN_DECOYS} decoys`;
  if (all.length > MAX_FLOOR) return `at most ${MAX_FLOOR} things fit on the floor`;
  if (!(shelf as (string | null)[][]).every((row) => row.some((x) => x !== null))) return "every shelf must hold something";
  const realKinds = new Set(things.map((id) => parseThing(id)!.kind));
  if (!decoys.some((id) => realKinds.has(parseThing(id)!.kind))) return "at least one decoy must be a colour twin of a thing on the shelf";
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

/** FNV-1a, so the floor order is the same for everyone and on every reload. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function boardOf(puzzle: Puzzle): Board {
  const shelf: Layout = puzzle.shelf.flat();
  const home = new Map<string, number>();
  shelf.forEach((id, c) => {
    if (id !== null) home.set(id, c);
  });
  const floor = [...home.keys(), ...puzzle.decoys];
  const r = seeded(hash(floor.join(",")));
  for (let i = floor.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [floor[i], floor[j]] = [floor[j]!, floor[i]!];
  }
  return { seconds: puzzle.seconds, things: home.size, shelf, home, floor };
}

export const emptyLayout = (): Layout => Array.from({ length: CUBBIES }, () => null);

export function markOf(id: string, cubby: number, board: Board): Mark {
  const home = board.home.get(id);
  if (home === cubby) return "right";
  return home !== undefined && rowOf(home) === rowOf(cubby) ? "shelf" : "wrong";
}

/** The mark of each cubby in a checked layout (null where empty). */
export function marksOf(layout: Layout, board: Board): (Mark | null)[] {
  return layout.map((id, c) => (id === null ? null : markOf(id, c, board)));
}

/** Thing → the check (0-based) it first sat in its own cubby. Those things are locked there. */
export function foundAt(checks: readonly Layout[], board: Board): Map<string, number> {
  const found = new Map<string, number>();
  checks.forEach((layout, i) => {
    layout.forEach((id, c) => {
      if (id !== null && !found.has(id) && board.home.get(id) === c) found.set(id, i);
    });
  });
  return found;
}

/** Cubbies a thing can't be in, from the marks so far (its own lock aside). */
export function ruledOut(id: string, checks: readonly Layout[], board: Board): Set<number> {
  const out = new Set<number>();
  for (const layout of checks) {
    const c = layout.indexOf(id);
    if (c < 0) continue;
    const mark = markOf(id, c, board);
    if (mark === "right") continue;
    for (let k = 0; k < CUBBIES; k++) {
      const sameRow = rowOf(k) === rowOf(c);
      if (mark === "wrong" ? sameRow : !sameRow || k === c) out.add(k);
    }
  }
  return out;
}

/** Things the marks prove were on the shelf: locked ones and right-shelf ones. */
export function provenReal(checks: readonly Layout[], board: Board): Set<string> {
  const real = new Set<string>();
  for (const layout of checks) {
    layout.forEach((id, c) => {
      if (id !== null && markOf(id, c, board) !== "wrong") real.add(id);
    });
  }
  return real;
}

export interface Clues {
  /** The shelf it must be on (a right-shelf mark), if known. */
  row: number | null;
  /** Shelves it can't be on. All of them: it was never on the shelf. */
  out: number[];
}

/** What the marks say about where a thing goes, shelf by shelf. */
export function cluesOf(id: string, checks: readonly Layout[], board: Board): Clues {
  const ruled = ruledOut(id, checks, board);
  const out: number[] = [];
  for (let row = 0; row < ROWS; row++) {
    if (Array.from({ length: COLS }, (_, c) => row * COLS + c).every((c) => ruled.has(c))) out.push(row);
  }
  const row = provenReal(checks, board).has(id) && out.length === ROWS - 1 ? [0, 1, 2].find((r) => !out.includes(r))! : null;
  return { row, out };
}

/** Just the locked things, each in its cubby: the shelf after the cat knocks the wrong ones back off. */
export function lockedLayout(checks: readonly Layout[], board: Board): Layout {
  const out = emptyLayout();
  for (const [id] of foundAt(checks, board)) out[board.home.get(id)!] = id;
  return out;
}

/** May the player put `id` in `cubby`? Locked things stay put, and ruled-out cubbies refuse. */
export function canPlace(id: string, cubby: number, checks: readonly Layout[], board: Board): boolean {
  const found = foundAt(checks, board);
  if (found.has(id)) return false;
  const lockedHere = board.shelf[cubby];
  if (lockedHere != null && found.has(lockedHere)) return false;
  return !ruledOut(id, checks, board).has(cubby);
}

/**
 * Move a thing to a cubby (or the floor, for `null`). A thing already in that
 * cubby swaps into the mover's old cubby, or drops to the floor when it came
 * from the floor or can't go there. Returns a new layout.
 */
export function moveThing(draft: Layout, id: string, to: number | null, checks: readonly Layout[], board: Board): Layout {
  const next = [...draft];
  const from = next.indexOf(id);
  if (to === null) {
    if (from >= 0 && !foundAt(checks, board).has(id)) next[from] = null;
    return next;
  }
  if (from === to || !canPlace(id, to, checks, board)) return next;
  const occupant = next[to] ?? null;
  next[to] = id;
  if (from >= 0) next[from] = occupant !== null && canPlace(occupant, from, checks, board) ? occupant : null;
  return next;
}

export const placedCount = (layout: Layout) => layout.filter((x) => x !== null).length;

export function sameLayout(a: Layout, b: Layout): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export type CheckProblem = "count" | "same" | null;

export function checkProblem(state: State, board: Board): CheckProblem {
  if (placedCount(state.draft) !== board.things) return "count";
  const last = state.checks.at(-1);
  if (last && sameLayout(last, state.draft)) return "same";
  return null;
}

/** Won once every thing is back in its cubby; lost when the checks run out first. */
export function statusOf(state: State, board: Board, maxTries: number): Status {
  if (foundAt(state.checks, board).size === board.things) return "won";
  return state.checks.length >= maxTries ? "lost" : "playing";
}

const creditFor = (check: number) => CREDIT[Math.min(check, CREDIT.length - 1)]!;

/** Accuracy, 0..100 (whole percent): each thing's credit by the check it was found on, averaged. */
export function accuracyOf(checks: readonly Layout[], board: Board): number {
  let credit = 0;
  for (const i of foundAt(checks, board).values()) credit += creditFor(i);
  return Math.round((100 * credit) / board.things);
}

/** Random shelving stays at 28% accuracy or under 9 times in 10 (31% on a packed shelf): over 33% clears it. */
export const CHANCE_ACCURACY = 33;
/** Accuracy that scores 60 (Good). */
export const GOOD_ACCURACY = 65;

/** The 0..100 score for the accuracy: 0 at 33% or under, 60 at 65%, 100 at 100%. */
export function scoreOf(checks: readonly Layout[], board: Board): number {
  return bandScore(accuracyOf(checks, board), CHANCE_ACCURACY, GOOD_ACCURACY);
}

/** Right on the first check: what the player remembered outright. */
export function fromMemory(checks: readonly Layout[], board: Board): number {
  return [...foundAt(checks, board).values()].filter((i) => i === 0).length;
}

/**
 * One row per check, its marks sorted right, shelf, wrong (counts only, never
 * positions or things), then a paw for each check to spare, or a sad cat.
 * Emoji only: the host header already carries the score line.
 */
export function shareBody(state: State, board: Board, maxTries: number): string {
  const order: Mark[] = ["right", "shelf", "wrong"];
  const glyph: Record<Mark, string> = { right: SHARE_EMOJI.hit, shelf: SHARE_EMOJI.near, wrong: SHARE_EMOJI.miss };
  const rows = state.checks.map((layout) =>
    marksOf(layout, board)
      .filter((m): m is Mark => m !== null)
      .sort((a, b) => order.indexOf(a) - order.indexOf(b))
      .map((m) => glyph[m])
      .join(""),
  );
  const status = statusOf(state, board, maxTries);
  const tail = status === "won" ? PAW.repeat(maxTries - state.checks.length + 1) : status === "lost" ? "\u{1F63F}" : "";
  return [...rows, tail].filter(Boolean).join("\n");
}

export function resultOf(state: State, board: Board, maxTries: number): CompleteResult | null {
  if (statusOf(state, board, maxTries) === "playing") return null;
  const tries = state.checks.length;
  const shared = shareBody(state, board, maxTries);
  // The score comes from the accuracy: each thing's credit by the check it came back on.
  const scoreLabel = percentLabel(accuracyOf(state.checks, board), "accuracy");
  return { ...grade({ score: scoreOf(state.checks, board) }), tries, shareBody: shared, scoreLabel };
}

/** A layout that is legal after `checks`: known things, no repeats, locked things at home, no ruled-out cubbies. */
function cleanLayout(raw: unknown, checks: readonly Layout[], board: Board): Layout | null {
  if (!Array.isArray(raw) || raw.length !== CUBBIES) return null;
  const known = new Set(board.floor);
  const seen = new Set<string>();
  const out = lockedLayout(checks, board);
  const found = foundAt(checks, board);
  (raw as unknown[]).forEach((id, c) => {
    if (typeof id !== "string" || !known.has(id) || seen.has(id) || found.has(id)) return;
    if (!canPlace(id, c, checks, board)) return;
    seen.add(id);
    out[c] = id;
  });
  return out;
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, board: Board, maxTries: number): State {
  const raw = (typeof saved === "object" && saved !== null ? saved : {}) as Partial<Record<keyof State, unknown>>;
  const checks: Layout[] = [];
  if (Array.isArray(raw.checks)) {
    for (const entry of raw.checks as unknown[]) {
      if (checks.length >= maxTries || statusOf({ looked: true, checks, draft: [] }, board, maxTries) !== "playing") break;
      const layout = cleanLayout(entry, checks, board);
      // A check must be exactly what the player could have checked: nothing dropped by cleaning, the right count.
      if (!layout || !sameLayout(layout, entry as Layout) || placedCount(layout) !== board.things) break;
      if (checks.length && sameLayout(layout, checks.at(-1)!)) break;
      checks.push(layout);
    }
  }
  const draft = cleanLayout(raw.draft, checks, board) ?? lockedLayout(checks, board);
  return { looked: raw.looked === true || checks.length > 0, checks, draft };
}

/** The how-to-play demo (never today's puzzle). */
export const DEMO_PUZZLE: Puzzle = {
  seconds: 15,
  shelf: [
    ["clock-lilac", null, "mug-pink", null],
    [null, "catnip-tangerine", null, "bowl-purple"],
    ["yarn-purple", null, "fish-tangerine", null],
  ],
  decoys: ["mug-purple", "bell-pink"],
};
