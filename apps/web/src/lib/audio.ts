/**
 * The host's audio engine. Everything Purrhaps sounds like is synthesized
 * here from the score in `@purrhaps/theme/sound`: no audio files, nothing on
 * the boot path. Games never play audio themselves; they name a cue and
 * `GameFrame` hands it to `playCue`.
 *
 * Nothing makes a sound before the player's first tap or key press (browsers
 * block it anyway), the music pauses while the tab is hidden, and both the
 * effects and the music follow the player's switches (`soundSettings.ts`).
 * Every call is safe during prerender and does nothing there.
 */
import type { SoundCue } from "@purrhaps/sdk";
import type { Celebration, Mood } from "@purrhaps/theme";
import {
  CHIRPS,
  CUE_SOUNDS,
  type CueSound,
  HOST_SOUNDS,
  type HostSound,
  type Note,
  type Phrase,
  phraseLength,
  song,
  type SongVersion,
  songSeconds,
  STINGERS,
} from "@purrhaps/theme/sound";
import { getSoundSettings, onSoundSettingsChange, type SoundSettings } from "./soundSettings";

/** Every game cue has a sound: a missing one fails the typecheck. */
const CUE_TO_SOUND: Record<SoundCue, CueSound> = {
  select: "select",
  deselect: "deselect",
  grab: "grab",
  drop: "drop",
  nudge: "nudge",
  submit: "submit",
  correct: "correct",
  close: "close",
  wrong: "wrong",
  "life-lost": "life-lost",
  reveal: "reveal",
  bounce: "bounce",
};

const MASTER_GAIN = 1;
const EFFECTS_GAIN = 0.9;
/** The music sits well under the effects. */
const MUSIC_GAIN = 0.5;
const REVERB_SEND = 0.16;
/** How far ahead the music is scheduled, and how often (s, ms). */
const LOOKAHEAD = 0.3;
const TICK_MS = 60;
const CROSSFADE = 1;
const FADE_IN = 2;
/** Where the music was, so the next page carries on instead of starting over. */
const POSITION_KEY = "dg:music";
/** A position older than this starts the song over. */
const POSITION_MAX_AGE_MS = 30 * 60 * 1000;

interface Graph {
  ctx: BaseAudioContext;
  /** The live context (none when rendering offline). */
  realtime: AudioContext | null;
  effects: GainNode;
  music: GainNode;
  reverb: GainNode;
  noise: AudioBuffer;
}

interface Player {
  version: SongVersion;
  gain: GainNode;
  /** Context time of beat 0 of loop 0. */
  origin: number;
  spb: number;
  loopSeconds: number;
  /** Next note to schedule, and which loop it belongs to. */
  index: number;
  loop: number;
}

let graph: Graph | null = null;
let settings: SoundSettings | null = null;
let armed = false;
let scene: SongVersion | null = null;
let sceneTimer: ReturnType<typeof setTimeout> | undefined;
/** A game asked for quiet (a rhythm game playing its own beat). */
let heldByGame = false;
let player: Player | null = null;
let ticker: ReturnType<typeof setInterval> | undefined;

const browser = () => typeof window !== "undefined" && typeof document !== "undefined";

function current(): SoundSettings {
  settings ??= getSoundSettings();
  return settings;
}

function contextClass(): typeof AudioContext | undefined {
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext;
}

/** The player has interacted with the page (or a game frame in it). */
function activated(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return armed || ua?.hasBeenActive === true;
}

function makeGraph(): Graph | null {
  const Ctx = contextClass();
  if (!Ctx) return null;
  // Mix with the player's own audio and respect the silent switch, where Safari lets us ask.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) {
    try {
      session.type = "ambient";
    } catch {
      // Not settable here: keep the default.
    }
  }
  const ctx = new Ctx({ latencyHint: "interactive" });
  return { ...buildGraph(ctx, current().effects), realtime: ctx };
}

/** The mix: effects and music buses, a little room, into a gentle compressor. */
function buildGraph(ctx: BaseAudioContext, effectsOn: boolean): Omit<Graph, "realtime"> {
  const master = ctx.createGain();
  master.gain.value = MASTER_GAIN;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 3;
  master.connect(comp).connect(ctx.destination);

  const effects = ctx.createGain();
  effects.gain.value = effectsOn ? EFFECTS_GAIN : 0;
  effects.connect(master);
  const music = ctx.createGain();
  music.gain.value = MUSIC_GAIN;
  music.connect(master);

  // A small room: a generated impulse, so it costs no download.
  const convolver = ctx.createConvolver();
  const length = Math.floor(ctx.sampleRate * 1.4);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
  }
  convolver.buffer = impulse;
  const reverb = ctx.createGain();
  reverb.gain.value = REVERB_SEND;
  reverb.connect(convolver).connect(master);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  return { ctx, effects, music, reverb, noise };
}

