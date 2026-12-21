/** Drawing for Biscuit Beat, shared by the game and the how-to-play demo. */
import { el, type Verdict, verdictMark } from "@purrhaps/game-kit";
import {
  type Grade,
  markOf,
  type Paw,
  type Puzzle,
  SLOTS,
  type Summary,
  WINDOW_MS,
} from "./logic";

const SVG_NS = "http://www.w3.org/2000/svg";
/** Slot k sits at this angle, clockwise from twelve o'clock. */
export const slotAngle = (k: number) => (k * 360) / SLOTS;
const PRINT_R = 62;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

const polar = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
};

/** A paw print (same geometry as the theme's PAW_SVG), centred on 0,0. */
function pawShape(scale: number): SVGGElement {
  const g = svg("g", { transform: `scale(${scale}) translate(-12 -12)` });
  g.append(
    svg("ellipse", { cx: 12, cy: 16, rx: 6, ry: 5 }),
    svg("circle", { cx: 5, cy: 10, r: 2.6 }),
    svg("circle", { cx: 9.5, cy: 5.5, r: 2.6 }),
    svg("circle", { cx: 14.5, cy: 5.5, r: 2.6 }),
    svg("circle", { cx: 19, cy: 10, r: 2.6 }),
  );
  return g;
}

/**
 * "C" a normal lap (tap the pad of the print's colour), "F" a swap lap (tap
 * the other pad), "R" the count-in before the song. The letters are the payload's.
 */
export type RingCard = "C" | "F" | "R";

export const CARD_WORD: Record<RingCard, string> = { C: "TAP", F: "SWAP", R: "READY" };
const CARD_SUB: Record<RingCard, string> = { C: "same colour", F: "other pad", R: "count in" };

export interface RingView {
  node: SVGSVGElement;
  /** Show a ring pattern (8 slots of L, R or .). */
  setRing(ring: string): void;
  setCard(card: RingCard, next: RingCard | null): void;
  /** Free text in the middle (calibration count-in). */
  setHub(word: string, sub: string): void;
  /** Tail angle in degrees, clockwise from twelve o'clock. */
  setAngle(deg: number): void;
  /** One mark per slot (null = none). */
  setMarks(marks: readonly (Grade | null)[]): void;
  /** Light beat 0..3 (or none) and give the cushion a thump. */
  setBeat(beat: number | null): void;
  /** Squish the print at a slot (a successful tap). */
  squish(slot: number): void;
  /** The next pattern, small and faint inside the ring (null hides it). */
  setNext(ring: string | null): void;
}

/** A ring pattern read aloud, clockwise from twelve o'clock: "pink, rest, dark, ...". */
export const patternWords = (ring: string) => [...ring].map((c) => (c === "." ? "rest" : c === "L" ? "pink" : "dark")).join(", ");

