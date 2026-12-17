/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { type Article, letter } from "./logic";

const ICONS = {
  check: `<path d="M5 12.5l4.5 4.5L19 7.5"/>`,
  cross: `<path d="M7 7l10 10M17 7L7 17"/>`,
} as const;

/** A small stroked icon. Built only from the constants above. */
export function icon(name: keyof typeof ICONS, className = "icon"): HTMLElement {
  const span = el("span", className);
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

/** The numbered headings of one article, like Wikipedia's contents box. */
export function tocList(article: Article): HTMLOListElement {
  const list = el("ol", "toc");
  for (const s of article.sections) {
    const row = list.appendChild(el("li", s.number.includes(".") ? "toc-row sub" : "toc-row"));
    row.appendChild(el("span", "toc-num", s.number));
    row.appendChild(el("span", "toc-text", s.text));
  }
  return list;
}

/**
 * The same contents, compact enough for six cards on one phone screen: one line per heading, with its
 * subheadings inline in brackets ("2 Career (Health, Public image)").
 */
export function tocFlow(article: Article): HTMLOListElement {
  const list = el("ol", "toc-flow");
  let current: HTMLElement | null = null;
  let subs: HTMLElement | null = null;
  for (const s of article.sections) {
    if (!s.number.includes(".") || !current) {
      current = list.appendChild(el("li", "toc-top"));
      current.appendChild(el("span", "toc-num", s.number.split(".")[0]));
      current.appendChild(el("span", "toc-text", s.text));
      subs = null;
    } else {
      subs ??= current.appendChild(el("ol", "toc-subs"));
      subs.appendChild(el("li", "", s.text));
    }
  }
  return list;
}

/** A title tag: the thing players drag onto a card. */
export function titleTag(title: string, article: number): HTMLButtonElement {
  const b = el("button", "tag", title);
  b.type = "button";
  b.dataset.placeItem = String(article);
  return b;
}

/** Where a title goes on a card that doesn't have one yet. */
export function emptySlot(list: number): HTMLButtonElement {
  const b = el("button", "slot", "Drop a title here");
  b.type = "button";
  b.setAttribute("aria-label", `Card ${letter(list)}: no title yet`);
  return b;
}

/** A card's header: its letter, then its title slot (a tag, an empty slot, or the revealed title). */
export function cardHead(list: number, slot: HTMLElement): HTMLElement {
  const head = el("div", "card-head");
  head.appendChild(el("span", "card-letter", letter(list)));
  head.appendChild(slot);
  return head;
}

/** The revealed article title, for the results review. */
export function revealedTitle(title: string, right: boolean): HTMLElement {
  const t = el("span", "card-title");
  t.appendChild(el("span", "", title));
  t.appendChild(icon(right ? "check" : "cross", "icon card-mark"));
  return t;
}

/** Which title this card had at each check. With `truth`, each is marked right or wrong (the review). */
export function triedList(titles: string[], truth?: string): HTMLElement {
  const list = el("ol", "tried");
  list.setAttribute("aria-label", "Your checks");
  list.appendChild(el("li", "tried-label", "Checked:")).setAttribute("aria-hidden", "true");
  titles.forEach((t, i) => {
    const right = truth !== undefined && t === truth;
    const li = list.appendChild(el("li", truth === undefined ? "" : right ? "hit" : "miss"));
    if (truth !== undefined) li.appendChild(icon(right ? "check" : "cross"));
    li.appendChild(el("b", "", String(i + 1)));
    li.appendChild(el("span", "", t));
    li.setAttribute("aria-label", `Check ${i + 1}: ${t}${truth === undefined ? "" : right ? ", right" : ", wrong"}`);
  });
  return list;
}

/** One check in the log: its number and how many cards were right. */
export function pounceChip(n: number, hits: number, total: number): HTMLElement {
  const chip = el("li", hits === total ? "pounce-chip hit" : "pounce-chip");
  chip.appendChild(el("b", "", String(n)));
  chip.appendChild(el("span", "", `${hits}/${total} right`));
  chip.setAttribute("aria-label", `Check ${n}: ${hits} of ${total} right`);
  return chip;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Dates read the same everywhere ("2026-11-19" is "19 Nov 2026"), with no locale or time zone. */
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1] ?? ""} ${y}`;
}

/** Attribution for one article's headings. Plain text: the sandbox can't open links. */
export function creditLine(article: Article): string {
  return `“${article.title}”, Wikipedia, revision ${article.revision} of ${formatDate(article.date)} (en.wikipedia.org/w/index.php?oldid=${article.revision})`;
}
