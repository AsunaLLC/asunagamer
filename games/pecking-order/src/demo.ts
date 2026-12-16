/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import type { Mark } from "./logic";
import { drawCard, edgeLabel } from "./view";

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function drawList(stage: HTMLElement, labels: string[], marks: (Mark | undefined)[] = []): HTMLElement[] {
  const wrap = stage.appendChild(el("div", "demo-list"));
  wrap.appendChild(edgeLabel("Shortest", "top"));
  const cards = labels.map((label, i) => wrap.appendChild(drawCard(el("div"), { position: i + 1, label, mark: marks[i] })));
  wrap.appendChild(edgeLabel("Tallest", "bottom"));
  return cards;
}

function list(labels: string[], marks: (Mark | undefined)[] = []) {
  return (stage: HTMLElement) => {
    drawList(stage, labels, marks).forEach((card, i) => {
      if (!marks[i]) return;
      card.classList.add("kit-pop");
      card.style.animationDelay = `${i * 110}ms`;
    });
  };
}

/** A finger picks up card `from`, drags it to slot `to`, and the cards in between slide out of its way. */
function drag(labels: string[], from: number, to: number, marks: (Mark | undefined)[] = []) {
  return (stage: HTMLElement) => {
    if (reducedMotion()) {
      const order = labels.map((_, i) => i);
      order.splice(to, 0, ...order.splice(from, 1));
      const cards = drawList(
        stage,
        order.map((i) => labels[i]!),
        order.map((i) => marks[i]),
      );
      cards[to]!.classList.add("selected");
      return;
    }
    const cards = drawList(stage, labels, marks);
    const moving = cards[from]!;
    moving.appendChild(el("span", "demo-finger"));
    requestAnimationFrame(() => {
      const pitch = (cards[1]?.offsetTop ?? 0) - (cards[0]?.offsetTop ?? 0);
      const dist = (to - from) * pitch;
      const timing: KeyframeAnimationOptions = { duration: 1900, delay: 350, fill: "both", easing: "ease-in-out" };
      const lifted = "translate(-3px, -3px) rotate(-1deg)";
      moving.classList.add("demo-moving");
      moving.animate(
        [
          { transform: "none", offset: 0 },
          { transform: lifted, offset: 0.15 },
          { transform: `translate(-3px, ${dist - 3}px) rotate(-1deg)`, offset: 0.8 },
          { transform: `translateY(${dist}px)`, offset: 1 },
        ],
        timing,
      );
      // Each card in the way slides one slot as the dragged card's centre passes its own.
      const steps = Math.abs(to - from);
      const dir = to > from ? -1 : 1;
      for (let k = 1; k <= steps; k++) {
        const card = cards[from + k * Math.sign(to - from)]!;
        const pass = 0.15 + (0.65 * (k - 0.5)) / steps;
        const shifted = `translateY(${dir * pitch}px)`;
        card.animate(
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
const FIRST_MARKS: Mark[] = ["hit", "near", "near", "miss"];

export const INTRO: IntroOptions = {
  title: "Pecking Order",
  tagline: "Six things, one hidden order.",
  rules: [
    "Sort the items by the measure at the top, from the top of the list to the bottom.",
    "Drag a card to where it belongs and the others make room. Or use its up and down arrows.",
    "Purple is in the right place, orange is one place away, grey is further off.",
    "Each submission costs a paw. Sort them all within five to win; fewer paws, better score.",
  ],
  demo: [
    {
      caption: "Today's measure is at the top. Here: sort by height, shortest first.",
      render: list(START),
    },
    {
      caption: "Press and drag a card. The others slide out of its way.",
      duration: 3200,
      render: drag(START, 0, 2),
    },
    {
      caption: "Submit. Purple: right place. Orange: one place off. Grey: further.",
      duration: 3600,
      render: list(FIRST_TRY, FIRST_MARKS),
    },
    {
      caption: "Use the colours to fix it. Drag again.",
      duration: 3200,
      render: drag(FIRST_TRY, 3, 1, FIRST_MARKS),
    },
    {
      caption: "Submit again. All purple: sorted!",
      render: list(["House cat", "Human", "Horse", "Giraffe"], ["hit", "hit", "hit", "hit"]),
    },
    {
      caption: "Each submission costs a paw. Fewer paws used, better score.",
      render(stage) {
        const lives = createLives(5);
        lives.update(3);
        stage.appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
