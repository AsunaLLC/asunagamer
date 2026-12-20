import { el, introButton, onTap, showIntro, type Verdict, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import {
  connectToHost,
  type GameClient,
  onPageChange,
  onSoundChange,
  pageView,
  refitPage,
  revealInPage,
  setHostMusic,
  soundEffectsOn,
} from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { createEngine, type Cue, type Engine } from "./audio";
import { INTRO } from "./demo";
import {
  barMs,
  beatMs,
  CALIBRATION_BEAT_MS,
  CALIBRATION_BEATS,
  CALIBRATION_COUNT_IN,
  calibrationOffset,
  COUNT_IN_BARS,
  type Grade,
  isValidPuzzle,
  judgedStartMs,
  judgeSection,
  lapsOf,
  nearestBeatError,
  type Paw,
  pawIndex,
  type Puzzle,
  restoreState,
  resultOf,
  sectionSpan,
  sectionStartBar,
  type State,
  summarize,
  type Tap,
  totalBars,
} from "./logic";
import "./style.css";
import { createPads, createRing, GRADE_VERDICT, GRADE_WORD, type RingCard, reviewView } from "./view";

const app = document.getElementById("app")!;
const KEYS: Record<string, Paw> = { f: "L", F: "L", ArrowLeft: "L", j: "R", J: "R", ArrowRight: "R" };
const EMPTY_RING = "........";

const SPEAKER_ON =
  '<svg class="kit-icon" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 6h2.5l3.5-3v10l-3.5-3H2.5z" fill="currentColor"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6 6 0 0 1 0 9"/></svg>';
const SPEAKER_OFF =
  '<svg class="kit-icon" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 6h2.5l3.5-3v10l-3.5-3H2.5z" fill="currentColor"/><path d="M11 6l4 4M15 6l-4 4"/></svg>';

type Phase = "calibrate" | "tuning" | "ready" | "play" | "done";

function start(puzzle: Puzzle, puzzleNumber: number, state: State, client: GameClient<State>) {
  const n = puzzle.sections.length;
  const bar = barMs(puzzle.tempo);
  const beat = beatMs(puzzle.tempo);
  let engine: Engine | null = null;
  // Starts as the player's sound-effects switch on the site; the button here still flips it for this game.
  let muted = !soundEffectsOn();
  let phase: Phase = "ready";

  // Transport: song time (ms) = (heard ctx time - origin) * 1000 + fromMs.
  let origin = 0;
  let fromMs = 0;
  let stopAudio: (() => void) | null = null;
  let live = -1;
  let lastLap = -2;
  let lastBeat = -1;
  let seenGraded = 0;
  let seenExtra = 0;
  let calTaps: number[] = [];
  let pendingOffset: number | null = null;

  const top = el("div", "top");
  const howTo = top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const soundBtn = top.appendChild(onTap("", "kit-chip sound", toggleSound));
  const progress = top.appendChild(el("span", "progress"));

  const message = el("p", "kit-message status");
  message.setAttribute("aria-live", "polite");

  const stage = el("div", "stage");
  const ringWrap = stage.appendChild(el("div", "ring-wrap"));
  const ring = createRing();
  ringWrap.appendChild(ring.node);
  const judge = stage.appendChild(el("p", "judge"));
  judge.setAttribute("aria-hidden", "true");

  const panel = el("div", "panel");
  const pads = createPads();
  const review = el("div", "review-slot");

  app.replaceChildren(top, message, stage, panel, pads.node, review);
  const root = document.documentElement;
  root.classList.add("fit");
  // Compact panels on short screens: the host's screen height, never the frame's.
  const measureScreen = () => root.classList.toggle("short", pageView().screen < 600);
  measureScreen();
  onPageChange(measureScreen);

  const save = () => client.saveState(state);
  const songMs = (ctxTime: number) => (ctxTime - origin) * 1000 + fromMs;

  function renderSound() {
    soundBtn.innerHTML = muted ? SPEAKER_OFF : SPEAKER_ON;
    soundBtn.appendChild(el("span", "", muted ? "Sound off" : "Sound on"));
    // The name is the words it shows (they hide on narrow phones, so the label repeats them); the words carry the state.
    soundBtn.setAttribute("aria-label", muted ? "Sound off" : "Sound on");
    soundBtn.classList.toggle("off", muted);
  }

  function toggleSound() {
    muted = !muted;
    engine?.setMuted(muted);
    renderSound();
  }
  onSoundChange(({ effects }) => {
    if (muted === !effects) return;
    toggleSound();
  });

  async function ensureEngine(): Promise<Engine> {
    if (!engine) {
      engine = await createEngine();
      engine.setMuted(muted);
      // The beat is the game: the site's theme song waits until it is over.
      setHostMusic("off");
      engine.ctx.addEventListener("statechange", () => {
        if (engine?.ctx.state !== "running" && phase === "play") interrupt();
      });
    } else if (engine.ctx.state !== "running") await engine.ctx.resume().catch(() => undefined);
    return engine;
  }

  // ------------------------------------------------------------ input

  function knead(paw: Paw, timeStamp: number) {
    if (phase === "done") return;
    pads.press(paw);
    if (!engine) return;
    const heard = engine.heardAt(timeStamp);
    if (phase === "tuning") {
      engine.knead(paw, null, 0);
      calTaps.push((heard - origin) * 1000);
      return;
    }
    if (phase !== "play") {
      engine.knead(paw, puzzle, 0);
      return;
    }
    const now = songMs(heard);
    engine.knead(paw, puzzle, Math.floor(now / bar));
    // Patterns run back to back: a tap just before the next one starts belongs to it.
    for (const s of [live, live + 1]) {
      if (s >= n) break;
      const rel = now - (state.offsetMs ?? 0) - judgedStartMs(puzzle, s);
      const span = sectionSpan(puzzle, s);
      if (rel < span.from || rel >= span.to) continue;
      takesFor(s).push([Math.round(rel * 10) / 10, pawIndex(paw)]);
      save();
      return;
    }
  }

  for (const paw of ["L", "R"] as const) {
    const pad = pads.pads[paw];
    pad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      knead(paw, e.timeStamp);
    });
    // Keyboard activation of a focused pad (Enter/Space) arrives as a click with no pointer.
    pad.addEventListener("click", (e) => {
      if (e.detail === 0) knead(paw, e.timeStamp);
    });
    pad.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  document.addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    // Not while the how-to-play dialog (reopened) or a form field has the keys.
    if (e.target instanceof Element && e.target.closest("[role=dialog], input, select, textarea")) return;
    const paw = KEYS[e.key];
    if (paw) {
      e.preventDefault();
      knead(paw, e.timeStamp);
    } else if (e.key === "Enter" && (phase === "ready" || phase === "calibrate") && document.activeElement === document.body) {
      panel.querySelector<HTMLButtonElement>(".kit-btn.primary")?.click();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && (phase === "play" || phase === "tuning")) interrupt();
  });

  // ------------------------------------------------------------ panels

  function showPanel(title: string, text: string, buttons: HTMLButtonElement[], note?: string) {
    panel.replaceChildren(el("h2", "panel-title", title), el("p", "panel-text", text));
    if (note) panel.appendChild(el("p", "panel-note", note));
    const row = panel.appendChild(el("div", "buttons"));
    row.append(...buttons);
    panel.hidden = false;
  }

  function showCalibrate(text = "Tap either pad each time the tail passes a number. The first 4 count you in.") {
    phase = "calibrate";
    resetBoard(EMPTY_RING, "R");
    ring.setHub("TAP", "on each number");
    progress.textContent = "Calibration";
    message.textContent = "First, calibrate the timing for your device.";
    showPanel("Calibrate your taps", text, [
      onTap("Calibrate", "kit-btn primary", () => void runCalibration()),
      onTap("Skip", "kit-btn", () => useOffset(0)),
    ]);
  }

  function showReady(note?: string) {
    phase = "ready";
    const s = state.sections.length;
    resetBoard(EMPTY_RING, "R");
    ring.setHub("READY", `pattern ${s + 1} of ${n}`);
    progress.textContent = `Pattern ${s + 1}/${n}`;
    message.textContent = note ?? "";
    const fresh = s === 0;
    showPanel(
      fresh ? "Ready to play" : `Pattern ${s + 1} of ${n} is next`,
      fresh
        ? `${n} patterns in one take, with no pausing. A count-in starts it, then every lap is played.`
        : "The game doesn't pause. A pattern counts as played once its scored laps start.",
      [onTap(fresh ? "Start" : "Continue", "kit-btn primary", () => void play()), onTap("Recalibrate", "kit-btn", () => showCalibrate())],
      "No sound? Check your silent switch. Every beat is shown, so you can play muted too.",
    );
  }

  function resetBoard(pattern: string, card: RingCard) {
    ring.setRing(pattern);
    ring.setCard(card, null);
    ring.setAngle(0);
    ring.setMarks([]);
    ring.setBeat(null);
    judge.textContent = "";
    stage.classList.remove("playing");
    howTo.hidden = false;
  }

  // ------------------------------------------------------------ calibration

  async function runCalibration() {
    const e = await ensureEngine();
    phase = "tuning";
    panel.hidden = true;
    howTo.hidden = true;
    calTaps = [];
    origin = e.ctx.currentTime + 0.4;
    stopAudio?.();
    stopAudio = e.pulse(CALIBRATION_BEATS, CALIBRATION_BEAT_MS, origin);
    message.textContent = "Tap either pad as the tail passes each number.";
    lastBeat = -1;
    requestAnimationFrame(calFrame);
  }

  function calFrame() {
    if (phase !== "tuning" || !engine) return;
    const t = (engine.heardAt(performance.now()) - origin) * 1000;
    const lap = CALIBRATION_BEAT_MS * 4;
    ring.setAngle(t < 0 ? 0 : ((t % lap) / lap) * 360);
    // Bar index + tail angle give the heard song time (used by tests to tap along with the tail).
    ring.node.dataset.bar = String(Math.floor(t / lap));
    const k = Math.floor(t / CALIBRATION_BEAT_MS);
    if (k !== lastBeat && t >= 0 && k < CALIBRATION_BEATS) {
      lastBeat = k;
      ring.setBeat(k % 4);
      const counting = k < CALIBRATION_COUNT_IN;
      ring.setHub(counting ? String(CALIBRATION_COUNT_IN - k) : "TAP", counting ? "get ready" : "on each number");
      progress.textContent = counting ? "Count in" : `Beat ${k - CALIBRATION_COUNT_IN + 1}/${CALIBRATION_BEATS - CALIBRATION_COUNT_IN}`;
    }
    if (t > CALIBRATION_BEATS * CALIBRATION_BEAT_MS + 300) return finishCalibration();
    requestAnimationFrame(calFrame);
  }

  function finishCalibration() {
    stopAudio?.();
    stopAudio = null;
    const errors = calTaps
      .filter((t) => t > (CALIBRATION_COUNT_IN - 0.5) * CALIBRATION_BEAT_MS)
      .map((t) => nearestBeatError(t, CALIBRATION_BEAT_MS));
    pendingOffset = calibrationOffset(errors);
    phase = "calibrate";
    ring.setBeat(null);
    ring.setAngle(0);
    ring.setHub("TAP", "on each number");
    howTo.hidden = false;
    progress.textContent = "Calibration";
    if (pendingOffset === null) {
      message.textContent = "Calibration needs more taps.";
      showPanel("Not enough taps", "Tap either pad each time the tail passes a number, after the count-in.", [
        onTap("Try again", "kit-btn primary", () => void runCalibration()),
        onTap("Skip", "kit-btn", () => useOffset(0)),
      ]);
      return;
    }
    const off = pendingOffset;
    const text =
      Math.abs(off) < 10 ? "Spot on. Your taps land right on the beat." : `Your taps land ${Math.abs(off)} ms ${off > 0 ? "late" : "early"}. Scoring will allow for that.`;
    message.textContent = "Calibrated.";
    showPanel("Calibrated", text, [
      onTap("Continue", "kit-btn primary", () => useOffset(off)),
      onTap("Redo", "kit-btn", () => void runCalibration()),
    ]);
  }

  function useOffset(off: number) {
    state.offsetMs = off;
    save();
    showReady();
  }

  // ------------------------------------------------------------ the song

  /** The bar the song (re)starts from: one count-in bar before the next pattern to play. */
  let countInBar = 0;

  function cueFor(b: number): Cue {
    if (b === countInBar) return "read";
    for (let s = 0; s < n; s++) {
      const lap = b - sectionStartBar(puzzle, s);
      const section = puzzle.sections[s]!;
      if (lap >= 0 && lap < lapsOf(section)) return section.cards[lap] === "F" ? "flip" : "copy";
    }
    return null;
  }

  async function play() {
    const e = await ensureEngine();
    if (phase === "play") return;
    phase = "play";
    panel.hidden = true;
    howTo.hidden = true;
    stage.classList.add("playing");
    // Back to one screen, with the ring and both pads in view, before the first beat.
    refitPage();
    requestAnimationFrame(() => {
      const box = app.getBoundingClientRect();
      revealInPage(box.top, box.bottom);
    });
    const s = state.sections.length;
    const fromBar = sectionStartBar(puzzle, s) - COUNT_IN_BARS;
    countInBar = fromBar;
    fromMs = fromBar * bar;
    origin = e.ctx.currentTime + 0.35;
    stopAudio?.();
    stopAudio = e.play(puzzle, fromBar, totalBars(puzzle), origin, cueFor);
    openSection(s);
    requestAnimationFrame(frame);
  }

  /** Show a new pattern (during the count-in, or as its first lap starts). It isn't recorded (or spent) until its first judged lap. */
  function openSection(s: number) {
    live = s;
    lastLap = -2;
    seenGraded = 0;
    seenExtra = 0;
    ring.setRing(puzzle.sections[s]!.ring);
    ring.setMarks([]);
  }

  /** The taps of section `s`, starting it (for good: no retakes) if it hasn't been. */
  function takesFor(s: number): Tap[] {
    if (!state.sections[s]) {
      state.sections[s] = [];
      save();
    }
    return state.sections[s]!;
  }

  /** Stop mid-song: a pattern already past its watch lap counts as played. */
  function interrupt() {
    stopAudio?.();
    stopAudio = null;
    if (phase === "tuning") return showCalibrate();
    save();
    if (state.sections.length >= n) return finish(false);
    showReady(
      state.sections.length > live
        ? `Stopped mid-pattern. Pattern ${live + 1} counts as played.`
        : "Stopped during the count-in. Nothing lost.",
    );
  }

  function frame() {
    if (phase !== "play" || !engine) return;
    const now = songMs(engine.heardAt(performance.now()));
    const b = Math.floor(now / bar);
    const endBar = sectionStartBar(puzzle, n);
    if (b >= endBar) {
      save();
      return finish(true);
    }
    // Move on to the next section as its first lap starts.
    const nextStart = sectionStartBar(puzzle, live + 1);
    if (b >= nextStart && live + 1 < n) openSection(live + 1);

    const s = live;
    const section = puzzle.sections[s]!;
    const lap = b - sectionStartBar(puzzle, s);
    const laps = lapsOf(section);
    const phaseInBar = Math.max(0, (now - b * bar) / bar);
    ring.setAngle(now < fromMs ? 0 : phaseInBar * 360);
    ring.node.dataset.bar = String(b);
    const beatNow = now < fromMs ? -1 : Math.floor((now - b * bar) / beat);
    if (beatNow !== lastBeat) {
      lastBeat = beatNow;
      ring.setBeat(beatNow >= 0 ? beatNow : null);
    }
    const card: RingCard = lap < 0 ? "R" : (section.cards[lap] as RingCard);
    const nextSection = puzzle.sections[s + 1];
    const upcoming: RingCard | null =
      lap + 1 < laps ? (section.cards[lap + 1] as RingCard) : nextSection ? (nextSection.cards[0] as RingCard) : null;
    if (lap < 0) {
      // The count-in: a number per beat in the middle, like calibration.
      ring.setHub(beatNow <= 0 ? "READY" : String(4 - beatNow), "count in");
    } else ring.setCard(card, upcoming);
    // The last lap of a pattern shows the next one, small and faint, so the change never surprises.
    const last = lap === laps - 1 && nextSection !== undefined;
    ring.setNext(last ? nextSection.ring : null);

    if (lap !== lastLap) {
      lastLap = lap;
      if (lap >= 0) takesFor(s);
      save();
      progress.textContent = lap < 0 ? `Pattern ${s + 1}/${n} · count-in` : `Pattern ${s + 1}/${n} · lap ${lap + 1}/${laps}`;
      message.textContent =
        lap < 0
          ? "Get ready: tapping starts after the count-in."
          : last
            ? "Last lap of this pattern. The next one is in the middle: it starts straight after."
            : card === "F"
              ? "SWAP: tap the other pad!"
              : "Tap the pad that matches each print's colour.";
    }

    const rel = now - (state.offsetMs ?? 0) - judgedStartMs(puzzle, s);
    const result = judgeSection(puzzle, s, state.sections[s] ?? [], rel);
    const marks: (Grade | null)[] = Array(8).fill(null);
    for (const h of result.hits) if (h.note.lap === lap) marks[h.note.slot] = h.grade;
    ring.setMarks(marks);

    const graded = result.hits.filter((h) => h.grade !== null);
    if (graded.length > seenGraded) {
      const latest = graded[graded.length - 1]!;
      seenGraded = graded.length;
      showJudgement(latest.grade!, latest.error, latest.wrongPaw);
      if (latest.grade !== "miss" && latest.note.lap === lap) ring.squish(latest.note.slot);
    }
    if (result.extra > seenExtra) {
      seenExtra = result.extra;
      if (!result.hits.some((h) => h.wrongPaw && h.grade === null)) showWord("Extra tap", "extra", "wrong");
    }
    requestAnimationFrame(frame);
  }

  function showJudgement(grade: Grade, error: number | null, wrongPaw: boolean) {
    if (grade === "miss") return showWord(wrongPaw ? "Wrong pad" : GRADE_WORD.miss, "miss", "wrong");
    const lean = grade === "purrfect" || error === null ? "" : error < 0 ? " · early" : " · late";
    showWord(`${GRADE_WORD[grade]}${lean}`, grade, GRADE_VERDICT[grade]);
  }

  function showWord(text: string, cls: string, verdict: Verdict) {
    judge.replaceChildren(verdictMark(verdict), text);
    judge.className = `judge ${cls}`;
    void judge.offsetWidth;
    judge.classList.add("pop");
  }

  // ------------------------------------------------------------ the end

  function finish(fresh: boolean) {
    stopAudio?.();
    stopAudio = null;
    phase = "done";
    setHostMusic("on");
    const result = resultOf(puzzle, state);
    if (!result) return showReady();
    const summary = summarize(puzzle, state);
    root.classList.remove("fit");
    stage.hidden = true;
    panel.hidden = true;
    pads.node.hidden = true;
    soundBtn.hidden = true;
    howTo.hidden = false;
    progress.textContent = "";
    message.textContent = "";
    // The host's results sheet shows the score, tier and Mewtex's reaction; this is just the review.
    review.replaceChildren(reviewView(puzzle, summary));
    if (fresh) {
      // The pads just hid: keep keyboard focus on the page, on the review's title.
      const title = review.querySelector<HTMLElement>(".review-title");
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
      setTimeout(() => client.complete(result), 900);
    }
    else client.complete(result);
  }

  renderSound();
  if (state.sections.length >= n) finish(false);
  else if (state.offsetMs === null) showCalibrate();
  else showReady(state.sections.length > 0 ? "Welcome back. Your earlier patterns are kept." : undefined);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Biscuit Beat received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle);
    if (state.sections.length === 0 && state.offsetMs === null) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
