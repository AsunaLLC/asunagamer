/**
 * What Purrhaps sounds like, as data: the theme song "Mewtex's Desk", the
 * result stingers, Mewtex's chirps and the short interaction sounds. The web
 * app's audio engine synthesizes all of it at runtime (no audio files); this
 * module stays DOM-free so the future app can play the same score natively.
 *
 * Everything is in F major, so any sound over the music sits in its key, and
 * the three-note "Mew-tex!" motif (C, A, high F) opens the song and every
 * stinger. The tune is original to Purrhaps.
 */
import type { Celebration } from "./celebration";
import type { Mood } from "./mascot";

/** The instruments the engine knows how to synthesize. */
export type Voice =
  | "toy" // toy piano: the song's lead
  | "celesta" // bell-like, for stingers and chimes
  | "musicbox" // the lullaby's lead
  | "marimba" // answers and countermelody
  | "pluck" // ukulele-ish chord strums
  | "bass" // pizzicato bass
  | "kick"
  | "brush"
  | "shaker"
  | "click" // a felt tap
  | "tick" // a tiny tick for fine-tune steps
  | "thud" // a soft low miss
  | "chirp" // Mewtex's "mrrp"
  | "purr"
  | "meow";

/** Voices that are noise or speech-like, not pitched notes of the key. */
export const UNPITCHED: ReadonlySet<Voice> = new Set<Voice>(["kick", "brush", "shaker", "click", "tick", "thud", "chirp", "purr", "meow"]);

export interface Note {
  /** Start: seconds in a phrase, beats in the song. */
  at: number;
  /** MIDI note number (60 is middle C). For unpitched voices it sets the colour. */
  midi: number;
  /** Length, in the same unit as `at`. */
  len: number;
  voice: Voice;
  /** 0..1, default 1. */
  gain?: number;
  /** Slide by this many semitones over the note. */
  glide?: number;
}

/** A one-off sound: notes timed in seconds from its start. */
export type Phrase = readonly Note[];

/** Pitch classes of F major. */
export const KEY_PITCH_CLASSES: ReadonlySet<number> = new Set([5, 7, 9, 10, 0, 2, 4]);

/** "Mew-tex!": C5, A4, then up to F5. */
export const MOTIF: readonly number[] = [72, 69, 77];

const n = (at: number, midi: number, len: number, voice: Voice, gain = 1, glide?: number): Note =>
  glide === undefined ? { at, midi, len, voice, gain } : { at, midi, len, voice, gain, glide };

/** How long a phrase rings, in seconds. */
export function phraseLength(phrase: Phrase): number {
  return phrase.reduce((end, note) => Math.max(end, note.at + note.len), 0);
}

/* ------------------------------------------------------------------ cues */

/** What each game cue (`SOUND_CUES` in the SDK) sounds like. */
export const CUE_SOUNDS = {
  select: [n(0, 84, 0.05, "click", 0.55)],
  deselect: [n(0, 79, 0.05, "click", 0.45)],
  grab: [n(0, 77, 0.07, "marimba", 0.3)],
  drop: [n(0, 72, 0.06, "marimba", 0.4), n(0.035, 65, 0.08, "click", 0.3)],
  nudge: [n(0, 88, 0.03, "tick", 0.25)],
  submit: [n(0, 72, 0.06, "marimba", 0.4), n(0.05, 77, 0.08, "marimba", 0.45)],
  correct: [n(0, 77, 0.12, "marimba", 0.6), n(0.08, 81, 0.22, "marimba", 0.65)],
  close: [n(0, 74, 0.12, "marimba", 0.5), n(0.09, 77, 0.2, "marimba", 0.45)],
  wrong: [n(0, 53, 0.22, "thud", 0.7, -2)],
  "life-lost": [n(0, 69, 0.12, "marimba", 0.45), n(0.1, 64, 0.26, "marimba", 0.4, -1)],
  reveal: [n(0, 81, 0.18, "celesta", 0.35), n(0.04, 84, 0.18, "celesta", 0.3), n(0.08, 88, 0.24, "celesta", 0.3)],
  bounce: [n(0, 72, 0.09, "pluck", 0.45, 5)],
} satisfies Record<string, Phrase>;

