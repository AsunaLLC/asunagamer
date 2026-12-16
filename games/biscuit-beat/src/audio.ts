/**
 * Everything Biscuit Beat hears, synthesized at runtime with Web Audio: no
 * samples, no remote assets. The AudioContext clock is the game's master
 * clock; visuals and tap judging both use the time the listener is hearing.
 */
import { barMs, beatMs, type Mode, type Paw, type Puzzle } from "./logic";

/** I-V-vi-IV in major, i-VI-III-VII in minor: generic progressions, one chord per bar. */
const PROGRESSIONS: Record<Mode, { root: number; minor: boolean }[]> = {
  major: [
    { root: 0, minor: false },
    { root: 7, minor: false },
    { root: 9, minor: true },
    { root: 5, minor: false },
  ],
  minor: [
    { root: 0, minor: true },
    { root: 8, minor: false },
    { root: 3, minor: false },
    { root: 10, minor: false },
  ],
};

const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export function chordOf(puzzle: Puzzle, bar: number): { root: number; third: number; fifth: number } {
  const prog = PROGRESSIONS[puzzle.mode];
  const chord = prog[((bar % prog.length) + prog.length) % prog.length]!;
  // Pitch classes 0..11, so every voice stays in its own octave whatever the key.
  const root = (puzzle.key + chord.root) % 12;
  return { root, third: (root + (chord.minor ? 3 : 4)) % 12, fifth: (root + 7) % 12 };
}

export interface Engine {
  readonly ctx: AudioContext;
  /** AudioContext time (s) that was reaching the listener at `perfMs` (a performance.now() / event.timeStamp value). */
  heardAt(perfMs: number): number;
  muted: boolean;
  setMuted(muted: boolean): void;
  /** Play a kneading sound for `paw` right now, tuned to the chord of `bar`. */
  knead(paw: Paw, puzzle: Puzzle | null, bar: number): void;
  /** Run the backing groove from `fromBar` (heard at ctx time `origin`) until stopped. */
  play(puzzle: Puzzle, fromBar: number, toBar: number, origin: number, cues: (bar: number) => Cue): () => void;
  /** Steady ticks for calibration. */
  pulse(count: number, intervalMs: number, origin: number): () => void;
}

/** What to announce at the start of a bar. */
export type Cue = "read" | "flip" | "copy" | null;

