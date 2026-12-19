/** The how-to-play walkthrough, drawn with the game's own pieces (made-up cats, not today's). */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { pushes, type Seating, seatAt, tilt } from "./logic";
import { catToken, readout, seesaw } from "./view";

/** Four demo cats: 2, 6, 4 and 3. */
const W = [2, 6, 4, 3];
const P = { weights: W };

function seating(placed: [cat: number, side: "left" | "right", seat: number][]): Seating {
  const s: Seating = Array<number | null>(6).fill(null);
  for (const [cat, side, n] of placed) s[seatAt(side, n)] = cat;
  return s;
}

function tray(cats: number[]): HTMLElement {
  const row = el("div", "rack demo-rack");
  for (const c of cats) row.appendChild(catToken(c, W[c]!, false));
  return row;
}

const TIPPED = seating([
  [0, "left", 3],
  [1, "left", 2],
  [3, "right", 3],
  [2, "right", 2],
]);
const BALANCED = seating([
  [0, "left", 3],
  [1, "left", 2],
  [2, "right", 3],
  [3, "right", 2],
]);

/** The rules, word for word as the intro shows them: three short sentences. */
export const RULES = [
  "Seat every cat on the seesaw so it balances.",
  "A cat twice as far from the middle pushes twice as hard.",
  "You get 4 checks, and each shows which way it tips.",
];

export const INTRO: IntroOptions = {
  title: "Furlcrum",
  tagline: "Seat every cat so the seesaw balances.",
  rules: RULES,
  demo: [
    {
      caption: "Every cat needs a seat, one cat per seat. The number on a cat is its weight.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        // The cats wait above the seesaw here, so the demo's small stage shows them whole.
        col.appendChild(tray([0, 1, 2, 3])).classList.add("kit-pop");
        col.appendChild(seesaw({ weights: W, seats: seating([]), tilt: null }));
      },
    },
    {
      caption: "Drag a cat onto a seat, or tap the cat and then the seat. Moving cats is free.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        const board = col.appendChild(seesaw({ weights: W, seats: seating([[1, "left", 2]]), tilt: null }));
        board.querySelectorAll(".seat")[0]?.classList.add("demo-drop");
        const flying = col.appendChild(catToken(0, W[0]!, false));
        flying.classList.add("demo-dragging");
      },
    },
    {
      caption: "Seats count from the middle. A 2 on seat 3 pushes 6, just like a 6 on seat 1.",
      duration: 4200,
      render(stage) {
        const s = seating([
          [0, "left", 3],
          [1, "right", 1],
        ]);
        stage.appendChild(seesaw({ weights: W, seats: s, tilt: 0, showPushes: true })).classList.add("kit-pop");
      },
    },
    {
      caption: "Every cat seated? Press Check. Here the left pushes 18 and the right 17: it tips left by 1.",
      duration: 4400,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(seesaw({ weights: W, seats: TIPPED, tilt: tilt(P, TIPPED), showPushes: true }));
        col.appendChild(readout(tilt(P, TIPPED), pushes(P, TIPPED))).classList.add("kit-pop");
      },
    },
    {
      caption: "Swap cats and check again. Balance it on your first check for Purrfect.",
      duration: 4000,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(seesaw({ weights: W, seats: BALANCED, tilt: 0, showPushes: true }));
        col.appendChild(readout(0, pushes(P, BALANCED))).classList.add("kit-pop");
      },
    },
  ],
};