export function createRing(label = "Pattern ring"): RingView {
  const root = svg("svg", { viewBox: "-100 -100 200 200", class: "ring", role: "img" });
  root.setAttribute("aria-label", label);
  const cushion = root.appendChild(svg("g", { class: "cushion" }));
  cushion.append(svg("circle", { r: 94, class: "cushion-body" }), svg("circle", { r: 46, class: "cushion-seam" }));
  const beatNums = [0, 1, 2, 3].map((b) => {
    const p = polar(slotAngle(b * 2), 84);
    const t = cushion.appendChild(svg("text", { x: p.x, y: p.y + 3.5, class: "beat-num" }));
    t.textContent = String(b + 1);
    return t;
  });
  const slots = Array.from({ length: SLOTS }, (_, k) => {
    const p = polar(slotAngle(k), PRINT_R);
    const g = cushion.appendChild(svg("g", { class: "slot", transform: `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})` }));
    g.appendChild(svg("circle", { r: k % 2 === 0 ? 4.2 : 3, class: "slot-dot" }));
    const mark = g.appendChild(svg("g", { class: "mark" }));
    mark.append(svg("circle", { r: 17 }), svg("path", { d: "M-6 -6 L6 6 M6 -6 L-6 6", class: "mark-x" }));
    const print = g.appendChild(svg("g", { class: "print" }));
    print.appendChild(pawShape(1.15));
    return { g, mark, print };
  });
  // The next pattern, a lap ahead: small faint prints just inside the seam.
  const ghosts = Array.from({ length: SLOTS }, (_, k) => {
    const p = polar(slotAngle(k), 39);
    const g = cushion.appendChild(svg("g", { class: "ghost", transform: `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})` }));
    g.appendChild(pawShape(0.42));
    return g;
  });
  const tail = root.appendChild(svg("g", { class: "tail" }));
  tail.append(
    svg("path", { d: "M0 -30 C 9 -44 -9 -56 0 -72", class: "tail-body" }),
    svg("circle", { cx: 0, cy: -76, r: 6.5, class: "tail-tip" }),
  );
  const hub = root.appendChild(svg("g", { class: "hub" }));
  hub.appendChild(svg("circle", { r: 31, class: "hub-body" }));
  const word = hub.appendChild(svg("text", { y: 2, class: "hub-word" }));
  const sub = hub.appendChild(svg("text", { y: 14, class: "hub-sub" }));

  let ringNow = "";
  let cardNow = "";
  let thumpTimer: ReturnType<typeof setTimeout> | undefined;

  return {
    node: root,
    setRing(ring) {
      if (ring === ringNow) return;
      ringNow = ring;
      root.setAttribute("aria-label", /[LR]/.test(ring) ? `${label}: ${patternWords(ring)}` : label);
      slots.forEach((s, k) => {
        const c = ring[k];
        s.g.classList.toggle("has-print", c === "L" || c === "R");
        s.g.classList.toggle("paw-L", c === "L");
        s.g.classList.toggle("paw-R", c === "R");
      });
    },
    setCard(card, upcoming) {
      const key = `${card}${upcoming ?? ""}`;
      if (key === cardNow) return;
      cardNow = key;
      root.classList.toggle("card-F", card === "F");
      root.classList.toggle("card-R", card === "R");
      word.textContent = CARD_WORD[card];
      // The line under the word says what to do, or warns one lap ahead when the next lap changes.
      // Only a change of pad rule gets a warning: into SWAP, or back out of it.
      const next = upcoming === "F" && card !== "F" ? "SWAP" : upcoming === "C" && card === "F" ? "normal" : null;
      sub.textContent = next ? `next: ${next}` : CARD_SUB[card];
      sub.classList.toggle("next-change", next !== null);
    },
    setHub(w, s) {
      cardNow = "";
      root.classList.remove("card-F", "card-R");
      word.textContent = w;
      sub.textContent = s;
      sub.classList.remove("next-change");
    },
    setAngle(deg) {
      tail.setAttribute("transform", `rotate(${deg.toFixed(2)})`);
    },
    setMarks(marks) {
      slots.forEach((s, k) => {
        const m = marks[k] ?? null;
        s.mark.setAttribute("class", m ? `mark show ${m}` : "mark");
      });
    },
    setBeat(beat) {
      beatNums.forEach((t, b) => t.classList.toggle("lit", b === beat));
      if (beat === null) return;
      root.classList.remove("thump");
      void root.getBoundingClientRect();
      root.classList.add("thump");
      clearTimeout(thumpTimer);
      thumpTimer = setTimeout(() => root.classList.remove("thump"), 120);
    },
    setNext(next) {
      root.classList.toggle("has-next", next !== null);
      ghosts.forEach((g, k) => {
        const c = next?.[k];
        g.classList.toggle("paw-L", c === "L");
        g.classList.toggle("paw-R", c === "R");
      });
    },
    squish(slot) {
      const p = slots[slot]?.print;
      if (!p) return;
      p.classList.remove("squish");
      void p.getBoundingClientRect();
      p.classList.add("squish");
    },
  };
}

/** A big toe-bean pad. */
export function padArt(paw: Paw): SVGSVGElement {
  const root = svg("svg", { viewBox: "0 0 100 80", class: `pad-art pad-art-${paw}`, "aria-hidden": "true" });
  const flip = paw === "R" ? "translate(100 0) scale(-1 1)" : "";
  const g = root.appendChild(svg("g", { transform: flip }));
  g.append(
    svg("path", { d: "M50 34 C 70 34 80 52 76 64 C 72 76 60 72 50 72 C 40 72 28 76 24 64 C 20 52 30 34 50 34 Z", class: "bean main" }),
    svg("ellipse", { cx: 18, cy: 34, rx: 9, ry: 11, class: "bean", transform: "rotate(-20 18 34)" }),
    svg("ellipse", { cx: 36, cy: 16, rx: 9, ry: 11, class: "bean", transform: "rotate(-8 36 16)" }),
    svg("ellipse", { cx: 61, cy: 15, rx: 9, ry: 11, class: "bean", transform: "rotate(8 61 15)" }),
    svg("ellipse", { cx: 80, cy: 30, rx: 9, ry: 11, class: "bean", transform: "rotate(22 80 30)" }),
  );
  return root;
}

