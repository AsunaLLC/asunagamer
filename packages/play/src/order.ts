import type { IntroOptions } from "@purrhaps/game-kit";
import type { CompleteResult } from "@purrhaps/sdk";
import { pickLine } from "@purrhaps/theme";
import { element, lives, type ParsePuzzle, record, start } from "./game";
import { type Entry, pairs, permutation } from "./pairs";
import { clampOffset, dropIndex, edgeScroll, moveIndex, type Slot, shiftOf } from "./reorder";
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
  /**
   * Optional results review renderer shown in the locked view and on reopen.
   * When it renders anything, it replaces the default answer list.
   */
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

/** Pointer travel under this many pixels is a tap, not a drag. */
const TAP_SLOP = 6;
/** When the frame scrolls, a touch on a row (not its handle) lifts it after this long a press. */
const HOLD_MS = 200;
/** Moving further than this before the hold completes is a scroll, so the drag is dropped. */
const HOLD_SLOP = 8;
/** Holding a row this close to the frame's top or bottom scrolls it, up to EDGE_STEP px a frame. */
const EDGE_ZONE = 56;
const EDGE_STEP = 14;

const HINT = "Drag rows to reorder, or use the arrow buttons.";

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

interface Drag {
  id: number;
  li: HTMLElement;
  card: HTMLElement;
  pointerId: number;
  from: number;
  to: number;
  startX: number;
  startY: number;
  startScroll: number;
  x: number;
  y: number;
  /** Scroll position the last layout pass used. */
  scroll: number;
  /** Lifted and following the pointer (false while waiting for the tap slop or the hold). */
  active: boolean;
  hold: number;
  frame: number;
  /** Rows in their resting order, with their resting slots measured at lift. */
  rows: HTMLElement[];
  slots: Slot[];
  /** Dragged row's height plus the list gap: how far passed rows slide to make room. */
  span: number;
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
    const list = element("ol", "", "order-list");
    const lock = element("button", "Lock in order", "primary");
    if (topBar) main.append(topBar);
    main.append(heading, hint, review, list, lock);

    const rows = new Map<number, HTMLElement>();
    let drag: Drag | null = null;

    const labelOf = (id: number) => entries[id]?.label ?? "";
    const save = () => client.saveState({ order: [...order], locked });

    /** Ranks, arrow buttons and labels follow `positions` (the tentative order mid-drag). */
    function syncRowChrome(positions: readonly number[] = order) {
      positions.forEach((id, pos) => {
        const row = rows.get(id);
        if (!row) return;
        const rank = row.querySelector<HTMLElement>(".rank");
        if (rank) rank.textContent = String(pos + 1);
        const up = row.querySelector<HTMLButtonElement>(".order-up");
        const down = row.querySelector<HTMLButtonElement>(".order-down");
        if (up) up.disabled = pos === 0;
        if (down) down.disabled = pos === size - 1;
        row.querySelector(".order-card")?.setAttribute(
          "aria-label",
          `${pos + 1} of ${size}: ${labelOf(id)}. Drag or press Up or Down arrow to reorder.`,
        );
      });
    }

    /** Where each row is drawn right now (transforms included), in document pixels. */
    function drawnTops() {
      const scroll = window.scrollY;
      const tops = new Map<HTMLElement, number>();
      for (const row of rows.values()) tops.set(row, row.getBoundingClientRect().top + scroll);
      return tops;
    }

    /** Puts the rows in `order`, then slides each one from where it was drawn into its new place. */
    function placeRows(before: Map<HTMLElement, number>, beforeSettle?: () => void) {
      const wanted = order.map((id) => rows.get(id)!);
      if (wanted.some((row, i) => list.children[i] !== row)) list.append(...wanted);
      syncRowChrome();
      beforeSettle?.();
      const animate = !reducedMotion();
      const scroll = window.scrollY;
      let moved = false;
      for (const row of wanted) {
        row.style.transition = "none";
        row.style.transform = "";
        const from = before.get(row);
        if (!animate || from === undefined) continue;
        const delta = from - (row.getBoundingClientRect().top + scroll);
        if (Math.abs(delta) < 1) continue;
        row.style.transform = `translateY(${delta}px)`;
        moved = true;
      }
      if (moved) void list.offsetHeight;
      for (const row of wanted) {
        row.style.transition = "";
        row.style.transform = "";
      }
    }

    function focusAfterMove(row: HTMLElement, target: "card" | "up" | "down") {
      if (target === "card") {
        row.querySelector<HTMLElement>(".order-card")?.focus({ preventScroll: true });
        return;
      }
      const primary = row.querySelector<HTMLButtonElement>(target === "up" ? ".order-up" : ".order-down");
      const fallback = row.querySelector<HTMLButtonElement>(target === "up" ? ".order-down" : ".order-up");
      (primary && !primary.disabled ? primary : fallback)?.focus({ preventScroll: true });
    }

