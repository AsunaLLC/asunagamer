/** The how-to-play walkthrough, drawn with the game's own bookcase and floor. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import {
  boardOf,
  canPlace,
  cluesOf,
  DEMO_PUZZLE,
  emptyLayout,
  foundAt,
  type Layout,
  lockedLayout,
  marksOf,
} from "./logic";
import { bookcase, floor, stillCubbies } from "./view";

const board = boardOf(DEMO_PUZZLE);
// A first try: the purple mug instead of the pink one, and the book one cubby off.
const FIRST: Layout = [...board.shelf];
FIRST[2] = "mug-purple";
FIRST[6] = "book-purple";
FIRST[7] = null;
const checks = [FIRST];
const afterFirst = lockedLayout(checks, board);
const HELD = "book-purple";

function wrap(stage: HTMLElement, ...nodes: HTMLElement[]) {
  const box = stage.appendChild(el("div", "demo-shelf"));
  box.append(...nodes);
  return box;
}

/** The floor: everything not on the shelf in `layout`. After the first check it shows each thing's clues. */
function floorOf(layout: Layout, extra: Partial<{ landing: boolean; held: string }> = {}) {
  return floor(
    board.floor
      .filter((id) => !layout.includes(id))
      .map((id, i) => ({
        id,
        draggable: false,
        clues: layout === afterFirst ? cluesOf(id, checks, board) : undefined,
        landing: extra.landing ? i : undefined,
        className: id === extra.held ? "kit-place-held" : "",
      })),
    { title: "The floor" },
  );
}

/** Things go back on the shelf one by one, in FIRST's places. */
function placing(stage: HTMLElement) {
  const order = FIRST.flatMap((id, c) => (id === null ? [] : [c]));
  let n = 0;
  const show = () => {
    const layout = emptyLayout();
    for (const c of order.slice(0, n)) layout[c] = FIRST[c]!;
    const cubbies = stillCubbies(layout);
    const shelf = bookcase(cubbies, "Demo shelf");
    const just = order[n - 1];
    if (just !== undefined) shelf.querySelector(`[data-cubby="${just}"] .thing`)?.classList.add("dropped");
    const next = order[n];
    const ground = floorOf(layout);
    if (next !== undefined) ground.querySelector(`[data-thing="${FIRST[next]}"]`)?.classList.add("kit-tap");
    stage.replaceChildren();
    wrap(stage, shelf, ground);
  };
  show();
  const timer = setInterval(() => {
    if (!stage.isConnected || n >= order.length) return clearInterval(timer);
    n++;
    show();
  }, 520);
}

export const INTRO: IntroOptions = {
  title: "Shelf Esteem",
  tagline: "One look at Mewtex's shelf, then the cat knocks it all off. Put everything back from memory.",
  rules: [
    "You get one look at the shelf. Remember what goes in which cubby.",
    "The cat knocks it all off and drags in things that were never there. Drag the right things back.",
    "Check the shelf: purple is the right cubby, orange the right shelf, lilac wrong (another shelf, or never on it).",
    "Restore the shelf within four checks. All of it on the first check is Purrfect.",
  ],
  demo: [
    {
      caption: "You get one look at Mewtex's shelf. Remember where everything goes.",
      render(stage) {
        const bar = el("div", "timer demo-timer");
        bar.style.setProperty("--secs", "3s");
        bar.appendChild(el("span", "timer-bar"));
        const col = el("div", "demo-col");
        col.append(bar, bookcase(stillCubbies(board.shelf), "Demo shelf"));
        wrap(stage, col);
      },
    },
    {
      caption: "Then the cat knocks it all off, and drags in things that were never on the shelf.",
      duration: 3200,
      render(stage) {
        const falling = stillCubbies(board.shelf).map((cubby) => ({ ...cubby, falling: cubby.thing !== null }));
        wrap(stage, bookcase(falling, "Demo shelf"), floor([], { title: "The floor", emptyText: "" }));
        setTimeout(() => {
          if (!stage.isConnected) return;
          stage.replaceChildren();
          wrap(stage, bookcase(stillCubbies(emptyLayout()), "Demo shelf"), floorOf(emptyLayout(), { landing: true }));
        }, 600);
      },
    },
    {
      caption: "Drag each thing back into the cubby it came from. This shelf held six.",
      duration: 4200,
      render: placing,
    },
    {
      caption: "Check the shelf. Purple: right cubby. Orange: right shelf, wrong cubby. Lilac: wrong.",
      duration: 4200,
      render(stage) {
        wrap(stage, bookcase(stillCubbies(FIRST, marksOf(FIRST, board)), "Demo shelf"), floorOf(FIRST));
      },
    },
    {
      caption: "Lilac can mean another shelf, or never on it at all: was it the pink mug or the purple one?",
      duration: 4200,
      render(stage) {
        const ground = floorOf(afterFirst);
        ground.querySelector('[data-thing="mug-pink"]')?.classList.add("kit-tap");
        const locked = foundAt(checks, board);
        wrap(stage, bookcase(stillCubbies(afterFirst).map((c) => ({ ...c, mark: c.thing && locked.has(c.thing) ? "right" : null })), "Demo shelf"), ground);
      },
    },
    {
      caption: "Right ones stay. Pick a thing up and the cubbies it can't go in fade out.",
      duration: 4000,
      render(stage) {
        const locked = foundAt(checks, board);
        const shelf = bookcase(
          stillCubbies(afterFirst).map((c) => ({ ...c, mark: c.thing && locked.has(c.thing) ? "right" : null, target: !c.thing })),
          "Demo shelf",
        );
        shelf.classList.add("kit-place-active");
        for (const cell of shelf.querySelectorAll<HTMLElement>("[data-place-target]")) {
          const c = Number(cell.dataset.cubby);
          if (!canPlace(HELD, c, checks, board)) cell.classList.add("kit-place-reject");
        }
        wrap(stage, shelf, floorOf(afterFirst, { held: HELD }));
      },
    },
    {
      caption: "Restore the shelf within four checks. All of it on the first check is Purrfect.",
      render(stage) {
        const lives = createLives(4);
        lives.update(2);
        const col = el("div", "demo-col");
        col.append(bookcase(stillCubbies(board.shelf, marksOf(board.shelf, board)), "Demo shelf"), lives.node);
        lives.node.classList.add("demo-lives");
        wrap(stage, col);
      },
    },
  ],
};
