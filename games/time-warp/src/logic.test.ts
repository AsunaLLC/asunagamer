import { describe, expect, it } from "vitest";
import { pairs, permutation } from "@purrhaps/play/pairs";
import { marks, orderResult, PASS_PAIRS, scoreOrder, shareBody, timeline, trueOrder, yourOrder } from "./logic";

const identity = [0, 1, 2, 3, 4, 5, 6, 7];

it("draws eight distinct chronological milestones with a close call", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const dates = timeline(seed).entries.map((e) => Date.parse(`${e.date}T00:00:00Z`));
    expect(new Set(dates).size).toBe(8);
    expect(dates).toEqual([...dates].sort((a, b) => a - b));
    expect(dates[5]! - dates[4]!).toBeLessThan(240 * 86400000);
  }
});

it("keeps the scheduled timeline stable and shows full dates", () => {
  const { entries } = timeline(3);
  expect(entries.map((e) => e.label)).toEqual([
    "Toy Story opens in the US", "Titanic opens in the US", "First YouTube video uploaded",
    "First iPhone goes on sale in the US", "Minecraft 1.0 releases", "The Avengers opens in the US",
    "Frozen opens in the US", "Black Panther opens in the US",
  ]);
  expect(entries[0]!.value).toBe("Nov 22, 1995");
  expect(entries[7]!.value).toBe("Feb 16, 2018");
});

it("preserves partial credit and rejects duplicate saved picks", () => {
  expect(pairs([0, 1, 2, 3, 4, 5, 7, 6])).toBe(27);
  expect(pairs([2, 1, 0])).toBe(0);
  expect(permutation([0, 1, 1], 3)).toBe(false);
});

describe("scoreOrder", () => {
  it("scores pairs out of 28 on a 0..100 scale", () => {
    expect(scoreOrder(identity)).toEqual({
      pairs: 28, score: 100, perfect: true, outcome: "won", scoreLabel: "28/28 pairs in purrfect order",
    });
    expect(scoreOrder([...identity].reverse())).toMatchObject({ pairs: 0, score: 0, perfect: false, outcome: "lost" });
    expect(scoreOrder([0, 1, 2, 3, 4, 5, 7, 6])).toMatchObject({ score: 96, perfect: false, outcome: "won" });
  });

  it("beats Mewtex from 20 pairs", () => {
    const at = (n: number) => {
      const order = [...identity];
      // Each adjacent swap of an in-order pair costs exactly one pair.
      for (let k = 0; k < 28 - n; k++) {
        const i = order.findIndex((id, j) => j < 7 && id < order[j + 1]!);
        [order[i], order[i + 1]] = [order[i + 1]!, order[i]!];
      }
      return scoreOrder(order);
    };
    expect(at(PASS_PAIRS)).toMatchObject({ pairs: 20, score: 71, outcome: "won" });
    expect(at(PASS_PAIRS - 1)).toMatchObject({ pairs: 19, score: 68, outcome: "lost" });
  });
});

describe("review", () => {
  const { entries } = timeline(3);
  const order = [1, 0, 2, 3, 7, 4, 5, 6];

  it("marks each slot by how far it is from home", () => {
    expect(marks(order)).toEqual(["near", "near", "hit", "hit", "miss", "near", "near", "near"]);
  });

  it("pairs the player's order with the real timeline", () => {
    expect(yourOrder(order, entries)[4]).toEqual({
      slot: 5, label: "Black Panther opens in the US", value: "Feb 16, 2018", mark: "miss", other: 8,
    });
    expect(trueOrder(order, entries)[7]).toEqual({
      slot: 8, label: "Black Panther opens in the US", value: "Feb 16, 2018", mark: "miss", other: 5,
    });
    expect(trueOrder(order, entries).map((r) => r.mark)).toEqual(
      ["near", "near", "hit", "hit", "near", "near", "near", "miss"],
    );
  });

  it("reports the full result payload", () => {
    expect(orderResult(order)).toEqual({
      outcome: "won", scoreLabel: "24/28 pairs in purrfect order", score: 86, perfect: false,
      shareBody: "🕰️ 🟧🟧🟪🟪⬛🟧🟧🟧 🐾",
    });
  });

  it("shares a spoiler-free row of squares", () => {
    const body = shareBody(order);
    expect(body).toBe("🕰️ 🟧🟧🟪🟪⬛🟧🟧🟧 🐾");
    for (const e of entries) expect(body).not.toContain(e.label.split(" ")[0]);
  });
});
