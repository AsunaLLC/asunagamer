/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions, verdictMark } from "@purrhaps/game-kit";
import { hints, type Round } from "./logic";
import { threadBoard } from "./view";

// Demo puzzle, not today's: two compound links and two links by meaning.
const DEMO: Round = {
  clues: ["MOUSE", "SWISS", "CHEDDAR", "CAKE"],
  answer: "cheese",
  links: ["A mouse loves cheese", "Swiss cheese", "Cheddar is a cheese", "cheesecake"],
};

function scene(missCount: number, guesses: string[] = [], solved = false) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo"));
    wrap.appendChild(threadBoard(hints(DEMO, missCount), solved ? DEMO.answer : undefined, missCount === 0 ? 0 : Math.min(4, missCount + 1)));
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
    for (let i = 0; i < 3; i++) {
      const step = steps.appendChild(el("li", `step${i < done ? " done kit-pop" : ""}${i === at ? " current" : ""}`));
      if (i < done) step.append(verdictMark("right"));
    }
    const lives = createLives(4);
    lives.update(4);
    wrap.appendChild(lives.node).classList.add("demo-lives");
    wrap.appendChild(el("p", "tries-left", "4 tries left for this word"));
  };
}

export const INTRO: IntroOptions = {
  title: "Common Thread",
  tagline: "Three hidden words. Each one joins four clues.",
  rules: [
    "Find the one word that goes with every clue.",
    "A clue can make a compound word or phrase with it (SWISS: Swiss cheese, CAKE: cheesecake) or go with it by meaning (MOUSE: a mouse loves cheese, CHEDDAR: a kind of cheese).",
    "You start with two clues. Each word gets 4 tries, and a wrong guess gives a hint: a third clue, then a fourth, then the word's length.",
    "Run out of tries and the word is shown, then you move on. You always play all three words.",
    "Each word scores 100, 80, 60 or 40 for finding it on try 1, 2, 3 or 4, and 0 if it got away. Your score is the average of the three: find at least one word to clear it.",
  ],
  demo: [
    { caption: "Two clues, one hidden word that goes with both, and with the clues still to come.", render: scene(0) },
    { caption: "A wrong guess uses one of the word's 4 tries, but shows a third clue.", duration: 3400, render: scene(1, ["TRAP"]) },
    { caption: "Miss again: a fourth clue.", render: scene(2, ["TRAP", "ARMY"]) },
    { caption: "Again: now you see how long the word is.", render: scene(3, ["TRAP", "ARMY", "BANK"]) },
    { caption: "CHEESE on the last try: 40 points. A mouse loves cheese, Swiss cheese, cheddar is a cheese, cheesecake.", duration: 4200, render: scene(3, ["TRAP", "ARMY", "BANK"], true) },
    { caption: "Then the next word, with 4 fresh tries. Your score is the average of all three words.", duration: 3600, render: progress(1, 1) },
  ],
};
