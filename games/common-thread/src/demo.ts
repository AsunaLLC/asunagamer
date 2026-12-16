/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { hints, type Puzzle } from "./logic";
import { threadBoard } from "./view";

// Demo puzzle, not today's.
const DEMO: Puzzle = {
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

export const INTRO: IntroOptions = {
  title: "Common Thread",
  tagline: "One hidden word joins every clue.",
  rules: [
    "Find the one word that makes a compound word or common phrase with every clue.",
    "It can go before or after each clue: CAKE + CHEESE is cheesecake, SWISS + CHEESE is Swiss cheese.",
    "Each wrong guess costs a paw and earns a hint: a fourth clue, then the length, then the first letter.",
    "You have five paws.",
  ],
  demo: [
    { caption: "Three clues, one hidden word that goes with all of them.", render: scene(0) },
    { caption: "Guess wrong and you lose a paw, but get a fourth clue.", duration: 3400, render: scene(1, ["BREAD"]) },
    { caption: "Miss again: now you see how long it is.", render: scene(2, ["BREAD", "ROLL"]) },
    { caption: "Again: the first letter.", render: scene(3, ["BREAD", "ROLL", "MOLD"]) },
    { caption: "CHEESE! Cheesecake, Swiss cheese, blue cheese, cottage cheese.", duration: 3600, render: scene(3, ["BREAD", "ROLL", "MOLD"], true) },
    {
      caption: "Fewer wrong guesses, better rank. Five paws.",
      render(stage) {
        const lives = createLives(5);
        lives.update(2);
        stage.appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
