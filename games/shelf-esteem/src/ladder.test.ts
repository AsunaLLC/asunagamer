import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { boardOf, CUBBIES, emptyLayout, type Layout, resultOf, rowOf, type State, statusOf } from "./logic";
import { generated, loaded, MAX_TRIES, NONE, randomBot, remember } from "./sim";

const boards = generated(30).map(boardOf);
const B = boards[0]!;
const TRUTH: Layout = Array.from({ length: CUBBIES }, (_, c) => [...B.home].find(([, h]) => h === c)?.[0] ?? null);
const real = TRUTH.flatMap((id, c) => (id === null ? [] : [c]));
/** The `right` cubbies true; the rest filled with things that belong on another shelf, or never did. */
function shelfWith(right: readonly number[]): Layout {
  const out: Layout = TRUTH.map((id, c) => (right.includes(c) ? id : null));
  const spare = B.floor.filter((id) => !out.includes(id));
  for (let c = 0; c < CUBBIES && out.filter((x) => x !== null).length < B.things; c++) {
    if (out[c] !== null) continue;
    const home = (id: string) => B.home.get(id);
    const id = spare.find((x) => home(x) !== undefined && rowOf(home(x)!) !== rowOf(c)) ?? spare.find((x) => home(x) === undefined);
    if (!id) continue;
    spare.splice(spare.indexOf(id), 1);
    out[c] = id;
  }
  return out;
}
/** One group of things found per check; then wrong checks until the game ends. */
function play(...groups: number[][]) {
  const right: number[] = [];
  const s: State = { looked: true, checks: [], draft: emptyLayout() };
  for (const g of groups) {
    right.push(...g);
    if (statusOf(s, B, MAX_TRIES) === "playing") s.checks.push(shelfWith(right));
  }
  while (statusOf(s, B, MAX_TRIES) === "playing") s.checks.push(shelfWith(right));
  return resultOf(s, B, MAX_TRIES)!;
}
const n = real.length;

describeLadder("Shelf Esteem", () => ({
  blank: play([]),
  // Remembers nothing: random things in random cubbies.
  chance: botRuns(300, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    const memory = remember(board, loaded(NONE, board), r);
    const s: State = { looked: true, checks: [], draft: emptyLayout() };
    while (statusOf(s, board, MAX_TRIES) === "playing") s.checks.push(randomBot(board, s.checks, memory, r));
    return resultOf(s, board, MAX_TRIES)!;
  }),
  scrape: play(real.slice(0, 3)),
  solid: play(real.slice(0, n - 2), real.slice(n - 2)),
  perfect: play(real),
  steps: [play([]), play(real.slice(0, 2)), play(real.slice(0, 3)), play(real.slice(0, 5)), play(real.slice(0, n - 2), real.slice(n - 2)), play(real)],
}));
