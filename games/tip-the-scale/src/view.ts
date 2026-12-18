/** Drawing helpers shared by the game and its how-to-play demo. */
import { el, verdictMark } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import { markAnswer, type Mark, SHAPES, type Shape, type Tilt } from "./logic";

const PATHS: Record<Shape, string> = {
  circle: `<circle cx="12" cy="12" r="9"/>`,
  triangle: `<path d="M12 2.5 L21.5 20.5 H2.5 Z"/>`,
  square: `<rect x="3.5" y="3.5" width="17" height="17" rx="2"/>`,
  diamond: `<path d="M12 1.5 L22.5 12 L12 22.5 L1.5 12 Z"/>`,
  star: `<path d="M12 1.8l3 6.4 7 .8-5.2 4.8 1.4 6.9L12 17.2l-6.2 3.5 1.4-6.9L2 9l7-.8z"/>`,
};

const FILLS: Record<Shape, string> = {
  circle: PALETTE.tangerine,
  triangle: PALETTE.pink,
  square: PALETTE.purple,
  diamond: PALETTE.lilac,
  star: PALETTE.paper,
};

export const SHAPE_NAMES: Record<Shape, string> = {
  circle: "circle",
  triangle: "triangle",
  square: "square",
  diamond: "diamond",
  star: "star",
};

function shapeOf(index: number): Shape {
  return SHAPES[index] ?? "circle";
}

/** Inner SVG markup for one shape. Built only from the constants above. */
function shapeMarkup(index: number): string {
  const shape = shapeOf(index);
  return `<g fill="${FILLS[shape]}" stroke="${PALETTE.ink}" stroke-width="2" stroke-linejoin="round">${PATHS[shape]}</g>`;
}