/** The audio graph, created only once the player has interacted. */
function ready(): Graph | null {
  if (!browser() || !activated()) return null;
  graph ??= makeGraph();
  if (graph && graph.ctx.state === "suspended" && document.visibilityState === "visible") void graph.realtime?.resume().catch(() => undefined);
  return graph;
}

/* ---------------------------------------------------------------- voices */

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** An attack-then-decay envelope ending at `end`. */
function envelope(g: Graph, dest: AudioNode, at: number, peak: number, attack: number, end: number): GainNode {
  const env = g.ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, Math.max(at + attack + 0.01, end));
  env.connect(dest);
  return env;
}

function osc(g: Graph, type: OscillatorType, freq: number, at: number, end: number, into: AudioNode, glideTo?: number, detune = 0) {
  const o = g.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (glideTo !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), end);
  o.detune.value = detune;
  o.connect(into);
  o.start(at);
  o.stop(end + 0.05);
  return o;
}

function noiseSource(g: Graph, at: number, end: number, into: AudioNode) {
  const src = g.ctx.createBufferSource();
  src.buffer = g.noise;
  src.loop = true;
  src.connect(into);
  src.start(at, Math.random() * 0.5);
  src.stop(end + 0.05);
}

function filter(g: Graph, type: BiquadFilterType, freq: number, into: AudioNode, q = 0.7): BiquadFilterNode {
  const f = g.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.connect(into);
  return f;
}

