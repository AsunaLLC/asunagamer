/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { answer, type Card, type Question } from "./logic";
import { type CardState, cardView, type ChipState, groupRow } from "./view";

// Demo films, none of them on today's board. Years and Oscar wins from Wikidata.
const FILMS: [string, number, boolean][] = [
  ["Rocky", 1976, true],
  ["Grease", 1978, false],
  ["Alien", 1979, true],
  ["Titanic", 1997, true],
  ["Shrek", 2001, true],
  ["Up", 2009, true],
  ["Frozen", 2013, true],
  ["Coco", 2017, true],
];
const DEMO: Card[] = FILMS.map(([name, year, oscar]) => ({ id: name, name, facts: { year, oscar } }));
const BEFORE_2000: Question = { id: "y", group: "Year", label: "Before 2000", text: "Released before 2000?", test: { op: "lt", fact: "year", value: 2000 } };
const BEFORE_2010: Question = { id: "y2", group: "Year", label: "Before 2010", text: "Released before 2010?", test: { op: "lt", fact: "year", value: 2010 } };
const OSCAR: Question = { id: "o", group: "Oscars", label: "Any Oscar", text: "Won an Oscar?", test: { op: "is", fact: "oscar" } };
const HIDDEN = "Up";

/** A mini board: `state(card)` says how each card looks; `preview` tags cards with their answer. */
function board(stage: HTMLElement, state: (c: Card) => CardState, preview: Question | null = null, pop = false) {
  const grid = stage.appendChild(el("ul", "board demo-board"));
  DEMO.forEach((c, i) => {
    const v = cardView(c);
    const s = state(c);
    v.set(s, preview && s === "standing" ? answer(c, preview.test) : null);
    if (pop) {
      v.node.classList.add("kit-pop");
      v.node.style.animationDelay = `${i * 90}ms`;
    }
    grid.appendChild(v.node);
  });
}

function chips(stage: HTMLElement, list: [Question, ChipState][]) {
  const row = groupRow(list[0]![0].group, list.map(([q]) => q), () => {});
  row.node.classList.add("demo-chips");
  row.chips.forEach((c, i) => {
    c.set(list[i]![1]);
    c.node.tabIndex = -1;
  });
  stage.appendChild(row.node);
  return row.node.querySelector(".scan-chips")!;
}

const early = (c: Card) => (c.facts.year as number) < 2000;

export const INTRO: IntroOptions = {
  title: "Cat Scan",
  tagline: "Mewtex hid one of sixteen films. Corner it with yes-or-no scans.",
  rules: [
    "Tap a scan to preview it: every film on the board says yes or no.",
    "Run it. Mewtex answers for the hidden film, and every film with the other answer is scratched out.",
    "Scans come in kinds: Year, Runtime, Oscars, Look, Language, Director. Each kind works once.",
    "Corner the hidden film (one left) to win. Par is the fewest scans that always work; match it for a Purrfect.",
  ],
  demo: [
    {
      caption: "Mewtex hid one film on the board. Which one?",
      render(stage) {
        board(stage, () => "standing", null, true);
      },
    },
    {
      caption: "Tap a scan to preview it. Each film shows its answer.",
      duration: 3400,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        chips(col, [[BEFORE_2000, "selected"], [BEFORE_2010, "ready"]]).firstElementChild?.classList.add("kit-tap");
        board(col, () => "standing", BEFORE_2000);
      },
    },
    {
      caption: "Run it. Mewtex says no, so the films released before 2000 are scratched.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        chips(col, [[BEFORE_2000, "no"], [BEFORE_2010, "locked"]]);
        board(col, (c) => (early(c) ? "out" : "standing"));
      },
    },
    {
      caption: "Each kind of scan works once: the other Year scan is locked now.",
      duration: 3400,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        chips(col, [[BEFORE_2000, "no"], [BEFORE_2010, "locked"]]).lastElementChild?.classList.add("kit-pop");
        chips(col, [[OSCAR, "useless"]]);
        col.appendChild(el("p", "demo-note", "All four films left won an Oscar, so that scan can't help."));
      },
    },
    {
      caption: "Plan ahead. If no scan left can tell the last films apart, the hidden film slips away.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        board(col, (c) => (c.name === "Shrek" || c.name === HIDDEN ? "standing" : "out"));
        chips(col, [[OSCAR, "useless"]]);
      },
    },
    {
      caption: "Corner it to win. Every scan costs a paw: match par for a Purrfect.",
      duration: 3400,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        board(col, (c) => (c.name === HIDDEN ? "found" : "out"));
        const lives = createLives(6);
        lives.update(2);
        col.appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
