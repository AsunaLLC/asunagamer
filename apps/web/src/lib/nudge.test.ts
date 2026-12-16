import { MemoryStore } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { NUDGE_SNOOZE_MS, nudgeSnoozed, snoozeNudge } from "./nudge";

describe("streak nudge snooze", () => {
  it("is not snoozed until the player says not now", () => {
    expect(nudgeSnoozed(new MemoryStore(), 1_000)).toBe(false);
  });

  it("stays away for a week, then comes back", () => {
    const store = new MemoryStore();
    snoozeNudge(store, 1_000);
    expect(nudgeSnoozed(store, 1_000 + NUDGE_SNOOZE_MS - 1)).toBe(true);
    expect(nudgeSnoozed(store, 1_000 + NUDGE_SNOOZE_MS)).toBe(false);
  });

  it("ignores a garbled value", () => {
    const store = new MemoryStore();
    store.setItem("dg:account:nudge-snoozed-until", "soon");
    expect(nudgeSnoozed(store, 1_000)).toBe(false);
  });
});
