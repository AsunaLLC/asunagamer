/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { DEMO_ROUND } from "./demo-round";
import { markOf, type Pick, toPick } from "./logic";
import { type CardState, marksFor, guessLog, revealState, setCardState, speciesCard, treeDiagram } from "./view";

// The demo player first guesses the two lookalikes (dolphin and shark),
// then finds the pair by swapping the shark for the orca.
const FIRST: Pick = toPick(0, 1);
const SECOND: Pick = toPick(0, 3);

function grid(stage: HTMLElement, state: (i: number) => CardState, tapped: readonly number[] = [], tried: Pick[] = []) {
  const g = stage.appendChild(el("div", "grid demo-grid"));
  const marks = tried.map((p) => markOf(DEMO_ROUND, p));
  DEMO_ROUND.species.forEach((s, i) => {
    const card = g.appendChild(speciesCard(s));
    setCardState(card, s, state(i), true, marksFor(i, tried, marks));
    if (tapped.includes(i)) card.classList.add("kit-tap");
  });
  return g;
}

function log(stage: HTMLElement, picks: Pick[]) {
  const list = guessLog(DEMO_ROUND, picks, picks.map((p) => markOf(DEMO_ROUND, p)));
  list.classList.add("demo-log", "kit-pop");
  stage.appendChild(list);
}

export const INTRO: IntroOptions = {
  title: "Littermates",
  tagline: "Four species, one secret pair of closest relatives.",
  rules: [
    "Each round shows four species. Find the two that are each other's closest living relatives.",
    "Tap two cards, then tap Submit. A wrong guess only tells you that pair isn't right.",
    "Each round has 3 tries: find the pair on the first for 3 points, the second for 2, the third for 1.",
    "Run out and the round shows the answer, then the next one starts. Looks can lie.",
    "Score 11 of 18 points to clear it: random guessing gets about 6. A pair found on the first try in every round is Purrfect.",
  ],
  demo: [
    {
      caption: "Four species. Two of them are each other's closest relatives.",
      render(stage) {
        const g = grid(stage, () => "idle");
        g.querySelectorAll(".card").forEach((c, i) => {
          c.classList.add("kit-pop");
          (c as HTMLElement).style.animationDelay = `${i * 110}ms`;
        });
      },
    },
    {
      caption: "Tap two cards, then Submit. This player picked the two sleek swimmers.",
      duration: 3400,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        grid(col, (i) => (FIRST.includes(i) ? "selected" : "idle"), FIRST);
        col.appendChild(el("span", "kit-btn primary demo-submit kit-tap", "Submit"));
      },
    },
    {
      caption: "Wrong pair. The game only says no, so try another combination.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        grid(col, () => "idle", [], [FIRST]);
        log(col, [FIRST]);
      },
    },
    {
      caption: "Next guess: dolphin and orca. Correct on try 2, so 2 points. Orcas are dolphins.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        grid(col, (i) => revealState(DEMO_ROUND, i));
        log(col, [FIRST, SECOND]);
      },
    },
    {
      caption: "Then the family tree shows who split off first.",
      duration: 3200,
      render(stage) {
        stage.appendChild(el("div", "demo-col")).appendChild(treeDiagram(DEMO_ROUND)).classList.add("kit-pop");
      },
    },
    {
      caption: "Every round has its own 3 tries. Run out and the next round still starts.",
      render(stage) {
        const lives = createLives(3);
        lives.update(2);
        lives.node.classList.add("demo-lives");
        stage.appendChild(el("div", "demo-col")).appendChild(lives.node);
      },
    },
  ],
};
