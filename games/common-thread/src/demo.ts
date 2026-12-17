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
    wrap.appendChild(threadBoard(hints(DEMO, missCount), solved ? DEMO.answer : undefined, missCount === 0 ? 0 : 1 + missCount));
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
    "You start with two clues. Each wrong guess costs a paw and shows another clue; you can also skip to see one.",
    "Three paws. Finding it from fewer clues scores higher.",
  ],
  demo: [
    { caption: "Two clues, one hidden word that goes with both. Can you see it already?", render: scene(0) },
    { caption: "Guess wrong and you lose a paw, but see another clue.", duration: 3400, render: scene(1, ["CHOCOLATE"]) },
    { caption: "Still stuck? Miss or skip again for the last clue.", render: scene(2, ["CHOCOLATE", "ROLL"]) },
    { caption: "CHEESE! Cheesecake, Swiss cheese, blue cheese, cottage cheese.", duration: 3600, render: scene(2, ["CHOCOLATE", "ROLL"], true) },
    {
      caption: "Fewer clues, better rank. Three paws.",
      render(stage) {
        const lives = createLives(3);
        lives.update(1);
        stage.appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
