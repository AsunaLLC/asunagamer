/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { mascotSvg, PAW_SVG } from "@purrhaps/theme";
import { PASS_OUT_OF_PLACE } from "./logic";
import { type Ranked, reviewRows } from "./score";
import { reviewTable } from "./view";

// A demo shelf (not today's puzzle), biggest first.
const SHELF: Ranked[] = [
  { label: "Cat tower", value: "150 cm", size: 1 },
  { label: "Cardboard box", value: "50 cm", size: 1 / 3 },
  { label: "Food bowl", value: "15 cm", size: 0.1 },
  { label: "Kibble", value: "1 cm", size: 0.02 },
];

/** Cards that look like the real list. `moves[i]` adds classes to row `i`. */
function shelf(order: number[], moves: Record<number, string> = {}) {
  const list = el("ol", "demo-list");
  order.forEach((id, i) => {
    const li = list.appendChild(el("li"));
    const card = li.appendChild(el("div", "order-card"));
    card.append(el("span", "rank", String(i + 1)), el("span", "order-grip", "⠿"), el("span", "order-label", SHELF[id]!.label));
    const arrows = card.appendChild(el("span", "order-moves"));
    arrows.append(el("span", "order-move demo-up-btn", "↑"), el("span", "order-move demo-down-btn", "↓"));
    if (moves[i]) li.classList.add(...moves[i].split(" "));
  });
  return list;
}

function scene(stage: HTMLElement) {
  const wrap = stage.appendChild(el("div", "ordering demo-order"));
  wrap.appendChild(el("div", "demo-head")).appendChild(el("p", "demo-title", "Biggest first"));
  return wrap;
}

/** Redraw the list in `wrap` after `ms`; harmless once the step has moved on. */
function later(wrap: HTMLElement, ms: number, draw: () => HTMLElement) {
  setTimeout(() => wrap.querySelector(".demo-list")?.replaceWith(draw()), ms);
}

function icon(svg: string, className: string) {
  const span = el("span", className);
  span.innerHTML = svg; // static SVG from the theme
  span.setAttribute("aria-hidden", "true");
  return span;
}

export const INTRO: IntroOptions = {
  title: "Ranked",
  tagline: "Mewtex lines up eight things. Put them in order before it knocks them off the shelf.",
  rules: [
    "Rank eight things by today's measure, shown above the shelf.",
    "Drag a row up or down, or use its arrow buttons.",
    "Lock in once. Your score is how many are out of place: the fewest you'd have to move to fix the order.",
    `${PASS_OUT_OF_PLACE} or fewer out of place beats Mewtex. None is purrfect.`,
  ],
  demo: [
    {
      caption: "Mewtex shuffles a shelf. Rank it by the measure on top. Here it's planets, largest first.",
      render(stage) {
        const list = scene(stage).appendChild(shelf([2, 0, 3, 1]));
        list.querySelectorAll("li").forEach((li, i) => {
          li.classList.add("kit-pop");
          li.style.animationDelay = `${i * 120}ms`;
        });
      },
    },
    {
      caption: "Drag a row up or down. The others slide out of the way.",
      duration: 3200,
      render(stage) {
        const wrap = scene(stage);
        wrap.appendChild(shelf([2, 0, 3, 1], { 0: "demo-down", 1: "dragging demo-up" }));
        wrap.querySelectorAll(".order-grip")[1]?.classList.add("kit-tap");
        later(wrap, 1500, () => shelf([0, 2, 3, 1]));
      },
    },
    {
      caption: "Or tap the arrows to move a row one spot.",
      duration: 3200,
      render(stage) {
        const wrap = scene(stage);
        wrap.appendChild(shelf([0, 2, 3, 1]));
        wrap.querySelectorAll(".demo-up-btn")[3]?.classList.add("kit-tap");
        later(wrap, 1300, () => shelf([0, 2, 1, 3], { 2: "kit-pop" }));
      },
    },
    {
      caption: "Happy with it? Lock in. You only get one go.",
      render(stage) {
        const wrap = scene(stage);
        wrap.appendChild(shelf([0, 2, 1, 3]));
        wrap.querySelector(".demo-head")!.appendChild(el("span", "demo-lock kit-tap", "Lock in order"));
      },
    },
    {
      caption: "Then check your ranking beside the answer. 5 of these 6 pairs are in order.",
      duration: 4200,
      render(stage) {
        const table = reviewTable(reviewRows([0, 2, 1, 3], SHELF), "1 out of place");
        table.classList.add("demo-review", "kit-pop");
        stage.appendChild(table);
      },
    },
    {
      caption: `Count the ones you'd have to move. ${PASS_OUT_OF_PLACE} or fewer beats Mewtex. None is purrfect.`,
      duration: 4200,
      render(stage) {
        const meter = stage.appendChild(el("div", "demo-meter"));
        const pass = meter.appendChild(el("span", "demo-pass"));
        pass.append(icon(mascotSvg("won"), "demo-icon"), `${PASS_OUT_OF_PLACE} or fewer beats Mewtex`);
        pass.style.setProperty("--at", String((8 - PASS_OUT_OF_PLACE) / 8));
        const pips = meter.appendChild(el("div", "demo-pips"));
        // Eight on the shelf: five in order is the pass line, all eight is purrfect.
        for (let i = 1; i <= 8; i++) {
          const pip = pips.appendChild(el("i", i > 8 - PASS_OUT_OF_PLACE ? "bonus" : i === 8 - PASS_OUT_OF_PLACE ? "pass" : ""));
          pip.style.animationDelay = `${i * 140}ms`;
        }
        const ends = meter.appendChild(el("div", "demo-ends"));
        const top = el("span", "demo-top");
        top.append("0 out of place", icon(PAW_SVG, "demo-icon paw"));
        ends.append(el("span", "", "8 out of place"), top);
      },
    },
  ],
};
