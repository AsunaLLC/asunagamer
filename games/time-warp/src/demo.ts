/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { PAW_SVG } from "@purrhaps/theme";
import { formatDate, trueOrder } from "./logic";
import { reviewList } from "./review";

// Demo milestones (never in a real puzzle), in true order.
const DEMO = [
  ["1969-07-20", "Apollo 11 lands"],
  ["1977-05-25", "Star Wars opens"],
  ["1980-05-22", "Pac-Man hits arcades"],
  ["1985-09-13", "Super Mario Bros."],
].map(([date, label]) => ({ label: label!, value: formatDate(date!) }));

const ARROW_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10.5V2M2.5 5.5 6 2l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The same cards the game draws while you sort. */
function board(stage: HTMLElement, order: number[], pop = false, clues?: Record<number, "up" | "down">) {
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
    const label = el("span", "order-label", DEMO[id]!.label);
    const grip = el("span", "order-grip", "⠿");
    const clue = clues?.[id];
    if (clue) {
      card.classList.add("miss");
      grip.className = `order-grip order-dir ${clue}`;
      grip.innerHTML = ARROW_SVG; // static SVG
    } else if (clues && id === i) card.classList.add("hit");
    card.append(el("span", "rank", String(i + 1)), grip, label, moves);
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
  tagline: "Eight milestones, two shots at the right order.",
  rules: [
    "Sort eight milestones from earliest at the top to latest at the bottom.",
    "Drag a card to move it, or use its arrow buttons, then submit.",
    "Right on the first submission scores 100.",
    "Not quite? Each card in the wrong place gets an arrow pointing the way it belongs, until you move it past where it was. You get one more submission.",
    "Right on the second scores 85, 70 or 50, depending on how close your first order was.",
    "Still wrong after that? 6 or more of the 8 in the right spot scores 30.",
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
      caption: "Happy with it? Submit. Right the first time scores 100.",
      render(stage) {
        const col = stage.appendChild(el("div", "tw-demo-col"));
        const lives = col.appendChild(el("span", "lives tw-demo-tries"));
        lives.appendChild(el("span")).innerHTML = PAW_SVG; // static SVG from the theme
        lives.append("2 tries");
        col.appendChild(el("span", "tw-demo-lock kit-tap", "Submit order"));
      },
    },
    {
      caption: "Not quite? Cards in the wrong place get an arrow pointing the way they belong. Fix them and submit again.",
      duration: 4200,
      render(stage) {
        board(stage, [0, 2, 1, 3], true, { 2: "down", 1: "up" });
      },
    },
    {
      caption: "Then the real timeline appears, with dates.",
      duration: 3600,
      render(stage) {
        const wrap = stage.appendChild(el("div", "tw-demo tw-review"));
        wrap.appendChild(reviewList(trueOrder([0, 1, 2, 3], DEMO), "timeline")).classList.add("kit-pop");
      },
    },
  ],
};
