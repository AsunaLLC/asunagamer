import "@purrhaps/play/style.css";
import { orderGame } from "@purrhaps/play/order";
import { INTRO } from "./demo";
import { orderResult, timeline } from "./logic";
import { renderReview } from "./review";
import "./style.css";

orderGame(timeline, {
  intro: INTRO,
  result: ({ order }) => orderResult(order),
  review: (container, { order, entries }) => container.append(renderReview(order, entries)),
});