export type CueSound = keyof typeof CUE_SOUNDS;

/** Taps and drags must never keep a fast player waiting. */
export const QUICK_CUES: readonly CueSound[] = ["select", "deselect", "grab", "drop", "nudge", "submit"];

/* ----------------------------------------------------------- host sounds */

export const HOST_SOUNDS = {
  /** The next puzzle of the day opens. */
  unlock: [n(0, 81, 0.3, "celesta", 0.5), n(0.22, 77, 0.45, "celesta", 0.45)],
  /** The day's result was copied to share. */
  share: [n(0, 89, 0.05, "click", 0.5)],
  /** The day is done and the streak goes up. */
  streak: [n(0, 77, 0.12, "marimba", 0.55), n(0.09, 84, 0.3, "marimba", 0.55)],
  /** The Random game spin ticks past a game. */
  "spin-tick": [n(0, 84, 0.025, "tick", 0.3)],
  /** The spin lands. */
  "spin-land": [n(0, 77, 0.1, "marimba", 0.5), n(0.07, 81, 0.1, "marimba", 0.5), n(0.14, 84, 0.3, "marimba", 0.55)],
  /** The day's Purr Meter passes Mewtex's line. */
  meter: [
    n(0, 48, 1.1, "purr", 0.5),
    n(0.1, 72, 0.2, "celesta", 0.4),
    n(0.25, 77, 0.2, "celesta", 0.4),
    n(0.4, 81, 0.2, "celesta", 0.45),
    n(0.55, 84, 0.5, "celesta", 0.5),
  ],
} satisfies Record<string, Phrase>;

export type HostSound = keyof typeof HOST_SOUNDS;

/** Mewtex's one-line chirp for each mood ("won" and "lost" are the player's outcome). */
export const CHIRPS: Record<Mood, Phrase> = {
  // "Hmph."
  smug: [n(0, 62, 0.18, "chirp", 0.55, -3)],
  // The sore loser grumbles.
  won: [n(0, 58, 0.16, "chirp", 0.5, -2), n(0.18, 56, 0.24, "chirp", 0.5, -4)],
  // Delighted that you missed: a rising trill.
  lost: [n(0, 67, 0.22, "chirp", 0.55, 5)],
  napping: [n(0, 45, 0.6, "purr", 0.35)],
  error: [n(0, 66, 0.1, "chirp", 0.5, 7), n(0.14, 60, 0.12, "chirp", 0.45, -6)],
};

/* ------------------------------------------------------------- the song */

/**
 * "Mewtex's Desk": 32 bars of 4/4 in F major, A A' B A, looping back to A.
 * Bright and bouncy: major chords, phrases that end going up rather than
 * sinking, and each A section signs off with the "Mew-tex" motif.
 * One bar per string; each token is `<note><octave>:<beats>` or `r:<beats>`.
 */
