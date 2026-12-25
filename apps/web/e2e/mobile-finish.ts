import { newState as biscuitState, type Puzzle as BiscuitPuzzle } from "../../../games/biscuit-beat/src/logic";
import { boardOf as catwalkBoard, type Puzzle as CatwalkPuzzle } from "../../../games/catwalk/src/logic";
import { routesMatching } from "../../../games/catwalk/src/solver";
import { naiveFlips, type Puzzle as FlipPuzzle } from "../../../games/flip-stack/src/logic";
import { boardOf as hopBoard, type Puzzle as HopPuzzle, shortestRoute } from "../../../games/leap-tiles/src/logic";
import { boardOf as milkBoard, type Puzzle as MilkPuzzle } from "../../../games/milk-measure/src/logic";
import type { Puzzle as PricePuzzle } from "../../../games/price-check/src/content";
import { pounce as shed, type Puzzle as LadderPuzzle, type State as LadderState } from "../../../games/shedding-season/src/logic";
import {
  boardOf as shelfBoard, canPlace, CUBBIES, emptyLayout, type Layout, lockedLayout, markOf, type Puzzle as ShelfPuzzle,
} from "../../../games/shelf-esteem/src/logic";
import { boardOf as slipBoard, type Puzzle as SlipPuzzle } from "../../../games/slippurry/src/logic";
import { boardOf as snugBoard, type Puzzle as SnugPuzzle } from "../../../games/snug-fit/src/logic";
import { solve as snugSolve } from "../../../games/snug-fit/src/solver";
import { ARTICLE_COUNT } from "../../../games/tabby-of-contents/src/logic";

/**
 * A finished board for games a blind player can't end, built with each
 * game's own rules so its restore accepts it. Seeded as the puzzle's saved
 * state, the game reopens on its finished review, which is what the mobile
 * audit checks. Each returns the saved state for (puzzle, maxTries).
 */
export const FINISHED_BOARDS: Record<string, (puzzle: unknown, maxTries: number) => unknown> = {
  // Two walks that break the clues, then the cat's own.
  catwalk: (puzzle) => {
    const board = catwalkBoard(puzzle as CatwalkPuzzle);
    // Any walk from flap to bowl through every paw print, ignoring the edge clues, that isn't the cat's.
    const wrong = routesMatching({ start: board.start, end: board.end, length: board.length }, 2000)
      .filter((r) => board.given.every((g) => r.includes(g)) && r.some((c) => !board.onRoute.has(c)));
    return { guesses: [wrong[0]!, wrong.at(-1)!, board.route] };
  },
  // Biggest-down all the way: sorted, never at par. Blind taps can end mid-flip, with the rows still animating.
  "flip-stack": (puzzle) => ({ flips: naiveFlips((puzzle as FlipPuzzle).stack) }),
  // Every section played with no taps.
  "biscuit-beat": (puzzle) => ({ ...biscuitState(), offsetMs: 0, sections: (puzzle as BiscuitPuzzle).sections.map(() => []) }),
  // Three chapters played without a move: holding all the way.
  "sell-the-mews": () => ({ chapters: [[], [], []] }),
  // A cent for everything: 0% each.
  "price-check": (puzzle) => (puzzle as PricePuzzle).items.map(() => 1),
  // Every pin on the chart's first month, checked twice.
  purrcession: () => ({ pins: [0, 0, 0, 0], checks: [[0, 0, 0, 0], [0, 0, 0, 0]] }),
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
  // Open-ended puzzles never end on their own: finish them solved, on the shortest route.
  "leap-tiles": (puzzle) => ({ moves: shortestRoute(hopBoard(puzzle as HopPuzzle)).slice(1) }),
  slippurry: (puzzle) => ({ runs: [slipBoard(puzzle as SlipPuzzle).solution], draft: [] }),
  "milk-measure": (puzzle) => ({ moves: milkBoard(puzzle as MilkPuzzle).solution }),
  "snug-fit": (puzzle) => {
    const board = snugBoard(puzzle as SnugPuzzle);
    const placements = snugSolve(board, 1)[0]!;
    const turns = board.pieces.map(() => 0);
    const spots: ({ r: number; c: number } | null)[] = board.pieces.map(() => null);
    for (const p of placements) {
      turns[p.piece] = p.turn;
      spots[p.piece] = p.spot;
    }
    return { turns, spots, log: placements.map((p) => p.piece) };
  },
};
