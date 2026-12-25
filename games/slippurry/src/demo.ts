/** The how-to-play walkthrough, drawn with the game's own room. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { boardOf, DEMO, type Dir, replay } from "./logic";
import { createRoom } from "./view";

const board = boardOf(DEMO);
const cushion = board.solution.cushions;
const route = board.solution.dashes;

/** A room that plays `dashes` one by one with these cushions. */
function dashing(cushions: readonly number[], dashes: readonly Dir[], every = 650, tapAt?: number) {
  return (stage: HTMLElement) => {
    const room = createRoom("Demo room");
    const wrap = stage.appendChild(el("div", "demo-room"));
    wrap.appendChild(room.node);
    let n = 0;
    const show = () => {
      const { stops, eaten, pos } = replay(board, cushions, dashes.slice(0, n));
      room.set({ cat: board.cat, bowls: board.bowls, eaten, furniture: board.furniture, cushions, movable: false, pos, stops, targets: false });
    };
    show();
    if (tapAt !== undefined) {
      room.tiles[tapAt]?.classList.add("kit-tap");
    }
    const timer = setInterval(() => {
      if (!room.node.isConnected || n >= dashes.length) return clearInterval(timer);
      n++;
      show();
    }, every);
  };
}

export const INTRO: IntroOptions = {
  title: "Slippurry",
  tagline: "Mewtex's cat has the zoomies on a slippery floor. Place a few cushions, then steer it to every bowl.",
  rules: [
    "The cat only dashes: straight on until furniture, a cushion or the wall stops it.",
    "It eats a bowl only by stopping on it.",
    "Drag your cushions onto the floor first to make new places to stop. Then swipe to dash.",
    "Eat every bowl in one run. Call the cat back any time to move your cushions and start again.",
    "Take as many dashes as you need: every solve scores, and fewer dashes score more, counting every run.",
  ],
  demo: [
    { caption: "Two bowls. The cat can only dash, and slides until something stops it.", render: dashing([], []) },
    { caption: "Down, then right: it zooms past both bowls and slams into the wall.", duration: 2600, render: dashing([], ["down", "right"]) },
    { caption: "Drag a cushion onto the floor. Now there's a new place to stop.", duration: 3200, render: dashing(cushion, [], 650, cushion[0]) },
    { caption: "Down, left, up onto the first bowl, then right: the cushion stops it on the second.", duration: 4200, render: dashing(cushion, route, 750) },
    { caption: `Every bowl in ${route.length} dashes, the fewest there are: Purrfect. More dashes still score.`, duration: 3200, render: dashing(cushion, route, 0) },
  ],
};
