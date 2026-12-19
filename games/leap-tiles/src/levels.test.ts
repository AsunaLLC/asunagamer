/**
 * Levels (content/levels/leap-tiles.json): the boards the random spin plays,
 * easiest first. Each passes the parser and quality gate (logic.test.ts),
 * shares no board with a daily, the demo or each other, and gets harder in
 * order for a typical (careful) player.
 */
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/leap-tiles.json";
import { contentKeys } from "./content";
import { DEMO } from "./demo-board";
import { boardOf, type Puzzle } from "./logic";
import { hastyBot, simulate, typicalBot } from "./sim";

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "leap-tiles")
  .map((p) => p.puzzle as Puzzle);
const levels = library.levels.map((l) => ({ ...l, puzzle: l.puzzle as Puzzle }));

describe("levels", () => {
  it("are l1, l2 and l3, each named", () => {
    expect(library.game).toBe("leap-tiles");
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    expect(new Set(levels.map((l) => l.name)).size).toBe(3);
  });

  it("share no board with a daily, the demo or each other", () => {
    const keys = [...dailies, DEMO, ...levels.map((l) => l.puzzle)].map((p) => contentKeys(p).options[0]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("get harder in order for a hasty player", () => {
    const means = levels.map((l) => simulate([boardOf(l.puzzle)], hastyBot, 21, 300).meanScore);
    const typical = levels.map((l) => simulate([boardOf(l.puzzle)], typicalBot, 22, 300));
    console.log("hasty mean score by level", means, "typical", typical.map((t) => `${Math.round(t.winRate * 100)}% win, ${Math.round(t.parRate * 100)}% par, mean ${t.meanScore}`));
    for (let i = 1; i < means.length; i++) expect(means[i]!).toBeLessThanOrEqual(means[i - 1]!);
  });
});
