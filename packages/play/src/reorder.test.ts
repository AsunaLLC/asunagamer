import { describe, expect, it } from "vitest";
import { clampOffset, dropIndex, edgeScroll, keyTarget, moveIndex, type Slot, shiftOf } from "./reorder";

/** Rows of the given heights stacked with a 4px gap from y = 100. */
function stack(heights: number[], gap = 4): Slot[] {
  let top = 100;
  return heights.map((height) => {
    const slot = { top, height };
    top += height + gap;
    return slot;
  });
}

const middleOf = (slot: Slot) => slot.top + slot.height / 2;

describe("moveIndex", () => {
  it("moves an item down or up and leaves the input alone", () => {
    const items = ["a", "b", "c", "d"];
    expect(moveIndex(items, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveIndex(items, 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(items).toEqual(["a", "b", "c", "d"]);
  });

  it("clamps the target and ignores a missing source", () => {
    expect(moveIndex([1, 2, 3], 0, 9)).toEqual([2, 3, 1]);
    expect(moveIndex([1, 2, 3], 2, -4)).toEqual([3, 1, 2]);
    expect(moveIndex([1, 2, 3], 5, 0)).toEqual([1, 2, 3]);
  });
});

describe("dropIndex", () => {
  const slots = stack([50, 50, 50, 50, 50]);

  it("stays put until the dragged center crosses a neighbour's middle", () => {
    expect(dropIndex(slots, 2, middleOf(slots[2]!))).toBe(2);
    expect(dropIndex(slots, 2, middleOf(slots[3]!) - 1)).toBe(2);
    expect(dropIndex(slots, 2, middleOf(slots[3]!) + 1)).toBe(3);
    expect(dropIndex(slots, 2, middleOf(slots[1]!) + 1)).toBe(2);
    expect(dropIndex(slots, 2, middleOf(slots[1]!) - 1)).toBe(1);
  });

  it("passes several rows at once and reaches both ends", () => {
    expect(dropIndex(slots, 0, middleOf(slots[3]!) + 1)).toBe(3);
    expect(dropIndex(slots, 0, 10_000)).toBe(4);
    expect(dropIndex(slots, 4, -10_000)).toBe(0);
  });

  it("uses each row's own middle when heights differ", () => {
    const mixed = stack([40, 90, 40]);
    // Past the top of the tall row but not its middle: still in place.
    expect(dropIndex(mixed, 0, mixed[1]!.top + 30)).toBe(0);
    expect(dropIndex(mixed, 0, mixed[1]!.top + 50)).toBe(1);
  });
});

describe("shiftOf", () => {
  it("slides only the rows between the origin and the target", () => {
    // Dragging row 1 down to 3: rows 2 and 3 move up to make room.
    expect([0, 1, 2, 3, 4].map((i) => shiftOf(i, 1, 3, 54))).toEqual([0, 0, -54, -54, 0]);
    // Dragging row 3 up to 0: rows 0 to 2 move down.
    expect([0, 1, 2, 3, 4].map((i) => shiftOf(i, 3, 0, 54))).toEqual([54, 54, 54, 0, 0]);
    expect([0, 1, 2].map((i) => shiftOf(i, 1, 1, 54))).toEqual([0, 0, 0]);
  });
});

describe("clampOffset", () => {
  const slots = stack([50, 50, 50]);

  it("lets the dragged center reach the list's ends but no further", () => {
    expect(clampOffset(slots, 1, 20)).toBe(20);
    expect(clampOffset(slots, 1, -500)).toBe(slots[0]!.top - middleOf(slots[1]!));
    const max = slots[2]!.top + slots[2]!.height - middleOf(slots[1]!);
    expect(clampOffset(slots, 1, 500)).toBe(max);
    expect(dropIndex(slots, 1, middleOf(slots[1]!) + max)).toBe(2);
  });
});

describe("edgeScroll", () => {
  it("only scrolls inside the edge zones, faster closer to the edge", () => {
    expect(edgeScroll(250, 500, 56, 14)).toBe(0);
    expect(edgeScroll(57, 500, 56, 14)).toBe(0);
    expect(edgeScroll(40, 500, 56, 14)).toBeLessThan(0);
    expect(edgeScroll(0, 500, 56, 14)).toBe(-14);
    expect(edgeScroll(-30, 500, 56, 14)).toBe(-14);
    expect(edgeScroll(470, 500, 56, 14)).toBeGreaterThan(0);
    expect(edgeScroll(530, 500, 56, 14)).toBe(14);
    expect(edgeScroll(480, 500, 56, 14)).toBeGreaterThan(edgeScroll(460, 500, 56, 14));
  });

  it("shrinks the zone on short frames and ignores a missing frame", () => {
    expect(edgeScroll(30, 100, 56, 14)).toBe(0);
    expect(edgeScroll(10, 100, 56, 14)).toBeLessThan(0);
    expect(edgeScroll(10, 0, 56, 14)).toBe(0);
  });
});

describe("keyTarget", () => {
  it("moves one place with the arrows and to either end with Home and End", () => {
    expect(keyTarget("ArrowUp", 3, 6)).toBe(2);
    expect(keyTarget("ArrowDown", 3, 6)).toBe(4);
    expect(keyTarget("Home", 3, 6)).toBe(0);
    expect(keyTarget("End", 3, 6)).toBe(5);
  });
  it("reports moves past the ends unclamped, so callers can swallow the key without moving", () => {
    expect(keyTarget("ArrowUp", 0, 6)).toBe(-1);
    expect(keyTarget("ArrowDown", 5, 6)).toBe(6);
  });
  it("ignores other keys", () => {
    expect(keyTarget("Enter", 2, 6)).toBeNull();
    expect(keyTarget("a", 2, 6)).toBeNull();
  });
});