/** A standalone shape icon. */
export function shapeIcon(index: number, className = "shape"): HTMLElement {
  const span = el("span", className);
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${shapeMarkup(index)}</svg>`;
  return span;
}

export function shapeName(index: number): string {
  return SHAPE_NAMES[shapeOf(index)];
}

const PIVOT_X = 120;
const PIVOT_Y = 30;
const ARM = 86;
const TILT_DEG = 11;

export interface ScaleView {
  node: HTMLElement;
  /** Load the pans and tilt the beam; `weighed` also says the result in words under the scale. */
  set(left: number[], right: number[], tilt: Tilt, weighed?: boolean): void;
}

/** What a weighing showed, in a few plain words. */
export function resultText(tilt: Tilt): string {
  return tilt === "left" ? "Left is heavier" : tilt === "right" ? "Right is heavier" : "Balanced";
}

/** A balance scale. Pans hang level while the beam tilts toward the heavier side. */
export function createScale(): ScaleView {
  const node = el("div", "scale");
  const { ink, paper, tangerine } = PALETTE;
  const pan = (side: "left" | "right", x: number) => `
    <g class="pan pan-${side}">
      <path d="M${x} ${PIVOT_Y} L${x - 30} ${PIVOT_Y + 56} M${x} ${PIVOT_Y} L${x + 30} ${PIVOT_Y + 56}" stroke="${ink}" stroke-width="2"/>
      <g class="pan-load" transform="translate(${x} ${PIVOT_Y + 56})"></g>
      <path d="M${x - 38} ${PIVOT_Y + 56} Q${x} ${PIVOT_Y + 78} ${x + 38} ${PIVOT_Y + 56} Z" fill="${tangerine}" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>
    </g>`;
  node.innerHTML = `
    <svg viewBox="0 0 240 140" aria-hidden="true" focusable="false">
      <path d="M${PIVOT_X} ${PIVOT_Y} L${PIVOT_X - 10} 128 H${PIVOT_X + 10} Z" fill="${ink}"/>
      <rect x="${PIVOT_X - 34}" y="124" width="68" height="10" rx="5" fill="${ink}"/>
      <g class="beam">
        <rect x="${PIVOT_X - ARM - 4}" y="${PIVOT_Y - 4}" width="${2 * ARM + 8}" height="8" rx="4" fill="${paper}" stroke="${ink}" stroke-width="3"/>
      </g>
      ${pan("left", PIVOT_X - ARM)}
      ${pan("right", PIVOT_X + ARM)}
      <circle cx="${PIVOT_X}" cy="${PIVOT_Y}" r="6" fill="${tangerine}" stroke="${ink}" stroke-width="3"/>
    </svg>`;

  const svg = node.querySelector("svg")!;
  const result = node.appendChild(el("p", "scale-result"));
  result.setAttribute("aria-live", "polite");
  const beam = svg.querySelector<SVGGElement>(".beam")!;
  const pans = {
    left: svg.querySelector<SVGGElement>(".pan-left")!,
    right: svg.querySelector<SVGGElement>(".pan-right")!,
  };

  function load(group: SVGGElement, shapes: number[]) {
    const g = group.querySelector(".pan-load")!;
    const size = 20;
    g.innerHTML = shapes
      .map((s, i) => {
        // Stack in two rows when crowded.
        const row = shapes.length > 3 && i >= Math.ceil(shapes.length / 2) ? 1 : 0;
        const perRow = shapes.length > 3 ? Math.ceil(shapes.length / 2) : shapes.length;
        const col = row ? i - perRow : i;
        const rowWidth = (row ? shapes.length - perRow : perRow) * (size - 2);
        const x = -rowWidth / 2 + col * (size - 2) - 1;
        const y = -size - row * (size - 4) + 2;
        return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24">${shapeMarkup(s)}</svg>`;
      })
      .join("");
  }

  return {
    node,
    set(left, right, tilt, weighed = false) {
      // The label keeps its space when empty, so nothing below it moves.
      result.textContent = weighed ? resultText(tilt) : "";
      result.classList.toggle("shown", weighed);
      load(pans.left, left);
      load(pans.right, right);
      const deg = tilt === "left" ? -TILT_DEG : tilt === "right" ? TILT_DEG : 0;
      const drop = Math.sin((deg * Math.PI) / 180) * ARM;
      beam.style.transform = `rotate(${deg}deg)`;
      pans.left.style.transform = `translateY(${-drop}px)`;
      pans.right.style.transform = `translateY(${drop}px)`;
    },
  };
}

export function tiltText(tilt: Tilt): string {
  return tilt === "left" ? "left is heavier" : tilt === "right" ? "right is heavier" : "they balance";
}

const TAB_ICONS = {
  weigh: `<path d="M12 4v15M7 20h10M4 7h16"/><path d="M4 7 1.5 13h5ZM20 7l-2.5 6h5Z" stroke-linejoin="round"/>`,
  answer: `<path d="M5 19l1-4L16 5l3 3L9 18ZM14 7l3 3" stroke-linejoin="round"/>`,
};

/** A line icon for a tab, drawn in the tab's text colour. */
export function tabIcon(kind: keyof typeof TAB_ICONS): HTMLElement {
  const span = el("span", "tab-icon");
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false">${TAB_ICONS[kind]}</svg>`;
  return span;
}

/** A weighing in words: "circle + triangle is heavier than square". */
export function weighingText(left: number[], right: number[], tilt: Tilt): string {
  const names = (xs: number[]) => xs.map(shapeName).join(" + ");
  if (tilt === "level") return `${names(left)} balances ${names(right)}`;
  const [heavy, light] = tilt === "left" ? [left, right] : [right, left];
  return `${names(heavy)} ${heavy.length > 1 ? "are" : "is"} heavier than ${names(light)}`;
}

