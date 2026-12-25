import { MemoryStore, PROGRESS_RESET_AT } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { PROGRESS_RESET_KEY, resetPreLaunchProgress } from "./storage";

describe("the pre-launch progress reset", () => {
  const progress = ["dg:v3:results", "dg:v3:state:time-warp", "dg:v2:results", "dg:v2:state:3", "dg:v2:game:3", "dg:spin:v1:counts", "dg:v2:playtest"];
  const kept = ["dg:v2:profile", "dg:v2:units", "dg:sound", "dg:account:nudge-snoozed-until", "sb-x-auth-token"];

  it("clears results, boards, spins and playtest answers once, and keeps the profile and settings", () => {
    const store = new MemoryStore();
    for (const key of [...progress, ...kept]) store.setItem(key, "x");
    resetPreLaunchProgress(store);
    for (const key of progress) expect(store.getItem(key), key).toBeNull();
    for (const key of kept) expect(store.getItem(key), key).toBe("x");
    expect(store.getItem(PROGRESS_RESET_KEY)).toBe(PROGRESS_RESET_AT);

    // New progress after the reset stays.
    store.setItem("dg:v3:results", "new");
    resetPreLaunchProgress(store);
    expect(store.getItem("dg:v3:results")).toBe("new");
  });

  it("runs again for a new reset", () => {
    const store = new MemoryStore();
    store.setItem(PROGRESS_RESET_KEY, "2026-01-01T00:00:00Z");
    store.setItem("dg:v3:results", "old");
    resetPreLaunchProgress(store);
    expect(store.getItem("dg:v3:results")).toBeNull();
  });
});
