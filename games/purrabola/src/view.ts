/**
 * Drawing helpers shared by the game and its how-to-play demo.
 *
 * The loop is a ring of beats, beat 1 at the top, running clockwise. Each beat
 * is a round slot: a fixed throw, a gap, or a card the player dealt. A run
 * draws every throw's arc to the beat it lands on, one beat after another
 * (CSS delays, so the demo and the game animate the same way), then marks the
 * beats where two balls crash and the beats no ball reaches.
 */
import { el } from "@purrhaps/game-kit";
import type { RunResult } from "./logic";

/** Ring geometry, in % of the ring's width. */
const SLOT = 17;
const RADIUS = 50 - SLOT / 2 - 1;
const LABEL_RADIUS = RADIUS - 16;

const ICONS = {
  /** Two balls bumping: a burst. */
  crash: `<path d="M12 2.5l2.2 5.3 5.6-1.6-3 5 4.7 3.2-5.7.7.3 5.7-4.1-4-4.1 4 .3-5.7-5.7-.7 4.7-3.2-3-5 5.6 1.6z" fill="currentColor" stroke="none"/>`,
  /** Nothing lands: a hollow ring. */
  empty: `<circle cx="12" cy="12" r="6.5" fill="none"/>`,
  /** One ball caught: a yarn ball. */
  ball: `<circle cx="12" cy="12" r="8" fill="currentColor" stroke="none"/><path d="M6 9.5c4 0 8 2 11 6M5.5 14c3.5-.5 7.5 1 10 4M9 5c3 2 6 6 7 10" fill="none" stroke="#fff" stroke-width="1.6"/>`,
  check: `<path d="M5 12.5l4.5 4.5L19 7.5" fill="none"/>`,
  cross: `<path d="M7 7l10 10M17 7L7 17" fill="none"/>`,
} as const;
export type IconName = keyof typeof ICONS;

