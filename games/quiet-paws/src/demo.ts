/** The how-to-play walkthrough, drawn with the game's own floor. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { boardOf, DEMO, noise } from "./logic";
import { createFloor } from "./view";

const board = boardOf(DEMO.puzzle);
const first = DEMO.firstTry;
const quiet = board.best;

export const RULES = [
  "Every floorboard shows how loud it creaks.",
  "Draw the cat's route to the fridge, one board at a time, up, down, left or right.",
  "Find the quietest route within three tries.",
];

function stageFloor(stage: HTMLElement) {
  const wrap = stage.appendChild(el("div", "demo-floor"));
  const floor = createFloor(board, "Demo floor");
  wrap.appendChild(floor.node);
  const meter = wrap.appendChild(el("p", "demo-note"));
  return { floor, meter };
}

const total = (path: readonly number[]) => `${noise(path, board)} creaks`;

/** Draws `route` board by board, with the total counting up under it. */
function drawing(route: readonly number[], every = 260) {
  return (stage: HTMLElement) => {
    const { floor, meter } = stageFloor(stage);
    let n = 1;
    const show = () => {
      floor.set({ path: route.slice(0, n) });
      meter.textContent = total(route.slice(0, n));
    };
    show();
    const timer = setInterval(() => {
      if (!floor.node.isConnected || n >= route.length) return clearInterval(timer);
      n++;
      show();
    }, every);
  };
}

function still(route: readonly number[], note: string) {
  return (stage: HTMLElement) => {
    const { floor, meter } = stageFloor(stage);
    floor.set({ path: route });
    meter.textContent = note;
  };
}

export const INTRO: IntroOptions = {
  title: "Purrquet",
  tagline: "Every floorboard creaks. Tiptoe the cat to the fridge on the quietest route.",
  rules: RULES,
  demo: [
    {
      caption: "The cat wants the fridge. Each board says how loud it creaks.",
      render: still([board.start], "0 creaks"),
    },
    {
      caption: "Drag from the cat, one board at a time. The creaks add up as you go.",
      duration: 4200,
      render: drawing(first),
    },
    {
      caption: `Submit: ${total(first)}. Mewtex knows a quieter route.`,
      render: still(first, total(first)),
    },
    {
      caption: "Try again. A route can wind around the loud boards.",
      duration: 4200,
      render: drawing(quiet),
    },
    {
      caption: `${total(quiet)}: the quietest route. Purrfect!`,
      render: still(quiet, `${total(quiet)} · the quietest`),
    },
    {
      caption: "You get three tries. Your quietest one counts.",
      render(stage) {
        const lives = createLives(3);
        lives.update(2);
        lives.node.setAttribute("aria-hidden", "true");
        const counter = stage.appendChild(el("div", "demo-lives counter"));
        counter.append(lives.node, el("p", "tries-left", "2 tries left"));
      },
    },
  ],
};