export const MELODY: readonly string[] = [
  // A
  "C5:.5 A4:.5 F5:1 E5:.5 F5:.5 G5:1",
  "Bb5:1 F5:.5 D5:.5 F5:1 r:1",
  "D5:.5 Bb4:.5 F5:1 D5:.5 F5:.5 G5:1",
  "E5:1 C5:.5 E5:.5 G5:1 r:1",
  "C5:.5 A4:.5 F5:1 E5:.5 F5:.5 A5:1",
  "G5:.5 F5:.5 E5:.5 D5:.5 E5:.5 G5:.5 C6:1",
  "Bb4:.5 D5:.5 F5:1 E5:1 G5:1",
  "F5:1 C5:.5 A4:.5 F5:1 r:1",
  // A'
  "C5:.5 A4:.5 F5:1 E5:.5 F5:.5 G5:1",
  "A5:1 G5:.5 E5:.5 G5:1 r:1",
  "F5:.5 D5:.5 Bb5:1 A5:.5 G5:.5 F5:1",
  "G5:1 E5:.5 G5:.5 C6:1 r:1",
  "C5:.5 F5:.5 A5:1 G5:.5 A5:.5 C6:1",
  "F5:.5 G5:.5 F5:.5 D5:.5 F5:1 r:1",
  "G4:.5 Bb4:.5 D5:1 C5:.5 E5:.5 G5:1",
  "F5:1 C5:.5 A4:.5 F5:1 r:1",
  // B: a sunny turn to Bb major
  "D5:1 F5:.5 D5:.5 Bb5:1 r:1",
  "A5:.5 G5:.5 F5:.5 C5:.5 F5:1 r:1",
  "D5:.5 F5:.5 Bb5:1 A5:.5 G5:.5 F5:1",
  "E5:1 G5:.5 E5:.5 C5:1 r:1",
  "D5:1 F5:.5 D5:.5 Bb5:1 r:1",
  "C6:.5 A5:.5 F5:.5 A5:.5 C6:1 r:1",
  "G5:.5 F5:.5 D5:.5 Bb4:.5 D5:.5 G5:.5 Bb5:1",
  "C6:.5 G5:.5 E5:.5 G5:.5 C6:1 r:1",
  // A
  "C5:.5 A4:.5 F5:1 E5:.5 F5:.5 G5:1",
  "Bb5:1 F5:.5 D5:.5 F5:1 r:1",
  "D5:.5 Bb4:.5 F5:1 D5:.5 F5:.5 G5:1",
  "E5:1 C5:.5 E5:.5 G5:1 r:1",
  "C5:.5 A4:.5 F5:1 E5:.5 F5:.5 A5:1",
  "G5:.5 F5:.5 E5:.5 D5:.5 E5:.5 G5:.5 C6:1",
  "Bb4:.5 D5:.5 F5:1 E5:1 G5:1",
  "F5:1 C5:.5 A4:.5 F5:1 r:1",
];

type ChordName = "F" | "Bb" | "C" | "Gm";
/** Chord roots (MIDI, octave 3-4) and qualities. */
const CHORD_TONES: Record<ChordName, { root: number; minor: boolean }> = {
  F: { root: 53, minor: false },
  Bb: { root: 46, minor: false },
  C: { root: 48, minor: false },
  Gm: { root: 43, minor: true },
};

// Major chords throughout; Gm is the one minor touch, always on its way to C.
const A: ChordName[][] = [["F"], ["Bb"], ["Bb"], ["C"], ["F"], ["C"], ["Bb", "C"], ["F"]];
const A2: ChordName[][] = [["F"], ["C"], ["Bb"], ["C"], ["F"], ["Bb"], ["Gm", "C"], ["F"]];
const B: ChordName[][] = [["Bb"], ["F"], ["Bb"], ["C"], ["Bb"], ["F"], ["Gm"], ["C"]];
/** One or two chords per bar, matching `MELODY`. */
export const CHORDS: readonly (readonly ChordName[])[] = [...A, ...A2, ...B, ...A];

function triad(name: ChordName): number[] {
  const { root, minor } = CHORD_TONES[name];
  // Voiced around middle C, under the melody.
  const r = root + 12;
  return [r, r + (minor ? 3 : 4), r + 7];
}

function bassNote(name: ChordName): number {
  return CHORD_TONES[name].root;
}