export interface PadsView {
  node: HTMLElement;
  pads: Record<Paw, HTMLButtonElement>;
  /** Show a pad press for `holdMs` (for keys, and held longer in the demo so it reads). */
  press(paw: Paw, holdMs?: number): void;
}

export function createPads(): PadsView {
  const node = el("div", "pads");
  const make = (paw: Paw) => {
    const b = node.appendChild(el("button", `pad pad-${paw}`));
    b.type = "button";
    // The name starts with what the pad shows ("Left F"), so voice control and label-in-name both match.
    b.setAttribute("aria-label", paw === "L" ? "Left, F key, pink pad" : "Right, J key, dark pad");
    b.appendChild(padArt(paw));
    const label = b.appendChild(el("span", "pad-label", paw === "L" ? "Left" : "Right"));
    // A space between the word and the key (the flex gap draws it; this keeps the text "Left F", not "LeftF").
    label.append(" ", el("kbd", "", paw === "L" ? "F" : "J"));
    return b;
  };
  const pads = { L: make("L"), R: make("R") };
  const timers: Partial<Record<Paw, ReturnType<typeof setTimeout>>> = {};
  return {
    node,
    pads,
    press(paw, holdMs = 110) {
      const b = pads[paw];
      b.classList.add("down");
      clearTimeout(timers[paw]);
      timers[paw] = setTimeout(() => b.classList.remove("down"), holdMs);
    },
  };
}

/** Plain timing grades. (The internal keys predate the rename and are kept so saved code paths don't churn.) */
export const GRADE_WORD: Record<Grade, string> = { purrfect: "Perfect", good: "Good", sloppy: "OK", miss: "Miss" };

/** The shared right/close/wrong marks for timing grades: on the beat is a paw, early or late a ~, a miss an X. */
export const GRADE_VERDICT: Record<Grade, Verdict> = { purrfect: "right", good: "close", sloppy: "close", miss: "wrong" };

/** Early/late timing of every beat, swap laps drawn as diamonds. */
export function timingChart(summary: Summary): SVGSVGElement {
  const W = 320;
  const H = 150;
  const left = 30;
  const right = W - 6;
  const top = 12;
  const bottom = H - 16;
  const span = WINDOW_MS.sloppy;
  const yOf = (err: number) => top + ((err + span) / (2 * span)) * (bottom - top);
  const hits = summary.sections.flatMap((r) => r.hits);
  const xOf = (i: number) => left + ((i + 0.5) / Math.max(1, hits.length)) * (right - left);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img" });
  const early = hits.filter((h) => h.error !== null && h.error < 0).length;
  const late = hits.filter((h) => h.error !== null && h.error > 0).length;
  root.setAttribute("aria-label", `Timing of all ${hits.length} beats: ${early} early, ${late} late, ${summary.counts.miss} missed`);
  const band = (from: number, to: number, cls: string) =>
    root.appendChild(svg("rect", { x: left, width: right - left, y: yOf(from), height: yOf(to) - yOf(from), class: cls }));
  band(-span, span, "band-sloppy");
  band(-WINDOW_MS.good, WINDOW_MS.good, "band-good");
  band(-WINDOW_MS.purrfect, WINDOW_MS.purrfect, "band-purrfect");
  root.appendChild(svg("line", { x1: left, x2: right, y1: yOf(0), y2: yOf(0), class: "axis" }));
  for (const [text, y] of [
    ["early", top + 8],
    ["late", bottom - 2],
  ] as const) {
    const t = root.appendChild(svg("text", { x: left - 4, y, class: "chart-label end" }));
    t.textContent = text;
  }
  const zero = root.appendChild(svg("text", { x: left - 4, y: yOf(0) + 3, class: "chart-label end" }));
  zero.textContent = "0";

  let i = 0;
  summary.sections.forEach((r, s) => {
    const x0 = xOf(i) - (0.5 * (right - left)) / Math.max(1, hits.length);
    if (s > 0) root.appendChild(svg("line", { x1: x0, x2: x0, y1: top, y2: bottom, class: "divider" }));
    const label = root.appendChild(svg("text", { x: x0 + 3, y: H - 3, class: "chart-label" }));
    label.textContent = String(s + 1);
    for (const h of r.hits) {
      const x = xOf(i++);
      if (h.grade === "miss" || h.grade === null || h.error === null) {
        root.appendChild(svg("path", { d: `M${x - 2.6} ${bottom + 3} l5.2 5.2 m0 -5.2 l-5.2 5.2`, class: "dot-miss" }));
        continue;
      }
      const y = yOf(h.error);
      const shape = h.note.flip
        ? svg("rect", { x: x - 2.4, y: y - 2.4, width: 4.8, height: 4.8, transform: `rotate(45 ${x} ${y})` })
        : svg("circle", { cx: x, cy: y, r: 2.6 });
      shape.setAttribute("class", `dot ${h.grade}`);
      root.appendChild(shape);
    }
  });
  return root;
}

