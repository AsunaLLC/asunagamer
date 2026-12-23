import type { PuzzleStatus } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { dayAccess, premiumOnlyAccess, showsDay } from "./access";
import { type DevState, parseIsDev } from "./dev-status";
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

describe("the dev tier", () => {
  const devState = (dev: boolean): DevState => ({ status: "ready", dev });
  const checking: DevState = { status: "unknown" };
  const tier = (dev: DevState, enabled = true) => ({ devTier: { enabled, dev } });
  const subscriber: PremiumState = {
    status: "ready",
    value: { premium: true, source: "subscription", periodEnd: "2027-01-07T12:01:24Z" },
  };
  const tomorrow = { ...base, puzzleNumber: 10 };

  it("keeps days after today from free and Premium players, even ones they played", () => {
    const started = [slot("in-progress"), ...unplayed.slice(1)];
    expect(dayAccess({ ...tomorrow, ...tier(devState(false)) })).toBe("future");
    expect(dayAccess({ ...tomorrow, premium: subscriber, ...tier(devState(false)) })).toBe("future");
    expect(dayAccess({ ...tomorrow, premium: staff, progress: started, ...tier(devState(false)) })).toBe("future");
  });

  it("keeps them closed with Premium switched off, too", () => {
    expect(dayAccess({ ...tomorrow, enabled: false, ...tier(devState(false)) })).toBe("future");
  });

  it("opens them to a dev", () => {
    expect(dayAccess({ ...tomorrow, ...tier(devState(true)) })).toBe("open");
  });

  it("waits while the dev tier is being checked, never opening early", () => {
    expect(dayAccess({ ...tomorrow, premium: staff, ...tier(checking) })).toBe("checking");
  });

  it("leaves them open when the dev tier is switched off (guest-only builds)", () => {
    expect(dayAccess({ ...tomorrow, ...tier(devState(false), false) })).toBe("open");
    expect(dayAccess(tomorrow)).toBe("open");
  });

  it("never touches today", () => {
    expect(dayAccess({ ...base, puzzleNumber: 9, ...tier(devState(false)) })).toBe("open");
    expect(dayAccess({ ...base, puzzleNumber: 9, ...tier(checking) })).toBe("open");
  });

  it("opens past days to a dev; others keep Premium's rules", () => {
    expect(dayAccess({ ...base, ...tier(devState(true)) })).toBe("open");
    expect(dayAccess({ ...base, ...tier(devState(false)) })).toBe("premium");
    expect(dayAccess({ ...base, premium: subscriber, ...tier(devState(false)) })).toBe("open");
    expect(dayAccess({ ...base, premium: unknown, ...tier(checking) })).toBe("checking");
  });

  it("lists days after today in All days only for a confirmed dev", () => {
    const on = (dev: DevState) => ({ enabled: true, dev });
    expect(showsDay(8, 9, on(devState(false)))).toBe(true);
    expect(showsDay(9, 9, on(checking))).toBe(true);
    expect(showsDay(10, 9, on(devState(false)))).toBe(false);
    expect(showsDay(10, 9, on(checking))).toBe(false);
    expect(showsDay(10, 9, on(devState(true)))).toBe(true);
    expect(showsDay(10, 9, { enabled: false, dev: devState(false) })).toBe(true);
  });

  it.each([true, false, null, undefined, "true", 1, {}, [true], { dev: true }])(
    "reads only a literal true from is_dev() as a dev: %j",
    (value) => {
      expect(parseIsDev(value)).toBe(value === true);
    },
  );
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
