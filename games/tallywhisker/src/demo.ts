/** The how-to-play walkthrough, drawn with the game's own pieces. Made-up content, never a real puzzle. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { METRIC } from "@purrhaps/sdk/units";
import type { Card, Puzzle } from "./logic";
import { cardNode, measureRow, stackSummary, targetNode } from "./view";

const card = (label: string, value: number, shown: boolean): Card => ({ label, detail: "height", value, source: "demo", shown });
const DEMO: Puzzle = {
  prompt: "Stack furniture as tall as the fridge.",
  unit: "cm",
  target: { label: "Fridge", detail: "height", value: 180, source: "demo" },
  cards: [card("Chair", 90, true), card("Cat tree", 100, false), card("Lamp", 80, false), card("Table", 75, true), card("Stool", 45, false)],
};
const CHAIR = 0;
const CAT_TREE = 1;
const LAMP = 2;
const FIRST = (1 << CHAIR) | (1 << CAT_TREE);
const SECOND = (1 << CAT_TREE) | (1 << LAMP);
const units = METRIC;

function cards(indexes: number[], opts: { tap?: number } = {}) {
  return (stage: HTMLElement) => {
    const row = stage.appendChild(el("div", "demo-cards"));
    for (const i of indexes) {
      const node = row.appendChild(cardNode(DEMO.cards[i]!, DEMO, units));
      if (opts.tap === i) node.classList.add("kit-tap");
    }
  };
}

function stack(indexes: number[]) {
  return (stage: HTMLElement) => {
    const zone = stage.appendChild(el("div", "stack demo-stack"));
    const mask = indexes.reduce((m, i) => m | (1 << i), 0);
    zone.appendChild(el("span", "zone-head", `Your stack. ${stackSummary(DEMO, mask, units)}`));
    const row = zone.appendChild(el("div", "stack-cards"));
    for (const i of indexes) row.appendChild(cardNode(DEMO.cards[i]!, DEMO, units, { compact: true })).classList.add("kit-pop");
  };
}

function measures(stacks: number[], note?: string) {
  return (stage: HTMLElement) => {
    const log = stage.appendChild(el("ol", "log demo-log"));
    stacks.forEach((s, k) => {
      const row = log.appendChild(measureRow(DEMO, s, k + 1, units));
      if (k === stacks.length - 1) row.classList.add("kit-pop");
    });
    if (note) stage.appendChild(el("p", "demo-note", note));
  };
}

export const INTRO: IntroOptions = {
  title: "Tallywhisker",
  tagline: "Stack real things until they match the target. Most sizes are secret.",
  rules: [
    "Drag cards onto your stack to match the target. Three cards show their size; the other five are secret.",
    "Measure shows only your stack's total and how far it is from the target. Each measure costs 1 try.",
    "Use the totals: a printed size tells you what the rest of the stack adds up to.",
    "Land within 2% of the target in 5 tries to clear it (random stacks rarely do). Par is 2.",
  ],
  demo: [
    {
      caption: "Mewtex picks a target. Here: a fridge, 180 cm tall.",
      render(stage) {
        stage.appendChild(targetNode(DEMO, units));
      },
    },
    { caption: "Your cards. Some sizes are printed; the ones marked ? are secret.", duration: 3600, render: cards([CHAIR, CAT_TREE, LAMP, 3, 4]) },
    {
      caption: "Drag cards onto your stack. Moving cards is free.",
      render(stage) {
        cards([LAMP, 3, 4], { tap: 4 })(stage);
        stack([CHAIR, CAT_TREE])(stage);
      },
    },
    {
      caption: "Press Measure. It costs a try and shows only the total: 190 cm, 6% over.",
      duration: 3800,
      render(stage) {
        stack([CHAIR, CAT_TREE])(stage);
        stage.appendChild(el("span", "kit-btn primary kit-tap", "Measure"));
        measures([FIRST])(stage);
      },
    },
    {
      caption: "The chair is printed: 90 cm. So the cat tree must be 100 cm.",
      duration: 4000,
      render: measures([FIRST], "190 - 90 = 100 cm"),
    },
    {
      caption: "Swap the chair for the lamp and measure again. Within 2%: you win.",
      duration: 3800,
      render(stage) {
        stack([CAT_TREE, LAMP])(stage);
        measures([FIRST, SECOND])(stage);
      },
    },
    {
      caption: "You have 5 tries. Land it in 2 measures (par) for a Purrfect.",
      render(stage) {
        const lives = createLives(5);
        lives.update(3);
        stage.appendChild(lives.node).classList.add("demo-lives");
        stage.appendChild(el("p", "demo-note", "3 tries left"));
      },
    },
  ],
};
