/** The how-to-play walkthrough, drawn with the game's own pond. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { apply, boardOf, type Cat, DEMO, DEMO_ROUTE, type Move, moveProblem, MOVES, START, target } from "./logic";
import { createPond } from "./view";

const board = boardOf(DEMO);

/** The cat after the first `n` moves of the demo route. */
function catAfter(n: number): Cat {
  let cat = START;
  for (const m of DEMO_ROUTE.slice(0, n)) cat = apply(board, cat, m);
  return cat;
}

const targetsOf = (cat: Cat) => MOVES.filter((m) => m !== "W" && moveProblem(board, cat, m) === null).map((m) => target(board, cat.pos, m)!);

/** One still moment: the cat after `n` moves, the pond on the next beat (or `beat`). */
function still(n: number, opts: { beat?: number; note?: string; rings?: boolean } = {}) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-pond"));
    const pond = createPond(board, "Demo pond");
    wrap.appendChild(pond.node);
    const cat = catAfter(n);
    pond.set({ cat, beat: opts.beat ?? cat.beat + 1, targets: opts.rings === false ? [] : targetsOf(cat), trail: DEMO_ROUTE.slice(0, n) });
    if (opts.note) wrap.appendChild(el("p", "demo-note", opts.note));
  };
}

/** The cat making moves `from`..`to` of the demo route, one per beat. */
function hopping(from: number, to: number, every = 650) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-pond"));
    const pond = createPond(board, "Demo pond");
    wrap.appendChild(pond.node);
    const note = wrap.appendChild(el("p", "demo-note"));
    let n = from;
    const show = () => {
      const cat = catAfter(n);
      pond.set({ cat, beat: cat.beat + 1, targets: targetsOf(cat), trail: DEMO_ROUTE.slice(0, n) as Move[] });
      note.textContent = `Beat ${cat.beat}`;
    };
    show();
    const timer = setInterval(() => {
      if (!pond.node.isConnected || n >= to) return clearInterval(timer);
      n++;
      show();
    }, every);
  };
}

export const INTRO: IntroOptions = {
  title: "Ripplehop",
  tagline: "The lily pads bob to their own beats. Hop the cat across the pond, grab every fish, and reach the far bank in as few beats as you can.",
  rules: [
    "Every pad bobs on its own beat. The dots under a pad are its cycle: filled dots are beats it's above water.",
    "Each beat the cat hops one pad up, down, left or right, or waits. Tap a ringed pad to hop; the pond shows the next beat.",
    "Pick up every fish, then hop off the top row onto the far bank.",
    "Get stuck, or fall too far behind to finish within par + 3 beats, and the run splashes. You have three runs.",
    "Score by beats: par is Purrfect, each beat over costs.",
  ],
  demo: [
    {
      caption: "Pads bob on their own beats. Filled dots under a pad are the beats it's above water.",
      duration: 4200,
      render: still(0, { beat: 0, note: "Beat 0", rings: false }),
    },
    {
      caption: "Tap a ringed pad to hop there. Each hop takes one beat.",
      render: still(0, { note: "Beat 0: the cat is on the near bank" }),
    },
    {
      caption: "The pond always shows the next beat. The pad above is under water on beat 2, so tap Wait a beat.",
      duration: 4600,
      render: still(1, { note: "Beat 1: showing beat 2" }),
    },
    {
      caption: "Hop on up, grab the fish, and hop off the top row onto the far bank.",
      duration: 4400,
      render: hopping(2, DEMO_ROUTE.length),
    },
    {
      caption: "Trapped on a sinking pad, or too slow to finish in time? Splash: that run is over. You get three.",
      duration: 4000,
      render(stage) {
        const lives = createLives(3);
        lives.update(2);
        lives.node.setAttribute("aria-hidden", "true");
        const counter = stage.appendChild(el("div", "demo-lives counter"));
        counter.append(lives.node, el("p", "tries-left", "2 tries left"));
      },
    },
    {
      caption: "7 beats is Mewtex's par: Purrfect. Each beat over par scores less.",
      render: still(DEMO_ROUTE.length, { rings: false, note: "Far bank in 7 beats · par 7" }),
    },
  ],
};
