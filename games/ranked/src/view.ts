/** The finished-puzzle review: your ranking beside the answer. */
import { el } from "@purrhaps/game-kit";
import type { Mark, ReviewRow } from "./score";

const SPOKEN: Record<Mark, string> = { hit: "right spot", near: "one spot off", miss: "further off" };

function badge(off: number) {
  if (off === 0) return "✓";
  // The pick belongs further down the list (smaller) when off > 0.
  return `${off > 0 ? "↓" : "↑"}${Math.abs(off)}`;
}

function cell(label: string, value: string, className: string, badge?: HTMLElement) {
  const td = el("td", className);
  const line = td.appendChild(el("span", "review-line"));
  line.appendChild(el("span", "review-name", label));
  if (badge) line.appendChild(badge);
  td.appendChild(el("span", "review-value", value));
  return td;
}

export function reviewTable(rows: ReviewRow[], caption: string): HTMLTableElement {
  const table = el("table", "review-table");
  table.appendChild(el("caption", "review-caption", caption));
  const head = table.appendChild(el("thead")).appendChild(el("tr"));
  for (const [text, label] of [["#", "Rank"], ["You", "Your ranking"], ["Answer", "Answer"]] as const) {
    const th = head.appendChild(el("th", "", text));
    th.scope = "col";
    th.setAttribute("aria-label", label);
  }
  const body = table.appendChild(el("tbody"));
  for (const { rank, yours, answer } of rows) {
    const tr = body.appendChild(el("tr"));
    const th = tr.appendChild(el("th", "review-rank", String(rank)));
    th.scope = "row";
    const mark = el("span", "review-badge", badge(yours.off));
    mark.setAttribute("aria-hidden", "true");
    const pick = tr.appendChild(cell(yours.label, yours.value, `review-pick ${yours.mark}`, mark));
    const spoken = yours.off === 0 ? SPOKEN.hit
      : `${SPOKEN[yours.mark]}, belongs ${Math.abs(yours.off)} ${yours.off > 0 ? "lower" : "higher"}`;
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

/** The colour key under the table. */
export function reviewKey(): HTMLElement {
  const key = el("p", "review-key");
  key.setAttribute("aria-hidden", "true");
  for (const [mark, text] of [["hit", "Right spot"], ["near", "One off"], ["miss", "Further"]] as const) {
    const item = key.appendChild(el("span", "review-key-item"));
    item.append(el("i", `review-swatch ${mark}`), text);
  }
  return key;
}