    /** The accessible path: arrow buttons and keys move one row and keep it in view. */
    function moveTo(id: number, to: number, focus: "card" | "up" | "down") {
      const from = order.indexOf(id);
      if (locked || drag || from < 0 || to < 0 || to >= size || to === from) return;
      const before = drawnTops();
      order = moveIndex(order, from, to);
      save();
      hint.textContent = `Moved ${labelOf(id)} to #${to + 1}.`;
      const row = rows.get(id)!;
      placeRows(before, () => {
        focusAfterMove(row, focus);
        row.scrollIntoView({ block: "nearest" });
      });
    }

    function lift(d: Drag) {
      d.active = true;
      d.rows = order.map((id) => rows.get(id)!);
      const scroll = window.scrollY;
      for (const row of d.rows) {
        row.style.transition = "none";
        row.style.transform = "";
      }
      d.slots = d.rows.map((row) => {
        const box = row.getBoundingClientRect();
        return { top: box.top + scroll, height: box.height };
      });
      for (const row of d.rows) row.style.transition = "";
      const gap = Number.parseFloat(getComputedStyle(list).rowGap) || 0;
      d.span = (d.slots[d.from]?.height ?? 0) + gap;
      d.li.classList.add("dragging");
      list.classList.add("order-dragging");
      document.documentElement.classList.add("order-drag-active");
      follow(d);
      d.frame = requestAnimationFrame(() => edgeTick(d));
    }

    /** Puts the dragged row under the pointer and slides the rows it has passed out of its way. */
    function follow(d: Drag) {
      d.scroll = window.scrollY;
      const self = d.slots[d.from]!;
      const offset = clampOffset(d.slots, d.from, d.y - d.startY + d.scroll - d.startScroll);
      d.li.style.transform = `translate3d(0, ${offset}px, 0)`;
      const to = dropIndex(d.slots, d.from, self.top + self.height / 2 + offset);
      if (to === d.to) return;
      d.to = to;
      d.rows.forEach((row, i) => {
        if (row === d.li) return;
        const shift = shiftOf(i, d.from, to, d.span);
        row.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : "";
      });
      syncRowChrome(moveIndex(order, d.from, to));
    }

    /** Scrolls while the row is held near an edge, and keeps it under the pointer as the frame scrolls. */
    function edgeTick(d: Drag) {
      if (drag !== d) return;
      const step = edgeScroll(d.y, window.innerHeight, EDGE_ZONE, EDGE_STEP);
      if (step !== 0) window.scrollBy(0, step);
      if (window.scrollY !== d.scroll) follow(d);
      d.frame = requestAnimationFrame(() => edgeTick(d));
    }

    function endDrag(commit: boolean) {
      const d = drag;
      if (!d) return;
      drag = null;
      window.clearTimeout(d.hold);
      cancelAnimationFrame(d.frame);
      if (d.card.hasPointerCapture(d.pointerId)) d.card.releasePointerCapture(d.pointerId);
      if (!d.active) return;
      const before = drawnTops();
      const hadFocus = document.activeElement === d.card;
      d.li.classList.remove("dragging");
      list.classList.remove("order-dragging");
      document.documentElement.classList.remove("order-drag-active");
      const to = commit ? d.to : d.from;
      if (to !== d.from) {
        order = moveIndex(order, d.from, to);
        save();
        hint.textContent = `Moved ${labelOf(d.id)} to #${to + 1}.`;
      }
      placeRows(before);
      // Re-inserting the row drops focus; give it back to a keyboard user mid-drag.
      if (hadFocus) d.card.focus({ preventScroll: true });
    }

    list.addEventListener("pointerdown", (e) => {
      if (locked || drag || !e.isPrimary) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const target = e.target as Element;
      if (target.closest(".order-move")) return;
      const card = target.closest<HTMLElement>(".order-card");
      const li = card?.parentElement;
      if (!card || !li || li.parentElement !== list) return;
      const id = Number(li.dataset.id);
      card.setPointerCapture(e.pointerId);
      const from = order.indexOf(id);
      const d: Drag = {
        id, li, card, pointerId: e.pointerId, from, to: from,
        startX: e.clientX, startY: e.clientY, startScroll: window.scrollY,
        x: e.clientX, y: e.clientY, scroll: window.scrollY,
        active: false, hold: 0, frame: 0, rows: [], slots: [], span: 0,
      };
      drag = d;
      // A frame that scrolls keeps quick swipes on a row for scrolling: the handle
      // drags at once, the rest of the row after a short press.
      const holdFirst = e.pointerType !== "mouse"
        && list.classList.contains("order-scrolls")
        && !target.closest(".rank, .order-grip");
      if (holdFirst) {
        d.hold = window.setTimeout(() => {
          d.hold = 0;
          if (drag === d) lift(d);
        }, HOLD_MS);
      }
    });

