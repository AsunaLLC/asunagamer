/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import type { Mark } from "./logic";
import { edgeLabel } from "./view";

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Rows that look like the real list (the shared drag-to-reorder rows). */
function drawList(stage: HTMLElement, labels: string[], marks: (Mark | undefined)[] = []): HTMLElement[] {
  const wrap = stage.appendChild(el("div", "ordering demo-order"));
  wrap.appendChild(edgeLabel("Shortest", "top"));
  const list = wrap.appendChild(el("ol", "demo-list"));
  const rows = labels.map((label, i) => {
    const li = list.appendChild(el("li"));
    const card = li.appendChild(el("div", `order-card${marks[i] ? ` ${marks[i]}` : ""}`));
    card.append(el("span", "rank", String(i + 1)), el("span", "order-grip", "⠿"), el("span", "order-label", label));
    const arrows = card.appendChild(el("span", "order-moves"));
    arrows.append(el("span", "order-move", "↑"), el("span", "order-move", "↓"));
    return li;
  });
  wrap.appendChild(edgeLabel("Tallest", "bottom"));
  return rows;
}

function list(labels: string[], marks: (Mark | undefined)[] = []) {
  return (stage: HTMLElement) => {
    drawList(stage, labels, marks).forEach((row, i) => {
      if (!marks[i]) return;
      row.classList.add("kit-pop");
      row.style.animationDelay = `${i * 110}ms`;
    });
  };
}

/** A finger picks up row `from`, drags it to slot `to`, and the rows in between slide out of its way. */
function drag(labels: string[], from: number, to: number, marks: (Mark | undefined)[] = []) {
  return (stage: HTMLElement) => {
    if (reducedMotion()) {
      const order = labels.map((_, i) => i);
      order.splice(to, 0, ...order.splice(from, 1));
      const rows = drawList(
        stage,
        order.map((i) => labels[i]!),
        order.map((i) => (i === from ? undefined : marks[i])),
      );
      rows[to]!.classList.add("demo-moving");
      return;
    }
    const rows = drawList(stage, labels, marks);
    const moving = rows[from]!;
    moving.querySelector(".order-card")?.appendChild(el("span", "demo-finger"));
    requestAnimationFrame(() => {
      const pitch = (rows[1]?.offsetTop ?? 0) - (rows[0]?.offsetTop ?? 0);
      const dist = (to - from) * pitch;
      const timing: KeyframeAnimationOptions = { duration: 1900, delay: 350, fill: "both", easing: "ease-in-out" };
      moving.classList.add("demo-moving");
      moving.animate(
        [
          { transform: "none", offset: 0 },
          { transform: "scale(1.02)", offset: 0.15 },
          { transform: `translateY(${dist}px) scale(1.02)`, offset: 0.8 },
          { transform: `translateY(${dist}px)`, offset: 1 },
        ],
        timing,
      );
      // Each row in the way slides one slot as the dragged row's centre passes its own.
      const steps = Math.abs(to - from);
      const dir = to > from ? -1 : 1;
      for (let k = 1; k <= steps; k++) {
        const row = rows[from + k * Math.sign(to - from)]!;
        const pass = 0.15 + (0.65 * (k - 0.5)) / steps;
        const shifted = `translateY(${dir * pitch}px)`;
        row.animate(
          [
            { transform: "none", offset: 0 },
            { transform: "none", offset: pass },
            { transform: shifted, offset: Math.min(1, pass + 0.1) },
            { transform: shifted, offset: 1 },
          ],
          timing,
        );
      }
    });
  };
}

const START = ["Giraffe", "House cat", "Horse", "Human"];
const FIRST_TRY = ["House cat", "Horse", "Giraffe", "Human"];
const FIRST_MARKS: Mark[] = ["hit", "miss", "miss", "miss"];

export const INTRO: IntroOptions = {
  title: "Purrecedence",
  tagline: "Six things, one hidden order.",
  rules: [
    "Sort the items by the measure at the top, from the top of the list to the bottom.",
    "Drag a row to where it belongs and the others make room. Or use its up and down arrows.",
    "Submit to check. Purple rows are in the right place; grey rows are not, and it won't say how far off they are.",
    "Each submission costs a life, and you have three. Sort them all for a full score; the fewer lives you use, the higher it is. Out of lives with six or more things and only two in the wrong place still clears it.",
  ],
  demo: [
    {
      caption: "Today's measure is at the top. Here: sort by height, shortest first.",
      render: list(START),
    },
    {
      caption: "Press and drag a row. The others slide out of its way.",
      duration: 3200,
      render: drag(START, 0, 2),
    },
    {
      caption: "Submit. Purple: right place. Grey: somewhere else.",
      duration: 3600,
      render: list(FIRST_TRY, FIRST_MARKS),
    },
    {
      caption: "Think again about the grey ones. Drag again.",
      duration: 3200,
      render: drag(FIRST_TRY, 3, 1, FIRST_MARKS),
    },
    {
      caption: "Submit again. All purple: sorted!",
      render: list(["House cat", "Human", "Horse", "Giraffe"], ["hit", "hit", "hit", "hit"]),
    },
    {
      caption: "Each submission costs a life, and you have three. The fewer you use, the higher your score.",
      render(stage) {
        const lives = createLives(3);
        lives.update(2);
        stage.appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
