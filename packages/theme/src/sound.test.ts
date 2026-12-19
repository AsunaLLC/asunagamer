import { describe, expect, it } from "vitest";
import { MOODS } from "./mascot";
import {
  barBeats,
  CHIRPS,
  CHORDS,
  CUE_SOUNDS,
  HOST_SOUNDS,
  KEY_PITCH_CLASSES,
  MELODY,
  midiOf,
  MOTIF,
  type Note,
  parseBar,
  phraseLength,
  QUICK_CUES,
  song,
  SONG_VERSIONS,
  songSeconds,
  STINGERS,
  UNPITCHED,
} from "./sound";

const inKey = (note: Note) => UNPITCHED.has(note.voice) || KEY_PITCH_CLASSES.has(((note.midi % 12) + 12) % 12);
const everyPhrase = [...Object.values(CUE_SOUNDS), ...Object.values(HOST_SOUNDS), ...Object.values(CHIRPS), ...Object.values(STINGERS)];

describe("the theme song", () => {
  it("is 32 bars of 4/4 with a chord for every bar", () => {
    expect(MELODY).toHaveLength(32);
    expect(CHORDS).toHaveLength(32);
    for (const bar of MELODY) expect(barBeats(bar)).toBe(4);
  });

  it("opens on the Mew-tex motif and plays in F major", () => {
    expect(parseBar(MELODY[0]!).slice(0, 3).map((n) => n.midi)).toEqual(MOTIF);
    for (const version of SONG_VERSIONS) {
      const off = song(version).notes.filter((n) => !inKey(n));
      expect(off, version).toEqual([]);
    }
  });

  it("loops in about 69 s, the lullaby slower", () => {
    expect(songSeconds("full")).toBeCloseTo((128 * 60) / 112, 5);
    expect(songSeconds("focus")).toBeCloseTo((128 * 60) / 112, 5);
    expect(songSeconds("napping")).toBeCloseTo(96, 5);
  });

  it("stays bright: major chords, with Gm only on its way to C", () => {
    CHORDS.forEach((bar, b) => {
      bar.forEach((name, c) => {
        if (name !== "Gm") return;
        const next = bar[c + 1] ?? CHORDS[b + 1]?.[0];
        expect(next, `bar ${b + 1}`).toBe("C");
      });
    });
  });

  it("keeps drums out of the focus and napping versions", () => {
    const drums = (v: "full" | "focus" | "napping") => song(v).notes.filter((n) => ["kick", "brush", "shaker"].includes(n.voice));
    expect(drums("full").length).toBeGreaterThan(0);
    expect(drums("focus")).toEqual([]);
    expect(drums("napping")).toEqual([]);
  });

  it("keeps every note inside the loop, sorted", () => {
    for (const version of SONG_VERSIONS) {
      const s = song(version);
      for (const note of s.notes) {
        expect(note.at).toBeGreaterThanOrEqual(0);
        expect(note.at).toBeLessThan(s.beats);
      }
      expect([...s.notes].sort((a, b) => a.at - b.at)).toEqual(s.notes);
    }
  });

  it("reads note names", () => {
    expect(midiOf("C4")).toBe(60);
    expect(midiOf("Bb4")).toBe(70);
    expect(midiOf("F#3")).toBe(54);
    expect(() => midiOf("H2")).toThrow();
  });
});

describe("sound effects", () => {
  it("stay in key and within sensible loudness", () => {
    for (const phrase of everyPhrase) {
      expect(phrase.length).toBeGreaterThan(0);
      for (const note of phrase) {
        expect(inKey(note)).toBe(true);
        expect(note.gain ?? 1).toBeLessThanOrEqual(1);
        expect(note.len).toBeGreaterThan(0);
      }
    }
  });

  it("keep taps under 150 ms and stingers under 3.5 s", () => {
    for (const cue of QUICK_CUES) expect(phraseLength(CUE_SOUNDS[cue]), cue).toBeLessThanOrEqual(0.15);
    for (const [kind, phrase] of Object.entries(STINGERS)) expect(phraseLength(phrase), kind).toBeLessThanOrEqual(3.5);
  });

  it("give Mewtex a chirp for every mood", () => {
    for (const mood of MOODS) expect(CHIRPS[mood].length).toBeGreaterThan(0);
  });

  it("make better results sound bigger", () => {
    const order = ["missed", "cleared", "good", "great", "purrfect", "rare", "sweep"] as const;
    const sizes = order.filter((k) => k !== "missed").map((k) => STINGERS[k].length);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
  });
});
