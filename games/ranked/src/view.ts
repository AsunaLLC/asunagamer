/** The finished-puzzle review: your ranking beside the answer. */
import { el, verdictMark } from "@purrhaps/game-kit";
import { PLACE_VERDICT } from "@purrhaps/play/order";
import type { Mark, ReviewRow } from "./score";

const SPOKEN: Record<Mark, string> = { hit: "right spot", near: "one spot off", miss: "further off" };
const KEY: Record<Mark, string> = { hit: "Right spot", near: "One spot off", miss: "Further off" };

/** A paw, or ~ / X and where to move the pick: "↓ #5" when it belongs lower down the list. */
function badge(rank: number, off: number, mark: Mark) {
  const node = el("span", "review-badge");
  node.append(verdictMark(PLACE_VERDICT[mark]));
  if (off !== 0) node.append(`${off > 0 ? "↓" : "↑"} #${rank + off}`);
  return node;
}

function cell(label: string, value: string, className: string, badge?: HTMLElement) {
  const td = el("td", className);
  const line = td.appendChild(el("span", "review-line"));
  line.appendChild(el("span", "review-name", label));
  if (badge) line.appendChild(badge);
  td.appendChild(el("span", "review-value", value));
  return td;
}

export function reviewTable(rows: ReviewRow[]): HTMLTableElement {
  const table = el("table", "review-table");
  // A label, not a hidden <caption>: a caption still takes a border-spacing row.
  table.setAttribute("aria-label", "Your order beside the real order");
  const head = table.appendChild(el("thead")).appendChild(el("tr"));
  for (const [text, label] of [["#", "Rank"], ["Your order", "Your order"], ["Real order", "Real order"]] as const) {
    const th = head.appendChild(el("th", "", text));
    th.scope = "col";
    th.setAttribute("aria-label", label);
  }
  const body = table.appendChild(el("tbody"));
  for (const { rank, yours, answer } of rows) {
    const tr = body.appendChild(el("tr"));
    const th = tr.appendChild(el("th", "review-rank", String(rank)));
    th.scope = "row";
    const mark = badge(rank, yours.off, yours.mark);
    mark.setAttribute("aria-hidden", "true");
    const pick = tr.appendChild(cell(yours.label, yours.value, `review-pick ${yours.mark}`, mark));
    const spoken = yours.off === 0 ? SPOKEN.hit : `${SPOKEN[yours.mark]}, move it to ${rank + yours.off}`;
    pick.appendChild(el("span", "review-sr", `, ${spoken}`));
    const truth = tr.appendChild(cell(answer.label, answer.value, "review-truth"));
    if (answer.size !== undefined) {
      const bar = truth.appendChild(el("span", "review-bar"));
      bar.setAttribute("aria-hidden", "true");
      bar.style.setProperty("--size", String(answer.size));
    }
  }
  return table;
}

/** The key under the table: what the colours and arrows mean. */
export function reviewKey(): HTMLElement {
  const key = el("p", "review-key");
  key.setAttribute("aria-hidden", "true");
  for (const mark of ["hit", "near", "miss"] as const) {
    const item = key.appendChild(el("span", "review-key-item"));
    item.append(el("i", `review-swatch ${mark}`), verdictMark(PLACE_VERDICT[mark]), KEY[mark]);
  }
  const arrow = key.appendChild(el("span", "review-key-item"));
  arrow.append(el("b", "", "↓ #5"), "move to #5");
  return key;
}
