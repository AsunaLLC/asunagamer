/**
 * The shared drag-to-reorder list: drag a row and the rows it passes slide out
 * of its way, or move it with its arrow buttons or the keyboard. `orderGame`
 * uses it, and games with their own rules (several submissions, marks on the
 * rows) can use it directly so every ordering game looks and feels the same.
 */
import { onPageChange, pageView, playSound, revealInPage, scrollPage } from "@purrhaps/sdk/game";
import { element } from "./game";
import { clampOffset, dropIndex, edgeScroll, keyTarget, moveIndex, type Slot, shiftOf } from "./reorder";
import { whenShortScreen } from "./screen";
import "./order.css";

// order.css tightens the list on short screens.
whenShortScreen("order-short-screen", 580);

/** Pointer travel under this many pixels is a tap, not a drag. */
const TAP_SLOP = 6;
/** When the frame scrolls, a touch on a row (not its handle) lifts it after this long a press. */
const HOLD_MS = 200;
/** Moving further than this before the hold completes is a scroll, so the drag is dropped. */
const HOLD_SLOP = 8;
/** Holding a row this close to the top or bottom of the screen scrolls the page, up to EDGE_STEP px a frame. */
const EDGE_ZONE = 56;
const EDGE_STEP = 14;

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export interface SortableOptions {
  /** Row labels, by id. Ids are indexes into this list. */
  labels: readonly string[];
  /** Starting order: ids, top to bottom. */
  order: readonly number[];
  /** Start locked (no dragging or moving, no rows drawn). */
  locked?: boolean;
  /** A drag, arrow button or key moved `id` to position `to`; `order` is the new order. */
  onMove?(order: readonly number[], id: number, to: number): void;
  /**
   * Called for each row whenever its position chrome updates, including mid-drag
   * with tentative positions. Use it to colour rows or extend their aria-label.
   */
  decorate?(card: HTMLElement, id: number, pos: number): void;
  /** Size changes here decide whether the frame scrolls. Defaults to the list's `<main>`. */
  observe?: Element;
}

