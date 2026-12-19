/**
 * Pure rules for Biscuit Beat. No DOM or audio here, so it is easy to test.
 *
 * The day is a short song of sections. Each section shows one ring of eight
 * slots (eighth notes of a 4/4 bar) holding left (L) or right (R) paw prints.
 * The song opens with one count-in bar, then plays every section's judged laps
 * back to back (0.4.0 dropped the free watch lap before each section: players
 * couldn't tell a lap to watch from a lap to tap). The next section's pattern
 * shows faintly during the last lap of the one before. Each
 * lap carries a card: C (copy: knead each print with its own paw) or F (flip:
 * knead it with the other paw). Taps are judged against the beat.
 *
 * Times are milliseconds. Tap times are stored relative to the start of the
 * section's first judged lap, already corrected by the player's calibration.
 */
import { aboveChance, grade } from "@purrhaps/play/grade";
import { percentLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const SLOTS = 8;
export const MIN_TEMPO = 80;
/** Above this, neighbouring same-paw eighth notes' timing windows would overlap. */
export const MAX_TEMPO = 112;
export const MIN_SECTIONS = 4;
export const MAX_SECTIONS = 8;
export const MIN_LAPS = 2;
export const MAX_LAPS = 6;
export const MIN_PRINTS = 2;
export const MAX_PRINTS = 7;

/** Half-widths of the timing windows. */
export const WINDOW_MS = { purrfect: 40, good: 80, sloppy: 130 } as const;
export const CREDIT = { purrfect: 1, good: 0.6, sloppy: 0.25, miss: 0 } as const;
/** Each wrong-paw or stray tap costs this much credit (a section can't go below zero). */
export const EXTRA_TAP_COST = 0.5;
/**
 * The chance line, in % on the beat: blind play (random taps, kneading every beat, mashing both paws)
 * stays at or under 20% in 9 games of 10. That much is Knocked off; the score rescales the % above it.
 */
export const CHANCE_PCT = 20;
/** A lap or section this good or better is "near" on the share card. */
export const NEAR_PCT = 60;
/** Taps this long before a section's first judged lap count toward it; so do taps until this long before the next section. */
export const SPAN_PAD_MS = 150;
export const MAX_TAPS_PER_SECTION = 400;
export const MAX_OFFSET_MS = 300;

export type Paw = "L" | "R";
export type Card = "C" | "F";
export type Mode = "major" | "minor";
export type Grade = "purrfect" | "good" | "sloppy" | "miss";
export const GRADES: readonly Grade[] = ["purrfect", "good", "sloppy", "miss"];

export interface Section {
  /** Eight slots: "L", "R" or "." (rest). */
  ring: string;
  /** One card per judged lap: "C" copy or "F" flip. */
  cards: string;
}

export interface Puzzle {
  /** Beats per minute. */
  tempo: number;
  /** Key of the backing groove, in semitones above C (0..11). */
  key: number;
  mode: Mode;
  sections: Section[];
}

/** A tap: time (ms from the section's first judged lap) and paw (0 left, 1 right). */
export type Tap = [t: number, paw: 0 | 1];

export interface State {
  v: 1;
  /** Calibration offset in ms (positive = the player taps late), or null before calibrating. */
  offsetMs: number | null;
  /** Taps for each section started so far. A started section always counts as played. */
  sections: Tap[][];
}

export const newState = (): State => ({ v: 1, offsetMs: null, sections: [] });

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

export const printCount = (ring: string) => [...ring].filter((c) => c !== ".").length;

/** Why a puzzle payload is unusable, or null when it is fine. */
export function puzzleProblem(p: unknown): string | null {
  if (!isObject(p)) return "puzzle must be an object";
  const { tempo, key, mode, sections } = p;
  if (typeof tempo !== "number" || !Number.isInteger(tempo) || tempo < MIN_TEMPO || tempo > MAX_TEMPO)
    return `tempo must be a whole number from ${MIN_TEMPO} to ${MAX_TEMPO}`;
  if (typeof key !== "number" || !Number.isInteger(key) || key < 0 || key > 11) return "key must be 0..11";
  if (mode !== "major" && mode !== "minor") return 'mode must be "major" or "minor"';
  if (!Array.isArray(sections) || sections.length < MIN_SECTIONS || sections.length > MAX_SECTIONS)
    return `sections must be a list of ${MIN_SECTIONS} to ${MAX_SECTIONS}`;
  let laps = 0;
  let flips = 0;
  for (const [i, s] of sections.entries()) {
    if (!isObject(s)) return `section ${i + 1} must be an object`;
    const { ring, cards } = s;
    if (typeof ring !== "string" || !/^[LR.]{8}$/.test(ring)) return `section ${i + 1}: ring must be 8 slots of L, R or .`;
    const prints = printCount(ring);
    if (prints < MIN_PRINTS || prints > MAX_PRINTS) return `section ${i + 1}: ring needs ${MIN_PRINTS} to ${MAX_PRINTS} prints`;
    if (!ring.includes("L") || !ring.includes("R")) return `section ${i + 1}: ring needs both paws`;
    if (typeof cards !== "string" || !/^[CF]+$/.test(cards) || cards.length < MIN_LAPS || cards.length > MAX_LAPS)
      return `section ${i + 1}: cards must be ${MIN_LAPS} to ${MAX_LAPS} of C or F`;
    if (i === 0 && cards[0] !== "C") return "the first lap of the day must be a copy lap";
    laps += cards.length;
    flips += [...cards].filter((c) => c === "F").length;
  }
  if (flips < Math.ceil(laps / 4)) return "at least a quarter of the laps must be flips";
  if (flips > Math.floor((laps * 3) / 4)) return "at most three quarters of the laps can be flips";
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

// ------------------------------------------------------------------ timing

export const barMs = (tempo: number) => 240_000 / tempo;
export const stepMs = (tempo: number) => barMs(tempo) / SLOTS;
export const beatMs = (tempo: number) => 60_000 / tempo;
export const lapsOf = (section: Section) => section.cards.length;

/** Bars of count-in before the first judged lap (bar 0). */
export const COUNT_IN_BARS = 1;

/** Bar index of section `s`'s first judged lap (bar 0 is the count-in). */
export function sectionStartBar(puzzle: Puzzle, s: number): number {
  let bar = COUNT_IN_BARS;
  for (let i = 0; i < s && i < puzzle.sections.length; i++) bar += lapsOf(puzzle.sections[i]!);
  return bar;
}

/** Song time (ms from bar 0) at which section `s`'s first judged lap starts. */
export const judgedStartMs = (puzzle: Puzzle, s: number) => sectionStartBar(puzzle, s) * barMs(puzzle.tempo);

/** Bars in the whole song, plus one closing bar. */
export const totalBars = (puzzle: Puzzle) => sectionStartBar(puzzle, puzzle.sections.length) + 1;

/** The window of tap times (relative to the first judged lap) that belong to section `s`. */
export function sectionSpan(puzzle: Puzzle, s: number): { from: number; to: number } {
  const section = puzzle.sections[s];
  const laps = section ? lapsOf(section) : 0;
  return { from: -SPAN_PAD_MS, to: laps * barMs(puzzle.tempo) - SPAN_PAD_MS };
}

export const swapPaw = (p: Paw): Paw => (p === "L" ? "R" : "L");
export const pawIndex = (p: Paw): 0 | 1 => (p === "L" ? 0 : 1);

export interface Note {
  section: number;
  lap: number;
  slot: number;
  /** The print drawn on the ring. */
  shown: Paw;
  /** The paw that must knead it (swapped on flip laps). */
  paw: Paw;
  flip: boolean;
  /** ms from the section's first judged lap. */
  t: number;
}

export function sectionNotes(puzzle: Puzzle, s: number): Note[] {
  const section = puzzle.sections[s];
  if (!section) return [];
  const bar = barMs(puzzle.tempo);
  const step = stepMs(puzzle.tempo);
  const notes: Note[] = [];
  [...section.cards].forEach((card, lap) => {
    const flip = card === "F";
    [...section.ring].forEach((c, slot) => {
      if (c !== "L" && c !== "R") return;
      notes.push({ section: s, lap, slot, shown: c, paw: flip ? swapPaw(c) : c, flip, t: lap * bar + slot * step });
    });
  });
  return notes;
}

export const totalBeats = (puzzle: Puzzle) =>
  puzzle.sections.reduce((n, s) => n + printCount(s.ring) * lapsOf(s), 0);

// ----------------------------------------------------------------- judging

export function gradeOf(absError: number): Grade {
  if (absError <= WINDOW_MS.purrfect) return "purrfect";
  if (absError <= WINDOW_MS.good) return "good";
  if (absError <= WINDOW_MS.sloppy) return "sloppy";
  return "miss";
}

export interface Hit {
  note: Note;
  /** null while the note's window is still open. */
  grade: Grade | null;
  /** Signed error in ms (negative = early) when hit. */
  error: number | null;
  /** Missed, but the other paw tapped near it. */
  wrongPaw: boolean;
}

export interface SectionResult {
  hits: Hit[];
  /** Taps that matched no note (wrong paw, empty slot, doubles). */
  extra: number;
  /** Credit after extra-tap costs, never below zero. */
  credit: number;
  beats: number;
  /** Per judged lap: credit after its own extra taps, out of its prints. */
  laps: { credit: number; beats: number; flip: boolean }[];
}

/**
 * Judge a section's taps. Each note takes the closest unused tap of the right
 * paw within the sloppy window. Same-paw notes are at least an eighth apart,
 * and at MAX_TEMPO an eighth is longer than two sloppy windows, so notes never
 * compete for a tap. `now` (ms, same clock as taps) leaves notes whose window
 * hasn't closed yet ungraded, for live feedback.
 */
export function judgeSection(puzzle: Puzzle, s: number, taps: readonly Tap[], now = Infinity): SectionResult {
  const notes = sectionNotes(puzzle, s);
  const used = taps.map(() => false);
  const hits: Hit[] = notes.map((note) => {
    const want = pawIndex(note.paw);
    let best = -1;
    let bestAbs = Infinity;
    taps.forEach(([t, p], i) => {
      if (used[i] || p !== want) return;
      const a = Math.abs(t - note.t);
      if (a <= WINDOW_MS.sloppy && a < bestAbs) {
        best = i;
        bestAbs = a;
      }
    });
    if (best >= 0) {
      used[best] = true;
      const error = taps[best]![0] - note.t;
      return { note, grade: gradeOf(Math.abs(error)), error, wrongPaw: false };
    }
    const wrongPaw = taps.some(([t, p]) => p !== want && Math.abs(t - note.t) <= WINDOW_MS.sloppy);
    return { note, grade: now > note.t + WINDOW_MS.sloppy ? "miss" : null, error: null, wrongPaw };
  });

  const section = puzzle.sections[s];
  const lapCount = section ? lapsOf(section) : 0;
  const bar = barMs(puzzle.tempo);
  const lapExtra = Array<number>(lapCount).fill(0);
  let extra = 0;
  taps.forEach(([t], i) => {
    if (used[i]) return;
    extra++;
    const lap = Math.min(lapCount - 1, Math.max(0, Math.floor((t + SPAN_PAD_MS) / bar)));
    if (lapCount > 0) lapExtra[lap]! += 1;
  });
  const laps = Array.from({ length: lapCount }, (_, lap) => {
    const own = hits.filter((h) => h.note.lap === lap);
    const raw = own.reduce((sum, h) => sum + (h.grade ? CREDIT[h.grade] : 0), 0);
    return {
      credit: Math.max(0, raw - EXTRA_TAP_COST * lapExtra[lap]!),
      beats: own.length,
      flip: section?.cards[lap] === "F",
    };
  });
  const raw = hits.reduce((sum, h) => sum + (h.grade ? CREDIT[h.grade] : 0), 0);
  return { hits, extra, credit: Math.max(0, raw - EXTRA_TAP_COST * extra), beats: notes.length, laps };
}

export interface Summary {
  sections: SectionResult[];
  beats: number;
  credit: number;
  /** % on the beat, 0..100 (99 at most unless perfect): the result line. */
  pct: number;
  /** 0..100: the % on the beat above the chance line. */
  score: number;
  perfect: boolean;
  won: boolean;
  counts: Record<Grade, number>;
  extra: number;
  /** Notes on flip laps kneaded with the swapped paw (any grade), out of all flip notes. */
  flips: { hit: number; total: number };
  /** Mean signed error of hit notes in ms (negative = early), or null with no hits. */
  meanError: number | null;
}

/** Score the sections played so far; unplayed sections count as missed. */
export function summarize(puzzle: Puzzle, state: State): Summary {
  const sections = puzzle.sections.map((_, s) => judgeSection(puzzle, s, state.sections[s] ?? []));
  const beats = totalBeats(puzzle);
  const counts: Record<Grade, number> = { purrfect: 0, good: 0, sloppy: 0, miss: 0 };
  const flips = { hit: 0, total: 0 };
  let errorSum = 0;
  let errorCount = 0;
  let extra = 0;
  let credit = 0;
  for (const r of sections) {
    credit += r.credit;
    extra += r.extra;
    for (const h of r.hits) {
      counts[h.grade ?? "miss"]++;
      if (h.note.flip) {
        flips.total++;
        if (h.grade && h.grade !== "miss") flips.hit++;
      }
      if (h.error !== null) {
        errorSum += h.error;
        errorCount++;
      }
    }
  }
  const played = state.sections.length >= puzzle.sections.length;
  const perfect = played && counts.purrfect === beats && extra === 0;
  const pct = perfect ? 100 : Math.min(99, Math.round((100 * credit) / beats));
  const graded = grade({ score: aboveChance(pct, CHANCE_PCT, 100), perfect });
  return {
    sections,
    beats,
    credit,
    pct,
    score: graded.score,
    perfect,
    won: graded.outcome === "won",
    counts,
    extra,
    flips,
    meanError: errorCount ? errorSum / errorCount : null,
  };
}

export type Status = "playing" | "won" | "lost";

export function statusOf(puzzle: Puzzle, state: State): Status {
  if (state.sections.length < puzzle.sections.length) return "playing";
  const { score, perfect } = summarize(puzzle, state);
  return grade({ score, perfect }).outcome;
}

/** Mark for a lap or section: 90%+ is a hit, NEAR_PCT+ near, else a miss. */
export function markOf(credit: number, beats: number): "hit" | "near" | "miss" {
  // Rounded like the shown percentages (and so 3 x 0.6 doesn't land a hair under 60).
  const pct = beats ? Math.round((100 * credit) / beats) : 0;
  return pct >= 90 ? "hit" : pct >= NEAR_PCT ? "near" : "miss";
}

export function scoreLabel(s: Summary): string {
  return percentLabel(s.pct, "on the beat");
}

/**
 * Spoiler-free share card: one row of biscuits per pattern, one square per
 * lap. It shows how each lap went, never the prints. Emoji only, so it fits
 * the host's plain-grid share format; the score rides in the header.
 */
export function shareBody(s: Summary): string {
  return s.sections.map((r) => `${PAW} ${r.laps.map((lap) => SHARE_EMOJI[markOf(lap.credit, lap.beats)]).join("")}`).join("\n");
}

export function resultOf(puzzle: Puzzle, state: State): CompleteResult | null {
  if (statusOf(puzzle, state) === "playing") return null;
  const s = summarize(puzzle, state);
  return {
    ...grade({ score: s.score, perfect: s.perfect }),
    tries: 1,
    shareBody: shareBody(s),
    scoreLabel: scoreLabel(s),
  };
}

// --------------------------------------------------------------- restoring

const clampOffset = (x: number) => Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, Math.round(x)));

