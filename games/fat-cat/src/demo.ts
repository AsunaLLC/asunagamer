/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { QUESTIONS } from "./logic";
import { guessRow, questionCard, summary, triesLeft } from "./view";

// Demo question, not today's: the Eiffel Tower is about 330 m tall.
const Q = { question: "How tall is the Eiffel Tower, in metres?", answer: 330, unit: "m", source: "" };

function steps(at: number, solvedUpTo: number): HTMLElement {
  const list = el("ol", "steps");
  for (let i = 0; i < QUESTIONS; i++) list.appendChild(el("li", `step${i < solvedUpTo ? " done" : ""}${i === at ? " current" : ""}`, String(i + 1)));
  return list;
}

function scene(guesses: number[], typing?: string) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo"));
    wrap.appendChild(steps(0, 0));
    wrap.appendChild(questionCard(Q.question));
    if (typing !== undefined) {
      const row = wrap.appendChild(el("div", "entry"));
      row.appendChild(el("span", "fake-input", typing));
      row.appendChild(el("span", "kit-btn primary kit-tap", "Guess"));
    }
    const list = wrap.appendChild(el("ol", "guesses"));
    [...guesses].reverse().forEach((g, i) => {
      const row = list.appendChild(guessRow(g, Q.answer, Q.unit));
      if (i === 0) row.classList.add("kit-pop");
    });
  };
}

/** The intro needs the puzzle's try count, which the host sends with the puzzle. */
export function intro(maxTries: number): IntroOptions {
  return {
    title: "Fat Cat",
    tagline: "Three questions, one number each. Get within 5% to solve them.",
    rules: [
      "Answer three number questions, one at a time.",
      "Each guess tells you whether to go higher or lower.",
      "Grey is more than 25% off, orange is within 25%, and purple (within 5%) solves it.",
      `All three questions share ${maxTries} tries. Shorthand works: 2.5k, 3m, 1.2bn.`,
    ],
    demo: [
      { caption: "Three questions, one number each.", render: scene([]) },
      { caption: "Type a number and press Guess. Shorthand like 2.5k works too.", render: scene([], "500") },
      { caption: "Grey: more than 25% off. The arrow says go lower.", duration: 3200, render: scene([500]) },
      { caption: "Orange: within 25%. Getting warm, go a bit higher.", duration: 3200, render: scene([500, 300]) },
      { caption: "Purple: within 5%. Solved, and the fat cat gets the cream.", duration: 3200, render: scene([500, 300, 325]) },
      {
        caption: "See the answer, then press Next question.",
        duration: 3200,
        render(stage) {
          const wrap = stage.appendChild(el("div", "demo"));
          wrap.appendChild(steps(0, 1));
          const card = wrap.appendChild(summary(Q, [500, 300, 325], "Solved"));
          card.appendChild(el("span", "kit-btn primary kit-tap next", "Next question"));
        },
      },
      {
        caption: `All three share ${maxTries} tries. Fewer tries, higher score. Three first guesses? Purrfect.`,
        render(stage) {
          const wrap = stage.appendChild(el("div", "demo"));
          wrap.appendChild(steps(1, 1));
          const counter = wrap.appendChild(el("div", "counter"));
          const lives = createLives(maxTries);
          lives.update(maxTries - 3);
          lives.node.setAttribute("aria-hidden", "true");
          counter.append(lives.node, el("p", "tries-left", triesLeft(maxTries - 3)));
        },
      },
    ],
  };
}