/** Play one note at context time `at`, lasting `len` seconds, into `dest`. */
function voice(g: Graph, note: Note, at: number, len: number, dest: AudioNode, detune = 0) {
  const peak = 0.32 * (note.gain ?? 1);
  const f = hz(note.midi);
  const glideTo = note.glide !== undefined ? hz(note.midi + note.glide) : undefined;
  const wet = (node: AudioNode) => {
    node.connect(g.reverb);
    return node;
  };
  switch (note.voice) {
    case "toy": {
      const end = at + len + 0.35;
      const env = wet(envelope(g, dest, at, peak, 0.004, end));
      osc(g, "sine", f, at, end, env, undefined, detune);
      const bell = envelope(g, env, at, 0.35, 0.002, at + 0.18);
      osc(g, "sine", f * 4.02, at, at + 0.2, bell, undefined, detune);
      return;
    }
    case "celesta":
    case "musicbox": {
      const end = at + len + (note.voice === "musicbox" ? 1.4 : 0.9);
      const env = wet(envelope(g, dest, at, peak, 0.003, end));
      osc(g, "sine", f, at, end, env, glideTo, detune);
      const over = envelope(g, env, at, note.voice === "musicbox" ? 0.2 : 0.3, 0.002, at + 0.4);
      osc(g, "sine", f * (note.voice === "musicbox" ? 3 : 2), at, at + 0.45, over, undefined, detune);
      return;
    }
    case "marimba": {
      const end = at + len + 0.3;
      const env = wet(envelope(g, dest, at, peak, 0.003, end));
      osc(g, "sine", f, at, end, env, glideTo, detune);
      const knock = envelope(g, env, at, 0.4, 0.001, at + 0.05);
      osc(g, "sine", f * 3.9, at, at + 0.06, knock, undefined, detune);
      return;
    }
    case "pluck": {
      const end = at + len + 0.15;
      const env = wet(envelope(g, dest, at, peak, 0.004, end));
      osc(g, "triangle", f, at, end, filter(g, "lowpass", 2400, env), glideTo, detune);
      return;
    }
    case "bass": {
      const end = at + len;
      const env = envelope(g, dest, at, peak * 1.3, 0.008, end);
      osc(g, "triangle", f, at, end, filter(g, "lowpass", 900, env), undefined, detune);
      return;
    }
    case "kick": {
      const end = at + 0.16;
      const env = envelope(g, dest, at, peak * 1.6, 0.003, end);
      osc(g, "sine", 120, at, end, env, 45);
      return;
    }
    case "brush": {
      const env = envelope(g, dest, at, peak * 0.7, 0.01, at + len);
      noiseSource(g, at, at + len, filter(g, "bandpass", 2600, env, 0.8));
      return;
    }
    case "shaker": {
      const env = envelope(g, dest, at, peak * 0.6, 0.005, at + len);
      noiseSource(g, at, at + len, filter(g, "highpass", 7000, env));
      return;
    }
    case "click": {
      const end = at + Math.max(0.03, len);
      const env = envelope(g, dest, at, peak * 1.8, 0.001, end);
      osc(g, "triangle", f, at, end, filter(g, "lowpass", 3200, env), undefined, detune);
      return;
    }
    case "tick": {
      const end = at + Math.max(0.015, len);
      const env = envelope(g, dest, at, peak * 0.6, 0.001, end);
      osc(g, "square", f, at, end, filter(g, "lowpass", 5000, env), undefined, detune);
      return;
    }
    case "thud": {
      const end = at + len;
      const env = envelope(g, dest, at, peak * 2.4, 0.004, end);
      osc(g, "sine", f, at, end, env, glideTo);
      // An octave up, so small speakers that can't play the low thud still hear it.
      const body = envelope(g, dest, at, peak * 0.6, 0.004, end);
      osc(g, "triangle", f * 2, at, end, body, glideTo ? glideTo * 2 : undefined);
      const puff = envelope(g, dest, at, peak * 0.4, 0.002, at + 0.08);
      noiseSource(g, at, at + 0.08, filter(g, "lowpass", 500, puff));
      return;
    }
    case "chirp":
    case "meow": {
      const end = at + len;
      const env = wet(envelope(g, dest, at, peak, note.voice === "meow" ? 0.05 : 0.02, end));
      // Two formants make it vocal; a fast flutter rolls the "rr" of a chirp.
      const mix = g.ctx.createGain();
      const flutter = g.ctx.createGain();
      flutter.connect(env);
      mix.connect(filter(g, "bandpass", note.voice === "meow" ? 900 : 1300, flutter, 3));
      mix.connect(filter(g, "bandpass", note.voice === "meow" ? 2200 : 2700, flutter, 4));
      if (note.voice === "chirp") {
        const lfo = g.ctx.createOscillator();
        const depth = g.ctx.createGain();
        lfo.frequency.value = 28;
        depth.gain.value = 0.45;
        flutter.gain.value = 0.55;
        lfo.connect(depth).connect(flutter.gain);
        lfo.start(at);
        lfo.stop(end + 0.05);
      }
      const o = g.ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f, at);
      if (note.voice === "meow") {
        // "Mi-aow": up, then down to where the glide says.
        o.frequency.exponentialRampToValueAtTime(hz(note.midi + 3), at + len * 0.35);
        o.frequency.exponentialRampToValueAtTime(hz(note.midi + (note.glide ?? -4)), end);
      } else if (glideTo !== undefined) o.frequency.exponentialRampToValueAtTime(glideTo, end);
      o.connect(mix);
      o.start(at);
      o.stop(end + 0.05);
      return;
    }
    case "purr": {
      const end = at + len;
      const env = g.ctx.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(peak * 1.4, at + 0.12);
      env.gain.setValueAtTime(peak * 1.4, Math.max(at + 0.12, end - 0.2));
      env.gain.exponentialRampToValueAtTime(0.0001, end);
      env.connect(dest);
      const pulse = g.ctx.createGain();
      pulse.gain.value = 0.5;
      pulse.connect(env);
      const lfo = g.ctx.createOscillator();
      const depth = g.ctx.createGain();
      lfo.frequency.value = 24;
      depth.gain.value = 0.5;
      lfo.connect(depth).connect(pulse.gain);
      lfo.start(at);
      lfo.stop(end + 0.05);
      const low = filter(g, "lowpass", 380, pulse);
      noiseSource(g, at, end, low);
      osc(g, "sawtooth", hz(note.midi) / 4, at, end, low);
      return;
    }
  }
}

function playPhrase(phrase: Phrase, opts: { vary?: boolean; duck?: boolean } = {}) {
  const g = ready();
  if (!g || !current().effects) return;
  const at = g.ctx.currentTime + 0.01;
  // Common cues vary a little, so the 40th tap doesn't grate.
  const detune = opts.vary ? (Math.random() - 0.5) * 40 : 0;
  for (const note of phrase) voice(g, note, at + note.at, note.len, g.effects, detune);
  if (opts.duck) duckMusic(g, at, phraseLength(phrase));
}