const NOTE_NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "Bb4" → 70. */
export function midiOf(name: string): number {
  const m = /^([A-G])(b|#)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note name: ${name}`);
  const pc = NOTE_NAMES[m[1]!]! + (m[2] === "b" ? -1 : m[2] === "#" ? 1 : 0);
  return (Number(m[3]) + 1) * 12 + pc;
}

/** One bar of `MELODY` as notes timed in beats from the bar's start (rests left out). */
export function parseBar(bar: string): { at: number; midi: number; len: number }[] {
  const notes: { at: number; midi: number; len: number }[] = [];
  let at = 0;
  for (const token of bar.trim().split(/\s+/)) {
    const [name, beats] = token.split(":");
    const len = Number(beats);
    if (!name || !Number.isFinite(len) || len <= 0) throw new Error(`Bad token: ${token}`);
    if (name !== "r") notes.push({ at, midi: midiOf(name), len });
    at += len;
  }
  return notes;
}

/** Beats in one bar of `bar`, rests included. */
export function barBeats(bar: string): number {
  return bar
    .trim()
    .split(/\s+/)
    .reduce((sum, token) => sum + Number(token.split(":")[1]), 0);
}

/**
 * The three arrangements of the one song:
 * - full: landing page and results, with drums and a marimba countermelody;
 * - focus: while a puzzle is open, no drums and a softer lead;
 * - napping: once the day is done, a slow music-box lullaby.
 * Full and focus share a short, bouncy toy-piano lead over an "oom-pah"
 * (bass on 1 and 3, a short chord on 2 and 4).
 */
export type SongVersion = "full" | "focus" | "napping";
export const SONG_VERSIONS: readonly SongVersion[] = ["full", "focus", "napping"];

export interface Song {
  bpm: number;
  /** Length of the loop in beats. */
  beats: number;
  /** Notes timed in beats from the loop's start. */
  notes: readonly Note[];
}

const BEATS_PER_BAR = 4;
/** Swung eighths: an off-beat eighth lands this many beats late. */
const SWING = 0.12;
const swing = (beat: number) => (Math.abs((beat % 1) - 0.5) < 1e-9 ? beat + SWING : beat);

const cache = new Map<SongVersion, Song>();

export function song(version: SongVersion): Song {
  const hit = cache.get(version);
  if (hit) return hit;
  const notes: Note[] = [];
  const napping = version === "napping";
  MELODY.forEach((bar, b) => {
    const start = b * BEATS_PER_BAR;
    const chords = CHORDS[b]!;
    // Lead: staccato toy piano, or the music box an octave up when napping.
    for (const note of parseBar(bar)) {
      if (napping) notes.push(n(start + note.at, note.midi + 12, note.len, "musicbox", 0.5));
      else notes.push(n(start + swing(note.at), note.midi, note.len * 0.55, "toy", version === "full" ? 0.55 : 0.42));
    }
    const per = BEATS_PER_BAR / chords.length;
    const chordAt = (beat: number) => chords[Math.floor(beat / per)]!;
    if (napping) {
      // A soft bass pluck on each chord, not a held drone.
      chords.forEach((name, c) => notes.push(n(start + c * per, bassNote(name) + 12, 0.8, "bass", 0.22)));
    } else {
      // Oom-pah: bass on 1 and 3 (root, then the fifth if the chord holds), a short chord on 2 and 4.
      for (let beat = 0; beat < BEATS_PER_BAR; beat++) {
        const name = chordAt(beat);
        if (beat % 2 === 0) {
          const fifth = beat === 2 && chordAt(0) === name;
          notes.push(n(start + beat, bassNote(name) + (fifth ? 7 : 0), 0.45, "bass", 0.42));
        } else notes.push(...triad(name).map((m, i) => n(start + beat + i * 0.012, m, 0.16, "pluck", 0.17)));
      }
    }
    if (version !== "full") return;
    // Drums: kick on 1 and 3, brush on 2 and 4, a shaker on the eighths.
    for (const k of [0, 2]) notes.push(n(start + k, 40, 0.15, "kick", 0.45));
    for (const k of [1, 3]) notes.push(n(start + k, 60, 0.12, "brush", 0.25));
    for (let e = 0; e < 8; e++) notes.push(n(start + swing(e / 2), 90, 0.05, "shaker", e % 2 ? 0.09 : 0.13));
    // The B section gets a marimba countermelody: chord tones on the eighths, an octave up.
    if (b >= 16 && b < 24) {
      const tones = triad(chords[0]!).map((m) => m + 12);
      const order = [0, 1, 2, 1, 0, 1, 2, 1];
      order.forEach((t, e) => notes.push(n(start + swing(e / 2), tones[t]!, 0.3, "marimba", 0.16)));
    }
  });
  if (version === "full") {
    // Once a loop, at the end of A', Mewtex chimes in.
    notes.push(n(15 * BEATS_PER_BAR + 3, 67, 0.3, "chirp", 0.3, 4));
  }
  const result: Song = { bpm: napping ? 80 : 112, beats: MELODY.length * BEATS_PER_BAR, notes: notes.sort((a, b) => a.at - b.at) };
  cache.set(version, result);
  return result;
}

/** Seconds in one loop of `version`. */
export function songSeconds(version: SongVersion): number {
  const s = song(version);
  return (s.beats * 60) / s.bpm;
}

/* -------------------------------------------------------------- stingers */

const chord = (at: number, notes: readonly number[], len: number, gain: number) => notes.map((m, i) => n(at + i * 0.012, m, len, "pluck", gain));
const F_CHORD = [65, 69, 72];

/** The result sound for each finish, sized by how well it went. */
export const STINGERS: Record<Celebration, Phrase> = {
  missed: [
    n(0, 77, 0.2, "celesta", 0.45),
    n(0.2, 72, 0.2, "celesta", 0.4),
    n(0.4, 65, 0.5, "celesta", 0.4, -1),
    n(0.55, 62, 0.6, "meow", 0.45, -5),
  ],
  cleared: [n(0, 77, 0.7, "celesta", 0.5), n(0, 53, 0.6, "bass", 0.35)],
  good: [n(0, 72, 0.15, "celesta", 0.5), n(0.15, 69, 0.15, "celesta", 0.5), ...chord(0.3, F_CHORD, 0.45, 0.3), n(0.3, 53, 0.5, "bass", 0.35)],
  great: [
    n(0, 72, 0.15, "celesta", 0.55),
    n(0.15, 69, 0.15, "celesta", 0.55),
    n(0.3, 77, 0.6, "celesta", 0.6),
    ...chord(0.3, F_CHORD, 0.6, 0.3),
    n(0.3, 53, 0.6, "bass", 0.4),
  ],
  purrfect: [
    n(0, 84, 0.15, "celesta", 0.55),
    n(0.15, 81, 0.15, "celesta", 0.55),
    n(0.3, 89, 0.4, "celesta", 0.6),
    n(0.75, 77, 0.12, "marimba", 0.45),
    n(0.85, 81, 0.12, "marimba", 0.45),
    n(0.95, 84, 0.12, "marimba", 0.5),
    n(1.05, 89, 0.45, "marimba", 0.55),
    ...chord(0.3, F_CHORD, 1.1, 0.25),
    n(0.3, 53, 1, "bass", 0.4),
  ],
  rare: [
    ...[84, 86, 88, 89, 91, 93].map((m, i) => n(i * 0.045, m, 0.2, "celesta", 0.3)),
    n(0.4, 84, 0.15, "celesta", 0.55),
    n(0.55, 81, 0.15, "celesta", 0.55),
    n(0.7, 89, 0.5, "celesta", 0.6),
    ...chord(0.7, F_CHORD, 0.9, 0.25),
    n(0.7, 53, 0.9, "bass", 0.4),
    n(1.25, 70, 0.65, "meow", 0.5, 3),
  ],
  sweep: sweepJingle(),
};

/** The theme's hook (bars 1 and 8), quick, with its chords, ending in a purr. */
function sweepJingle(): Phrase {
  const beat = 0.36;
  const bars = [MELODY[0]!, MELODY[7]!];
  const notes: Note[] = [];
  bars.forEach((bar, b) => {
    for (const note of parseBar(bar)) notes.push(n((b * 4 + note.at) * beat, note.midi, note.len * beat, "celesta", 0.6));
    const tones = CHORDS[b === 0 ? 0 : 7]![0]!;
    notes.push(...chord(b * 4 * beat, triad(tones), 2 * beat, 0.25));
    notes.push(n(b * 4 * beat, bassNote(tones), 1.8 * beat, "bass", 0.4));
  });
  notes.push(n(7 * beat, 48, 0.9, "purr", 0.45));
  return notes;
}
