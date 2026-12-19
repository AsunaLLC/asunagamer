import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { layoutOf, parsePuzzle } from "./content";
import { playAll, scoreOf, SHOTS } from "./logic";

const [levels] = Object.values(
  import.meta.glob<{ levels: { puzzle: unknown }[] }>("../../../content/levels/ricochet.json", { eager: true, import: "default" }),
);
const boards = levels!.levels.map((l) => layoutOf(parsePuzzle(l.puzzle)));
const TOTAL = 12;

describeLadder("Ricochet", () => ({
  blank: [scoreOf(0, TOTAL), scoreOf(3, TOTAL)],
  // Random aim and power on every shot.
  chance: botRuns(500, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    const shots = Array.from({ length: SHOTS }, () => ({ angle: r() * 2 * Math.PI, power: 1 + Math.floor(r() * 100) }));
    return scoreOf(playAll(board, shots).lit, board.prints.length);
  }),
  scrape: scoreOf(4, TOTAL),
  solid: [scoreOf(9, TOTAL), scoreOf(10, TOTAL)],
  perfect: scoreOf(12, TOTAL),
  steps: Array.from({ length: TOTAL + 1 }, (_, n) => scoreOf(n, TOTAL)),
}));
