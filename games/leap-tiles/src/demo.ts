/** The how-to-play walkthrough, drawn with the game's own floor on a made-up 5x5 board. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { DEMO } from "./demo-board";
import { boardOf, landings, shortestRoute } from "./logic";
import { createFloor } from "./view";

const board = boardOf(DEMO);
const route = shortestRoute(board); // 2 up, 3 right, 2 up: par 3
const jumpsFrom = (c: number) => landings(board.numbers, board.size, c);

/** The demo floor at one moment: the cat's route so far and, optionally, where it can land. */
function moment(path: readonly number[], showTargets: boolean, note?: string) {
  return (stage: HTMLElement) => {
    const f = createFloor(board.size, "Demo floor");
    const wrap = stage.appendChild(el("div", "demo-floor"));
    wrap.appendChild(f.node);
    f.set({ numbers: board.numbers, fish: board.fish, route: path, targets: showTargets ? jumpsFrom(path.at(-1)!) : [] });
    if (note) wrap.appendChild(el("p", "demo-note", note));
  };
}

/** The cat hops along `path` from its `from`th tile, one jump every `every` ms. */
function hopping(path: readonly number[], from: number, every = 900) {
  return (stage: HTMLElement) => {
    const f = createFloor(board.size, "Demo floor");
    stage.appendChild(el("div", "demo-floor")).appendChild(f.node);
    let n = from;
    const show = () => f.set({ numbers: board.numbers, fish: board.fish, route: path.slice(0, n), targets: n < path.length ? jumpsFrom(path[n - 1]!) : [] });
    show();
    const timer = setInterval(() => {
      if (!f.node.isConnected || n >= path.length) return clearInterval(timer);
      n++;
      show();
    }, every);
  };
}

export const RULES = [
  "The number on the cat's tile says exactly how many squares it jumps next: up, down, left or right.",
  "Reach the fish. Take as many jumps as you need: every solve scores, and fewer jumps score more.",
  "A jump you undo still counts.",
];

export const INTRO: IntroOptions = {
  title: "Purrhop",
  tagline: "Mewtex numbered the floor tiles. Hop the cat to the fish in as few jumps as you can.",
  rules: RULES,
  demo: [
    {
      caption: "The cat is on a 2. The fish is at the top. Get there in 3 jumps for a Purrfect.",
      render: moment(route.slice(0, 1), false, "Purrfect in 3"),
    },
    {
      caption: "A 2 jumps exactly 2 squares: up, down, left or right. You can land on the ringed tiles.",
      duration: 3600,
      render: moment(route.slice(0, 1), true),
    },
    {
      caption: "Tap one to jump. Now the cat is on a 3, so its next jump is 3 squares.",
      duration: 3600,
      render: hopping(route, 1, 1400),
    },
    {
      caption: "3 across, then 2 up onto the fish. Tip: look at which tiles can reach the fish first.",
      duration: 4200,
      render: hopping(route, 2, 1200),
    },
    {
      caption: "3 jumps, the fewest there are: Purrfect. More jumps still score.",
      render: moment(route, false, "3 jumps · Purrfect in 3"),
    },
  ],
};
