import { describe, expect, it } from "vitest";
import { celebrationFor, celebrationLine, isRarePurrfect, RARE_PURRFECT_ONE_IN } from "./celebration";

const at = (puzzleNumber: number, slot: number, dayTiers: ("purrfect" | "great" | "missed")[] = ["purrfect"]) => ({
  puzzleNumber,
  slot,
  dayTiers,
  puzzlesPerDay: 3,
});

describe("celebrationFor", () => {
  it("passes ordinary tiers through", () => {
    expect(celebrationFor("great", at(1, 1))).toBe("great");
    expect(celebrationFor("missed", at(1, 1))).toBe("missed");
  });

  it("gives a clean sweep only when every puzzle of the day is Purrfect", () => {
    expect(celebrationFor("purrfect", at(5, 3, ["purrfect", "purrfect", "purrfect"]))).toBe("sweep");
    expect(celebrationFor("purrfect", at(5, 3, ["purrfect", "great", "purrfect"]))).not.toBe("sweep");
    expect(celebrationFor("purrfect", at(5, 2, ["purrfect", "purrfect"]))).not.toBe("sweep");
  });

  it("makes the rare Purrfect rare, deterministic and not periodic", () => {
    const rare: number[] = [];
    for (let n = 1; n <= 3000; n++) for (let s = 1; s <= 3; s++) if (isRarePurrfect(n, s)) rare.push(n * 4 + s);
    const share = rare.length / 9000;
    expect(share).toBeGreaterThan(0.7 / RARE_PURRFECT_ONE_IN);
    expect(share).toBeLessThan(1.3 / RARE_PURRFECT_ONE_IN);
    const gaps = new Set(rare.slice(1).map((v, i) => v - rare[i]!));
    expect(gaps.size).toBeGreaterThan(5);
    expect(isRarePurrfect(42, 2)).toBe(isRarePurrfect(42, 2));
    const day = rare[0]!;
    expect(celebrationFor("purrfect", at(Math.floor(day / 4), day % 4))).toBe("rare");
  });

  it("picks lines without emoji", () => {
    for (const kind of ["purrfect", "rare", "sweep"] as const) {
      for (let i = 0; i < 5; i++) expect(celebrationLine(kind, i)).toMatch(/^[\x20-\x7e]+$/);
    }
  });
});