/** One section's pattern and how each lap went. */
export function sectionRow(puzzle: Puzzle, s: number, summary: Summary): HTMLElement {
  const section = puzzle.sections[s]!;
  const r = summary.sections[s]!;
  const row = el("li", "sec-row");
  const head = row.appendChild(el("div", "sec-head"));
  head.appendChild(el("b", "sec-num", String(s + 1)));
  const strip = head.appendChild(el("span", "strip"));
  strip.setAttribute("role", "img");
  strip.setAttribute("aria-label", `Pattern ${patternWords(section.ring)}`);
  for (const c of section.ring) strip.appendChild(el("span", `cell${c === "." ? "" : ` paw-${c}`}`));
  const pct = r.beats ? Math.round((100 * r.credit) / r.beats) : 0;
  head.appendChild(el("span", "sec-pct", `${pct}%`));
  const laps = row.appendChild(el("div", "laps"));
  r.laps.forEach((lap) => {
    const lp = lap.beats ? Math.round((100 * lap.credit) / lap.beats) : 0;
    const chip = laps.appendChild(el("span", `lap ${lap.flip ? "flip" : "copy"} ${markOf(lap.credit, lap.beats)}`));
    // Its text ("Swap 80%") is its name: a plain span can't carry aria-label.
    chip.textContent = `${lap.flip ? "Swap" : "Normal"} ${lp}%`;
  });
  return row;
}

export function reviewView(puzzle: Puzzle, summary: Summary): HTMLElement {
  const box = el("section", "review");
  box.setAttribute("aria-label", "Your result");
  const head = box.appendChild(el("div", "review-head"));
  head.appendChild(el("h2", "review-title", "Your timing"));
  const tally = head.appendChild(el("ul", "tally"));
  for (const g of ["purrfect", "good", "sloppy", "miss"] as const) {
    const li = tally.appendChild(el("li", `t-${g}`));
    const count = li.appendChild(el("b"));
    count.append(verdictMark(GRADE_VERDICT[g]), String(summary.counts[g]));
    li.append(el("span", "", GRADE_WORD[g]));
  }
  const extra = tally.appendChild(el("li", "t-extra"));
  const extraCount = extra.appendChild(el("b"));
  extraCount.append(verdictMark("wrong"), String(summary.extra));
  extra.append(el("span", "", "Extra taps"));
  const facts = head.appendChild(el("p", "facts"));
  const mean = summary.meanError;
  const lean = mean === null ? "No hits to time." : Math.abs(mean) < 5 ? "Dead on the beat on average." : `On average ${Math.round(Math.abs(mean))} ms ${mean < 0 ? "early" : "late"}.`;
  facts.textContent = `${lean} Swap laps: ${summary.flips.hit}/${summary.flips.total} taps on the correct side.`;
  const fig = box.appendChild(el("figure", "chart-box"));
  fig.appendChild(timingChart(summary));
  const cap = fig.appendChild(el("figcaption", "chart-cap"));
  cap.append(
    el("span", "key purrfect", "Perfect"),
    el("span", "key good", "Good"),
    el("span", "key sloppy", "OK"),
    el("span", "key miss", "Miss"),
    el("span", "key flip", "Swap lap"),
  );
  const list = box.appendChild(el("ol", "sections"));
  puzzle.sections.forEach((_, s) => list.appendChild(sectionRow(puzzle, s, summary)));
  return box;
}
