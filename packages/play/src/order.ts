import { type IntroOptions, type Verdict, verdictMark } from "@purrhaps/game-kit";
import type { CompleteResult, UnitPrefs } from "@purrhaps/sdk";
import { VERDICT_WORDS } from "@purrhaps/theme";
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
  /** Every submitted order, first to last; `order` is the last one. One entry in a one-try game. */
  guesses: readonly (readonly number[])[];
  /** Submissions allowed (`OrderGameOptions.tries`). */
  tries: number;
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
  /**
   * Submissions allowed (default 1). With more than one, each submission that isn't
   * fully right marks the rows already in the right place and the player tries again.
   */
  tries?: number;
  /**
   * With retries, a row in the wrong place shows an arrow (in place of its grip) pointing the way
   * it belongs from the slot it was submitted in. The arrow travels with the row and goes once the
   * row has moved past that slot. The words name the clue for screen readers: `{ up: "Before",
   * down: "After" }` reads "goes before 5". Without it, wrong rows only get an X while they sit
   * where they were marked.
   */
  directions?: { up: string; down: string };
}

/** The review's pick pill: a paw when exact, otherwise ~ or X and where the player put it. */
function pickBadge(position: number, truth: number): HTMLElement {
  const exact = position === truth;
  const pill = element("span", "", exact ? "pick exact" : "pick off");
  const verdict = placeVerdict(position - truth);
  // Named, so a screen reader hears "Right" on an exact pick, not nothing.
  pill.append(verdictMark(verdict, VERDICT_WORDS[verdict]));
  if (!exact) pill.append(`You #${position + 1}`);
  return pill;
}

export function summarizeOrder(
  order: readonly number[],
  entries: readonly Entry[],
  seed: number,
  guesses: readonly (readonly number[])[] = [order],
  tries = 1,
): OrderSummary {
  const size = entries.length;
  const totalPairs = (size * (size - 1)) / 2;
  const copy = [...order];
  const correctPairs = pairs(copy);
  const exactPositions = copy.filter((id, i) => id === i).length;
  return { order: copy, entries, correctPairs, totalPairs, exactPositions, size, seed, guesses: guesses.map((g) => [...g]), tries };
}

/** The sortable list's grip glyph, which a direction arrow stands in for. */
const GRIP = "⠿";
/** An arrow pointing up; CSS turns it down. */
const ARROW_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10.5V2M2.5 5.5 6 2l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const HINT = "Drag rows to reorder, or use the arrow buttons.";

const inPlace = (order: readonly number[]) => order.filter((id, i) => id === i).length;

