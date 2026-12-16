/**
 * Drag to reorder a fixed column of slots, with the other slots sliding out
 * of the way while you drag. The slots never move in the DOM; the game
 * redraws their contents after a drop and `flip` animates the change.
 */
import { dragCentre, dropSlot } from "./logic";

/** Movement before a press becomes a drag, so a tap never reorders. */
const START_PX = 6;
/** How close to the top or bottom of the frame a drag starts scrolling it. */
const EDGE_PX = 40;

export interface SortableOptions {
  canDrag(): boolean;
  /** A drag ended in a different slot. */
  onDrop(from: number, to: number): void;
  /** A press that never became a drag. */
  onTap?(pos: number): void;
}

interface Drag {
  pointerId: number;
  from: number;
  to: number;
  startY: number;
  startScroll: number;
  /** Resting layout, measured when the press began. */
  tops: number[];
  heights: number[];
  active: boolean;
}

export function sortable(slots: HTMLElement[], o: SortableOptions): void {
  let drag: Drag | null = null;
  const n = slots.length;

  function press(e: PointerEvent, pos: number) {
    if (drag || !o.canDrag() || !e.isPrimary || e.button !== 0) return;
    if ((e.target as Element).closest("button")) return;
    // offsetTop ignores transforms, so this is the resting layout even mid-animation.
    drag = {
      pointerId: e.pointerId,
      from: pos,
      to: pos,
      startY: e.clientY,
      startScroll: window.scrollY,
      tops: slots.map((s) => s.offsetTop),
      heights: slots.map((s) => s.offsetHeight),
      active: false,
    };
    slots[pos]!.setPointerCapture(e.pointerId);
  }

  function track(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    pointerY = e.clientY;
    layout();
    if (drag.active && !scrolling) scrolling = requestAnimationFrame(autoScroll);
  }

  // A long list may not fit the frame, and touches on cards can't scroll it: scroll near the edges instead.
  let pointerY = 0;
  let scrolling = 0;
  function autoScroll() {
    scrolling = 0;
    if (!drag?.active) return;
    const speed = pointerY < EDGE_PX ? pointerY - EDGE_PX : pointerY > innerHeight - EDGE_PX ? pointerY - innerHeight + EDGE_PX : 0;
    if (!speed) return;
    const before = window.scrollY;
    window.scrollBy(0, speed / 3);
    if (window.scrollY !== before) layout();
    scrolling = requestAnimationFrame(autoScroll);
  }

  function layout() {
    if (!drag) return;
    const { from, tops, heights } = drag;
    const raw = pointerY - drag.startY + (window.scrollY - drag.startScroll);
    if (!drag.active) {
      if (Math.abs(raw) < START_PX) return;
      drag.active = true;
      slots[from]!.classList.add("dragging");
      slots[from]!.parentElement?.classList.add("sorting");
      window.addEventListener("keydown", escape);
    }
    const h = heights[from]!;
    const centre = dragCentre(tops, heights, from, raw);
    const dy = centre - tops[from]! - h / 2;
    const to = dropSlot(
      tops.map((t, i) => t + heights[i]! / 2),
      from,
      centre,
    );
    drag.to = to;
    // Neighbours slide by the dragged slot's height plus the gap below it.
    const gap = n > 1 ? tops[1]! - tops[0]! - heights[0]! : 0;
    slots.forEach((slot, i) => {
      const y = i === from ? dy : from < i && i <= to ? -(h + gap) : to <= i && i < from ? h + gap : 0;
      slot.style.transform = y ? `translateY(${y}px)` : "";
    });
  }

  function finish(cancelled: boolean) {
    if (!drag) return;
    const { from, to, active } = drag;
    drag = null;
    cancelAnimationFrame(scrolling);
    scrolling = 0;
    window.removeEventListener("keydown", escape);
    slots[from]!.classList.remove("dragging");
    slots[from]!.parentElement?.classList.remove("sorting");
    if (!active) {
      if (!cancelled) o.onTap?.(from);
      return;
    }
    if (cancelled || to === from) {
      // Everything glides back to rest.
      for (const slot of slots) slot.style.transform = "";
      return;
    }
    o.onDrop(from, to);
  }

  function escape(e: KeyboardEvent) {
    if (e.key === "Escape") finish(true);
  }

  slots.forEach((slot, pos) => {
    slot.addEventListener("pointerdown", (e) => press(e, pos));
    slot.addEventListener("pointermove", track);
    slot.addEventListener("pointerup", (e) => e.pointerId === drag?.pointerId && finish(false));
    slot.addEventListener("pointercancel", (e) => e.pointerId === drag?.pointerId && finish(true));
    slot.addEventListener("lostpointercapture", (e) => e.pointerId === drag?.pointerId && finish(true));
  });
}

/** Where each item is on screen right now, by item. */
export function positions(slots: HTMLElement[], order: number[]): Map<number, number> {
  return new Map(order.map((item, pos) => [item, slots[pos]!.getBoundingClientRect().top]));
}

/** After a redraw, slide each item from where it was (`before`) into its new slot. */
export function flip(slots: HTMLElement[], order: number[], before: Map<number, number>): void {
  for (const slot of slots) {
    slot.style.transition = "none";
    slot.style.transform = "";
  }
  slots.forEach((slot, pos) => {
    const was = before.get(order[pos]!);
    const dy = was === undefined ? 0 : was - slot.getBoundingClientRect().top;
    if (Math.abs(dy) > 0.5) slot.style.transform = `translateY(${dy}px)`;
  });
  void slots[0]?.offsetHeight;
  for (const slot of slots) {
    slot.style.transition = "";
    slot.style.transform = "";
  }
}