/** Dip the music under a stinger. */
function duckMusic(g: Graph, at: number, seconds: number) {
  const gain = g.music.gain;
  gain.cancelScheduledValues(at);
  gain.setValueAtTime(gain.value, at);
  gain.linearRampToValueAtTime(MUSIC_GAIN * 0.3, at + 0.08);
  gain.setValueAtTime(MUSIC_GAIN * 0.3, at + seconds);
  gain.linearRampToValueAtTime(MUSIC_GAIN, at + seconds + 0.6);
}

/* ------------------------------------------------------------- public API */

/** A game's cue. */
export function playCue(cue: SoundCue): void {
  playPhrase(CUE_SOUNDS[CUE_TO_SOUND[cue]], { vary: true });
}

export function playHostSound(name: HostSound): void {
  playPhrase(HOST_SOUNDS[name], { vary: name === "spin-tick" || name === "share", duck: name === "meter" });
}

/** The finish sound for a result. */
export function playStinger(kind: Celebration): void {
  playPhrase(STINGERS[kind], { duck: true });
}

/** How long a stinger rings (ms), to play what follows after it. */
export function stingerMs(kind: Celebration): number {
  return Math.round(phraseLength(STINGERS[kind]) * 1000);
}

/** Mewtex says something. */
export function playChirp(mood: Mood): void {
  playPhrase(CHIRPS[mood], { vary: true });
}

/* ----------------------------------------------------------------- music */

interface SavedPosition {
  version: SongVersion;
  /** Wall-clock ms when the loop's beat 0 would have played. */
  startedAt: number;
  savedAt: number;
}

function savedOffset(version: SongVersion): number {
  try {
    const raw = sessionStorage.getItem(POSITION_KEY);
    if (!raw) return 0;
    const saved = JSON.parse(raw) as Partial<SavedPosition>;
    if (typeof saved.startedAt !== "number" || typeof saved.savedAt !== "number") return 0;
    if (Date.now() - saved.savedAt > POSITION_MAX_AGE_MS) return 0;
    // Full and focus share a tempo, so either carries on from the other.
    const sameTempo = saved.version === version || (saved.version !== "napping" && version !== "napping");
    if (!sameTempo) return 0;
    const loop = songSeconds(version);
    return (((Date.now() - saved.startedAt) / 1000) % loop + loop) % loop;
  } catch {
    return 0;
  }
}

function savePosition() {
  if (!graph || !player) return;
  try {
    const elapsed = graph.ctx.currentTime - player.origin;
    const position: SavedPosition = { version: player.version, startedAt: Date.now() - elapsed * 1000, savedAt: Date.now() };
    sessionStorage.setItem(POSITION_KEY, JSON.stringify(position));
  } catch {
    // No session storage: the next page starts the song over.
  }
}

function startPlayer(g: Graph, version: SongVersion, offsetSeconds: number, fade: number): Player {
  const s = song(version);
  const spb = 60 / s.bpm;
  const loopSeconds = s.beats * spb;
  const now = g.ctx.currentTime;
  const gain = g.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(1, now + fade);
  gain.connect(g.music);
  const offset = ((offsetSeconds % loopSeconds) + loopSeconds) % loopSeconds;
  const origin = now + 0.08 - offset;
  const beat = offset / spb;
  let index = s.notes.findIndex((note) => note.at >= beat);
  let loop = 0;
  if (index < 0) {
    index = 0;
    loop = 1;
  }
  return { version, gain, origin, spb, loopSeconds, index, loop };
}

function stopPlayer(g: Graph, p: Player, fade: number) {
  const now = g.ctx.currentTime;
  p.gain.gain.cancelScheduledValues(now);
  p.gain.gain.setValueAtTime(Math.max(0.0001, p.gain.gain.value), now);
  p.gain.gain.exponentialRampToValueAtTime(0.0001, now + fade);
  setTimeout(() => p.gain.disconnect(), (fade + 2) * 1000);
}

function tick() {
  const g = graph;
  const p = player;
  if (!g || !p || g.ctx.state !== "running") return;
  const notes = song(p.version).notes;
  const horizon = g.ctx.currentTime + LOOKAHEAD;
  for (let guard = 0; guard < 512; guard++) {
    const note = notes[p.index];
    if (!note) break;
    const at = p.origin + p.loop * p.loopSeconds + note.at * p.spb;
    if (at > horizon) break;
    if (at >= g.ctx.currentTime - 0.02) voice(g, note, at, note.len * p.spb, p.gain);
    p.index++;
    if (p.index >= notes.length) {
      p.index = 0;
      p.loop++;
    }
  }
}

