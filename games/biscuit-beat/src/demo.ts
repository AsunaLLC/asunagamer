/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { type Grade, type Paw, type Puzzle, SLOTS, sectionNotes, summarize, swapPaw, type Tap } from "./logic";
import { createPads, createRing, type PadsView, type RingCard, type RingView, timingChart } from "./view";

// A demo pattern that isn't in today's puzzle.
const DEMO_RING = "L..RL.R.";
const DEMO_BAR_MS = 2400;

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Sweep the tail and knead each print as it passes (with swapped paws on a flip lap). */
function animate(ring: RingView, pads: PadsView | null, opts: { card: RingCard; pattern?: string; knead?: boolean }) {
  const pattern = opts.pattern ?? DEMO_RING;
  ring.setRing(pattern);
  ring.setCard(opts.card, null);
  if (reducedMotion()) {
    ring.setAngle(135);
    if (opts.knead) ring.setMarks([...pattern].map((c, k) => (c !== "." && k <= 3 ? "purrfect" : null)));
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
        pads?.press(opts.card === "F" ? swapPaw(c) : c);
        marks[slot] = "purrfect";
        ring.squish(slot);
      }
      ring.setMarks(marks);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function scene(stage: HTMLElement, withPads: boolean) {
  const wrap = stage.appendChild(el("div", "demo"));
  const ring = createRing("Demo biscuit");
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
  tagline: "Knead each paw print on the beat. Swap paws when it says FLIP.",
  rules: [
    "The tail sweeps one lap per bar. As it reaches a print, tap that paw: pink is left, dark is right.",
    "On FLIP laps, swap paws. The middle of the biscuit shows this lap's card and the next one.",
    "Each tap is purrfect, good, sloppy or missed. Wrong-paw and extra taps cost points.",
    "Score 60% to clear. Every beat purrfect is a Purrfect. One take, no pauses.",
  ],
  demo: [
    {
      caption: "Mewtex's tail sweeps around the biscuit: one lap per bar, four beats.",
      duration: 3600,
      render(stage) {
        const { ring } = scene(stage, false);
        animate(ring, null, { card: "C" });
      },
    },
    {
      caption: "When the tail reaches a print, tap that paw's pad: pink is left, dark is right.",
      duration: 4800,
      render(stage) {
        const { ring, pads } = scene(stage, true);
        animate(ring, pads, { card: "C", knead: true });
      },
    },
    {
      caption: "Purple is purrfect, orange is a little early or late, grey is a miss.",
      duration: 3600,
      render(stage) {
        const { wrap, ring } = scene(stage, false);
        ring.setRing(DEMO_RING);
        ring.setCard("C", null);
        ring.setAngle(300);
        ring.setMarks(["purrfect", null, null, "good", "sloppy", null, "miss", null]);
        const legend = wrap.appendChild(el("p", "demo-legend"));
        legend.append(el("span", "key purrfect", "purrfect"), el("span", "key good", "good"), el("span", "key sloppy", "sloppy"), el("span", "key miss", "missed"));
      },
    },
    {
      caption: "FLIP lap: swap paws. Pink prints take your right paw, dark prints your left.",
      duration: 4800,
      render(stage) {
        const { ring, pads } = scene(stage, true);
        animate(ring, pads, { card: "F", knead: true });
      },
    },
    {
      caption: "Each new pattern opens with a free READ lap. The middle shows the card coming next.",
      duration: 3600,
      render(stage) {
        const { ring } = scene(stage, false);
        animate(ring, null, { card: "R" });
        ring.setCard("R", "F");
      },
    },
    {
      caption: "First, tap along on each beat so Mewtex can tune to your screen and speakers.",
      duration: 3600,
      render(stage) {
        const { ring, pads } = scene(stage, true);
        animate(ring, pads, { card: "R", pattern: "L.R.L.R.", knead: true });
        pads?.node.classList.add("demo-tune");
      },
    },
    {
      caption: "Score 60% to clear. Your review charts every beat, early or late.",
      duration: 4000,
      render(stage) {
        const wrap = stage.appendChild(el("div", "demo demo-score"));
        const summary = demoSummary();
        wrap.appendChild(el("p", "demo-big", `${summary.score}% on the beat`));
        wrap.appendChild(timingChart(summary));
      },
    },
  ],
};
