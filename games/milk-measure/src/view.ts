/** Drawing the counter: jug, sink and bowls. Shared by the game and the how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { describeMove, type Levels, MAX_SIZE, type Move } from "./logic";

export const JUG = "jug";
export const SINK = "sink";
export const bowlId = (i: number) => `b${i}`;
export const LETTERS = ["A", "B", "C"];

const JUG_SVG = `<svg viewBox="0 0 48 56" aria-hidden="true" class="jug-art">
  <path d="M14 6h18l2 8c6 4 8 10 8 18v16a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V32c0-8 2-14 8-18z" class="art-fill" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
  <path d="M14 6h18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
  <path d="M8 34h32" stroke="currentColor" stroke-width="2" opacity=".35"/>
  <path d="M16 20l-4-4M30 20l4-4" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
  <circle cx="19" cy="40" r="2" fill="currentColor"/><circle cx="29" cy="40" r="2" fill="currentColor"/>
</svg>`;

const SINK_SVG = `<svg viewBox="0 0 56 40" aria-hidden="true" class="sink-art">
  <path d="M4 10h48l-6 22a6 6 0 0 1-6 4H16a6 6 0 0 1-6-4z" class="art-basin" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
  <ellipse cx="28" cy="26" rx="5" ry="2.5" fill="currentColor"/>
  <path d="M40 10V4h-8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
</svg>`;

export interface BowlView {
  /** The drop place (wraps the bowl button). */
  node: HTMLElement;
  button: HTMLButtonElement;
  set(level: number, opts?: { hit?: boolean; animate?: boolean }): void;
}

/** A bowl whose height shows its size and whose milk shows what's in it. */
export function createBowl(i: number, size: number, interactive = true): BowlView {
  const node = el("div", "bowl-slot");
  const button = el("button", "bowl") as HTMLButtonElement;
  button.type = "button";
  if (interactive) {
    node.dataset.placeTarget = bowlId(i);
    button.dataset.placeItem = bowlId(i);
  } else button.tabIndex = -1;
  // Taller for bigger bowls: 15 fills the tallest, 2 still shows a real bowl.
  button.style.setProperty("--bowl-h", `${Math.round(40 + (size / MAX_SIZE) * 80)}px`);
  button.style.setProperty("--units", String(size));
  const letter = el("span", "bowl-letter", LETTERS[i] ?? "");
  const body = el("span", "bowl-body");
  const milk = body.appendChild(el("span", "milk"));
  const amount = el("span", "bowl-amount");
  const now = amount.appendChild(el("b", "bowl-now"));
  amount.append(el("span", "bowl-of", ` of ${size}`));
  // The space keeps "A" and "3 of 5" apart in the button's text (flex ignores it), so its name contains what it shows.
  button.append(letter, " ", body, amount);
  node.appendChild(button);
  return {
    node,
    button,
    set(level, { hit = false, animate = true } = {}) {
      milk.classList.toggle("still", !animate);
      milk.style.height = `${(100 * level) / size}%`;
      now.textContent = String(level);
      button.classList.toggle("hit", hit);
      button.setAttribute("aria-label", `Bowl ${LETTERS[i]}: ${level} of ${size}${hit ? ", the target" : ""}`);
    },
  };
}

export function createJug(interactive = true): HTMLButtonElement {
  const b = el("button", "jug") as HTMLButtonElement;
  b.type = "button";
  if (interactive) b.dataset.placeItem = JUG;
  else b.tabIndex = -1;
  b.innerHTML = JUG_SVG;
  b.appendChild(el("span", "tool-label", "Jug"));
  b.setAttribute("aria-label", "Jug of milk (never runs out)");
  return b;
}

export function createSink(interactive = true): HTMLButtonElement {
  const b = el("button", "sink") as HTMLButtonElement;
  b.type = "button";
  if (interactive) b.dataset.placeTarget = SINK;
  else b.tabIndex = -1;
  b.innerHTML = SINK_SVG;
  b.appendChild(el("span", "tool-label", "Sink"));
  b.setAttribute("aria-label", "Sink (empties a bowl)");
  return b;
}

export interface Counter {
  node: HTMLElement;
  jug: HTMLButtonElement;
  sink: HTMLButtonElement;
  bowls: BowlView[];
  set(levels: Levels, opts?: { target?: number; animate?: boolean }): void;
}

/** The whole counter: jug and sink above, the three bowls below. */
export function createCounter(sizes: readonly number[], interactive = true): Counter {
  const node = el("div", "counter-top");
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", "The counter");
  const tools = node.appendChild(el("div", "tools"));
  const jug = tools.appendChild(createJug(interactive));
  const sink = tools.appendChild(createSink(interactive));
  const row = node.appendChild(el("div", "bowls"));
  const bowls = sizes.map((s, i) => createBowl(i, s, interactive));
  for (const b of bowls) row.appendChild(b.node);
  return {
    node,
    jug,
    sink,
    bowls,
    set(levels, { target, animate = true } = {}) {
      bowls.forEach((b, i) => b.set(levels[i] ?? 0, { hit: target !== undefined && levels[i] === target, animate }));
    },
  };
}

/** "Get exactly 5 into one bowl." */
export function targetCard(target: number): HTMLElement {
  const card = el("div", "target");
  card.append(el("span", "target-label", "Get exactly"), el("b", "target-value", String(target)), el("span", "target-label", "into one bowl"));
  return card;
}

/** Short words for a move with letters: "Fill A", "Pour B into C", "Empty A". */
export function moveText(move: Move): string {
  if (move.from === "jug") return `Fill ${LETTERS[move.to as number]}`;
  if (move.to === "sink") return `Empty ${LETTERS[move.from]}`;
  return `Pour ${LETTERS[move.from]} into ${LETTERS[move.to]}`;
}

/** One row of a move list: number, words and the bowls after it. */
export function moveRow(n: number, move: Move, after: Levels, sizes: Levels, target: number): HTMLElement {
  const li = el("li", "move");
  li.setAttribute("aria-label", `${n}. ${moveText(move)} (${describeMove(move, sizes).toLowerCase()}). Bowls: ${after.map((x, i) => `${LETTERS[i]} ${x}`).join(", ")}`);
  li.append(el("span", "move-n", String(n)), el("span", "move-text", moveText(move)));
  const levels = li.appendChild(el("span", "move-levels"));
  after.forEach((x, i) => {
    const chip = levels.appendChild(el("span", `chip${x === target ? " chip-hit" : ""}`, String(x)));
    chip.title = `Bowl ${LETTERS[i]}`;
  });
  return li;
}
