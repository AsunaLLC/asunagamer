/** The finished-puzzle view: the player's order next to the real timeline, with dates. */
import { el, onTap, verdictMark } from "@purrhaps/game-kit";
import { PLACE_VERDICT } from "@purrhaps/play/order";
import type { Entry } from "@purrhaps/play/pairs";
import { type ReviewRow, trueOrder, yourOrder } from "./logic";

const SPOKEN = { hit: "Right spot.", near: "One spot off.", miss: "Further off." } as const;

export function reviewRow(row: ReviewRow, view: "yours" | "timeline") {
  const li = el("li", `tw-row ${row.mark}`);
  li.append(el("span", "tw-slot", String(row.slot)));
  const text = li.appendChild(el("span", "tw-text"));
  text.append(el("strong", "", row.label), el("span", "tw-date", row.value));
  const where = li.appendChild(el("span", "tw-where"));
  // Paw, ~ (one spot off) or X beside the place, so the colour never stands alone.
  const mark = verdictMark(PLACE_VERDICT[row.mark]);
  const place = (label: string) => {
    const b = el("b");
    b.append(mark, label);
    return b;
  };
  if (view === "timeline") where.append(el("small", "", "you put"), place(`#${row.other}`));
  else if (row.mark === "hit") where.append(mark);
  else where.append(el("small", "", "move to"), place(`${row.other > row.slot ? "↓" : "↑"} #${row.other}`));
  const hint = view === "timeline" ? `You put it at ${row.other}.`
    : row.mark === "hit" ? "" : `Move it to ${row.other}.`;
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
  for (const [mark, text] of [["hit", "right spot"], ["near", "one spot off"], ["miss", "further off"]] as const) {
    const item = legend.appendChild(el("span"));
    item.append(el("i", `tw-swatch ${mark}`), verdictMark(PLACE_VERDICT[mark]), text);
  }

  function show(view: keyof typeof views) {
    for (const [key, button] of Object.entries(buttons)) button.setAttribute("aria-selected", String(key === view));
    slot.replaceChildren(reviewList(views[view], view));
  }
  show("timeline");
  return root;
}
