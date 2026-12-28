import { describe, expect, it } from "vitest";
import type { LevelCatalog, LevelGame } from "./levels";
import { MemoryStore } from "./results";
import { pickSpin, type SpinResult, SpinStore } from "./spin";

const game = (id: string, levels = ["l1", "l2", "l3"]): LevelGame => ({
  game: { id, version: "1.0.0" },
  title: id,
  maxTries: 3,
  levels: levels.map((l) => ({ id: l, name: `Level ${l}` })),
});
const catalog: LevelCatalog = { schemaVersion: 1, games: [game("catwalk"), game("fat-cat"), game("ranked")] };

/** A deterministic RNG cycling through `values`. */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};

describe("pickSpin", () => {
  it("is deterministic with an injected RNG: a game first, then one of its levels", () => {
    expect(pickSpin(catalog, { rng: seq(0, 0) })).toMatchObject({ game: { game: { id: "catwalk" } }, level: "l1", levelNumber: 1 });
    expect(pickSpin(catalog, { rng: seq(0.99, 0.5) })).toMatchObject({ game: { game: { id: "ranked" } }, level: "l2", levelNumber: 2 });
  });

  it("never lands on one of today's daily games while another game has levels", () => {
    for (const r of [0, 0.3, 0.6, 0.99]) {
      expect(pickSpin(catalog, { todayGames: ["catwalk", "ranked"], rng: seq(r, r) })!.game.game.id).toBe("fat-cat");
    }
    // Only today's games have levels: spin anyway rather than never.
    expect(pickSpin({ ...catalog, games: [game("catwalk")] }, { todayGames: ["catwalk"], rng: seq(0) })!.game.game.id).toBe("catwalk");
  });

  it("prefers levels the player hasn't finished, and repeats once all are played", () => {
    const played = ["catwalk/l1", "catwalk/l2", "catwalk/l3", "fat-cat/l1", "fat-cat/l3", "ranked/l1", "ranked/l2", "ranked/l3"];
    for (const r of [0, 0.5, 0.99]) expect(pickSpin(catalog, { played, rng: seq(r, r) })).toMatchObject({ game: { game: { id: "fat-cat" } }, level: "l2" });
    const all = [...played, "fat-cat/l2"];
    expect(pickSpin(catalog, { played: all, rng: seq(0, 0) })).toMatchObject({ game: { game: { id: "catwalk" } }, level: "l1" });
  });

  it("weights games equally whatever their level count, and skips the last spin's game", () => {
    const lopsided: LevelCatalog = { schemaVersion: 1, games: [game("catwalk", ["l1", "l2", "l3", "l4", "l5", "l6"]), game("fat-cat")] };
    expect(pickSpin(lopsided, { rng: seq(0.6, 0) })!.game.game.id).toBe("fat-cat");
    expect(pickSpin(catalog, { lastGame: "catwalk", rng: seq(0, 0) })!.game.game.id).toBe("fat-cat");
  });

  it("returns null without levels", () => {
    expect(pickSpin({ schemaVersion: 1, games: [] })).toBeNull();
  });
});

describe("SpinStore", () => {
  const result: SpinResult = {
    game: "fat-cat",
    level: "l2",
    gameTitle: "Fat Cat",
    outcome: "won",
    tries: 2,
    maxTries: 3,
    score: 80,
    completedAt: "2026-12-18T10:00:00.000Z",
  };

  it("keeps the first finish and clears the board, without touching daily keys", () => {
    const kv = new MemoryStore();
    const spins = new SpinStore(kv);
    spins.saveBoard("fat-cat", "l2", { moves: [1] });
    expect(spins.loadBoard("fat-cat", "l2")).toEqual({ moves: [1] });
    expect(spins.record(result)).toEqual(result);
    expect(spins.record({ ...result, score: 10 }).score).toBe(80);
    expect(spins.get("fat-cat", "l2")).toEqual(result);
    expect(spins.loadBoard("fat-cat", "l2")).toBeNull();
    const keys = Array.from({ length: kv.length }, (_, i) => kv.key(i)!);
    expect(keys.every((k) => k.startsWith("dg:spin:v1:"))).toBe(true);
  });

  it("starts one level over without touching the others", () => {
    const spins = new SpinStore(new MemoryStore());
    spins.record(result);
    spins.record({ ...result, level: "l3" });
    spins.startOver("fat-cat", "l2");
    expect(spins.get("fat-cat", "l2")).toBeNull();
    expect(spins.get("fat-cat", "l3")).toEqual({ ...result, level: "l3" });
    expect(spins.record({ ...result, score: 10 }).score).toBe(10);
  });

  it("drops junk results and counts spins per puzzle day", () => {
    const kv = new MemoryStore();
    kv.setItem("dg:spin:v1:results", JSON.stringify({ "fat-cat/l2": { ...result, tries: 9 }, "x/l1": result }));
    const spins = new SpinStore(kv);
    expect(spins.results().size).toBe(0);
    expect(spins.spinsOn(5)).toBe(0);
    expect(spins.countSpin(5, "catwalk")).toBe(1);
    expect(spins.countSpin(5, "ranked")).toBe(2);
    expect(spins.lastGame()).toBe("ranked");
    expect(spins.spinsOn(6)).toBe(0);
    expect(spins.countSpin(6, "fat-cat")).toBe(1);
  });
});