export async function createEngine(): Promise<Engine> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx({ latencyHint: "interactive" });
  if (ctx.state !== "running") await ctx.resume().catch(() => undefined);

  const master = ctx.createGain();
  master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }

  function env(at: number, peak: number, attack: number, decay: number): GainNode {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    g.connect(master);
    return g;
  }

  function tone(at: number, freq: number, type: OscillatorType, peak: number, decay: number, glideFrom?: number) {
    const osc = ctx.createOscillator();
    osc.type = type;
    if (glideFrom) {
      osc.frequency.setValueAtTime(glideFrom, at);
      osc.frequency.exponentialRampToValueAtTime(freq, at + Math.min(0.08, decay / 2));
    } else osc.frequency.setValueAtTime(freq, at);
    osc.connect(env(at, peak, 0.005, decay));
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }

  function hiss(at: number, peak: number, decay: number, filter: BiquadFilterType, freq: number) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    src.connect(f).connect(env(at, peak, 0.002, decay));
    src.start(at, Math.random() * 0.3, decay + 0.05);
  }

  /** A soft pillow thump. */
  const thump = (at: number) => tone(at, 70, "sine", 0.5, 0.16, 190);
  /** A paw pat on the cushion (backbeat). */
  const pat = (at: number) => hiss(at, 0.12, 0.07, "bandpass", 1600);
  /** A whisker tick on the eighths. */
  const tick = (at: number, loud: boolean) => hiss(at, loud ? 0.06 : 0.025, 0.025, "highpass", 7000);

  function mew(at: number, from: number, peak: number) {
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(from * 1.45, at + 0.09);
    osc.frequency.exponentialRampToValueAtTime(from * 0.8, at + 0.26);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1400;
    f.Q.value = 1.2;
    osc.connect(f).connect(env(at, peak, 0.03, 0.26));
    osc.start(at);
    osc.stop(at + 0.35);
  }

  function pad(at: number, len: number, notes: number[]) {
    for (const m of notes) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = midiHz(m);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.035, at + 0.08);
      g.gain.setValueAtTime(0.035, at + len - 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      osc.connect(g).connect(master);
      osc.start(at);
      osc.stop(at + len + 0.05);
    }
  }

  /** Drive a scheduler: every 25 ms, queue whatever falls in the next 150 ms. */
  function scheduler(step: (until: number) => boolean): () => void {
    let stopped = false;
    const run = () => {
      if (stopped) return;
      if (!step(ctx.currentTime + 0.15)) stop();
    };
    const timer = setInterval(run, 25);
    run();
    function stop() {
      stopped = true;
      clearInterval(timer);
    }
    return stop;
  }

  // Wait until the output clock is actually reported before trusting it.
  const outputTimestamp = () => {
    const ts = typeof ctx.getOutputTimestamp === "function" ? ctx.getOutputTimestamp() : null;
    return ts && ts.contextTime && ts.performanceTime ? (ts as Required<AudioTimestamp>) : null;
  };

  const engine: Engine = {
    ctx,
    muted: false,
    heardAt(perfMs) {
      const ts = outputTimestamp();
      if (ts) return ts.contextTime + (perfMs - ts.performanceTime) / 1000;
      const latency = (ctx as AudioContext & { outputLatency?: number }).outputLatency || ctx.baseLatency || 0;
      return ctx.currentTime - latency - (performance.now() - perfMs) / 1000;
    },
    setMuted(muted) {
      engine.muted = muted;
      master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.02);
    },
    knead(paw, puzzle, bar) {
      const at = ctx.currentTime;
      const chord = puzzle ? chordOf(puzzle, bar) : { root: 0, third: 4, fifth: 7 };
      if (paw === "L") tone(at, midiHz(60 + chord.root), "sine", 0.4, 0.18, midiHz(67 + chord.root));
      else tone(at, midiHz(72 + chord.fifth), "triangle", 0.3, 0.14, midiHz(79 + chord.fifth));
      hiss(at, 0.05, 0.012, "bandpass", 2400);
    },
    play(puzzle, fromBar, toBar, origin, cues) {
      const bar = barMs(puzzle.tempo) / 1000;
      const beat = beatMs(puzzle.tempo) / 1000;
      let next = fromBar;
      return scheduler((until) => {
        while (next < toBar) {
          const at = origin + (next - fromBar) * bar;
          if (at > until) return true;
          const chord = chordOf(puzzle, next);
          const last = next === toBar - 1;
          pad(at, bar, last ? [48 + chord.root, 60 + chord.root] : [60 + chord.root, 60 + chord.third, 60 + chord.fifth]);
          tone(at, midiHz(48 + chord.root), "triangle", 0.35, last ? 1.2 : 0.3);
          if (!last) {
            tone(at + 1.5 * beat, midiHz(48 + chord.root), "triangle", 0.25, 0.2);
            tone(at + 2 * beat, midiHz(48 + chord.fifth), "triangle", 0.3, 0.3);
            for (let b = 0; b < 4; b++) {
              if (b % 2 === 0) thump(at + b * beat);
              else pat(at + b * beat);
              tick(at + b * beat, true);
              tick(at + (b + 0.5) * beat, false);
            }
          } else thump(at);
          const cue = cues(next);
          if (cue === "read") mew(at, 620, 0.18);
          else if (cue === "flip") {
            mew(at, 900, 0.1);
            mew(at + 0.12, 700, 0.1);
          }
          next++;
        }
        return false;
      });
    },
    pulse(count, intervalMs, origin) {
      let k = 0;
      return scheduler((until) => {
        while (k < count) {
          const at = origin + (k * intervalMs) / 1000;
          if (at > until) return true;
          tone(at, k % 4 === 0 ? 1760 : 1320, "sine", 0.25, 0.06);
          thump(at);
          k++;
        }
        return false;
      });
    },
  };
  return engine;
}
