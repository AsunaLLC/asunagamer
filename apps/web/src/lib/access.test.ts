import type { PuzzleStatus } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { dayAccess, premiumOnlyAccess } from "./access";
import type { PremiumState } from "./premium";

const slot = (status: PuzzleStatus, result: unknown = null) => ({ status, result });
const unplayed = [slot("unplayed"), slot("unplayed"), slot("unplayed")];
const none: PremiumState = { status: "ready", value: { premium: false } };
const staff: PremiumState = { status: "ready", value: { premium: true, source: "staff" } };
const unknown: PremiumState = { status: "unknown" };
const base = { enabled: true, puzzleNumber: 5, today: 9, progress: unplayed, premium: none };

describe("dayAccess", () => {
  it("locks an unplayed past day without Premium", () => {
    expect(dayAccess(base)).toBe("premium");
  });

  it("opens it with Premium", () => {
    expect(dayAccess({ ...base, premium: staff })).toBe("open");
  });

  it("waits while Premium is being checked", () => {
    expect(dayAccess({ ...base, premium: unknown })).toBe("checking");
  });

  it("always opens today", () => {
    expect(dayAccess({ ...base, puzzleNumber: 9 })).toBe("open");
  });

  it("keeps days the player already started or finished", () => {
    const started = [slot("in-progress"), ...unplayed.slice(1)];
    const finished = [slot("won", { outcome: "won" }), ...unplayed.slice(1)];
    expect(dayAccess({ ...base, progress: started })).toBe("open");
    expect(dayAccess({ ...base, progress: finished })).toBe("open");
  });

  it("opens everything when Premium is switched off", () => {
    expect(dayAccess({ ...base, enabled: false })).toBe("open");
  });
});

describe("premiumOnlyAccess (random game, All days)", () => {
  it("locks the spin for players without Premium, guests included", () => {
    expect(premiumOnlyAccess({ enabled: true, premium: none })).toBe("premium");
  });

  it("opens the spin with Premium", () => {
    expect(premiumOnlyAccess({ enabled: true, premium: staff })).toBe("open");
  });

  it("waits while Premium is being checked, never opening early", () => {
    expect(premiumOnlyAccess({ enabled: true, premium: unknown })).toBe("checking");
  });

  it("opens the spin when Premium is switched off", () => {
    expect(premiumOnlyAccess({ enabled: false, premium: none })).toBe("open");
    expect(premiumOnlyAccess({ enabled: false, premium: unknown })).toBe("open");
  });
});
