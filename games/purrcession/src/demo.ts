/** The how-to-play walkthrough, drawn with the game's own pieces on a made-up chart. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import type { Puzzle } from "./content";
import { accuracy, CHANCE_ACCURACY, GOOD_ACCURACY, marks } from "./logic";
import { cardView, chartView, markKey, zoomView } from "./view";

/** 30 made-up years of yarn sales: a slow climb with two slumps and a spike. */
const values = Array.from({ length: 360 }, (_, i) => {
  const slump = (c: number, w: number, d: number) => -d * Math.exp(-(((i - c) / w) ** 2));
  return Math.round((20 + i / 12 + 3 * Math.sin(i / 9) + slump(70, 10, 9) + slump(250, 6, 12) + 14 * Math.exp(-(((i - 170) / 5) ** 2))) * 10) / 10;
});

export const DEMO: Puzzle = {
  series: "Yarn sold at Mewtex's shop",
  unit: "made up",
  source: "Made up for the demo",
  start: "1990-01",
  values,
  events: [
    { label: "The great yarn shortage", month: "1995-11", wiki: "Demo A" },
    { label: "Mewtex discovers laser pointers", month: "2004-03", wiki: "Demo B" },
    { label: "Kittens knock over the warehouse", month: "2010-11", wiki: "Demo C" },
    { label: "The shop opens a second floor", month: "2017-05", wiki: "Demo D" },
  ],
};
const letters = ["A", "B", "C", "D"];
const TRUE = [70, 170, 250, 328];
const FIRST = [72, 160, 220, 330];
const FINAL = [70, 168, 249, 330];

function scene(stage: HTMLElement, ...nodes: Node[]) {
  const wrap = el("div", "demo compact");
  wrap.append(...nodes);
  stage.append(wrap);
}

function tray(placed: boolean[], selected: number | null, mk: ReturnType<typeof marks> | null = null, show = [0, 1, 2, 3]) {
  const t = el("div", "tray");
  for (const i of show) t.append(cardView(letters[i]!, DEMO.events[i]!.label, { placed: placed[i]!, selected: selected === i, mark: mk?.[i] ?? null }));
  return t;
}

export const INTRO: IntroOptions = {
  title: "Purrcession",
  tagline: "A real chart with the dates scrubbed off. Pin four events where they happened.",
  rules: [
    "Drag each event onto the chart where it happened. The dates are hidden; the lines across the chart are 5 years apart.",
    "Check marks each pin right (within 6 months), close (within 2 years) or off. Move pins, then press Final check.",
    `Each pin scores 100% within a month and 4% less for every month further. Average over ${CHANCE_ACCURACY}% to clear it; ${GOOD_ACCURACY}% is Good.`,
  ],
  demo: [
    {
      caption: "A real chart with the dates scrubbed off. The lines across it are 5 years apart.",
      duration: 3600,
      render(stage) {
        const wrap = el("div", "demo");
        wrap.append(chartView(DEMO, { pins: [null, null, null, null], letters }));
        stage.append(wrap);
      },
    },
    {
      caption: "Drag each event onto the chart where it happened.",
      duration: 3400,
      render(stage) {
        const t = tray([true, false, false, false], 1, null, [1]);
        t.firstElementChild?.classList.add("kit-tap", "ghost-demo");
        scene(stage, chartView(DEMO, { pins: [FIRST[0]!, null, null, null], letters, preview: FIRST[1]! }), t);
      },
    },
    {
      caption: "Tap a pin to fine-tune it to the month in the strip below. Pins move freely.",
      duration: 3600,
      render(stage) {
        const zoom = el("div", "zoom");
        const box = el("div", "zoom-box");
        box.append(zoomView(DEMO, FIRST[2]!, "C", FIRST[2]!));
        zoom.append(box);
        scene(stage, chartView(DEMO, { pins: FIRST, letters, selected: 2 }), zoom);
        stage.querySelector(".zoom .pin-line")?.classList.add("kit-pop");
      },
    },
    {
      caption: "Check marks each pin: right within 6 months, close within 2 years, or off.",
      duration: 4000,
      render(stage) {
        const mk = marks(FIRST, DEMO);
        scene(stage, markKey(), tray([true, true, true, true], null, mk));
        stage.querySelectorAll(".card .kit-mark").forEach((m) => m.classList.add("kit-pop"));
      },
    },
    {
      caption: "Move the pins the marks give away, then press Final check. Only that one is scored.",
      duration: 3600,
      render(stage) {
        const button = el("button", "primary check kit-tap", "Final check");
        button.tabIndex = -1;
        scene(stage, chartView(DEMO, { pins: FINAL, letters, marks: marks(FIRST, DEMO) }), button);
      },
    },
    {
      caption: `Each pin scores 100% within a month, 4% less a month further. Over ${CHANCE_ACCURACY}% clears it.`,
      duration: 4200,
      render(stage) {
        const score = el("p", "score kit-pop", `${accuracy(FINAL, DEMO)}% accuracy`);
        scene(stage, chartView(DEMO, { pins: FINAL, letters, answers: TRUE }), score);
      },
    },
  ],
};
