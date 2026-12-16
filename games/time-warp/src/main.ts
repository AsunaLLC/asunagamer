import "@purrhaps/play/style.css";
import { orderGame } from "@purrhaps/play/order";
import { parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { orderResult, timeline } from "./logic";
import { renderReview } from "./review";
import "./style.css";

orderGame((raw) => timeline(parsePuzzle(raw)), {
  intro: INTRO,
  result: ({ order }) => orderResult(order),
  review: (container, { order, entries }) => container.append(renderReview(order, entries)),
});
