/** The how-to-play walkthrough, drawn with the game's own diagram. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { DEMO, errors, truthOf } from "./logic";
import { createDiagram, createRows } from "./view";

const truth = DEMO.items.map(truthOf);
const unsorted = truth.map(() => -1);
// A first try: Clownfish and Skunk forgotten as striped.
const first = truth.map((m, i) => (i === 3 ? 2 : i === 7 ? 4 : m));

function scene(placement: readonly number[], showErrors: boolean) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-purrlap"));
    const d = createDiagram();
    wrap.appendChild(d.node);
    d.set(DEMO, placement, showErrors ? errors(placement, DEMO) : undefined);
  };
}

/** The diagram fills up as each thing's row is tapped (one row shown at a time). */
function sorting(stage: HTMLElement) {
  const wrap = stage.appendChild(el("div", "demo-purrlap"));
  const d = createDiagram();
  wrap.appendChild(d.node);
  const r = createRows(DEMO);
  wrap.appendChild(r.node);
  let n = 0;
  const show = () => {
    const placement = first.map((m, i) => (i < n ? m : -1));
    d.set(DEMO, placement);
    r.set(DEMO, placement, true);
    [...r.node.children].forEach((li, i) => ((li as HTMLElement).hidden = i !== Math.max(0, n - 1)));
  };
  show();
  const timer = setInterval(() => {
    if (!d.node.isConnected || n >= first.length) return clearInterval(timer);
    n++;
    show();
  }, 380);
}

export const INTRO: IntroOptions = {
  title: "Purrlap",
  tagline: "Three yarn loops, three facts, eight things. Sort each one into its loops, then read what they tell you.",
  rules: [
    "Each loop is a fact. Put every thing inside the loops whose facts are true for it.",
    "Tap A, B or C on a thing's row to put it in or take it out of that loop; None leaves it outside all three.",
    "Then check, once. Each thing is right or wrong for each loop: 24 placements.",
    "All 24 is Purrfect; 16 or more clears it (random placing rarely does). Then each thing shows your pick next to the answer.",
  ],
  demo: [
    { caption: "Three facts, eight animals. Where does each one go?", render: scene(unsorted, false) },
    { caption: "Tap the loops each thing belongs in. The diagram shows where it lands.", duration: 4200, render: sorting },
    { caption: "Think twice: are clownfish striped? Is a skunk? Fix them before you check.", render: scene(truth, false) },
    { caption: "Check! Every placement right: Purrfect.", render: scene(truth, true) },
    {
      caption: "You check once. Every placement right counts.",
      render(stage) {
        const lives = createLives(1);
        lives.update(1);
        stage.appendChild(el("div", "demo-lives")).appendChild(lives.node);
      },
    },
  ],
};
