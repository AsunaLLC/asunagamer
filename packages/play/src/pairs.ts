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

/** Ordering games pass with this many items or fewer out of place. */
export const OUT_OF_PLACE_PASS = 3;
const OUT_OF_PLACE_SCORES = [100, 90, 80, 60, 30, 20];

/** Score for an order `misplaced` items from right: Purrfect, Great, Great, Good, then Knocked off. */
export function outOfPlaceScore(misplaced: number): number {
  return OUT_OF_PLACE_SCORES[misplaced] ?? 10;
}