/** A small stroked icon, built only from the constants above. */
export function icon(name: IconName, className = "icon"): HTMLElement {
  const span = el("span", className);
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

/** Where beat `i` of `n` sits, in % of the ring. */
export function beatPoint(i: number, n: number, radius = RADIUS) {
  const a = (2 * Math.PI * i) / n;
  return { x: 50 + radius * Math.sin(a), y: 50 - radius * Math.cos(a) };
}

/** A card the player can deal: its height, big. */
export function card(height: number, id: string | null, className = ""): HTMLButtonElement {
  const b = el("button", `card${className ? ` ${className}` : ""}`);
  b.type = "button";
  b.appendChild(el("span", "card-num", String(height)));
  if (id !== null) b.dataset.placeItem = id;
  b.setAttribute("aria-label", `Throw height ${height}`);
  return b;
}

/** What sits on one beat of the ring. */
export type Beat = { kind: "fixed"; height: number } | { kind: "gap" } | { kind: "card"; height: number; id: string | null };

/** How a run (or the review) marks the ring. */
export interface RingRun {
  pattern: readonly number[];
  result: RunResult;
  /** Milliseconds between throws; 0 draws everything at once. */
  stepMs: number;
  /** Draw only these throws' arcs, with no marks (the demo's counting step). */
  only?: number[];
}

export interface RingOptions {
  beats: Beat[];
  run?: RingRun | null;
  /** Gap slots become drop targets with these ids (`beat-<i>`). */
  interactive?: boolean;
  className?: string;
  /** Beat to highlight (the demo's "count from here"). */
  focus?: number | null;
}

/** Path for a throw from beat i landing on beat j, trimmed to the slots' edges. */
function arcPath(i: number, j: number, n: number): string {
  const a = beatPoint(i, n);
  const r = SLOT / 2 + 1;
  if (i === j) {
    // A throw that comes back to its own beat: a loop into the ring.
    const inward = beatPoint(i, n, RADIUS - r - 14);
    const side = beatPoint(i + 0.35, n, RADIUS - r);
    const other = beatPoint(i - 0.35, n, RADIUS - r);
    return `M${side.x.toFixed(2)} ${side.y.toFixed(2)} Q${inward.x.toFixed(2)} ${inward.y.toFixed(2)} ${other.x.toFixed(2)} ${other.y.toFixed(2)}`;
  }
  const b = beatPoint(j, n);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const c = { x: 50 + (mid.x - 50) * 0.45, y: 50 + (mid.y - 50) * 0.45 };
  const trim = (p: { x: number; y: number }) => {
    const dx = c.x - p.x;
    const dy = c.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / len) * r, y: p.y + (dy / len) * r };
  };
  const s = trim(a);
  const e = trim(b);
  return `M${s.x.toFixed(2)} ${s.y.toFixed(2)} Q${c.x.toFixed(2)} ${c.y.toFixed(2)} ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

/** How long a run's animation lasts, in ms (the game waits this long before reporting). */
export const runDuration = (n: number, stepMs: number) => (stepMs === 0 ? 0 : n * stepMs + 500);

/** The ring of beats, with a run's arcs and marks when given. */
export function ring(opts: RingOptions): HTMLElement {
  const n = opts.beats.length;
  const root = el("div", `ring${opts.className ? ` ${opts.className}` : ""}`);
  root.style.setProperty("--slot", `${SLOT}%`);

  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("class", "ring-arcs");
  svg.setAttribute("aria-hidden", "true");
  const defs = svg.appendChild(document.createElementNS(NS, "defs"));
  for (const kind of ["ok", "crash"]) {
    const marker = defs.appendChild(document.createElementNS(NS, "marker"));
    marker.setAttribute("id", `arrow-${kind}`);
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", "6");
    marker.setAttribute("refY", "5");
    marker.setAttribute("markerWidth", "4");
    marker.setAttribute("markerHeight", "4");
    marker.setAttribute("orient", "auto-start-reverse");
    const tip = marker.appendChild(document.createElementNS(NS, "path"));
    tip.setAttribute("d", "M0 0L10 5L0 10z");
    tip.setAttribute("class", `arrow-tip ${kind}`);
  }
  const guide = svg.appendChild(document.createElementNS(NS, "circle"));
  guide.setAttribute("cx", "50");
  guide.setAttribute("cy", "50");
  guide.setAttribute("r", String(RADIUS));
  guide.setAttribute("class", "ring-guide");
  root.appendChild(svg);

  const run = opts.run ?? null;
  const crashThrows = new Set(run?.result.crashes.map((c) => c.throwBeat) ?? []);
  const crashBeats = new Set(run?.result.crashes.map((c) => c.landBeat) ?? []);
  const emptyBeats = new Set(run?.result.empty ?? []);
  const step = run?.stepMs ?? 0;
  const doneAt = run ? n * step : 0;
  if (run) {
    root.classList.add("ran");
    if (step > 0) root.classList.add("animated");
    run.result.landings.forEach((to, i) => {
      if (run.only && !run.only.includes(i)) return;
      const path = svg.appendChild(document.createElementNS(NS, "path"));
      path.setAttribute("d", arcPath(i, to, n));
      path.setAttribute("pathLength", "100");
      const bad = crashThrows.has(i);
      path.setAttribute("class", `arc${bad ? " crash" : ""}`);
      path.setAttribute("marker-end", `url(#arrow-${bad ? "crash" : "ok"})`);
      path.style.setProperty("--delay", `${(run.only ? run.only.indexOf(i) : i) * step + (run.only ? 400 : 0)}ms`);
    });
  }

  opts.beats.forEach((beat, i) => {
    const p = beatPoint(i, n);
    const label = beatPoint(i, n, LABEL_RADIUS);
    const num = root.appendChild(el("span", "beat-label", String(i + 1)));
    num.style.left = `${label.x}%`;
    num.style.top = `${label.y}%`;
    num.setAttribute("aria-hidden", "true");

    const slot = root.appendChild(el("div", `beat ${beat.kind}`));
    slot.style.left = `${p.x}%`;
    slot.style.top = `${p.y}%`;
    if (opts.focus === i) slot.classList.add("focus");
    const where = `Beat ${i + 1}`;
    if (beat.kind === "fixed") {
      slot.appendChild(el("span", "beat-num", String(beat.height)));
      slot.setAttribute("aria-label", `${where}: fixed throw ${beat.height}`);
      slot.setAttribute("role", "img");
    } else {
      if (opts.interactive) slot.dataset.placeTarget = `beat-${i}`;
      if (beat.kind === "card") {
        const c = slot.appendChild(card(beat.height, beat.id, "on-ring"));
        c.setAttribute("aria-label", `${where}: throw ${beat.height}`);
        if (beat.id === null) c.tabIndex = -1;
      } else {
        const gap = slot.appendChild(el("button", "gap-btn"));
        gap.type = "button";
        gap.setAttribute("aria-label", `${where}: gap, no card yet`);
        if (!opts.interactive) gap.tabIndex = -1;
      }
    }
    if (run && !run.only) {
      const mark = crashBeats.has(i) ? "crash" : emptyBeats.has(i) ? "empty" : "ball";
      const badge = slot.appendChild(icon(mark, `badge ${mark}`));
      badge.style.setProperty("--delay", `${mark === "ball" ? run.result.landings.indexOf(i) * step : doneAt}ms`);
      slot.classList.add(`lands-${mark}`);
      slot.style.setProperty("--delay", `${doneAt}ms`);
      const said = mark === "crash" ? "two balls crash here" : mark === "empty" ? "no ball lands here" : "catches one ball";
      const target = slot.querySelector("button") ?? slot;
      target.setAttribute("aria-label", `${target.getAttribute("aria-label") ?? where}; ${said}`);
    }
  });
  return root;
}

/** The key under a ring after a run. */
export function legend(): HTMLElement {
  const l = el("ul", "legend");
  for (const [name, text] of [
    ["ball", "Catches one ball"],
    ["crash", "Two balls crash"],
    ["empty", "No ball lands"],
  ] as const) {
    const li = l.appendChild(el("li", ""));
    li.appendChild(icon(name, `badge ${name} still`));
    li.appendChild(el("span", "", text));
  }
  return l;
}

/** A pattern as a row of small heights, crashing throws marked (the review and the runs log). */
export function patternRow(pattern: readonly number[], result: RunResult | null, truth: readonly number[] | null = null): HTMLElement {
  const row = el("ol", "pattern-row");
  const bad = new Set(result?.crashes.map((c) => c.throwBeat) ?? []);
  pattern.forEach((h, i) => {
    const wrong = truth !== null && truth[i] !== h;
    const li = row.appendChild(el("li", `${bad.has(i) ? "crash" : ""}${wrong ? " wrong" : ""}`.trim(), String(h)));
    li.setAttribute("aria-label", `beat ${i + 1}: ${h}${bad.has(i) ? ", crashed" : ""}${wrong ? ", not the answer" : ""}`);
  });
  return row;
}

/** A short plain sentence for what a run did. */
export function runSummary(result: RunResult): string {
  if (result.ok) return "Every beat catches one ball.";
  const beats = (xs: number[]) => {
    const names = [...new Set(xs)].sort((a, b) => a - b).map((b) => String(b + 1));
    return names.length === 1 ? `beat ${names[0]}` : `beats ${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  };
  return `Crash on ${beats(result.crashes.map((c) => c.landBeat))}. No ball for ${beats(result.empty)}.`;
}
