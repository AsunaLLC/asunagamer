import type { IntroOptions } from "@purrhaps/game-kit";
import type { CompleteResult } from "@purrhaps/sdk";
import { pickLine } from "@purrhaps/theme";
import { element, lives, type ParsePuzzle, record, start } from "./game";
import { type Entry, pairs, permutation } from "./pairs";
import { seededShuffle } from "./shuffle";
import "./order.css";

export type { IntroOptions };
export type OrderResult = Omit<CompleteResult, "tries">;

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
  /** Optional results review renderer shown in the locked view and on reopen. */
  review?: (container: HTMLElement, summary: OrderSummary, result: OrderResult) => void;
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

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function flipRow(row: HTMLElement, fromTop: number) {
  if (reducedMotion()) return;
  const delta = fromTop - row.getBoundingClientRect().top;
  if (Math.abs(delta) < 1) return;
  row.style.transition = "none";
  row.style.transform = `translateY(${delta}px)`;
  void row.offsetHeight;
  row.style.transition = "transform 140ms ease-out";
  row.style.transform = "";
  const cleanup = () => {
    row.style.transition = "";
    row.removeEventListener("transitionend", cleanup);
  };
  row.addEventListener("transitionend", cleanup);
}

/** A sort-it-into-order game. `parse` validates the day's payload into its entries, listed in answer order. */
export function orderGame(
  parse: ParsePuzzle<OrderPuzzle>,
  options: OrderGameOptions = {},
) {
  start(1, parse, (resolved, saved, client, { introButton, seed }) => {
    const { title, entries } = resolved;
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
    const list = element("ol", "");
    list.setAttribute("aria-label", "Sortable order");
    const lock = element("button", "Lock in order", "primary");
    if (topBar) main.append(topBar);
    main.append(heading, hint, review, list, lock);

    function syncRowChrome() {
      const rows = Array.from(list.children) as HTMLElement[];
      rows.forEach((row, pos) => {
        const rank = row.querySelector<HTMLElement>(".rank");
        if (rank) rank.textContent = String(pos + 1);
        const up = row.querySelector<HTMLButtonElement>(".order-up");
        const down = row.querySelector<HTMLButtonElement>(".order-down");
        if (up) up.disabled = pos === 0;
        if (down) down.disabled = pos === size - 1;
        const card = row.querySelector<HTMLElement>(".order-card");
        const label = row.dataset.label ?? "";
        if (card) {
          card.setAttribute(
            "aria-label",
            `${pos + 1} of ${size}: ${label}. Drag or press Up or Down arrow to reorder.`,
          );
        }
      });
    }

    function moveItem(from: number, to: number, focusTarget: "card" | "up" | "down") {
      if (locked || to < 0 || to >= size || to === from) return;
      const [id] = order.splice(from, 1);
      if (id === undefined) return;
      order.splice(to, 0, id);
      client.saveState({ order: [...order], locked });
      const label = entries[id]?.label ?? "";
      render(`Moved ${label} to #${to + 1}.`);
      const targetRow = list.children[to] as HTMLElement | undefined;
      if (!targetRow) return;
      if (focusTarget === "card") {
        targetRow.querySelector<HTMLElement>(".order-card")?.focus({ preventScroll: true });
      } else {
        const primary = targetRow.querySelector<HTMLButtonElement>(
          focusTarget === "up" ? ".order-up" : ".order-down",
        );
        const fallback = targetRow.querySelector<HTMLButtonElement>(
          focusTarget === "up" ? ".order-down" : ".order-up",
        );
        const nextBtn = primary && !primary.disabled ? primary : fallback;
        nextBtn?.focus({ preventScroll: true });
      }
    }

    function render(statusMessage?: string) {
      list.replaceChildren();
      heading.replaceChildren(title, lives(1, Number(locked)));
      hint.textContent = locked
        ? "Correct order shown with your picks."
        : (statusMessage ?? "Drag rows to reorder, or use the arrow buttons.");
      lock.hidden = locked;

      if (locked) {
        const summary = summarizeOrder(order, entries, seed);
        const buildResult = options.result ?? resolved.result;
        const finalResult: OrderResult = buildResult
          ? buildResult(summary)
          : {
              outcome: summary.correctPairs === summary.totalPairs ? "won" : "lost",
              shareBody: `${summary.correctPairs}/${summary.totalPairs} pairs in order`,
            };
        const renderReview = options.review ?? resolved.review;
        if (renderReview) {
          review.replaceChildren();
          renderReview(review, summary, finalResult);
          review.hidden = review.childNodes.length === 0;
          list.hidden = !review.hidden;
          hint.hidden = !review.hidden;
        } else {
          review.hidden = true;
          list.hidden = false;
          hint.hidden = false;
        }
        if (!list.hidden) {
          entries.forEach((entry, i) => {
            const li = element("li", "");
            const position = order.indexOf(i);
            const exact = position === i;
            li.className = `answer${exact ? " exact" : ""}`;
            li.append(
              element("span", `#${i + 1}`, "rank"),
              element("strong", entry.label),
              element("span", entry.value, "good"),
              element("span", exact ? "✓" : `You #${position + 1}`, exact ? "pick exact" : "pick off"),
            );
            list.append(li);
          });
        }
        heading.replaceChildren(pickLine(finalResult.outcome, seed), lives(1, 1));
        client.complete({ ...finalResult, tries: 1 });
        return;
      }

      list.hidden = false;
      hint.hidden = false;
      review.hidden = true;
      order.forEach((id, i) => {
        const entry = entries[id]!;
        const li = element("li", "");
        li.dataset.label = entry.label;

        const card = element("div", "", "order-card");
        card.tabIndex = 0;
        card.setAttribute("role", "group");
        card.setAttribute("aria-roledescription", "sortable item");
        card.setAttribute(
          "aria-label",
          `${i + 1} of ${size}: ${entry.label}. Drag or press Up or Down arrow to reorder.`,
        );

        const rank = element("span", String(i + 1), "rank");
        const grip = element("span", "⠿", "order-grip");
        grip.setAttribute("aria-hidden", "true");
        const label = element("span", entry.label, "order-label");

        const moves = element("span", "", "order-moves");
        const up = element("button", "↑", "order-move order-up");
        up.type = "button";
        up.disabled = i === 0;
        up.setAttribute("aria-label", `Move ${entry.label} up`);
        up.onclick = () => moveItem(order.indexOf(id), order.indexOf(id) - 1, "up");

        const down = element("button", "↓", "order-move order-down");
        down.type = "button";
        down.disabled = i === size - 1;
        down.setAttribute("aria-label", `Move ${entry.label} down`);
        down.onclick = () => moveItem(order.indexOf(id), order.indexOf(id) + 1, "down");

        moves.append(up, down);
        card.append(rank, grip, label, moves);

        card.onkeydown = (e) => {
          if (e.target !== card) return;
          const pos = order.indexOf(id);
          if (e.key === "ArrowUp") {
            e.preventDefault();
            moveItem(pos, pos - 1, "card");
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            moveItem(pos, pos + 1, "card");
          } else if (e.key === "Home") {
            e.preventDefault();
            moveItem(pos, 0, "card");
          } else if (e.key === "End") {
            e.preventDefault();
            moveItem(pos, size - 1, "card");
          }
        };

        card.onpointerdown = (e) => {
          if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
          if ((e.target as Element).closest(".order-move")) return;
          e.preventDefault();
          card.focus({ preventScroll: true });
          card.setPointerCapture(e.pointerId);

          const initialOrder = [...order];
          const startIndex = order.indexOf(id);
          let currentIndex = startIndex;
          let anchorY = e.clientY;
          let dragging = false;

          const finishDrag = (cancelled: boolean) => {
            card.onpointermove = null;
            card.onpointerup = null;
            card.onpointercancel = null;
            li.classList.remove("dragging");
            li.style.transform = "";
            if (cancelled) {
              order = initialOrder;
              render();
              return;
            }
            if (currentIndex !== startIndex) {
              client.saveState({ order: [...order], locked });
              render(`Moved ${entry.label} to #${currentIndex + 1}.`);
            }
          };

          card.onpointermove = (move) => {
            if (!card.hasPointerCapture(move.pointerId)) return;
            const dy = move.clientY - anchorY;
            if (!dragging && Math.abs(dy) < 4) return;
            if (!dragging) {
              dragging = true;
              li.classList.add("dragging");
            }

            let rows = Array.from(list.children) as HTMLElement[];
            while (currentIndex > 0) {
              const prev = rows[currentIndex - 1]!;
              const prevBox = prev.getBoundingClientRect();
              if (move.clientY >= prevBox.top + prevBox.height / 2) break;
              const beforeTop = li.getBoundingClientRect().top;
              const sibBeforeTop = prevBox.top;
              order.splice(currentIndex, 1);
              order.splice(currentIndex - 1, 0, id);
              list.insertBefore(li, prev);
              currentIndex--;
              anchorY += li.getBoundingClientRect().top - beforeTop;
              flipRow(prev, sibBeforeTop);
              syncRowChrome();
              rows = Array.from(list.children) as HTMLElement[];
            }

            while (currentIndex < size - 1) {
              const next = rows[currentIndex + 1]!;
              const nextBox = next.getBoundingClientRect();
              if (move.clientY <= nextBox.top + nextBox.height / 2) break;
              const beforeTop = li.getBoundingClientRect().top;
              const sibBeforeTop = nextBox.top;
              order.splice(currentIndex, 1);
              order.splice(currentIndex + 1, 0, id);
              list.insertBefore(next, li);
              currentIndex++;
              anchorY += li.getBoundingClientRect().top - beforeTop;
              flipRow(next, sibBeforeTop);
              syncRowChrome();
              rows = Array.from(list.children) as HTMLElement[];
            }

            li.style.transform = `translateY(${move.clientY - anchorY}px)`;
          };

          card.onpointercancel = () => finishDrag(true);
          card.onpointerup = () => finishDrag(false);
        };

        li.append(card);
        list.append(li);
      });
    }

    lock.onclick = () => {
      locked = true;
      client.saveState({ order: [...order], locked });
      client.reportGuess(1);
      render();
    };
    render();
  }, { intro: options.intro });
}
