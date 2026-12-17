/** DOM-free math behind orderGame's drag-to-reorder. */

/** A row's resting position, in document pixels. */
export interface Slot {
  top: number;
  height: number;
}

/** Returns a copy of `items` with the item at `from` moved to `to` (clamped into range). */
export function moveIndex<T>(items: readonly T[], from: number, to: number): T[] {
  const copy = [...items];
  if (!Number.isInteger(from) || from < 0 || from >= copy.length) return copy;
  const target = Math.max(0, Math.min(copy.length - 1, Math.trunc(to)));
  const [item] = copy.splice(from, 1);
  copy.splice(target, 0, item as T);
  return copy;
}

function middle(slot: Slot): number {
  return slot.top + slot.height / 2;
}

/**
 * Where the row dragged out of `from` would land when its center sits at
 * `center`: it passes a neighbour once it crosses that neighbour's resting
 * middle. Thresholds come from resting slots, so rows sliding out of the way
 * never move them and the drop index cannot flicker.
 */
export function dropIndex(slots: readonly Slot[], from: number, center: number): number {
  let to = from;
  for (let i = from + 1; i < slots.length && center > middle(slots[i]!); i++) to = i;
  if (to !== from) return to;
  for (let i = from - 1; i >= 0 && center < middle(slots[i]!); i--) to = i;
  return to;
}

/**
 * How far the resting row at `index` slides while the dragged row hovers over
 * `to`: rows it passed make room by the dragged row's height plus the gap
 * (`span`), up when dragging down and down when dragging up.
 */
export function shiftOf(index: number, from: number, to: number, span: number): number {
  if (index === from) return 0;
  if (from < to && index > from && index <= to) return -span;
  if (to < from && index >= to && index < from) return span;
  return 0;
}

/**
 * Keeps the dragged row's center between the top of the first slot and the
 * bottom of the last, so it can reach either end but not wander off the list.
 */
export function clampOffset(slots: readonly Slot[], from: number, offset: number): number {
  const self = slots[from];
  const first = slots[0];
  const last = slots[slots.length - 1];
  if (!self || !first || !last) return 0;
  const min = first.top - middle(self);
  const max = last.top + last.height - middle(self);
  return Math.max(min, Math.min(max, offset));
}

/**
 * Pixels to scroll this frame while a drag holds the pointer near the top or
 * bottom of a `viewport`-tall frame: zero outside the edge zone, easing up to
 * `maxStep` at (or beyond) the edge.
 */
export function edgeScroll(pointerY: number, viewport: number, edge: number, maxStep: number): number {
  if (viewport <= 0 || edge <= 0) return 0;
  const zone = Math.min(edge, viewport / 4);
  const toTop = pointerY;
  const toBottom = viewport - pointerY;
  const depth = toTop < zone ? (zone - toTop) / zone : toBottom < zone ? -(zone - toBottom) / zone : 0;
  if (depth === 0) return 0;
  const strength = Math.min(1, Math.abs(depth)) ** 2;
  const step = Math.max(1, Math.round(maxStep * strength));
  return depth > 0 ? -step : step;
}

/**
 * Where a key moves the row at `pos` in a list of `size`: ArrowUp/ArrowDown one
 * place, Home/End to either end. Null for other keys. The result can fall
 * outside the list (ArrowUp on the top row); callers ignore that move but still
 * swallow the key so the frame doesn't scroll.
 */
export function keyTarget(key: string, pos: number, size: number): number | null {
  switch (key) {
    case "ArrowUp":
      return pos - 1;
    case "ArrowDown":
      return pos + 1;
    case "Home":
      return 0;
    case "End":
      return size - 1;
    default:
      return null;
  }
}
