import "@purrhaps/play/style.css";
import { element } from "@purrhaps/play";
import { orderGame } from "@purrhaps/play/order";
import { whenShortScreen } from "@purrhaps/play/screen";
import { parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { PASS_OUT_OF_PLACE, PASS_SCORE, shelf } from "./logic";
import { outcomeOf, reviewRows } from "./score";
import "./style.css";
import { reviewKey, reviewTable } from "./view";

// style.css tightens the review on short screens.
whenShortScreen("ranked-short-screen", 600);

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
      const { outcome, perfect } = outcomeOf(order, PASS_OUT_OF_PLACE);
      const verdict = perfect ? "Perfect order. You beat Mewtex."
        : outcome === "won" ? `You beat Mewtex: ${PASS_SCORE} or more wins.` : `You needed ${PASS_SCORE} or more to beat Mewtex.`;
      container.classList.add("review");
      container.append(
        reviewTable(reviewRows(order, entries), scoreLabel ?? ""),
        element("p", verdict, "review-summary"),
        element("p", "The closer your order is to the real one, the higher your score. A perfect order scores 100.", "review-note"),
        reviewKey(),
        element("p", `Source: ${source}`, "review-note"),
      );
    },
  },
);
