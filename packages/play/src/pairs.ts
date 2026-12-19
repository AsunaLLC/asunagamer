export interface Entry { label: string; value: string }

// Entries are authored in answer order. The submitted indices are a permutation.
export function pairs(order: number[]) {
  return order.reduce((total, id, i) => total + order.slice(i + 1).filter((other) => other > id).length, 0);
}

export function permutation(value: unknown, size: number): value is number[] {
  return Array.isArray(value) && value.length === size && new Set(value).size === size
    && value.every((id) => Number.isInteger(id) && id >= 0 && id < size);
}

/**
 * The fewest items to move to put `order` right: its length minus its longest
 * increasing run (not necessarily contiguous). One item in the wrong spot counts
 * as one, even though it pushes the others along.
 */
export function outOfPlace(order: readonly number[]): number {
  const tails: number[] = [];
  for (const id of order) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid]! < id) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = id;
  }
  return order.length - tails.length;
}

/**
 * Ordering games clear with this many items or fewer out of place: the chance line. A random order of
 * eight lands 2 or fewer out of place 2% of the time (3 or fewer: 17%).
 */
export const OUT_OF_PLACE_PASS = 2;
const OUT_OF_PLACE_SCORES = [100, 80, 40];

/** Score for an order `misplaced` items from right: Purrfect, Great, Cleared, then 0 (Knocked off). */
export function outOfPlaceScore(misplaced: number): number {
  return OUT_OF_PLACE_SCORES[misplaced] ?? 0;
}
