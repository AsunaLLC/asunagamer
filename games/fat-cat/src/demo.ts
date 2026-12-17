/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { pointsFor, QUESTIONS, type Range } from "./logic";
import { numberLine, questionCard, rangeRow, summary, triesLeft } from "./view";

// Demo question, not today's: the Eiffel Tower is about 330 m tall.
const Q = { question: "How tall is the Eiffel Tower, in metres?", answer: 330, unit: "m", source: "" };
const MISS: Range = [400, 800];
const CATCH: Range = [280, 380];

function steps(at: number, caughtUpTo: number): HTMLElement {
  const list = el("ol", "steps");
  for (let i = 0; i < QUESTIONS; i++) list.appendChild(el("li", `step${i < caughtUpTo ? " done" : ""}${i === at ? " current" : ""}`, String(i + 1)));
  return list;
}

/** The From and To boxes on one line, small enough for the demo screen. */
function fakeFields(range: Range | null): HTMLElement {
  const row = el("div", "demo-fields");
  row.append(
    el("span", "", "From"),
    el("span", "fake-input", range ? String(range[0]) : ""),
    el("span", "", "to"),
    el("span", "fake-input", range ? String(range[1]) : ""),
    el("span", "", Q.unit),
  );
  return row;
}

function scene(crossed: Range[], typing: Range | null, worth?: string) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo"));
    wrap.appendChild(questionCard(Q.question));
    wrap.appendChild(numberLine({ crossed, pending: typing }));
    wrap.appendChild(fakeFields(typing));
    if (worth) wrap.appendChild(el("p", "worth", worth));
    else if (crossed.length) {
      const list = wrap.appendChild(el("ol", "ranges"));
      crossed.forEach((r) => list.appendChild(rangeRow(r, Q.answer, Q.unit)).classList.add("kit-pop"));
    }
  };
}

/** The intro needs the puzzle's try count, which the host sends with the puzzle. */
export function intro(maxTries: number): IntroOptions {
  return {
    title: "Fat Cat",
    tagline: "Three number questions. Catch each answer in a range: the narrower the range, the more it's worth.",
    rules: [
      "Answer three number questions, one at a time.",
      "For each, type a range: the lowest and highest you think the answer could be.",
      "If the answer is in it, you catch it. Narrower ranges are worth more, up to 100 points. To can be at most 10 times From.",
      `If not, that range is crossed out and you try again. All three questions share ${maxTries} tries.`,
    ],
    demo: [
      { caption: "Three questions, one number each.", render: scene([], null) },
      {
        caption: "Type the lowest and highest it could be. Narrower is worth more.",
        duration: 3200,
        render: scene([], MISS, `Worth ${pointsFor(MISS)} points if the answer is in it.`),
      },
      { caption: "Not in there: that range is crossed out. Try another.", duration: 3200, render: scene([MISS], null) },
      {
        caption: "A tighter range on the other side...",
        duration: 3000,
        render: scene([MISS], CATCH, `Worth ${pointsFor(CATCH)} points if the answer is in it.`),
      },
      {
        caption: `Caught! ${pointsFor(CATCH)} points, and the fat cat gets the cream.`,
        duration: 3400,
        render(stage) {
          const wrap = stage.appendChild(el("div", "demo"));
          const card = wrap.appendChild(summary(Q, [MISS, CATCH], "Caught"));
          card.appendChild(el("span", "kit-btn primary kit-tap next", "Next question"));
        },
      },
      {
        caption: `All three share ${maxTries} tries. Catch all three to win. Exact answers score 300: Purrfect.`,
        render(stage) {
          const wrap = stage.appendChild(el("div", "demo"));
          wrap.appendChild(steps(1, 1));
          const counter = wrap.appendChild(el("div", "counter"));
          const lives = createLives(maxTries);
          lives.update(maxTries - 2);
          lives.node.setAttribute("aria-hidden", "true");
          counter.append(lives.node, el("p", "tries-left", triesLeft(maxTries - 2)));
        },
      },
    ],
  };
}
