/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { element, type IntroOptions } from "@purrhaps/play";
import { currentUnits } from "@purrhaps/sdk/game";
import { itemLabel } from "./content";
import { accuracy, band, CHANCE_ACCURACY, summarize } from "./logic";
import { bandMark, itemCard, priceField, receipt } from "./view";

// A made-up item and price, so the demo never gives away a real answer.
const DEMO = { name: "Catnip treats", size: { value: 85, unit: "g" as const }, unit: "Pouch · demo item", price: 300 };
const line = (guess: number) => ({ name: DEMO.name, guess, price: DEMO.price });

function scene(stage: HTMLElement, ...nodes: Node[]) {
  const wrap = element("div", "", "demo");
  wrap.append(...nodes);
  stage.append(wrap);
}

// Five demo estimates averaging 80.0%, a clear pass: two spot on, two close, one off.
export const RUN = { guesses: [297, 330, 303, 255, 390], prices: [300, 300, 300, 300, 300] };

export const INTRO: IntroOptions = {
  title: "Price Check",
  tagline: "Five groceries. Guess what they cost.",
  rules: [
    "Guess the price of five items, one at a time. The place and month the prices are from are shown at the top.",
    "Each item scores 100% minus how far off you were, as a share of the real price. Too high and too low count the same.",
    `Your accuracy is the average of all five. Over ${CHANCE_ACCURACY}% clears it.`,
    "After each guess you see the real price. The source is shown at the bottom.",
  ],
  demo: [
    {
      caption: "Five items, one at a time. Guess what each one costs.",
      render(stage) {
        scene(stage, ...itemCard(DEMO.name, itemLabel({ ...DEMO, cents: DEMO.price }, currentUnits()), 0));
        stage.querySelector("h2")?.classList.add("kit-pop");
      },
    },
    {
      caption: "Type your estimate in dollars, then tap Check price.",
      duration: 3200,
      render(stage) {
        const typed = element("span", "2.70", "typed");
        const button = element("button", "Check price", "primary kit-tap");
        button.tabIndex = -1;
        scene(stage, element("h2", DEMO.name), priceField(typed), button);
      },
    },
    {
      caption: "Then you see the real price. 10% off scores 90%; double the price scores nothing.",
      duration: 3400,
      render(stage) {
        scene(stage, receipt([line(270)]));
        stage.querySelector(".receipt:last-child")?.classList.add("kit-pop");
      },
    },
    {
      caption: "Too high costs the same as too low. Double the price or more scores 0%.",
      duration: 3800,
      render(stage) {
        scene(stage, receipt([line(330), line(600)]));
        stage.querySelectorAll(".receipt:not(.head)").forEach((row, i) => {
          row.classList.add("kit-pop");
          (row as HTMLElement).style.animationDelay = `${i * 600}ms`;
        });
      },
    },
    {
      caption: `Your accuracy is the average of all five. Over ${CHANCE_ACCURACY}% clears it.`,
      duration: 3600,
      render(stage) {
        const { scoreLabel } = summarize(RUN.guesses, RUN.prices);
        const marks = element("div", "", "marks");
        marks.append(...RUN.guesses.map((g, i) => {
          const b = band(accuracy(g, RUN.prices[i]!));
          const square = element("span", "", `mark ${b}`);
          square.append(bandMark(b));
          return square;
        }));
        scene(stage, element("p", scoreLabel, "score kit-pop"), marks);
      },
    },
  ],
};
