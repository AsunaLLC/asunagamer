/** DOM pieces of the fact file, shared by the game and its how-to-play demo. */
import { el, onTap } from "@purrhaps/game-kit";
import { PAW_SVG } from "@purrhaps/theme";

export function pawIcon(): HTMLElement {
  const paw = el("span", "paw-icon");
  paw.setAttribute("aria-hidden", "true");
  paw.innerHTML = PAW_SVG; // static constant from the theme
  return paw;
}

/** The file's title band: the name is redacted until the game ends. */
export function fileHead(name: string | null, description = ""): HTMLElement {
  const head = el("header", "file-head");
  head.appendChild(el("span", "file-kicker", "Fact file"));
  if (name === null) {
    const bar = head.appendChild(el("span", "redacted", "Classified"));
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", "Name redacted");
  } else {
    head.appendChild(el("h2", "file-name", name));
    if (description) head.appendChild(el("p", "file-desc", description));
  }
  return head;
}

export type RowView =
  | { kind: "closed"; label: string; locked?: boolean; onPeek?: () => void }
  | { kind: "open"; label: string; value: string; order?: number; flip?: boolean }
  /** Shown after the game: a fact the player never revealed. */
  | { kind: "unseen"; label: string; value: string };

export function fileRow(row: RowView): HTMLElement {
  const node = el("div", `file-row ${row.kind}`);
  node.appendChild(el("dt", "file-label", row.label));
  const dd = node.appendChild(el("dd", "file-cell"));
  if (row.kind === "closed") {
    const button = dd.appendChild(onTap("", "peek", () => row.onPeek?.()));
    button.appendChild(pawIcon());
    button.appendChild(el("span", "", row.locked ? "Locked" : "Reveal"));
    button.disabled = row.locked === true || !row.onPeek;
    button.setAttribute(
      "aria-label",
      row.locked ? `${row.label}: locked. Your last life is for guessing.` : `Reveal ${row.label}. Costs a life.`,
    );
    return node;
  }
  const value = dd.appendChild(el("span", `file-value${row.kind === "open" && row.flip ? " flip" : ""}`, row.value));
  value.tabIndex = -1;
  if (row.kind === "open" && row.order !== undefined) {
    const badge = dd.appendChild(el("span", "order", String(row.order)));
    badge.setAttribute("role", "img");
    badge.setAttribute("aria-label", `revealed ${row.order}${row.order === 1 ? "st" : row.order === 2 ? "nd" : row.order === 3 ? "rd" : "th"}`);
  } else if (row.kind === "unseen") {
    dd.appendChild(el("span", "unseen-tag", "not revealed"));
  }
  return node;
}

export function fileCard(head: HTMLElement, rows: RowView[], className = ""): HTMLElement {
  const card = el("section", `file ${className}`.trim());
  card.setAttribute("aria-label", "Fact file");
  card.appendChild(head);
  const list = card.appendChild(el("dl", "file-rows"));
  for (const r of rows) list.appendChild(fileRow(r));
  return card;
}
