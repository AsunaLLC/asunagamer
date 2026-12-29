import { el } from "@purrhaps/game-kit";
import "@purrhaps/play/style.css";
import { orderGame } from "@purrhaps/play/order";
import { parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { orderResult, TRIES, timeline } from "./logic";
import { renderReview } from "./review";
import "./style.css";

orderGame((raw) => timeline(parsePuzzle(raw)), {
  intro: INTRO,
  tries: TRIES,
  // A wrong first order points each misplaced row the way it belongs; screen readers hear "goes before 5".
  directions: { up: "Before", down: "After" },
  result: ({ guesses }) => orderResult(guesses),
  review: (container, { order, entries }) => container.append(
    renderReview(order, entries),
    el("p", "tw-note", "Right on the first submission scores 100. Right on the second scores 85, 70 or 50, depending on how close your first order was. Still wrong after that, 6 or more of the 8 in the right spot scores 30."),
  ),
});
