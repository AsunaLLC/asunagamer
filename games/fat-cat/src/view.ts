/** Drawing helpers shared by the game and its how-to-play demo. */
import { el, verdictMark, verdictOf } from "@purrhaps/game-kit";
import { catches, catchPoints, formatNumber, latestCatch, missesOf, type Question, questionScore, type Range } from "./logic";
import type { Measure } from "./units";

export function withUnit(n: number, unit: string, precise = false): string {
  return `${formatNumber(n, precise)}${unit ? ` ${unit}` : ""}`;
}

/** "300 to 900 m" */
export function rangeText([low, high]: Range, m: Measure): string {
  const [a, b] = [m.show(low), m.show(high)];
  return low === high ? withUnit(a, m.unit, true) : `${formatNumber(a, true)} to ${withUnit(b, m.unit, true)}`;
}

export interface LineMarks {
  crossed?: readonly Range[];
  /** The range being typed, not yet checked. */
  pending?: Range | null;
  caught?: Range | null;
  answer?: number;
}

/**
 * A number line on a log scale, fitted around every range on it: crossed-out ranges are hatched, the
 * range being typed is outlined, a caught one is filled, and the answer is a pin. Decorative: the same
 * information is always in text beside it.
 */
export function numberLine({ crossed = [], pending = null, caught = null, answer }: LineMarks): HTMLElement {
  const wrap = el("div", "line");
  wrap.setAttribute("aria-hidden", "true");
  const all = [...crossed, ...(pending ? [pending] : []), ...(caught ? [caught] : [])];
  const ends = all.flat().concat(answer === undefined ? [] : [answer]).map(Math.log10);
  if (ends.length === 0) {
    wrap.classList.add("empty");
    wrap.appendChild(el("div", "line-track"));
    wrap.appendChild(el("p", "line-hint", "Your range will show here."));
    return wrap;
  }
  let lo = Math.min(...ends);
  let hi = Math.max(...ends);
  const span = Math.max(hi - lo, 0.3);
  const mid = (lo + hi) / 2;
  [lo, hi] = [mid - span * 0.65, mid + span * 0.65];
  const at = (n: number) => `${((Math.log10(n) - lo) / (hi - lo)) * 100}%`;
  const width = ([a, b]: Range) => `max(6px, ${((Math.log10(b) - Math.log10(a)) / (hi - lo)) * 100}%)`;

  const track = wrap.appendChild(el("div", "line-track"));
  const segment = (r: Range, kind: string) => {
    const seg = track.appendChild(el("span", `line-seg ${kind}`));
    seg.style.left = at(r[0]);
    seg.style.width = width(r);
  };
  crossed.forEach((r) => segment(r, "crossed"));
  if (caught) segment(caught, "caught");
  if (pending) segment(pending, "pending");
  if (answer !== undefined) {
    const pin = track.appendChild(el("span", "line-pin"));
    pin.style.left = at(answer);
  }
  const scale = wrap.appendChild(el("div", "line-scale"));
  const round = (x: number) => formatNumber(Number(x.toPrecision(2)));
  scale.append(el("span", "", round(10 ** lo)), el("span", "", round(10 ** hi)));
  return wrap;
}

/** The ranges and answer of a number line, in the player's units. */
export function shownMarks(m: Measure, marks: LineMarks): LineMarks {
  const range = (r: Range): Range => [m.show(r[0]), m.show(r[1])];
  return {
    crossed: marks.crossed?.map(range),
    pending: marks.pending ? range(marks.pending) : marks.pending,
    caught: marks.caught ? range(marks.caught) : marks.caught,
    answer: marks.answer === undefined ? undefined : m.show(marks.answer),
  };
}

/** One checked range in a list: in the player's units (`m`), crossed out or a catch with its points (less 20 per miss). */
export function rangeRow(range: Range, answer: number, m: Measure, tryNumber?: number, misses = 0): HTMLElement {
  const hit = catches(range, answer);
  const row = el("li", `range-row ${hit ? "caught" : "crossed"}`);
  if (tryNumber !== undefined) row.appendChild(el("span", "range-try", String(tryNumber)));
  const verdict = hit ? `Caught: ${catchPoints(range, misses)} points` : "Not in here";
  const text = row.appendChild(el("span", "range-text"));
  text.append(el("span", "range-value", rangeText(range, m)), el("span", "range-verdict", verdict));
  const mark = row.appendChild(el("span", "range-mark"));
  mark.appendChild(verdictMark(verdictOf(hit)));
  row.setAttribute("aria-label", `${tryNumber !== undefined ? `Try ${tryNumber}, ` : ""}${rangeText(range, m)}: ${verdict}`);
  return row;
}

/**
 * One question's answer card: the answer, how your ranges did and the source, over a number line of
 * every range you tried. With `full` (the finished review) it also repeats the question and lists the ranges.
 */
export function summary(q: Question, m: Measure, guesses: readonly Range[], label: string, full = false): HTMLElement {
  const card = el("section", "reveal");
  // The label, question, answer and verdict read as one idea, closer together than the card's blocks.
  const head = card.appendChild(el("div", "reveal-head"));
  const labelNode = head.appendChild(el("p", "answer-label", label));
  if (full) {
    // Each question in the finished review is a heading to jump between.
    labelNode.setAttribute("role", "heading");
    labelNode.setAttribute("aria-level", "2");
  }
  if (full) head.appendChild(el("p", "review-question", m.text));
  head.appendChild(el("p", "answer", withUnit(m.answer, m.unit, true)));
  const hit = latestCatch(guesses, q.answer);
  const n = guesses.length;
  const misses = missesOf(guesses, q.answer);
  const tightened = guesses.filter((g) => catches(g, q.answer)).length > 1;
  const verdict = hit
    ? `Caught with ${rangeText(hit, m)}${tightened ? " (tightened)" : ""}: ${questionScore(guesses, q.answer)} points.`
    : `Not caught in ${n} ${n === 1 ? "try" : "tries"}: 0 points.`;
  head.appendChild(el("p", "verdict", verdict));
  const crossed = guesses.filter((g) => !catches(g, q.answer));
  if (n) card.appendChild(numberLine(shownMarks(m, { crossed, caught: hit, answer: q.answer })));
  if (q.source) card.appendChild(el("p", "source", `Source: ${q.source}`));
  if (full && n) {
    const list = card.appendChild(el("ol", "ranges"));
    list.setAttribute("aria-label", "Your ranges");
    list.append(...guesses.map((g, i) => rangeRow(g, q.answer, m, i + 1, misses)));
  }
  return card;
}

/** The plain counter beside the paw icons. */
export function triesLeft(left: number): string {
  return `${left} ${left === 1 ? "try" : "tries"} left`;
}

export function questionCard(question: string): HTMLElement {
  return el("h1", "question", question);
}