/** Start, switch or stop the music to match the scene, the switches and the game. */
function refreshMusic() {
  if (!browser()) return;
  const want = current().music && !heldByGame && document.visibilityState === "visible" ? scene : null;
  const g = want ? ready() : graph;
  if (!g) return;
  if (want === (player?.version ?? null)) return;
  if (player) {
    savePosition();
    stopPlayer(g, player, CROSSFADE);
  }
  if (!want) {
    player = null;
    clearInterval(ticker);
    ticker = undefined;
    return;
  }
  // Full and focus are the same tune at the same tempo: crossfade in place.
  const offset = player && player.version !== "napping" && want !== "napping"
    ? g.ctx.currentTime - player.origin
    : savedOffset(want);
  player = startPlayer(g, want, offset, player ? CROSSFADE : FADE_IN);
  tick();
  ticker ??= setInterval(tick, TICK_MS);
}

/**
 * Which version of the song this page wants: `null` for none. A page that
 * leaves (null) and a page that arrives within a moment keep the music going.
 */
export function setMusicScene(next: SongVersion | null): void {
  clearTimeout(sceneTimer);
  if (next === null) {
    sceneTimer = setTimeout(() => {
      scene = null;
      refreshMusic();
    }, 400);
    return;
  }
  scene = next;
  refreshMusic();
}

/** A game asked the host to pause (true) or resume (false) the music. */
export function holdMusicForGame(hold: boolean): void {
  if (heldByGame === hold) return;
  heldByGame = hold;
  refreshMusic();
}

/* ------------------------------------------------------------------ wiring */

/**
 * Listen for the first gesture, the tab hiding and the switches changing.
 * Call once from the app's root; returns a cleanup.
 */
export function installAudio(): () => void {
  if (!browser()) return () => {};
  settings = getSoundSettings();
  const onGesture = () => {
    armed = true;
    const g = ready();
    if (g && g.ctx.state === "suspended") void g.realtime?.resume().catch(() => undefined);
    refreshMusic();
  };
  const onVisibility = () => {
    if (!graph) return;
    if (document.visibilityState === "hidden") {
      savePosition();
      void graph.realtime?.suspend().catch(() => undefined);
    } else if (armed || activated()) void graph.realtime?.resume().catch(() => undefined);
    refreshMusic();
  };
  const onLeave = () => savePosition();
  // A game frame's taps activate this page too, but send no event here: its cues call ready().
  window.addEventListener("pointerdown", onGesture, true);
  window.addEventListener("keydown", onGesture, true);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onLeave);
  const stopSettings = onSoundSettingsChange((next) => {
    settings = next;
    if (graph) {
      const now = graph.ctx.currentTime;
      graph.effects.gain.cancelScheduledValues(now);
      graph.effects.gain.setTargetAtTime(next.effects ? EFFECTS_GAIN : 0, now, 0.03);
    }
    refreshMusic();
  });
  return () => {
    window.removeEventListener("pointerdown", onGesture, true);
    window.removeEventListener("keydown", onGesture, true);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", onLeave);
    stopSettings();
  };
}

/** Make sure the music is playing if it should be: call after a game's cue (the player is tapping in the frame). */
export function nudgeAudio(): void {
  if (!player && scene) refreshMusic();
}

/**
 * Render a stretch of the theme, or one sound, offline: for previews and
 * level checks, never on a player's page.
 */
export async function renderOffline(what: { song: SongVersion; seconds: number } | { phrase: Phrase }, sampleRate = 44100): Promise<AudioBuffer> {
  const seconds = "song" in what ? what.seconds : phraseLength(what.phrase) + 1.5;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const g: Graph = { ...buildGraph(ctx, true), realtime: null };
  if ("song" in what) {
    const s = song(what.song);
    const spb = 60 / s.bpm;
    const loop = s.beats * spb;
    for (let start = 0; start < seconds; start += loop) {
      for (const note of s.notes) {
        const at = start + note.at * spb;
        if (at < seconds) voice(g, note, at, note.len * spb, g.music);
      }
    }
  } else for (const note of what.phrase) voice(g, note, note.at, note.len, g.effects);
  return ctx.startRendering();
}