/** A sort-it-into-order game. `parse` validates the day's payload into its entries, listed in answer order. */
export function orderGame(
  parse: ParsePuzzle<OrderPuzzle>,
  options: OrderGameOptions = {},
) {
  // The manifest's maxTries must match the submissions the game allows.
  const tries = Math.max(1, Math.floor(options.tries ?? 1));
  start(tries, parse, (resolved, saved, client, { introButton, seed }) => {
    const { title } = resolved;
    let { entries } = resolved;
    const size = entries.length;
    const total = size * (size - 1) / 2;
    let order = seededShuffle(entries.map((_, i) => i), seed);
    if (pairs(order) === total) order.reverse();
    let locked = false;
    let guesses: number[][] = [];
    if (saved !== null) {
      if (!record(saved) || !permutation(saved.order, size) || typeof saved.locked !== "boolean") {
        throw new Error("Invalid saved order.");
      }
      order = [...saved.order];
      locked = saved.locked;
      if (saved.guesses !== undefined) {
        const list = saved.guesses;
        if (!Array.isArray(list) || list.length > tries || !list.every((g) => permutation(g, size))) {
          throw new Error("Invalid saved submissions.");
        }
        guesses = list.map((g: number[]) => [...g]);
      } else if (locked) {
        // Saved by the one-try engine: the locked order was the only submission, and it was final.
        guesses = [[...order]];
      }
      const last = guesses.at(-1);
      const finished = last !== undefined && (inPlace(last) === size || guesses.length >= tries);
      const oneTrySave = saved.guesses === undefined && locked;
      if (locked !== finished && !oneTrySave) throw new Error("Invalid saved order.");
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
    const lock = element("button", tries > 1 ? "Submit order" : "Lock in order", "primary");
    if (topBar) main.append(topBar);
    main.append(heading, hint, review, list, lock);

    const labelOf = (id: number) => entries[id]?.label ?? "";
    const save = () => client.saveState(tries > 1 ? { order: [...order], locked, guesses } : { order: [...order], locked });
    const MARKED = ["hit", "miss"];
    const directions = options.directions;
    /** Where row `id` sat in the last submission, and where it belongs. */
    const clueOf = (id: number) => {
      const last = guesses.at(-1);
      const at = last ? last.indexOf(id) : -1;
      return at < 0 || at === id ? null : { at, up: id < at };
    };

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
      // With retries, a row keeps the mark from the last submission while it sits where it was marked.
      decorate(card, id, pos) {
        card.classList.remove(...MARKED);
        card.querySelector(".order-label > .kit-mark")?.remove();
        const grip = card.querySelector<HTMLElement>(".order-grip");
        if (grip?.classList.contains("order-dir")) {
          grip.classList.remove("order-dir", "up", "down");
          grip.textContent = GRIP;
        }
        const last = guesses.at(-1);
        if (tries < 2 || locked || !last) return;
        const clue = directions ? clueOf(id) : null;
        // The clue stands until the row has moved past the slot it was submitted in.
        if (clue && directions && grip && (clue.up ? pos >= clue.at : pos <= clue.at)) {
          const word = clue.up ? directions.up : directions.down;
          grip.classList.add("order-dir", clue.up ? "up" : "down");
          grip.innerHTML = ARROW_SVG; // static SVG
          card.classList.toggle("miss", last[pos] === id);
          card.setAttribute(
            "aria-label",
            `${pos + 1} of ${size}: ${labelOf(id)}, goes ${word.toLowerCase()} ${clue.at + 1}. Drag, or press the arrow keys, Home or End to reorder.`,
          );
          return;
        }
        if (last[pos] !== id) return;
        const right = id === pos;
        card.classList.add(right ? "hit" : "miss");
        card.querySelector(".order-label")?.prepend(verdictMark(right ? "right" : "wrong"));
        card.setAttribute(
          "aria-label",
          `${pos + 1} of ${size}: ${labelOf(id)}, ${right ? "right place" : "not the right place"}. Drag, or press the arrow keys, Home or End to reorder.`,
        );
      },
    });

    function renderLocked(report = true) {
      sortable.setLocked(true);
      list.setAttribute("aria-label", "Correct order");
      hint.textContent = "Correct order shown with your picks.";
      const summary = summarizeOrder(order, entries, seed, guesses, tries);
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
      heading.replaceChildren(title, lives(tries, guesses.length));
      // The final submit hid the focused button: keep focus in the game, on what replaced it
      // (the host then moves it to its results, which say the outcome). No scroll: the host decides.
      // Only while the game has focus: a finished board restored on reopen reports again, and must
      // not pull focus out of the host's results sheet (an unfocused frame's activeElement is body).
      if (report && document.hasFocus() && (document.activeElement === lock || document.activeElement === document.body)) {
        const shown = review.hidden ? list : review;
        shown.tabIndex = -1;
        shown.focus({ preventScroll: true });
      }
      if (report) client.complete({ ...finalResult, tries: guesses.length });
    }

    function render() {
      heading.replaceChildren(title, lives(tries, guesses.length));
      lock.hidden = locked;
      if (locked) {
        renderLocked();
        return;
      }
      const last = guesses.at(-1);
      const left = tries - guesses.length;
      hint.textContent = last
        ? `${inPlace(last)} of ${size} in the right place. ${left} ${left === 1 ? "try" : "tries"} left.`
        : HINT;
      hint.hidden = false;
      review.hidden = true;
      list.hidden = false;
      list.setAttribute("aria-label", "Sortable order");
      sortable.setOrder(order);
      sortable.setLocked(false);
      sortable.refresh();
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
      guesses.push([...order]);
      const right = inPlace(order);
      locked = right === size || guesses.length >= tries;
      playSound(tries < 2 ? "submit" : right === size ? "correct" : right > 0 ? "close" : "wrong");
      save();
      client.reportGuess(guesses.length);
      render();
    };
    render();
  }, { intro: options.intro });
}
