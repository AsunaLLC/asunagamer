/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { currentUnits } from "@purrhaps/sdk/game";
import { formatQuantity } from "@purrhaps/sdk/units";
import { mascotSvg, PAW_SVG, type Tier, tierColor } from "@purrhaps/theme";
import { PASS_SCORE } from "./logic";
import { type Ranked, reviewRows } from "./score";
import { reviewTable } from "./view";

// A demo shelf (not today's puzzle), biggest first, in centimetres.
const SHELF = [
  { label: "Cat tower", cm: 150, size: 1 },
  { label: "Cardboard box", cm: 50, size: 1 / 3 },
  { label: "Food bowl", cm: 15, size: 0.1 },
  { label: "Kibble", cm: 1, size: 0.02 },
];

/** The demo shelf with its values in the player's units. */
const shelfIn = (): Ranked[] => SHELF.map(({ label, cm, size }) => ({ label, value: formatQuantity(cm, "cm", currentUnits()), size }));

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

/** Which shared score-tier colour a won/lost score shows in, for the meter. */
function tierOf(score: number): Tier {
  return score === 100 ? "purrfect" : score >= 80 ? "great" : score >= 60 ? "good" : score >= PASS_SCORE ? "cleared" : "missed";
}

export const INTRO: IntroOptions = {
  title: "Ranked",
  tagline: "Mewtex lines up eight things. Put them in order before it knocks them off the shelf.",
  rules: [
    "Put eight things in order by the measure shown at the top of the list.",
    "Drag a row up or down, or use its arrow buttons.",
    "Lock in when you're done. You get one try.",
    `The closer your order is to the real one, the higher your score. A perfect order scores 100; ${PASS_SCORE} or more clears it.`,
  ],
  demo: [
    {
      caption: "Mewtex shuffles eight things. Put them in order by the measure at the top. Here: biggest first.",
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
      caption: "Happy with it? Lock in. You get one try.",
      render(stage) {
        const wrap = scene(stage);
        wrap.appendChild(shelf([0, 2, 1, 3]));
        wrap.querySelector(".demo-head")!.appendChild(el("span", "demo-lock kit-tap", "Lock in order"));
      },
    },
    {
      caption: "Then see your order beside the real one, with every value. Purple is the right spot, orange is one spot off. This one scores 90.",
      duration: 4200,
      render(stage) {
        const table = reviewTable(reviewRows([0, 2, 1, 3], shelfIn()));
        table.classList.add("demo-review", "kit-pop");
        stage.appendChild(table);
      },
    },
    {
      caption: `The closer to the real order, the higher your score. ${PASS_SCORE} or more clears it. A perfect order scores 100.`,
      duration: 4200,
      render(stage) {
        const meter = stage.appendChild(el("div", "demo-meter"));
        const pass = meter.appendChild(el("span", "demo-pass"));
        pass.append(icon(mascotSvg("won"), "demo-icon"), `${PASS_SCORE}+ clears it`);
        pass.style.setProperty("--at", String((PASS_SCORE - 10) / 100));
        const pips = meter.appendChild(el("div", "demo-pips"));
        // One pip per 10 points, coloured like the score tiers the results show.
        for (let score = 10; score <= 100; score += 10) {
          const pip = pips.appendChild(el("i", score === PASS_SCORE ? "pass" : ""));
          pip.style.setProperty("--fill", tierColor(tierOf(score)).bgVar);
          pip.style.animationDelay = `${score * 12}ms`;
        }
        const ends = meter.appendChild(el("div", "demo-ends"));
        const top = el("span", "demo-top");
        top.append("100 perfect", icon(PAW_SVG, "demo-icon paw"));
        ends.append(el("span", "", "Score 0"), top);
      },
    },
  ],
};
