/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { markAnswer } from "./logic";
import { answerRow, createScale, shapeIcon } from "./view";

// Demo weights (not today's puzzle): circle 3, triangle 1, square 4, diamond 6, star 2.
const DEMO_WEIGHTS = [3, 1, 4, 6, 2];

function scaleScene(left: number[], right: number[], tilt: "left" | "right" | "level", from = "level" as typeof tilt) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-scale"));
    const scale = createScale();
    wrap.appendChild(scale.node);
    scale.set(left, right, from);
    if (tilt !== from) setTimeout(() => scale.set(left, right, tilt), 700);
  };
}

export const INTRO: IntroOptions = {
  title: "Tip the Scale",
  tagline: "Five shapes, five secret weights, one balance scale.",
  rules: [
    "Each shape weighs a different whole number from 1 to 6. One number is left over.",
    "Put shapes on the pans and weigh them: the heavier side drops.",
    "When you know every weight, submit your answer. Purple is right, orange is off by one.",
    "Each weighing and each answer costs a paw. Crack it within 4 for a Purrfect.",
  ],
  demo: [
    {
      caption: "Five shapes, each with a secret weight from 1 to 6.",
      render(stage) {
        const row = stage.appendChild(el("div", "demo-tray"));
        for (let i = 0; i < 5; i++) {
          const cell = row.appendChild(el("div", "demo-shape kit-pop"));
          cell.style.animationDelay = `${i * 120}ms`;
          cell.appendChild(shapeIcon(i));
          cell.appendChild(el("b", "", "?"));
        }
      },
    },
    {
      caption: "Tap a shape to put it on the left pan. Tap again to move it right.",
      render(stage) {
        const wrap = stage.appendChild(el("div", "demo-col"));
        scaleScene([0], [1], "level")(wrap);
        const tray = wrap.appendChild(el("div", "demo-tray small"));
        [0, 1].forEach((i) => {
          const cell = tray.appendChild(el("div", "demo-shape kit-tap"));
          cell.appendChild(shapeIcon(i));
          cell.appendChild(el("b", "", i === 0 ? "L" : "R"));
        });
      },
    },
    {
      caption: "Weigh: the heavier side drops. The circle outweighs the triangle.",
      duration: 3200,
      render: scaleScene([0], [1], "left"),
    },
    {
      caption: "Weigh groups too. Circle + triangle balances the square, so square = circle + triangle.",
      duration: 3800,
      render: scaleScene([0, 1], [2], "level", "right"),
    },
    {
      caption: "Then give every shape a weight and submit. Orange means off by one.",
      duration: 3600,
      render(stage) {
        const guess = [3, 2, 4, 5, 1];
        const list = stage.appendChild(el("ol", "log demo-log"));
        list.appendChild(answerRow(guess, markAnswer(guess, DEMO_WEIGHTS), 5)).classList.add("kit-pop");
      },
    },
    {
      caption: "Every weighing and answer costs a paw. Solve it with paws to spare.",
      render(stage) {
        const lives = createLives(10);
        lives.update(4);
        stage.appendChild(el("div", "demo-col")).appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
