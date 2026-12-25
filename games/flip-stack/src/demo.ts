/** The how-to-play walkthrough, drawn with the game's own stack. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { boardOf, DEMO, stackAfter } from "./logic";
import { createStack } from "./view";

const board = boardOf(DEMO);
const route = board.best;

export const RULES = [
  "Tap a box and it flips over with everything stacked on top of it.",
  "Sort the stack: biggest at the bottom, smallest at the top.",
  "Take as many flips as you need: every solve scores, and fewer flips score more.",
];

/** The demo stack after `done` flips; with `next`, it then taps and flips that box. */
function moment(done: number, next?: number, note?: string) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-stack"));
    const stack = createStack("Demo stack");
    wrap.appendChild(stack.node);
    if (note) wrap.appendChild(el("p", "demo-note", note));
    const before = stackAfter(DEMO, route.slice(0, done));
    stack.set(before);
    if (next === undefined) return;
    const k = route[next]!;
    setTimeout(() => {
      if (!stack.node.isConnected) return;
      stack.set(before, { highlight: k });
      stack.rows[k]?.classList.add("kit-tap");
      setTimeout(() => {
        if (!stack.node.isConnected) return;
        void stack.animateFlip(k).then(() => {
          if (stack.node.isConnected) stack.set(stackAfter(DEMO, route.slice(0, next + 1)));
        });
      }, 700);
    }, 500);
  };
}

export const INTRO: IntroOptions = {
  title: "Purrflip",
  tagline: "Mewtex stacked the cat boxes all wrong. Flip them into order in as few flips as you can.",
  rules: RULES,
  demo: [
    { caption: "Mewtex stacked five cat boxes, every one a different size.", duration: 2400, render: moment(0) },
    { caption: "Tap a box: it flips over with every box on top of it.", duration: 2600, render: moment(0, 0) },
    { caption: "Tap the bottom box and the whole stack turns over.", duration: 2600, render: moment(1, 1) },
    { caption: "One more flip: biggest at the bottom, smallest at the top.", duration: 2600, render: moment(2, 2) },
    { caption: `Sorted in ${route.length} flips, the fewest there are: Purrfect. More flips still score.`, duration: 3200, render: moment(3, undefined, `${route.length} flips · Purrfect in ${board.par}`) },
  ],
};
