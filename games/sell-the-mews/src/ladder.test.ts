import { botRuns, describeLadder } from "@purrhaps/play/testing";
import levelsFile from "../../../content/levels/sell-the-mews.json";
import { parsePuzzle } from "./content";
import { allPlans, analyse, CHAPTERS, headlineMonths, maxMoves, playChapter, type Puzzle, resultOf, type State } from "./logic";

const levels: Puzzle[] = levelsFile.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;

/** Play a plan of story months through the real rules, chapter by chapter. */
function run(plan: number[], p: Puzzle = P) {
  const months = headlineMonths(p);
  let state: State = { chapters: [] };
  for (let c = 0; c < CHAPTERS; c++) state = playChapter(state, p, months[c]!.flatMap((m, i) => (plan.includes(m) ? [i] : [])))!;
  return resultOf(state, p)!;
}

const plays = allPlans(P).map((plan) => ({ plan, r: run(plan) }));
const byScore = (lo: number, hi: number) => plays.filter((x) => (x.r.score ?? 0) >= lo && (x.r.score ?? 0) <= hi).map((x) => x.r);
const ladder = [...plays].sort((a, b) => (a.r.score ?? 0) - (b.r.score ?? 0));

describeLadder("Sell the Mews", () => ({
  // Holding all the way, or selling at the bottom and buying back at the top.
  blank: [run([]), ladder[0]!.r],
  // Random picks each chapter, on every shipped story.
  chance: botRuns(600, (r) => {
    const p = levels[Math.floor(r() * levels.length)]!;
    const months = headlineMonths(p);
    let state: State = { chapters: [] };
    for (let c = 0; c < CHAPTERS; c++) {
      const used = state.chapters.reduce((n, x) => n + x.length, 0);
      const list = months[c]!.map((_, i) => i);
      const k = Math.floor(r() * (Math.min(maxMoves(p) - used, list.length) + 1));
      const picks: number[] = [];
      while (picks.length < k) picks.push(list.splice(Math.floor(r() * list.length), 1)[0]!);
      state = playChapter(state, p, picks)!;
    }
    return resultOf(state, p)!;
  }),
  scrape: byScore(1, 20).slice(0, 3),
  solid: byScore(60, 99).slice(0, 3),
  perfect: run(analyse(P).bestPlan),
  steps: ladder.filter((_, i) => i % 25 === 0).map((x) => x.r),
}));
