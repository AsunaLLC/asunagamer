import "@purrhaps/play/style.css";
import { element } from "@purrhaps/play";
import { orderGame } from "@purrhaps/play/order";
import { INTRO } from "./demo";
import { diameters, PASS_PAIRS } from "./logic";
import { outcomeOf, reviewRows } from "./score";
import "./style.css";
import { reviewKey, reviewTable } from "./view";

const { entries } = diameters();

orderGame(diameters, {
  intro: INTRO,
  result({ order }) {
    const { outcome, score, perfect, scoreLabel, shareBody } = outcomeOf(order, PASS_PAIRS);
    return { outcome, score, perfect, scoreLabel, shareBody };
  },
  review(container, { order }, { scoreLabel }) {
    const { exact, outcome } = outcomeOf(order, PASS_PAIRS);
    const verdict = outcome === "won" ? "Mewtex beaten" : `needed ${PASS_PAIRS} to win`;
    container.classList.add("review");
    container.append(
      reviewTable(reviewRows(order, entries), scoreLabel ?? ""),
      element("p", `${exact}/${entries.length} in the right spot · ${verdict}`, "review-summary"),
      reviewKey(),
    );
  },
});
