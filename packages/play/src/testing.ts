/**
 * The ladder test every game ships (`games/<id>/src/ladder.test.ts`; see
 * docs/creating-a-game.md, "The ladder test"). Import only from tests: it
 * uses Vitest.
 *
 * A game hands over results produced by its own rules for five reference
 * plays, plus a random bot's runs, and this checks they land where the
 * Purrhaps ladder says they must:
 *
 *   blank   → Knocked off   (did nothing, or gave every answer wrong)
 *   chance  → Knocked off   at least CHANCE_MISSED_SHARE of random-bot runs
 *             (below Good in an open-ended puzzle, where every solve scores)
 *   scrape  → Cleared       (the narrowest real success: slowest solve, one part)
 *   solid   → Good or better
 *   perfect → Purrfect
 *
 * `steps` is a run of plays, each one success better than the last: their
 * scores must never go down. Every result must also obey the ladder: a loss
 * scores 0, a win scores at least 1, and only a win is perfect.
 */
import { describe, expect, it } from "vitest";
import { type Graded, ladderTier, type LadderTier } from "./grade";

export { botRuns, seeded } from "./shuffle";

/** The share of random-bot runs that must be Knocked off. */
export const CHANCE_MISSED_SHARE = 0.9;

type Result = Pick<Graded, "outcome"> & { score?: number; perfect?: boolean };

export interface LadderPlays {
  /** One or more plays where nothing went right. */
  blank: Result | Result[];
  /** Many runs of a random bot (100+). */
  chance: Result[];
  /** The narrowest real success, or several. */
  scrape: Result | Result[];
  /** A solid, ordinary good run. */
  solid: Result | Result[];
  /** A flawless run. */
  perfect: Result | Result[];
  /** Plays in order of rising success; scores never go down. */
  steps?: Result[];
  /**
   * An open-ended puzzle: no limit on moves, and every solve earns points. A
   * random bot does solve it in the end, so instead of being Knocked off, at
   * least CHANCE_MISSED_SHARE of its runs must stay below Good.
   */
  openEnded?: boolean;
  /**
   * A documented, owner-approved exception to CHANCE_MISSED_SHARE for this one game: the
   * share of random-bot runs that must still be Knocked off, and why. Never above the
   * shared limit's job: other games keep CHANCE_MISSED_SHARE.
   */
  chanceException?: { missedShare: number; why: string };
}

const list = (r: Result | Result[]) => (Array.isArray(r) ? r : [r]);
const tier = (r: Result): LadderTier => ladderTier({ outcome: r.outcome, score: r.score ?? 0, perfect: r.perfect === true });

function obeysLadder(r: Result) {
  expect(Number.isInteger(r.score), `score ${r.score} is an integer`).toBe(true);
  const score = r.score ?? Number.NaN;
  if (r.outcome === "lost") {
    expect(r.score, "a loss scores 0").toBe(0);
    expect(r.perfect ?? false, "a loss is never perfect").toBe(false);
  } else {
    expect(score, "a win scores at least 1").toBeGreaterThanOrEqual(1);
    expect(score).toBeLessThanOrEqual(100);
  }
}

export function describeLadder(game: string, plays: () => LadderPlays): void {
  describe(`${game}: the Purrhaps score ladder`, () => {
    const p = plays();
    const all = [p.blank, p.chance, p.scrape, p.solid, p.perfect, p.steps ?? []].flatMap(list);

    it("every result obeys the ladder (a loss is 0, a win is 1 or more)", () => {
      expect(all.length).toBeGreaterThan(0);
      for (const r of all) obeysLadder(r);
    });

    it("doing nothing right is Knocked off", () => {
      for (const r of list(p.blank)) expect(tier(r)).toBe("missed");
    });

    const required = p.chanceException?.missedShare ?? CHANCE_MISSED_SHARE;
    const why = p.chanceException ? ` (exception: ${p.chanceException.why})` : "";
    it(`a random bot is ${p.openEnded ? "below Good" : "Knocked off"} at least ${Math.round(required * 100)}% of the time${why}`, () => {
      expect(p.chance.length, "give the random bot 100 or more runs").toBeGreaterThanOrEqual(100);
      if (p.chanceException) expect(p.chanceException.why.trim(), "say why the exception exists").not.toBe("");
      const low: LadderTier[] = p.openEnded ? ["missed", "cleared"] : ["missed"];
      const share = p.chance.filter((r) => low.includes(tier(r))).length / p.chance.length;
      expect(share).toBeGreaterThanOrEqual(required);
    });

    it("the narrowest real success is Cleared", () => {
      for (const r of list(p.scrape)) expect(tier(r)).toBe("cleared");
    });

    it("a solid run is Good or better", () => {
      for (const r of list(p.solid)) expect(["good", "great", "purrfect"]).toContain(tier(r));
    });

    it("a flawless run is Purrfect", () => {
      for (const r of list(p.perfect)) expect(tier(r)).toBe("purrfect");
    });

    if (p.steps) {
      const steps = p.steps;
      it("one more success never lowers the score", () => {
        for (let i = 1; i < steps.length; i++) {
          expect(steps[i]!.score ?? 0, `step ${i}`).toBeGreaterThanOrEqual(steps[i - 1]!.score ?? 0);
        }
      });
    }
  });
}
