/** The how-to-play walkthrough, drawn with the game's own pieces. Its loop is made up, not a daily puzzle. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { juggle } from "./logic";
import { type Beat, card, legend, ring } from "./view";

// Demo loop: 5 2 5 1 2 (3 balls). Gaps on beats 2 and 4; the hand is 1, 2 and a decoy 4.
const FIXED = [5, null, 5, null, 2] as const;
const WORKS = [5, 2, 5, 1, 2];
const CRASHES = [5, 1, 5, 2, 2];

function beats(fill: (number | null)[]): Beat[] {
  return FIXED.map((h, i) => (h !== null ? { kind: "fixed", height: h } : fill[i] ? { kind: "card", height: fill[i]!, id: null } : { kind: "gap" }));
}

function hand(heights: number[], extra = ""): HTMLElement {
  const row = el("div", `hand-row demo-hand ${extra}`.trim());
  for (const h of heights) {
    const c = row.appendChild(card(h, null));
    c.tabIndex = -1;
  }
  return row;
}

function demoRing(fill: (number | null)[], opts: { run?: number[]; step?: number; only?: number[]; focus?: number; big?: boolean } = {}): HTMLElement {
  const r = ring({
    beats: beats(fill),
    run: opts.run ? { pattern: opts.run, result: juggle(opts.run), stepMs: opts.step ?? 0, only: opts.only } : null,
    className: opts.big ? "demo big" : "demo",
    focus: opts.focus ?? null,
  });
  r.querySelectorAll("button").forEach((b) => (b.tabIndex = -1));
  return r;
}

export const INTRO: IntroOptions = {
  title: "Purrabola",
  tagline: "Mewtex juggles to a looping beat and left gaps. Fill them so every beat catches one ball.",
  rules: [
    "Every beat throws one ball. A throw of 3 lands three beats later, counting on round the loop.",
    "Drag a card onto each gap, or tap a card and then a gap. One or two cards are left over. Moving cards is free.",
    "Press Juggle to watch the loop. Every beat must catch exactly one ball: crashes and beats with no ball are marked.",
    "You get two runs. A working loop on the first run is Purrfect; on the second it's Cleared. Random deals rarely work.",
  ],
  demo: [
    {
      caption: "Mewtex throws a ball on every beat, round and round the loop. Some throws are missing.",
      duration: 3400,
      render(stage) {
        stage.appendChild(demoRing([null, null, null, null, null], { big: true })).classList.add("kit-pop");
      },
    },
    {
      caption: "The number is how far it flies: a 2 on beat 5 lands two beats later, on beat 2.",
      duration: 4200,
      render(stage) {
        stage.appendChild(demoRing([null, null, null, null, null], { run: [5, 2, 5, 2, 2], only: [4], step: 500, focus: 4, big: true }));
      },
    },
    {
      caption: "Drag a card from your hand onto a gap. Or tap the card, then the gap.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(demoRing([null, null, null, 1, null]));
        const h = col.appendChild(hand([2, 4]));
        h.firstElementChild?.classList.add("demo-dragging");
      },
    },
    {
      caption: "Press Juggle. Two balls landing on one beat crash, and some beat is left with no ball.",
      duration: 4600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(demoRing([null, 1, null, 2, null], { run: CRASHES, step: 380 }));
        col.appendChild(legend()).classList.add("demo-legend");
      },
    },
    {
      caption: "Every beat catches exactly one ball: the loop works. The 4 was left over.",
      duration: 4200,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(demoRing([null, 2, null, 1, null], { run: WORKS, step: 300 }));
        col.appendChild(hand([4], "demo-left"));
      },
    },
    {
      caption: "Two runs. Working on the first is Purrfect, on the second it's Cleared.",
      duration: 3600,
      render(stage) {
        const row = stage.appendChild(el("div", "demo-row"));
        const l = createLives(2);
        l.update(2);
        row.appendChild(l.node);
        const b = row.appendChild(el("span", "kit-btn primary juggle ready kit-tap", "Juggle"));
        b.setAttribute("aria-hidden", "true");
      },
    },
  ],
};
