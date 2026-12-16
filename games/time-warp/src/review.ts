/** The finished-puzzle view: the player's order next to the real timeline, with dates. */
import { el, onTap } from "@purrhaps/game-kit";
import type { Entry } from "@purrhaps/play/pairs";
import { PASS_PAIRS, type ReviewRow, scoreOrder, TOTAL_PAIRS, trueOrder, yourOrder } from "./logic";

const SPOKEN = { hit: "Spot on.", near: "One slot off.", miss: "Further off." } as const;
const CHECK_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function reviewRow(row: ReviewRow, view: "yours" | "timeline") {
  const li = el("li", `tw-row ${row.mark}`);
  li.append(el("span", "tw-slot", String(row.slot)));
  const text = li.appendChild(el("span", "tw-text"));
  text.append(el("strong", "", row.label), el("span", "tw-date", row.value));
  const where = li.appendChild(el("span", "tw-where"));
  if (view === "timeline") where.textContent = `you #${row.other}`;
  else if (row.mark === "hit") where.innerHTML = CHECK_SVG; // static markup
  else where.textContent = `${row.other > row.slot ? "↓" : "↑"} #${row.other}`;
  const hint = view === "timeline" ? `You put it at ${row.other}.`
    : row.mark === "hit" ? "" : `Belongs at ${row.other}.`;
  li.setAttribute("aria-label", `${row.slot}. ${row.label}, ${row.value}. ${SPOKEN[row.mark]} ${hint}`.trim());
  return li;
}

export function reviewList(rows: ReviewRow[], view: "yours" | "timeline") {
  const list = el("ol", "tw-list");
  list.append(...rows.map((row) => reviewRow(row, view)));
  return list;
}

export function renderReview(order: readonly number[], entries: readonly Entry[]) {
  const root = el("section", "tw-review");
  root.setAttribute("aria-label", "Your result");
  const { pairs } = scoreOrder(order);
  const summary = root.appendChild(el("p", "tw-summary"));
  summary.append(el("strong", "", `${pairs}/${TOTAL_PAIRS}`), " pairs in purrfect order");
  summary.append(el("span", "tw-bar", `${PASS_PAIRS}+ beats Mewtex. All ${TOTAL_PAIRS} is purrfect.`));

  const tabs = root.appendChild(el("div", "tw-tabs"));
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Order to show");
  const views = { yours: yourOrder(order, entries), timeline: trueOrder(order, entries) };
  const buttons = {
    timeline: onTap("Real timeline", "tw-tab", () => show("timeline")),
    yours: onTap("Your order", "tw-tab", () => show("yours")),
  };
  for (const button of Object.values(buttons)) button.setAttribute("role", "tab");
  tabs.append(buttons.timeline, buttons.yours);
  const slot = root.appendChild(el("div"));

  const legend = root.appendChild(el("p", "tw-legend"));
  for (const [mark, text] of [["hit", "spot on"], ["near", "one off"], ["miss", "further"]] as const) {
    const item = legend.appendChild(el("span"));
    item.append(el("i", `tw-swatch ${mark}`), text);
  }

  function show(view: keyof typeof views) {
    for (const [key, button] of Object.entries(buttons)) button.setAttribute("aria-selected", String(key === view));
    slot.replaceChildren(reviewList(views[view], view));
  }
  show("timeline");
  return root;
}
