/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { PAW_SVG } from "@purrhaps/theme";
import { formatDate, PASS_SCORE, trueOrder, yourOrder } from "./logic";
import { reviewList } from "./review";

// Demo milestones (never in a real puzzle), in true order.
const DEMO = [
  ["1969-07-20", "Apollo 11 lands"],
  ["1977-05-25", "Star Wars opens"],
  ["1980-05-22", "Pac-Man hits arcades"],
  ["1985-09-13", "Super Mario Bros."],
].map(([date, label]) => ({ label: label!, value: formatDate(date!) }));

/** The same cards the game draws while you sort. */
function board(stage: HTMLElement, order: number[], pop = false) {
  const wrap = stage.appendChild(el("div", "ordering tw-demo"));
  const list = wrap.appendChild(el("ol"));
  const rows = order.map((id, i) => {
    const li = list.appendChild(el("li"));
    if (pop) {
      li.classList.add("kit-pop");
      li.style.animationDelay = `${i * 110}ms`;
    }
    const card = li.appendChild(el("div", "order-card"));
    const moves = el("span", "order-moves");
    moves.append(el("span", "order-move", "↑"), el("span", "order-move", "↓"));
    card.append(el("span", "rank", String(i + 1)), el("span", "order-grip", "⠿"),
      el("span", "order-label", DEMO[id]!.label), moves);
    return li;
  });
  return { wrap, rows };
}

/** Slide row `from` one slot up past its neighbour, then settle on `after`. */
function slideUp(stage: HTMLElement, before: number[], from: number, after: number[], cue: "drag" | "button") {
  const { wrap, rows } = board(stage, before);
  const moving = rows[from]!;
  moving.querySelector(cue === "drag" ? ".order-grip" : ".order-move")!.classList.add("kit-tap");
  setTimeout(() => {
    moving.classList.add("dragging", "tw-up");
    rows[from - 1]!.classList.add("tw-down");
  }, 900);
  setTimeout(() => {
    wrap.remove();
    board(stage, after);
  }, 2000);
}

export const INTRO: IntroOptions = {
  title: "Time Warp",
  tagline: "Eight milestones, one shot at the right order.",
  rules: [
    "Sort eight milestones from earliest at the top to latest at the bottom.",
    "Drag a card to move it, or use its arrow buttons.",
    "Lock in when you're done. You get one try.",
    `The closer your order is to the real one, the higher your score. A perfect order scores 100; ${PASS_SCORE} or more beats Mewtex.`,
    "Then see the real dates and where each one belonged.",
  ],
  demo: [
    {
      caption: "Eight milestones arrive shuffled. Earliest goes on top.",
      render(stage) {
        board(stage, [2, 0, 3, 1], true);
      },
    },
    {
      caption: "Drag a card up or down. The others slide out of its way.",
      duration: 3400,
      render(stage) {
        slideUp(stage, [2, 0, 3, 1], 1, [0, 2, 3, 1], "drag");
      },
    },
    {
      caption: "Prefer tapping? The arrow buttons move a card one spot.",
      duration: 3400,
      render(stage) {
        slideUp(stage, [0, 2, 3, 1], 3, [0, 2, 1, 3], "button");
      },
    },
    {
      caption: "Happy with it? Lock in. You get one try.",
      render(stage) {
        const col = stage.appendChild(el("div", "tw-demo-col"));
        const lives = col.appendChild(el("span", "lives tw-demo-tries"));
        lives.appendChild(el("span")).innerHTML = PAW_SVG; // static SVG from the theme
        lives.append("1 try");
        col.appendChild(el("span", "tw-demo-lock kit-tap", "Lock in order"));
      },
    },
    {
      caption: "Then the real timeline appears, with dates. Purple is the right spot, orange is one spot off.",
      duration: 4000,
      render(stage) {
        const wrap = stage.appendChild(el("div", "tw-demo tw-review"));
        wrap.appendChild(reviewList(trueOrder([0, 2, 1, 3], DEMO), "timeline")).classList.add("kit-pop");
      },
    },
    {
      caption: "Flip to your order to see where to move each one.",
      duration: 3400,
      render(stage) {
        const wrap = stage.appendChild(el("div", "tw-demo tw-review"));
        wrap.appendChild(reviewList(yourOrder([0, 2, 1, 3], DEMO), "yours")).classList.add("kit-pop");
      },
    },
    {
      caption: `The closer to the real order, the higher your score. ${PASS_SCORE} or more beats Mewtex. A perfect order scores 100.`,
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "tw-demo-col"));
        col.appendChild(el("p", "tw-summary")).append(el("strong", "", "Score 80"));
        col.style.setProperty("--pass", `${PASS_SCORE}%`);
        const meter = col.appendChild(el("div", "tw-meter"));
        meter.appendChild(el("i", "tw-meter-fill")).style.width = "80%";
        const scale = col.appendChild(el("div", "tw-meter-scale"));
        scale.append(el("span", "", "0"), el("span", "tw-pass", `${PASS_SCORE}+ beats Mewtex`), el("span", "", "100"));
      },
    },
  ],
};
