/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { type Grade, type Paw, type Puzzle, SLOTS, sectionNotes, summarize, swapPaw, type Tap } from "./logic";
import { createPads, createRing, type PadsView, type RingCard, type RingView, timingChart } from "./view";

// A demo pattern that isn't in today's puzzle.
const DEMO_RING = "L..RL.R.";
const DEMO_BAR_MS = 2400;

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Sweep the tail and tap each print as it passes (on the other side on a swap lap). */
function animate(
  ring: RingView,
  pads: PadsView | null,
  opts: { card: RingCard; pattern?: string; knead?: boolean; calibrate?: boolean },
) {
  const pattern = opts.pattern ?? DEMO_RING;
  // Calibration shows an empty ring: any pad, on each number.
  ring.setRing(opts.calibrate ? "........" : pattern);
  ring.setCard(opts.card, null);
  const target = (c: "L" | "R") => (opts.card === "F" ? swapPaw(c) : c);
  if (reducedMotion()) {
    // A still frame: the tail on the fourth slot's print, its pad pressed.
    ring.setAngle(135);
    if (opts.knead) {
      ring.setMarks([...pattern].map((c, k) => (c !== "." && k <= 3 ? "purrfect" : null)));
      const c = pattern[3];
      if (c === "L" || c === "R") pads?.press(target(c), 60_000);
    }
    return;
  }
  const t0 = performance.now();
  let lastSlot = -1;
  let lastBeat = -1;
  const marks: (Grade | null)[] = Array(SLOTS).fill(null);
  const tick = () => {
    if (!ring.node.isConnected) return;
    const t = (performance.now() - t0) % DEMO_BAR_MS;
    ring.setAngle((t / DEMO_BAR_MS) * 360);
    const beat = Math.floor(t / (DEMO_BAR_MS / 4));
    if (beat !== lastBeat) {
      lastBeat = beat;
      ring.setBeat(beat);
    }
    const slot = Math.floor(t / (DEMO_BAR_MS / SLOTS) + 0.1) % SLOTS;
    if (slot !== lastSlot) {
      if (slot === 0) marks.fill(null);
      lastSlot = slot;
      const c = pattern[slot];
      if (opts.knead && (c === "L" || c === "R")) {
        pads?.press(target(c), 320);
        if (!opts.calibrate) {
          marks[slot] = "purrfect";
          ring.squish(slot);
        }
      }
      ring.setMarks(marks);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function scene(stage: HTMLElement, withPads: boolean) {
  const wrap = stage.appendChild(el("div", "demo"));
  const ring = createRing("Demo pattern ring");
  wrap.appendChild(el("div", "demo-ring")).appendChild(ring.node);
  const pads = withPads ? createPads() : null;
  if (pads) {
    pads.node.classList.add("demo-pads");
    for (const b of Object.values(pads.pads)) b.tabIndex = -1;
    wrap.appendChild(pads.node);
  }
  return { wrap, ring, pads };
}

/** Demo timing: what the review shows for a decent run. */
function demoSummary() {
  const puzzle: Puzzle = {
    tempo: 100,
    key: 0,
    mode: "major",
    sections: [
      { ring: DEMO_RING, cards: "CF" },
      { ring: "LR...R.L", cards: "FC" },
      { ring: "L.R.R.L.", cards: "CF" },
      { ring: ".L.R.RL.", cards: "FC" },
    ],
  };
  const wobble = [-12, 25, -48, 8, 66, -30, 15, -95, 4, 33];
  const sections = puzzle.sections.map((_, s) =>
    sectionNotes(puzzle, s)
      .filter((_, i) => (i + s) % 9 !== 4)
      .map((note, i): Tap => {
        const paw: Paw = (i + s) % 11 === 6 ? note.shown : note.paw;
        return [note.t + wobble[(i + 3 * s) % wobble.length]!, paw === "L" ? 0 : 1];
      }),
  );
  return summarize(puzzle, { v: 1, offsetMs: 0, sections });
}

export const INTRO: IntroOptions = {
  title: "Biscuit Beat",
  tagline: "Tap when the tail reaches each paw print. On SWAP laps, tap the other pad.",
  rules: [
    "When the tail reaches a paw print, tap the pad of the same colour: pink or dark.",
    "On SWAP laps, tap the other pad instead. The middle of the ring warns you a lap ahead.",
    "A count-in starts the song; after that, every lap is played. On a pattern's last lap, the next one shows small in the middle. One take, no pausing.",
    "Taps are graded Perfect, Good, OK or Miss. Wrong or extra taps lose points. Score over 20% to clear it.",
  ],
  demo: [
    {
      caption: "Mewtex's tail sweeps around the ring like a clock hand, one lap per bar.",
      duration: 3600,
      render(stage) {
        const { ring } = scene(stage, false);
        animate(ring, null, { card: "C" });
      },
    },
    {
      caption: "When the tail reaches a print, tap the pad of the same colour.",
      duration: 4800,
      render(stage) {
        const { ring, pads } = scene(stage, true);
        animate(ring, pads, { card: "C", knead: true });
      },
    },
    {
      caption: "How close you were: purple is Perfect, orange Good, dashed OK, a grey cross a Miss.",
      duration: 3600,
      render(stage) {
        const { wrap, ring } = scene(stage, false);
        ring.setRing(DEMO_RING);
        ring.setCard("C", null);
        ring.setAngle(300);
        ring.setMarks(["purrfect", null, null, "good", "sloppy", null, "miss", null]);
        const legend = wrap.appendChild(el("p", "demo-legend"));
        legend.append(el("span", "key purrfect", "Perfect"), el("span", "key good", "Good"), el("span", "key sloppy", "OK"), el("span", "key miss", "Miss"));
      },
    },
    {
      caption: "On a SWAP lap, tap the other pad: pink prints take the dark pad, dark prints the pink one.",
      duration: 4800,
      render(stage) {
        const { ring, pads } = scene(stage, true);
        animate(ring, pads, { card: "F", knead: true });
      },
    },
    {
      caption: "Every lap is played. On a pattern's last lap, the next pattern shows small in the middle: it starts straight after.",
      duration: 4200,
      render(stage) {
        const { ring, pads } = scene(stage, true);
        animate(ring, pads, { card: "C", knead: true });
        ring.setCard("C", "F");
        ring.setNext("R.L.R.LL");
      },
    },
    {
      caption: "First, calibrate: tap either pad as the tail passes each number, so timing fits your device.",
      duration: 3600,
      render(stage) {
        const { ring, pads } = scene(stage, true);
        animate(ring, pads, { card: "R", pattern: "L.R.L.R.", knead: true, calibrate: true });
        ring.setHub("TAP", "on each number");
      },
    },
    {
      caption: "Score over 20% to clear it. Afterwards, a chart shows every tap: early, late or missed.",
      duration: 4000,
      render(stage) {
        const wrap = stage.appendChild(el("div", "demo demo-score"));
        const summary = demoSummary();
        wrap.appendChild(el("p", "demo-big", `${summary.pct}% on the beat`));
        wrap.appendChild(timingChart(summary));
      },
    },
  ],
};
