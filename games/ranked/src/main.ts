import { grade } from "@purrhaps/play/grade";
import "@purrhaps/play/style.css";
import { element } from "@purrhaps/play";
import { currentUnits } from "@purrhaps/sdk/game";
import { orderGame } from "@purrhaps/play/order";
import { whenShortScreen } from "@purrhaps/play/screen";
import { type Puzzle, parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { shelf } from "./logic";
import { outcomeOf, reviewRows, TRIES } from "./score";
import "./style.css";
import { reviewKey, reviewTable } from "./view";

// style.css tightens the review on short screens.
whenShortScreen("ranked-short-screen", 600);

let source = "";
let puzzle: Puzzle | null = null;

orderGame(
  (raw) => {
    puzzle = parsePuzzle(raw);
    source = puzzle.source;
    return shelf(puzzle, currentUnits());
  },
  {
    intro: INTRO,
    tries: TRIES,
    relabel: (units) => shelf(puzzle!, units).entries,
    result({ guesses }) {
      const r = outcomeOf(guesses);
      return { ...grade(r), scoreLabel: r.scoreLabel, shareBody: r.shareBody };
    },
    // The results sheet already shows the score, tier and Mewtex: the review is only the shelf.
    review(container, { order, entries }) {
      container.classList.add("review");
      container.append(
        reviewTable(reviewRows(order, entries)),
        element("p", "Sort it all on the first submission for 100, the second for 85, the third for 70. One row in the wrong place at the end still clears it.", "review-note"),
        reviewKey(),
        element("p", `Source: ${source}`, "review-note"),
      );
    },
  },
);
