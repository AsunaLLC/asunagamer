/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { hints, type Round } from "./logic";
import { threadBoard } from "./view";

// Demo puzzle, not today's.
const DEMO: Round = {
  clues: ["CAKE", "SWISS", "BLUE", "COTTAGE"],
  answer: "cheese",
  links: ["cheesecake", "Swiss cheese", "blue cheese", "cottage cheese"],
};

function scene(missCount: number, guesses: string[] = [], solved = false) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo"));
    wrap.appendChild(threadBoard(hints(DEMO, missCount), solved ? DEMO.answer : undefined, missCount === 1 ? 3 : missCount === 0 ? 0 : 4));
    if (guesses.length) {
      const list = wrap.appendChild(el("ul", "misses"));
      guesses.forEach((g, i) => list.appendChild(el("li", `miss${i === guesses.length - 1 ? " kit-pop" : ""}`, g)));
    }
    if (solved) wrap.appendChild(el("p", "links kit-pop", DEMO.links.join(" · ")));
  };
}

/** The three-word strip from the top of the game, on word `at` (0-based) with `done` words found. */
function progress(at: number, done: number) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo"));
    const strip = wrap.appendChild(el("div", "progress"));
    strip.appendChild(el("p", "round-label", `Word ${at + 1} of 3`));
    const steps = strip.appendChild(el("ol", "steps"));
    for (let i = 0; i < 3; i++) steps.appendChild(el("li", `step${i < done ? " done kit-pop" : ""}${i === at ? " current" : ""}`));
    const lives = createLives(7);
    lives.update(5);
    wrap.appendChild(lives.node).classList.add("demo-lives");
    wrap.appendChild(el("p", "tries-left", "5 tries left"));
  };
}

export const INTRO: IntroOptions = {
  title: "Common Thread",
  tagline: "Three hidden words. Each one joins four clues.",
  rules: [
    "Find the one word that makes a compound word or common phrase with every clue.",
    "It can go before or after each clue: CAKE + CHEESE is cheesecake, SWISS + CHEESE is Swiss cheese.",
    "Each wrong guess costs a try and gives a hint: a fourth clue, then the word's length, then its first letter.",
    "Solve three words in a row. All three share one set of tries, so fewer guesses means a better score.",
  ],
  demo: [
    { caption: "Three clues, one hidden word that goes with all of them.", render: scene(0) },
    { caption: "A wrong guess costs a try, but shows a fourth clue.", duration: 3400, render: scene(1, ["BREAD"]) },
    { caption: "Miss again: now you see how long the word is.", render: scene(2, ["BREAD", "ROLL"]) },
    { caption: "Again: the first letter.", render: scene(3, ["BREAD", "ROLL", "MOLD"]) },
    { caption: "CHEESE! Cheesecake, Swiss cheese, blue cheese, cottage cheese.", duration: 3600, render: scene(3, ["BREAD", "ROLL", "MOLD"], true) },
    { caption: "Then the next word. Find all three before your tries run out.", duration: 3600, render: progress(1, 1) },
  ],
};
