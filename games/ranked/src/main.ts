import { grade } from "@purrhaps/play/grade";
import "@purrhaps/play/style.css";
import { element } from "@purrhaps/play";
import { currentUnits } from "@purrhaps/sdk/game";
import { orderGame } from "@purrhaps/play/order";
import { whenShortScreen } from "@purrhaps/play/screen";
import { type Puzzle, parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { PASS_OUT_OF_PLACE, shelf } from "./logic";
import { outcomeOf, reviewRows } from "./score";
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
    relabel: (units) => shelf(puzzle!, units).entries,
    result({ order }) {
      const r = outcomeOf(order, PASS_OUT_OF_PLACE);
      return { ...grade(r), scoreLabel: r.scoreLabel, shareBody: r.shareBody };
    },
    // The results sheet already shows the score, tier and Mewtex: the review is only the shelf.
    review(container, { order, entries }) {
      container.classList.add("review");
      container.append(
        reviewTable(reviewRows(order, entries)),
        element("p", "The closer your order is to the real one, the higher your score. A perfect order scores 100.", "review-note"),
        reviewKey(),
        element("p", `Source: ${source}`, "review-note"),
      );
    },
  },
);