    list.addEventListener("pointermove", (e) => {
      const d = drag;
      if (!d || e.pointerId !== d.pointerId) return;
      d.x = e.clientX;
      d.y = e.clientY;
      if (d.active) {
        follow(d);
        return;
      }
      const distance = Math.hypot(d.x - d.startX, d.y - d.startY);
      if (d.hold) {
        if (distance > HOLD_SLOP) endDrag(false);
      } else if (distance >= TAP_SLOP) {
        lift(d);
      }
    });

    list.addEventListener("pointerup", (e) => {
      if (drag && e.pointerId === drag.pointerId) endDrag(true);
    });
    list.addEventListener("pointercancel", (e) => {
      if (drag && e.pointerId === drag.pointerId) endDrag(false);
    });
    list.addEventListener("lostpointercapture", (e) => {
      if (drag && e.pointerId === drag.pointerId && e.target === drag.card) endDrag(true);
    });
    // Once a row is lifted the frame must not scroll under the finger (rows in a
    // scrolling frame allow panning until then).
    list.addEventListener("touchmove", (e) => {
      if (drag?.active && e.cancelable) e.preventDefault();
    }, { passive: false });
    list.addEventListener("contextmenu", (e) => {
      if ((e.target as Element).closest(".order-card")) e.preventDefault();
    });
    list.addEventListener("dragstart", (e) => e.preventDefault());

    /** Rows taller than the frame scroll it, which changes how touches on a row start a drag. */
    function syncScrollMode() {
      if (drag || locked) return;
      const scroller = document.scrollingElement ?? document.documentElement;
      list.classList.toggle("order-scrolls", scroller.scrollHeight > window.innerHeight + 1);
    }
    if (typeof ResizeObserver === "function") new ResizeObserver(syncScrollMode).observe(main);
    window.addEventListener("resize", syncScrollMode);

    function moveButton(text: string, className: string, label: string, onClick: () => void) {
      const button = element("button", text, `order-move ${className}`);
      button.type = "button";
      button.setAttribute("aria-label", label);
      button.onclick = onClick;
      return button;
    }

    function buildRow(id: number) {
      const entry = entries[id]!;
      const li = element("li", "");
      li.dataset.id = String(id);
      li.dataset.label = entry.label;
      const card = element("div", "", "order-card");
      card.tabIndex = 0;
      card.setAttribute("role", "group");
      card.setAttribute("aria-roledescription", "sortable item");
      const grip = element("span", "⠿", "order-grip");
      grip.setAttribute("aria-hidden", "true");
      const moves = element("span", "", "order-moves");
      moves.append(
        moveButton("↑", "order-up", `Move ${entry.label} up`, () => moveTo(id, order.indexOf(id) - 1, "up")),
        moveButton("↓", "order-down", `Move ${entry.label} down`, () => moveTo(id, order.indexOf(id) + 1, "down")),
      );
      card.append(element("span", "", "rank"), grip, element("span", entry.label, "order-label"), moves);
      card.onkeydown = (e) => {
        if (e.target !== card) return;
        if (e.key === "Escape" && drag) {
          e.preventDefault();
          endDrag(false);
          return;
        }
        const pos = order.indexOf(id);
        const targets: Record<string, number> = { ArrowUp: pos - 1, ArrowDown: pos + 1, Home: 0, End: size - 1 };
        const to = targets[e.key];
        if (to === undefined) return;
        e.preventDefault();
        moveTo(id, to, "card");
      };
      li.append(card);
      return li;
    }

    function renderLocked() {
      rows.clear();
      list.replaceChildren();
      list.classList.remove("order-scrolls");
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
        entries.forEach((entry, i) => {
          const position = order.indexOf(i);
          const exact = position === i;
          const li = element("li", "", `answer${exact ? " exact" : ""}`);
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
      for (const id of order) rows.set(id, buildRow(id));
      list.replaceChildren(...order.map((id) => rows.get(id)!));
      syncRowChrome();
      syncScrollMode();
    }

    lock.onclick = () => {
      endDrag(true);
      locked = true;
      save();
      client.reportGuess(1);
      render();
    };
    render();
  }, { intro: options.intro });
}
