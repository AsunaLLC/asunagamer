import { type IntroOptions, type Verdict, verdictMark } from "@purrhaps/game-kit";
import type { CompleteResult, UnitPrefs } from "@purrhaps/sdk";
import { onUnitsChange, playSound } from "@purrhaps/sdk/game";
import { element, lives, type ParsePuzzle, record, start } from "./game";
import { type Entry, pairs, permutation } from "./pairs";
import { seededShuffle } from "./shuffle";
import { type SortableList, type SortableOptions, sortableList } from "./sortable";
import "./order.css";

export type { IntroOptions, SortableList, SortableOptions };
export { sortableList };
export type OrderResult = Omit<CompleteResult, "tries">;

/** A pick's place against the true order: on it, one spot off, or further. */
export type PlaceMark = "hit" | "near" | "miss";

/** Every ordering game marks places the same way: a purple paw, an amber ~ (one spot off) or a red X. */
export const PLACE_VERDICT: Readonly<Record<PlaceMark, Verdict>> = { hit: "right", near: "close", miss: "wrong" };

/** The verdict for a pick `off` places from where it belongs. */
export function placeVerdict(off: number): Verdict {
  return off === 0 ? "right" : Math.abs(off) === 1 ? "close" : "wrong";
}

export interface OrderSummary {
  order: readonly number[];
  entries: readonly Entry[];
  correctPairs: number;
  totalPairs: number;
  exactPositions: number;
  size: number;
  /** The puzzle's content seed (see `PlayContext.seed`). */
  seed: number;
}

export interface OrderPuzzle {
  title: string;
  entries: Entry[];
  /** Optional result builder attached directly to the puzzle definition. */
  result?: (summary: OrderSummary) => OrderResult;
  /** Optional results review renderer shown in the locked view and on reopen. */
  review?: (container: HTMLElement, summary: OrderSummary, result: OrderResult) => void;
}

export interface OrderGameOptions {
  /** Custom result builder (pass threshold, scoreLabel, score, perfect, cat-themed shareBody). */
  result?: (summary: OrderSummary) => OrderResult;
  /** Animated how-to-play intro shown before a fresh puzzle and reopenable anytime. */
  intro?: IntroOptions;
  /**
   * Optional results review renderer shown in the locked view and on reopen.
   * When it renders anything, it replaces the default answer list.
   */
  review?: (container: HTMLElement, summary: OrderSummary, result: OrderResult) => void;
  /**
   * The entries again, with their values in the player's new units of measure
   * (same labels, same order). The answer list and review redraw; nothing is rescored.
   */
  relabel?: (units: UnitPrefs) => Entry[];
}

/** The review's pick pill: a paw when exact, otherwise ~ or X and where the player put it. */
function pickBadge(position: number, truth: number): HTMLElement {
  const exact = position === truth;
  const pill = element("span", "", exact ? "pick exact" : "pick off");
  pill.append(verdictMark(placeVerdict(position - truth)));
  if (!exact) pill.append(`You #${position + 1}`);
  return pill;
}

export function summarizeOrder(
  order: readonly number[],
  entries: readonly Entry[],
  seed: number,
): OrderSummary {
  const size = entries.length;
  const totalPairs = (size * (size - 1)) / 2;
  const copy = [...order];
  const correctPairs = pairs(copy);
  const exactPositions = copy.filter((id, i) => id === i).length;
  return { order: copy, entries, correctPairs, totalPairs, exactPositions, size, seed };
}

const HINT = "Drag rows to reorder, or use the arrow buttons.";

/** A sort-it-into-order game. `parse` validates the day's payload into its entries, listed in answer order. */
export function orderGame(
  parse: ParsePuzzle<OrderPuzzle>,
  options: OrderGameOptions = {},
) {
  start(1, parse, (resolved, saved, client, { introButton, seed }) => {
    const { title } = resolved;
    let { entries } = resolved;
    const size = entries.length;
    const total = size * (size - 1) / 2;
    let order = seededShuffle(entries.map((_, i) => i), seed);
    if (pairs(order) === total) order.reverse();
    let locked = false;
    if (saved !== null) {
      if (!record(saved) || !permutation(saved.order, size) || typeof saved.locked !== "boolean") {
        throw new Error("Invalid saved order.");
      }
      order = [...saved.order];
      locked = saved.locked;
    }

    const main = document.querySelector("main")!;
    main.className = "ordering";
    const topBar = introButton ? element("div", "", "play-bar") : null;
    if (topBar && introButton) topBar.append(introButton);
    const heading = element("h2", "", "row");
    const hint = element("p", "");
    hint.setAttribute("role", "status");
    hint.setAttribute("aria-live", "polite");
    const review = element("section", "", "play-review");
    review.setAttribute("aria-label", "Results review");
    review.hidden = true;
    const list = element("ol", "", "order-list");
    const lock = element("button", "Lock in order", "primary");
    if (topBar) main.append(topBar);
    main.append(heading, hint, review, list, lock);

    const labelOf = (id: number) => entries[id]?.label ?? "";
    const save = () => client.saveState({ order: [...order], locked });

    const sortable = sortableList(list, {
      labels: entries.map((entry) => entry.label),
      order,
      locked: true,
      observe: main,
      onMove(next, id, to) {
        order = [...next];
        save();
        hint.textContent = `Moved ${labelOf(id)} to #${to + 1}.`;
      },
    });

    function renderLocked(report = true) {
      sortable.setLocked(true);
      list.setAttribute("aria-label", "Correct order");
      hint.textContent = "Correct order shown with your picks.";
      const summary = summarizeOrder(order, entries, seed);
      const buildResult = options.result ?? resolved.result;
      const finalResult: OrderResult = buildResult
        ? buildResult(summary)
        : {
            outcome: summary.correctPairs === summary.totalPairs ? "won" : "lost",
            shareBody: `${summary.correctPairs}/${summary.totalPairs} pairs in order`,
          };
      const renderReview = options.review ?? resolved.review;
      review.replaceChildren();
      if (renderReview) renderReview(review, summary, finalResult);
      review.hidden = review.childNodes.length === 0;
      list.hidden = !review.hidden;
      hint.hidden = !review.hidden;
      if (!list.hidden) {
        list.querySelectorAll("li.answer").forEach((li) => li.remove());
        entries.forEach((entry, i) => {
          const position = order.indexOf(i);
          const exact = position === i;
          const li = element("li", "", `answer${exact ? " exact" : ""}`);
          li.append(
            element("span", `#${i + 1}`, "rank"),
            element("strong", entry.label),
            element("span", entry.value, "good"),
            pickBadge(position, i),
          );
          list.append(li);
        });
      }
      // The host's results sheet shows Mewtex's reaction; the game keeps its own question in view.
      heading.replaceChildren(title, lives(1, 1));
      if (report) client.complete({ ...finalResult, tries: 1 });
    }

    function render() {
      heading.replaceChildren(title, lives(1, Number(locked)));
      lock.hidden = locked;
      if (locked) {
        renderLocked();
        return;
      }
      hint.textContent = HINT;
      hint.hidden = false;
      review.hidden = true;
      list.hidden = false;
      list.setAttribute("aria-label", "Sortable order");
      sortable.setOrder(order);
      sortable.setLocked(false);
    }

    if (options.relabel) {
      const relabel = options.relabel;
      onUnitsChange((units) => {
        entries = relabel(units);
        if (locked) renderLocked(false);
      });
    }

    lock.onclick = () => {
      sortable.endDrag(true);
      playSound("submit");
      locked = true;
      save();
      client.reportGuess(1);
      render();
    };
    render();
  }, { intro: options.intro });
}