/** One line of the weighing log: left shapes, a tilt sign, right shapes. */
export function weighingRow(left: number[], right: number[], tilt: Tilt, n: number | "Clue"): HTMLElement {
  const row = el("li", n === "Clue" ? "log-row clue" : "log-row");
  row.appendChild(el("span", "log-n", `${n}`));
  const l = row.appendChild(el("span", "log-pan"));
  for (const s of left) l.appendChild(shapeIcon(s, "shape sm"));
  row.appendChild(el("span", `log-sign ${tilt}`, tilt === "left" ? ">" : tilt === "right" ? "<" : "="));
  const r = row.appendChild(el("span", "log-pan"));
  for (const s of right) r.appendChild(shapeIcon(s, "shape sm"));
  const names = (xs: number[]) => xs.map(shapeName).join(" + ");
  const what = n === "Clue" ? "Free clue" : `Weighing ${n}`;
  row.setAttribute("aria-label", `${what}: ${names(left)} against ${names(right)}: ${tiltText(tilt)}`);
  return row;
}

/** One line of the log for an answer: the weights you gave, and whether they were right. */
export function answerRow(weights: number[], right: boolean, n: number): HTMLElement {
  const row = el("li", "log-row answer");
  row.appendChild(el("span", "log-n", `${n}`));
  const cells = row.appendChild(el("span", "log-weights"));
  weights.forEach((w, i) => {
    const cell = cells.appendChild(el("span", "log-answer"));
    cell.appendChild(shapeIcon(i, "shape xs"));
    cell.appendChild(el("b", "", String(w)));
  });
  row.appendChild(el("span", `log-verdict ${right ? "hit" : "miss"}`)).append(verdictMark(right ? "right" : "wrong"), right ? "Right" : "Wrong");
  row.setAttribute("aria-label", `Answer ${n}: ${weights.map((w, i) => `${shapeName(i)} ${w}`).join(", ")}. ${right ? "Right" : "Wrong"}.`);
  return row;
}

const MARK_WORDS: Record<Mark, string> = { hit: "right", miss: "wrong" };

/** One weight in the reveal; a marked one carries a paw (right) or a red X (wrong) by the number. */
function revealCell(weight: number, mark?: Mark): HTMLElement {
  const cell = el("b", `reveal-cell${mark ? ` ${mark}` : ""}`);
  const value = cell.appendChild(el("span"));
  if (mark) value.appendChild(verdictMark(mark === "hit" ? "right" : "wrong"));
  value.append(String(weight));
  return cell;
}

export interface RevealOptions {
  title: string;
  weights: number[];
  /** The player's last answer, marked against `weights`; null if they never answered. */
  guess: number[] | null;
  note: string;
}

/** The end-of-game review: every secret weight, with the player's last answer under it. */
export function revealCard({ title, weights, guess, note }: RevealOptions): HTMLElement {
  const card = el("section", "reveal");
  card.setAttribute("aria-label", "Results");
  card.appendChild(el("h2", "reveal-title", title));

  const grid = card.appendChild(el("div", "reveal-grid"));
  grid.setAttribute("aria-hidden", "true");
  const marks = guess ? markAnswer(guess, weights) : null;
  const solved = marks?.every((m) => m === "hit") ?? false;
  grid.appendChild(el("span"));
  weights.forEach((_, i) => grid.appendChild(el("span", "reveal-shape")).appendChild(shapeIcon(i)));
  grid.appendChild(el("span", "reveal-label", "Weights"));
  weights.forEach((w) => grid.appendChild(revealCell(w, solved ? "hit" : undefined)));
  if (guess && marks && !solved) {
    grid.appendChild(el("span", "reveal-label", "Yours"));
    guess.forEach((w, i) => grid.appendChild(revealCell(w, marks[i] ?? "miss")));
  }
  card.appendChild(el("p", "reveal-note", note));

  const said = [`Secret weights: ${weights.map((w, i) => `${shapeName(i)} ${w}`).join(", ")}.`];
  if (guess && marks && !solved) {
    said.push(`Your last answer: ${guess.map((w, i) => `${shapeName(i)} ${w}, ${MARK_WORDS[marks[i] ?? "miss"]}`).join("; ")}.`);
  }
  card.appendChild(el("p", "sr-only", said.join(" ")));
  return card;
}