/** Sanitize saved state: it round-trips through the host's storage and is untrusted. */
export function restoreState(saved: unknown, puzzle: Puzzle): State {
  const state = newState();
  if (!isObject(saved)) return state;
  if (typeof saved.offsetMs === "number" && Number.isFinite(saved.offsetMs)) state.offsetMs = clampOffset(saved.offsetMs);
  if (!Array.isArray(saved.sections)) return state;
  for (const [s, raw] of saved.sections.slice(0, puzzle.sections.length).entries()) {
    const span = sectionSpan(puzzle, s);
    const taps: Tap[] = [];
    if (Array.isArray(raw)) {
      for (const tap of raw) {
        if (!Array.isArray(tap) || tap.length !== 2) continue;
        const [t, p] = tap as unknown[];
        if (typeof t !== "number" || !Number.isFinite(t) || t < span.from || t >= span.to) continue;
        if (p !== 0 && p !== 1) continue;
        taps.push([Math.round(t * 10) / 10, p]);
        if (taps.length >= MAX_TAPS_PER_SECTION) break;
      }
    }
    taps.sort((a, b) => a[0] - b[0]);
    state.sections.push(taps);
  }
  return state;
}

// ------------------------------------------------------------- calibration

/** Calibration plays this many beats; the first few are a count-in and aren't measured. */
export const CALIBRATION_BEATS = 12;
/**
 * Calibration pulses this far apart, whatever the song's tempo: well over
 * twice MAX_OFFSET_MS, so "nearest beat" can't mistake a very late tap
 * (Bluetooth speakers) for an early one.
 */
export const CALIBRATION_BEAT_MS = 800;
export const CALIBRATION_COUNT_IN = 4;
export const CALIBRATION_MIN_TAPS = 5;

/** Signed distance (ms) from a tap to the nearest beat. */
export function nearestBeatError(t: number, beat: number): number {
  return t - Math.round(t / beat) * beat;
}

/**
 * The player's offset from calibration taps (errors against the nearest
 * beat): the median, so one stray tap doesn't skew it. Null when too few taps
 * landed near a beat.
 */
export function calibrationOffset(errors: readonly number[]): number | null {
  const ok = errors.filter((e) => Number.isFinite(e) && Math.abs(e) <= MAX_OFFSET_MS).sort((a, b) => a - b);
  if (ok.length < CALIBRATION_MIN_TAPS) return null;
  const mid = Math.floor(ok.length / 2);
  const median = ok.length % 2 ? ok[mid]! : (ok[mid - 1]! + ok[mid]!) / 2;
  return clampOffset(median);
}
