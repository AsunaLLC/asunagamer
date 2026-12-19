/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { currentUnits } from "@purrhaps/sdk/game";
import type { UnitPrefs } from "@purrhaps/sdk/units";
import { catchPoints, formatNumber, MISS_COST, CATCHES_TO_CLEAR, QUESTIONS, type Range, triesPerQuestion } from "./logic";
import { type Measure, measureOf } from "./units";
import { numberLine, questionCard, rangeRow, shownMarks, summary, triesLeft } from "./view";

// Demo question, not today's: the Eiffel Tower is about 330 m (1,083 ft) tall.
const Q = { question: "How tall is the Eiffel Tower, in {unit}?", answer: 330, unit: "m", source: "" };

/** The demo's two ranges, typed in round numbers of the player's units, saved in metres. */
function demoRanges(units: UnitPrefs) {
  const m = measureOf(Q, units);
  const [miss, katch]: Range[] = m.converted ? [[1300, 2600], [900, 1250]] : [[400, 800], [280, 380]];
  return { m, MISS: m.canonical(miss!), CATCH: m.canonical(katch!) };
}

function steps(at: number, caughtUpTo: number): HTMLElement {
  const list = el("ol", "steps");
  for (let i = 0; i < QUESTIONS; i++) list.appendChild(el("li", `step${i < caughtUpTo ? " done" : ""}${i === at ? " current" : ""}`, String(i + 1)));
  return list;
}

/** The From and To boxes on one line, small enough for the demo screen. */
function fakeFields(m: Measure, range: Range | null): HTMLElement {
  const row = el("div", "demo-fields");
  row.append(
    el("span", "", "From"),
    el("span", "fake-input", range ? formatNumber(m.show(range[0]), true) : ""),
    el("span", "", "to"),
    el("span", "fake-input", range ? formatNumber(m.show(range[1]), true) : ""),
    el("span", "", m.unit),
  );
  return row;
}

function scene(m: Measure, crossed: Range[], typing: Range | null, worth?: string) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo"));
    wrap.appendChild(questionCard(m.text));
    wrap.appendChild(numberLine(shownMarks(m, { crossed, pending: typing })));
    wrap.appendChild(fakeFields(m, typing));
    if (worth) wrap.appendChild(el("p", "worth", worth));
    else if (crossed.length) {
      const list = wrap.appendChild(el("ol", "ranges"));
      crossed.forEach((r) => list.appendChild(rangeRow(r, Q.answer, m)).classList.add("kit-pop"));
    }
  };
}

/** The intro needs the puzzle's try count, which the host sends with the puzzle. */
export function intro(maxTries: number): IntroOptions {
  const { m, MISS, CATCH } = demoRanges(currentUnits());
  const tries = triesPerQuestion(maxTries);
  return {
    title: "Fat Cat",
    tagline: "Three number questions. Catch each answer in a range: the narrower the range, the more it's worth.",
    rules: [
      "Answer three number questions, one at a time.",
      "For each, type a range: the lowest and highest you think the answer could be.",
      "If the answer is in it, you catch it: up to 100 points, more for a narrower range. To can be at most 10 times From.",
      `If not, that range is crossed out. Each question has ${tries} tries, and each miss costs ${MISS_COST} points.`,
      `A catch keeps the answer hidden. Lock it in, or use a try left to tighten it: a narrower range inside your catch scores more, and a miss keeps your catch, less ${MISS_COST}.`,
      `Your score is the average of the three questions. Catch at least ${CATCHES_TO_CLEAR} of the 3 answers to clear it.`,
    ],
    demo: [
      { caption: "Three questions, one number each.", render: scene(m, [], null) },
      {
        caption: "Type the lowest and highest it could be. Narrower is worth more.",
        duration: 3200,
        render: scene(m, [], MISS, `Worth ${catchPoints(MISS, 0)} points if the answer is in it.`),
      },
      { caption: `Not in there: crossed out, and the next catch is worth ${MISS_COST} less.`, duration: 3200, render: scene(m, [MISS], null) },
      {
        caption: "A tighter range on the other side...",
        duration: 3000,
        render: scene(m, [MISS], CATCH, `Worth ${catchPoints(CATCH, 1)} points if the answer is in it.`),
      },
      {
        caption: `Caught! The answer is still hidden. Lock in ${catchPoints(CATCH, 1)} points, or tighten it with a narrower range inside it.`,
        duration: 3600,
        render(stage) {
          scene(m, [MISS], CATCH, `Caught: worth ${catchPoints(CATCH, 1)} points.`)(stage);
          const row = (stage.lastElementChild as HTMLElement).appendChild(el("div", "demo-actions"));
          row.append(el("span", "kit-btn primary", "Tighten"), el("span", "kit-btn kit-tap", `Lock in ${catchPoints(CATCH, 1)} points`));
        },
      },
      {
        caption: `Locked in: ${catchPoints(CATCH, 1)} points, and the fat cat gets the cream.`,
        duration: 3400,
        render(stage) {
          const wrap = stage.appendChild(el("div", "demo"));
          const card = wrap.appendChild(summary(Q, m, [MISS, CATCH], "Caught"));
          card.appendChild(el("span", "kit-btn primary kit-tap next", "Next question"));
        },
      },
      {
        caption: `Each question has ${tries} tries. Your score is the average of the three. Exact first tries: Purrfect.`,
        render(stage) {
          const wrap = stage.appendChild(el("div", "demo"));
          wrap.appendChild(steps(1, 1));
          const counter = wrap.appendChild(el("div", "counter"));
          const lives = createLives(tries);
          lives.update(tries);
          lives.node.setAttribute("aria-hidden", "true");
          counter.append(lives.node, el("p", "tries-left", `${triesLeft(tries)} on this question`));
        },
      },
    ],
  };
}