export interface SortableList {
  /** The current order: ids, top to bottom. */
  readonly order: readonly number[];
  /** Replace the order and redraw the rows. */
  setOrder(order: readonly number[]): void;
  /** Locking ends any drag (keeping its move) and clears the rows; unlocking draws them again. */
  setLocked(locked: boolean): void;
  /** Re-run the position chrome and `decorate` on every row, e.g. after new marks. */
  refresh(): void;
  /** End a drag in progress: keep its move (`true`) or put the row back. */
  endDrag(commit: boolean): void;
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
  /** The pointer's client y at its last event, and the host page's `shift` then. */
  y: number;
  shift: number;
  /** Scroll positions (this document's, the host's `shift`) the last layout pass used. */
  scroll: number;
  lastShift: number;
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

/** Turn `list` (an empty `<ol>`) into a sortable list of `options.labels`. */
export function sortableList(list: HTMLElement, options: SortableOptions): SortableList {
  const { labels, onMove, decorate } = options;
  const size = labels.length;
  let order = [...options.order];
  let locked = options.locked ?? false;
  const rows = new Map<number, HTMLElement>();
  let drag: Drag | null = null;
  list.classList.add("order-list");

  const labelOf = (id: number) => labels[id] ?? "";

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
      const card = row.querySelector<HTMLElement>(".order-card");
      card?.setAttribute("aria-label", `${pos + 1} of ${size}: ${labelOf(id)}. Drag, or press the arrow keys, Home or End to reorder.`);
      if (card && decorate) decorate(card, id, pos);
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
    onMove?.(order, id, to);
    playSound("nudge");
    const row = rows.get(id)!;
    placeRows(before, () => {
      focusAfterMove(row, focus);
      const box = row.getBoundingClientRect();
      revealInPage(box.top, box.bottom);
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
    playSound("grab");
    list.classList.add("order-dragging");
    document.documentElement.classList.add("order-drag-active");
    follow(d);
    d.frame = requestAnimationFrame(() => edgeTick(d));
  }

  /** Where the pointer is now, in client px: the host page may have scrolled since its last event. */
  function pointerY(d: Drag) {
    return d.y + pageView().shift - d.shift;
  }

  /** Puts the dragged row under the pointer and slides the rows it has passed out of its way. */
  function follow(d: Drag) {
    d.scroll = window.scrollY;
    d.lastShift = pageView().shift;
    const self = d.slots[d.from]!;
    const offset = clampOffset(d.slots, d.from, pointerY(d) - d.startY + d.scroll - d.startScroll);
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

  /** Scrolls while the row is held near an edge of the screen, and keeps it under the pointer as the page scrolls. */
  function edgeTick(d: Drag) {
    if (drag !== d) return;
    const view = pageView();
    const step = edgeScroll(pointerY(d) - view.top, view.height, EDGE_ZONE, EDGE_STEP);
    if (step !== 0) scrollPage(step);
    if (window.scrollY !== d.scroll || pageView().shift !== d.lastShift) follow(d);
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
    playSound("drop");
    if (to !== d.from) {
      order = moveIndex(order, d.from, to);
      onMove?.(order, d.id, to);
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
    const shift = pageView().shift;
    const d: Drag = {
      id, li, card, pointerId: e.pointerId, from, to: from,
      startX: e.clientX, startY: e.clientY, startScroll: window.scrollY,
      x: e.clientX, y: e.clientY, shift, scroll: window.scrollY, lastShift: shift,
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
    d.shift = pageView().shift;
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

  /** Rows taller than the screen scroll the page, which changes how touches on a row start a drag. */
  function syncScrollMode() {
    if (drag || locked) return;
    const scroller = document.scrollingElement ?? document.documentElement;
    list.classList.toggle("order-scrolls", scroller.scrollHeight > pageView().screen + 1);
  }
  const observed = options.observe ?? list.closest("main") ?? list;
  if (typeof ResizeObserver === "function") new ResizeObserver(syncScrollMode).observe(observed);
  window.addEventListener("resize", syncScrollMode);
  onPageChange(syncScrollMode);

  function moveButton(text: string, className: string, label: string, onClick: () => void) {
    const button = element("button", text, `order-move ${className}`);
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.onclick = onClick;
    return button;
  }

  function buildRow(id: number) {
    const label = labelOf(id);
    const li = element("li", "");
    li.dataset.id = String(id);
    li.dataset.label = label;
    const card = element("div", "", "order-card");
    card.tabIndex = 0;
    card.setAttribute("role", "group");
    card.setAttribute("aria-roledescription", "sortable item");
    const grip = element("span", "⠿", "order-grip");
    grip.setAttribute("aria-hidden", "true");
    const moves = element("span", "", "order-moves");
    moves.append(
      moveButton("↑", "order-up", `Move ${label} up`, () => moveTo(id, order.indexOf(id) - 1, "up")),
      moveButton("↓", "order-down", `Move ${label} down`, () => moveTo(id, order.indexOf(id) + 1, "down")),
    );
    card.append(element("span", "", "rank"), grip, element("span", label, "order-label"), moves);
    card.onkeydown = (e) => {
      if (e.target !== card) return;
      if (e.key === "Escape" && drag) {
        e.preventDefault();
        endDrag(false);
        return;
      }
      const to = keyTarget(e.key, order.indexOf(id), size);
      if (to === null) return;
      e.preventDefault();
      moveTo(id, to, "card");
    };
    li.append(card);
    return li;
  }

  function draw() {
    rows.clear();
    if (locked) {
      list.replaceChildren();
      list.classList.remove("order-scrolls");
      return;
    }
    for (const id of order) rows.set(id, buildRow(id));
    list.replaceChildren(...order.map((id) => rows.get(id)!));
    syncRowChrome();
    syncScrollMode();
  }

  draw();

  return {
    get order() {
      return order;
    },
    setOrder(next) {
      endDrag(false);
      order = [...next];
      draw();
    },
    setLocked(next) {
      if (next === locked) return;
      if (next) endDrag(true);
      locked = next;
      draw();
    },
    refresh() {
      syncRowChrome(drag?.active ? moveIndex(order, drag.from, drag.to) : order);
    },
    endDrag,
  };
}
