import "@purrhaps/play/style.css";
import { element } from "@purrhaps/play";
import { orderGame } from "@purrhaps/play/order";
import { parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { PASS_OUT_OF_PLACE, shelf } from "./logic";
import { outcomeOf, reviewRows } from "./score";
import "./style.css";
import { reviewKey, reviewTable } from "./view";

let source = "";

orderGame(
  (raw) => {
    const puzzle = parsePuzzle(raw);
    source = puzzle.source;
    return shelf(puzzle);
  },
  {
    intro: INTRO,
    result({ order }) {
      const { outcome, score, perfect, scoreLabel, shareBody } = outcomeOf(order, PASS_OUT_OF_PLACE);
      return { outcome, score, perfect, scoreLabel, shareBody };
    },
    review(container, { order, entries }, { scoreLabel }) {
      const { exact, outcome } = outcomeOf(order, PASS_OUT_OF_PLACE);
      const verdict = outcome === "won" ? "Mewtex beaten" : `${PASS_OUT_OF_PLACE} or fewer out of place wins`;
      container.classList.add("review");
      container.append(
        reviewTable(reviewRows(order, entries), scoreLabel ?? ""),
        element("p", `${exact}/${entries.length} in the right spot · ${verdict}`, "review-summary"),
        reviewKey(),
        element("p", `Source: ${source}`, "review-summary"),
      );
    },
  },
);
