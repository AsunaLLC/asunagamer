import { describe, expect, it } from "vitest";
import { DRAG_THRESHOLD, edgeScroll, isDrag, tapItem, tapTarget } from "./place";

const always = () => true;
const onlyCards = (_item: string, target: string) => target.startsWith("card");

describe("tap to pick, tap to place", () => {
  it("picks up an item, and puts it down when tapped again", () => {
    expect(tapItem(null, "a", null, always)).toEqual({ kind: "hold", item: "a" });
    expect(tapItem("a", "a", "card-1", always)).toEqual({ kind: "release", item: "a" });
  });

  it("places the held item on a tapped target, if allowed", () => {
    expect(tapTarget("a", "card-1", onlyCards)).toEqual({ kind: "place", item: "a", target: "card-1" });
    expect(tapTarget("a", "tray", onlyCards)).toEqual({ kind: "none" });
    expect(tapTarget(null, "card-1", always)).toEqual({ kind: "none" });
  });

  it("treats tapping an item inside a target as tapping that target while holding another", () => {
    expect(tapItem("a", "b", "card-2", always)).toEqual({ kind: "place", item: "a", target: "card-2" });
    // Outside any target, or where the held item can't go, the tapped item is picked up instead.
    expect(tapItem("a", "b", null, always)).toEqual({ kind: "hold", item: "b" });
    expect(tapItem("a", "b", "tray", onlyCards)).toEqual({ kind: "hold", item: "b" });
  });
});

describe("dragging", () => {
  it("needs a few pixels of travel to count as a drag", () => {
    expect(isDrag(DRAG_THRESHOLD - 1, 0)).toBe(false);
    expect(isDrag(4, 5)).toBe(true);
  });

  it("scrolls near the edges, faster closer in, but not over sticky bars", () => {
    const edges = { top: 60, bottom: 120 };
    expect(edgeScroll(300, 600, edges)).toBe(0);
    expect(edgeScroll(100, 600, edges)).toBeLessThan(0);
    expect(edgeScroll(62, 600, edges)).toBeLessThan(edgeScroll(100, 600, edges));
    expect(edgeScroll(470, 600, edges)).toBeGreaterThan(0);
    expect(edgeScroll(30, 600, edges)).toBe(0); // over the top bar
    expect(edgeScroll(550, 600, edges)).toBe(0); // over the bottom dock
    expect(edgeScroll(0, 600)).toBe(-16);
  });
});
