import { newState as biscuitState, type Puzzle as BiscuitPuzzle } from "../../../games/biscuit-beat/src/logic";
import { boardOf as catwalkBoard, type Puzzle as CatwalkPuzzle } from "../../../games/catwalk/src/logic";
import { routesMatching } from "../../../games/catwalk/src/solver";
import type { Puzzle as DeepPuzzle } from "../../../games/deep-scratch/src/logic";
import type { Puzzle as PricePuzzle } from "../../../games/price-check/src/content";
import { apply as build, boardOf as fortBoard, type Puzzle as FortPuzzle, type State as FortState } from "../../../games/purrojection/src/logic";
import { choicesOf, decoysOf, pawsOf, type Puzzle as PatentPuzzle } from "../../../games/purrtent-pending/src/logic";
import { pounce as shed, type Puzzle as LadderPuzzle, type State as LadderState } from "../../../games/shedding-season/src/logic";
import {
  boardOf as shelfBoard, canPlace, CUBBIES, emptyLayout, type Layout, lockedLayout, markOf, type Puzzle as ShelfPuzzle,
} from "../../../games/shelf-esteem/src/logic";
import { ARTICLE_COUNT } from "../../../games/tabby-of-contents/src/logic";
import { type Puzzle as ScalePuzzle, type State as ScaleState, statusOf as scaleStatus } from "../../../games/tip-the-scale/src/logic";

/**
 * A finished (lost) board for games a blind player can't end, built with each
 * game's own rules so its restore accepts it. Seeded as the puzzle's saved
 * state, the game reopens on its finished review, which is what the mobile
 * audit checks. Each returns the saved state for (puzzle, maxTries).
 */
export const FINISHED_BOARDS: Record<string, (puzzle: unknown, maxTries: number) => unknown> = {
  // Five walks that fit the clues but leave the real route.
  catwalk: (puzzle, max) => {
    const board = catwalkBoard(puzzle as CatwalkPuzzle);
    const wrong = routesMatching(board, 2000).filter((r) => r.some((c) => !board.onRoute.has(c)));
    return { guesses: wrong.filter((_, i) => i % Math.max(1, Math.floor(wrong.length / max)) === 0).slice(0, max) };
  },
  // Every section played with no taps.
  "biscuit-beat": (puzzle) => ({ ...biscuitState(), offsetMs: 0, sections: (puzzle as BiscuitPuzzle).sections.map(() => []) }),
  // Real names that aren't on the list, one per try.
  "deep-scratch": (puzzle, max) => ({
    pounces: (puzzle as DeepPuzzle).others
      .flatMap((o, i) => (o.costly ? [{ kind: "wrong", other: i }] : []))
      .slice(0, max),
  }),
  // A cent for everything: 0% each.
  "price-check": (puzzle) => (puzzle as PricePuzzle).items.map(() => 1),
  // Wrong full answers until the tries run out.
  "tip-the-scale": (puzzle, max) => {
    const { weights } = puzzle as ScalePuzzle;
    let state: ScaleState = { actions: [] };
    for (let k = 1; scaleStatus(state, puzzle as ScalePuzzle, max) === "playing" && k < weights.length; k++) {
      state = { actions: [...state.actions, { kind: "answer", weights: weights.map((_, i) => weights[(i + k) % weights.length]!) }] };
    }
    return state;
  },
  // Checks that put the decoys up first and never restore the shelf.
  "shelf-esteem": (puzzle, max) => {
    const board = shelfBoard(puzzle as ShelfPuzzle);
    const checks: Layout[] = [];
    for (let k = 0; k < max; k++) {
      const layout = lockedLayout(checks, board);
      const decoysFirst = [...board.floor].sort((a, b) => Number(board.home.has(a)) - Number(board.home.has(b)));
      let need = board.things - layout.filter(Boolean).length;
      for (const id of decoysFirst) {
        if (!need) break;
        const options = [...Array(CUBBIES).keys()].filter((c) => layout[c] === null && canPlace(id, c, checks, board) && markOf(id, c, board) !== "right");
        const best = options.find((c) => markOf(id, c, board) === "wrong") ?? options[0];
        if (best === undefined) continue;
        layout[best] = id;
        need--;
      }
      checks.push(layout);
    }
    return { looked: true, checks, draft: emptyLayout() };
  },
  // Every title one card along: none right, a new shelf each check.
  "tabby-of-contents": (_puzzle, max) => {
    const turn = (k: number) => Array.from({ length: ARTICLE_COUNT }, (_, i) => (i + k) % ARTICLE_COUNT);
    const pounces = Array.from({ length: max }, (_, k) => turn(1 + (k % (ARTICLE_COUNT - 1))));
    return { shelf: pounces.at(-1)!, pounces };
  },
  // Slips on the bottom rung from the fur ball's letters.
  "shedding-season": (puzzle, max) => {
    const p = puzzle as LadderPuzzle;
    const bottom = p.rungs.length - 1;
    const pool = [...new Set(p.rungs[0]!.word)];
    let state: LadderState = { pounces: [] };
    for (let k = 0; state.pounces.length < max && k < 50; k++) {
      const w = [0, 1, 2].map((d) => pool[(k + d) % pool.length]).join("");
      if (w !== p.rungs[bottom]!.word) state = shed(state, p, max, bottom, w);
    }
    return state;
  },
  // Every machine run with a decoy part first, three times each: all jam, none repeats.
  "purrtent-pending": (puzzle, max) => {
    const p = puzzle as PatentPuzzle;
    const runs = p.machines.flatMap((m, machine) => {
      const others = choicesOf(m);
      return decoysOf(m)
        .flatMap((decoy) => others.filter((o) => o !== decoy).map((second) => [decoy, second, ...others.filter((o) => o !== decoy && o !== second)].slice(0, m.chain.length)))
        .slice(0, 3)
        .map((links) => ({ machine, links }));
    });
    return { runs: runs.slice(0, pawsOf(p, max)) };
  },
  // Forts that fit the shadows but aren't Mewtex's.
  purrojection: (puzzle, max) => {
    const board = fortBoard(puzzle as FortPuzzle);
    let state: FortState = { moves: [] };
    for (const fort of board.candidates.filter((f) => f.some((h, i) => h !== board.heights[i])).slice(0, max)) {
      state = build(state, board, max, { build: fort });
    }
    return state;
  },
};
