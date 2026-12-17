/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { guessRow, questionCard, triesLeft } from "./view";

// Demo question, not today's: the Eiffel Tower is about 330 m tall.
const Q = "How tall is the Eiffel Tower, in metres?";
const A = 330;

function scene(guesses: number[], typing?: string) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo"));
    wrap.appendChild(questionCard(Q));
    if (typing !== undefined) {
      const row = wrap.appendChild(el("div", "entry"));
      row.appendChild(el("span", "fake-input", typing));
      row.appendChild(el("span", "kit-btn primary kit-tap", "Guess"));
    }
    const list = wrap.appendChild(el("ol", "guesses"));
    guesses.forEach((g, i) => {
      const row = list.appendChild(guessRow(g, A, "m"));
      if (i === guesses.length - 1) row.classList.add("kit-pop");
    });
  };
}

export const INTRO: IntroOptions = {
  title: "Fat Cat",
  tagline: "One question, one number. Get within 5%.",
  rules: [
    "Guess the number that answers today's question.",
    "Each guess tells you whether to go higher or lower.",
    "Grey is more than 25% off, orange is within 25%, and purple (within 5%) wins.",
    "Shorthand works: 2.5k, 3m, 1.2bn. You have six tries.",
  ],
  demo: [
    { caption: "One question, one number.", render: scene([]) },
    { caption: "Type a number and press Guess. Shorthand like 2.5k works too.", render: scene([], "500") },
    { caption: "Grey: more than 25% off. The arrow says go lower.", duration: 3200, render: scene([500]) },
    { caption: "Orange: within 25%. Getting warm, go a bit higher.", duration: 3200, render: scene([500, 300]) },
    { caption: "Purple: within 5%. You win, and the fat cat gets the cream.", duration: 3200, render: scene([500, 300, 325]) },
    {
      caption: "Each guess uses a try. Fewer tries, higher score. First try? Purrfect.",
      render(stage) {
        const counter = stage.appendChild(el("div", "counter demo-lives"));
        const lives = createLives(6);
        lives.update(3);
        lives.node.setAttribute("aria-hidden", "true");
        counter.append(lives.node, el("p", "tries-left", triesLeft(3)));
      },
    },
  ],
};
