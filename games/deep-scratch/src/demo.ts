/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { answerBox, type Found, promptCard, slotRow, wrongRow } from "./view";

// A demo list (not today's): wild cats, with made-up read counts.
const LION = { name: "Lion", views: 4_200_000, points: 2 };
const SERVAL = { name: "Serval", views: 610_000, points: 12 };
const MARGAY = { name: "Margay", views: 180_000, points: 20 };

function slots(stage: HTMLElement, found: (Found | null)[], pop = -1) {
  const list = stage.appendChild(el("ol", "slots demo-slots"));
  found.forEach((f, i) => {
    const row = list.appendChild(slotRow(i + 1, f, f === null && (i === 0 || found[i - 1] !== null)));
    if (i === pop) row.classList.add("kit-pop");
  });
  return list;
}

function typed(stage: HTMLElement, text: string) {
  const box = answerBox(() => undefined);
  box.node.classList.add("demo-answer");
  box.input.value = text;
  box.input.readOnly = true;
  box.input.tabIndex = -1;
  box.button.tabIndex = -1;
  box.button.classList.add("kit-tap");
  stage.appendChild(box.node);
}

export const INTRO: IntroOptions = {
  title: "Deep Scratch",
  tagline: "Name five answers. The less-read, the more they score.",
  rules: [
    "Mewtex names a category. Type five answers that fit it.",
    "Each answer scores 2 to 20 points: the fewer people read its English Wikipedia article last year, the more it's worth.",
    "The least-read answers are deep cuts worth 20. Five deep cuts make a perfect 100.",
    "You have 8 tries. Each answer you submit uses one, so a wrong answer wastes a try. Typos, repeats and near misses (a territory instead of a country) are free.",
    "Name at least one answer to clear the puzzle. Your score is the points you name.",
  ],
  demo: [
    {
      caption: "Mewtex names a list. Name five answers that fit it.",
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(promptCard("Wild cats", "Demo list", 40)).classList.add("kit-pop");
        slots(col, [null, null]);
      },
    },
    {
      caption: "Type an answer and submit it. Famous answers score few points.",
      duration: 3400,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        typed(col, "Lion");
        slots(col, [LION, null], 0);
      },
    },
    {
      caption: "The fewer people read its Wikipedia article, the more it scores. The least-read are deep cuts worth 20.",
      duration: 4200,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        slots(col, [LION, SERVAL, MARGAY], 2);
      },
    },
    {
      caption: "A wrong answer wastes a try. Typos, repeats and near misses are free.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        const lives = createLives(8);
        lives.update(4);
        lives.node.setAttribute("aria-hidden", "true");
        col.appendChild(lives.node).classList.add("demo-lives");
        col.appendChild(el("p", "running", "4 tries left"));
        const list = col.appendChild(el("ul", "wrongs"));
        list.appendChild(wrongRow("Hyena", "isn't a cat")).classList.add("kit-pop");
      },
    },
    {
      caption: "Name one to clear it. Five deep cuts make a perfect 100.",
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        const big = col.appendChild(el("p", "review-big kit-pop"));
        big.appendChild(el("b", "", "100"));
        big.appendChild(el("span", "", "/100 points"));
        const row = col.appendChild(el("div", "demo-cuts"));
        for (let i = 0; i < 5; i++) {
          const cut = row.appendChild(el("span", "demo-cut kit-pop"));
          cut.style.animationDelay = `${200 + i * 120}ms`;
        }
      },
    },
  ],
};
