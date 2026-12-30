/** Drawing helpers shared by the game, its results review and its how-to-play demo. */
import { el, verdictTag } from "@purrhaps/game-kit";
import { CHAPTERS, dollars, type Headline, holdingAt, monthName, type MoveReview, type Puzzle } from "./logic";

const NS = "http://www.w3.org/2000/svg";

/** Build an SVG element from numbers and fixed strings only (never puzzle text). */
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent?.appendChild(node);
  return node;
}

let chartCount = 0;
const W = 320;
const H = 150;
const PAD = { left: 12, right: 12, top: 14, bottom: 22 };

export interface ChartView {
  /** Months whose price is shown: 0..through. */
  through: number;
  /** Moves made so far (story months). */
  plan: readonly number[];
  /** Headline months of the chapter being planned, numbered 1..n, with the picked ones. */
  upcoming?: { months: number[]; picked: number[] };
  /** The best run's moves, drawn as dashed ghosts (review only). */
  best?: readonly number[];
  /** Draw the newly revealed stretch from this month (animated). */
  animateFrom?: number;
  /** The last month on the x-axis (default: the story's end), so a chapter being planned gets room. */
  until?: number;
}

/** "In the market" shading, the price line, moves and the chapter still to come. */
export function drawChart(p: Puzzle, view: ChartView, label: string): HTMLElement {
  const box = el("figure", "chart");
  const n = p.months.length;
  const until = Math.min(n - 1, Math.max(view.through, view.until ?? n - 1));
  const shown = p.close.slice(0, view.through + 1);
  const top = Math.max(...shown) * 1.12;
  const x = (m: number) => PAD.left + ((W - PAD.left - PAD.right) * m) / until;
  const y = (v: number) => PAD.top + (H - PAD.top - PAD.bottom) * (1 - v / top);
  const base = H - PAD.bottom;

  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", class: "chart-svg" });
  root.setAttribute("aria-label", label);

  // Chapter bands: the ones still to come are hatched.
  const span = n / CHAPTERS;
  const defs = svg("defs", {}, root);
  const hatchId = `hatch-${++chartCount}`;
  const hatch = svg("pattern", { id: hatchId, width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  svg("line", { x1: 0, y1: 0, x2: 0, y2: 8, class: "hatch" }, hatch);
  for (let c = 0; c < CHAPTERS && c * span <= until; c++) {
    const from = c * span;
    const to = Math.min(until, (c + 1) * span);
    if (from > view.through) {
      svg("rect", { x: x(from - 0.5), y: PAD.top, width: x(to) - x(from - 0.5), height: base - PAD.top, fill: `url(#${hatchId})`, class: "future" }, root);
    }
    if (c > 0) svg("line", { x1: x(from - 0.5), y1: PAD.top - 6, x2: x(from - 0.5), y2: base, class: "divider" }, root);
  }

  // Year labels at each January (and the first month), never crowding each other or the edges.
  let lastLabel = -Infinity;
  p.months.slice(0, until + 1).forEach((m, i) => {
    if (i !== 0 && !m.endsWith("-01")) return;
    if (x(i) - lastLabel < 40 || x(i) > W - 18) return;
    const t = svg("text", { x: x(i), y: H - 6, class: "axis", "text-anchor": i === 0 ? "start" : "middle" }, root);
    t.textContent = m.slice(0, 4);
    lastLabel = x(i);
  });
  svg("line", { x1: PAD.left, y1: base, x2: W - PAD.right, y2: base, class: "baseline" }, root);

  // Shade the months the player held the stock.
  for (let m = 1; m <= view.through; m++) {
    if (!holdingAt(view.plan, m)) continue;
    svg("polygon", { points: `${x(m - 1)},${base} ${x(m - 1)},${y(p.close[m - 1]!)} ${x(m)},${y(p.close[m]!)} ${x(m)},${base}`, class: "held" }, root);
  }

  const points = shown.map((v, m) => `${x(m)},${y(v)}`).join(" ");
  const line = svg("polyline", { points, class: "price" }, root);
  if (view.animateFrom !== undefined && view.animateFrom < view.through) {
    const old = shown.slice(0, view.animateFrom + 1).map((v, m) => `${x(m)},${y(v)}`).join(" ");
    svg("polyline", { points: old, class: "price" }, root);
    const fresh = shown.map((v, m) => ({ v, m })).slice(view.animateFrom);
    line.setAttribute("points", fresh.map(({ v, m }) => `${x(m)},${y(v)}`).join(" "));
    line.classList.add("draw");
    const length = fresh.reduce((s, cur, i) => (i === 0 ? 0 : s + Math.hypot(x(cur.m) - x(fresh[i - 1]!.m), y(cur.v) - y(fresh[i - 1]!.v))), 0);
    line.style.setProperty("--len", String(Math.ceil(length)));
  }

  // Start and latest price.
  const tag = (m: number, anchor: string, cls: string) => {
    const t = svg("text", { x: x(m) + (anchor === "start" ? 2 : -2), y: Math.max(12, y(p.close[m]!) - 6), "text-anchor": anchor, class: `price-tag ${cls}` }, root);
    t.textContent = dollars(p.close[m]!);
  };
  tag(0, "start", "first");
  if (view.through > 0) tag(view.through, view.through > n * 0.6 ? "end" : "start", "last");

  for (const m of view.best ?? []) {
    // A ring just outside a move's circle (r 9), so a move on the best run's month still shows it.
    svg("circle", { cx: x(m), cy: y(p.close[m]!), r: 12, class: "ghost" }, root);
  }
  view.plan.forEach((m, i) => {
    if (m > view.through) return;
    const g = svg("g", { class: `move ${i % 2 === 0 ? "sell" : "buy"}` }, root);
    svg("circle", { cx: x(m), cy: y(p.close[m]!), r: 9 }, g);
    const t = svg("text", { x: x(m), y: y(p.close[m]!) + 5, "text-anchor": "middle" }, g);
    t.textContent = i % 2 === 0 ? "S" : "B";
  });

  // Numbered pins for the chapter being planned, matching its headline cards.
  // Pins too close to the one before (closer than a pin's width) step up a row so their numbers stay readable.
  let prevX = -Infinity;
  let prevRow = 0;
  view.upcoming?.months.forEach((m, i) => {
    const picked = view.upcoming!.picked.includes(i);
    const row = x(m) - prevX < 22 ? 1 - prevRow : 0;
    prevX = x(m);
    prevRow = row;
    const cy = base - row * 22;
    const g = svg("g", { class: `pin${picked ? " picked" : ""}` }, root);
    svg("line", { x1: x(m), y1: PAD.top, x2: x(m), y2: cy, class: "pin-line" }, g);
    svg("circle", { cx: x(m), cy, r: 10 }, g);
    const t = svg("text", { x: x(m), y: cy + 5, "text-anchor": "middle" }, g);
    t.textContent = String(i + 1);
  });

  box.appendChild(root);
  return box;
}

export type MoveKind = "sell" | "buy";
export const moveWord = (k: MoveKind) => (k === "sell" ? "Sell here" : "Buy back here");

/** One headline the player can act on: number, month, text, and the move it carries if picked. */
export function headlineCard(h: Headline, n: number, move: MoveKind | null): HTMLButtonElement {
  const b = el("button", `headline${move ? ` picked ${move}` : ""}`);
  b.type = "button";
  b.setAttribute("aria-pressed", String(move !== null));
  b.appendChild(el("span", "pin-number", String(n)));
  // Spaces between the parts only separate words for screen readers: grid and flex don't render them.
  b.append(" ");
  const body = b.appendChild(el("span", "headline-body"));
  body.appendChild(el("span", "headline-month", monthName(h.month)));
  body.append(" ");
  body.appendChild(el("span", "headline-text", h.text));
  const chip = b.appendChild(el("span", "move-chip", move ? moveWord(move) : ""));
  chip.hidden = !move;
  // Starts with the visible pin number so voice control users can say what they see (WCAG 2.5.3).
  b.setAttribute("aria-label", `${n}. ${monthName(h.month)}: ${h.text}.${move ? ` ${moveWord(move)}.` : ""}`);
  return b;
}

/** A played headline in the story so far: month, text, and the trade if the player moved on it. */
export function playedRow(h: Headline, price: number, move: MoveKind | null, after?: number): HTMLLIElement {
  const li = el("li", `played${move ? ` ${move}` : ""}`);
  li.appendChild(el("span", "played-month", monthName(h.month)));
  li.appendChild(el("span", "played-text", h.text));
  li.appendChild(el("span", "played-price", move ? `${move === "sell" ? "Sold" : "Bought"} at ${dollars(price)}` : dollars(price)));
  if (after !== undefined) {
    const change = Math.round((100 * (after - price)) / price);
    const word = change > 0 ? `up ${change}%` : change < 0 ? `down ${-change}%` : "flat";
    li.appendChild(el("span", `played-after ${change > 0 ? "up" : change < 0 ? "down" : "flat"}`, `2 months later: ${dollars(after)}, ${word}`));
  }
  return li;
}

/** Where the player stands as a chapter starts: holding the stock or in cash. */
export function positionBadge(holding: boolean): HTMLElement {
  const box = el("p", `position ${holding ? "holding" : "cash"}`, holding ? "You own the stock" : "You're in cash");
  return box;
}

/** "2 moves left" with a pip per move: stories under the original three-move rules. */
export function movesPips(left: number, total: number): HTMLElement {
  const box = el("div", "moves");
  const pips = box.appendChild(el("span", "pips"));
  pips.setAttribute("aria-hidden", "true");
  for (let i = 0; i < total; i++) pips.appendChild(el("span", `pip${i < left ? " on" : ""}`));
  box.appendChild(el("span", "moves-left", `${left} ${left === 1 ? "move" : "moves"} left`));
  return box;
}


/** Money now against holding all along. */
export function moneyLine(you: number, hold: number): HTMLElement {
  const p = el("p", "money");
  p.append(el("span", "", "You: "), el("b", "", dollars(you)), el("span", "sep", " · "), el("span", "", "Holding: "), el("b", "", dollars(hold)));
  return p;
}

/** A review row for one move: was it right, what it traded at and where the price went next. */
export function moveRow(p: Puzzle, h: Headline, r: MoveReview): HTMLLIElement {
  const li = el("li", "move-row");
  li.appendChild(verdictTag(r.verdict, r.verdict === "right" ? "Paid off" : r.verdict === "close" ? "Flat" : "Cost you"));
  const text = li.appendChild(el("div", "move-text"));
  text.appendChild(el("b", "", `${r.kind === "sell" ? "Sold" : "Bought back"} ${monthName(h.month)} at ${dollars(r.price)}`));
  text.appendChild(el("span", "move-headline", h.text));
  const next = r.until === p.months.length - 1 ? "at the end" : `at your next move (${monthName(p.months[r.until]!)})`;
  text.appendChild(el("span", "move-after", `Price ${next}: ${dollars(r.untilPrice)}`));
  return li;
}
