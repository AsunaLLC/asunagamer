/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { PAR } from "./logic";
import { answerRow, createScale, shapeIcon } from "./view";

// Demo weights (never a real puzzle): circle 3, triangle 1, square 4, diamond 5, star 2.
export const DEMO_WEIGHTS = [3, 1, 4, 5, 2];

function scaleScene(left: number[], right: number[], tilt: "left" | "right" | "level", from = "level" as typeof tilt) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-scale"));
    const scale = createScale();
    wrap.appendChild(scale.node);
    scale.set(left, right, from);
    // A scene that tips is a weighing: it ends with the result under the scale.
    if (tilt !== from) setTimeout(() => scale.set(left, right, tilt, true), 700);
  };
}

/** The walkthrough, with the number of tries this puzzle gives. */
export function introFor(tries: number): IntroOptions {
  const purrfect = tries > PAR ? `finish in ${PAR} or fewer for a Purrfect` : "any win is a Purrfect";
  return {
    title: "Tip the Scale",
    tagline: "Five shapes, five secret weights, one balance scale.",
    rules: [
      "The five shapes weigh 1, 2, 3, 4 and 5: one weight each.",
      "Put shapes on the pans and weigh them: the heavier side drops.",
      "When you know every weight, submit your answer. You only hear right or wrong.",
      `A weighing uses 1 try and a wrong answer uses 3. You have ${tries}: ${purrfect}.`,
    ],
    demo: [
      {
        caption: "Five shapes. Each weighs 1, 2, 3, 4 or 5, and no two weigh the same.",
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
        caption: "Weigh: the heavier side drops. The shapes stay put until you move one or tap Clear pans.",
        duration: 3200,
        render: scaleScene([0], [1], "left"),
      },
      {
        caption: "Weigh groups too. Circle + triangle balances the square, so square = circle + triangle.",
        duration: 3800,
        render: scaleScene([0, 1], [2], "level", "right"),
      },
      {
        caption: "Then give every shape a weight and submit. A wrong answer only says Wrong, so weigh until you're sure.",
        duration: 4200,
        render(stage) {
          const list = stage.appendChild(el("ol", "log demo-log"));
          list.appendChild(answerRow([3, 2, 4, 5, 1], false, 3)).classList.add("kit-pop");
        },
      },
      {
        caption: `Each weighing uses a try, a wrong answer three. You have ${tries} tries; ${purrfect}.`,
        render(stage) {
          const lives = createLives(tries);
          lives.update(Math.min(3, tries));
          const col = stage.appendChild(el("div", "demo-col"));
          col.appendChild(lives.node).classList.add("demo-lives");
          col.appendChild(el("p", "tries-left", `${Math.min(3, tries)} tries left`));
        },
      },
    ],
  };
}
