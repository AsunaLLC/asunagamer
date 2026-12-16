/** Drawing helpers shared by the game and its how-to-play demo. */
import { el, onTap } from "@purrhaps/game-kit";
import type { Card, Grade, Question } from "./logic";

/** Static SVG marks. Built only from these constants, never from puzzle text. */
export const ICON = {
  yes: `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  no: `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  lock: `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`,
  /** Three claw marks across a scratched-out card. */
  scratch: `<svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g fill="none" stroke-linecap="round"><path class="claw" d="M18 52 L46 6"/><path class="claw" d="M38 56 L66 8"/><path class="claw" d="M58 54 L86 10"/></g></svg>`,
} as const;

export type CardState = "standing" | "out" | "found" | "revealed";

export interface CardView {
  node: HTMLLIElement;
  /** `preview` is this card's answer to the scan being previewed, if any. */
  set(state: CardState, preview: boolean | null): void;
}

export function cardView(card: Card): CardView {
  const node = el("li", "card");
  node.appendChild(el("span", "card-name", card.name));
  node.appendChild(el("span", "card-year", String(card.facts.year ?? "")));
  const tag = node.appendChild(el("span", "card-tag"));
  const scratch = node.appendChild(el("span", "card-scratch"));
  scratch.innerHTML = ICON.scratch;
  let last = "";
  return {
    node,
    set(state, preview) {
      const key = `${state}:${preview}`;
      if (key === last) return;
      last = key;
      node.dataset.state = state;
      node.dataset.preview = preview === null ? "" : preview ? "yes" : "no";
      tag.innerHTML = preview === null ? "" : preview ? ICON.yes : ICON.no;
      const said = preview === null ? "" : preview ? ", says yes" : ", says no";
      const where = state === "out" ? ", scratched out" : state === "found" ? ", the hidden film" : state === "revealed" ? ", the hidden film" : "";
      node.setAttribute("aria-label", `${card.name}, ${card.facts.year}${where}${said}`);
    },
  };
}

export type ChipState = "ready" | "selected" | "useless" | "locked" | "yes" | "no";

export interface ChipView {
  node: HTMLButtonElement;
  set(state: ChipState): void;
}

export function chipView(q: Question, onPick: () => void, text = q.label): ChipView {
  const node = onTap("", "chip", onPick);
  const icon = node.appendChild(el("span", "chip-icon"));
  node.appendChild(el("span", "chip-label", text));
  let last: ChipState | null = null;
  return {
    node,
    set(state) {
      if (state === last) return;
      last = state;
      node.dataset.state = state;
      node.setAttribute("aria-pressed", String(state === "selected"));
      node.disabled = state !== "ready" && state !== "selected";
      icon.innerHTML = state === "yes" ? ICON.yes : state === "no" ? ICON.no : state === "locked" ? ICON.lock : "";
      const why: Record<ChipState, string> = {
        ready: "",
        selected: ", previewing",
        useless: ", can't split the films left",
        locked: `, locked: ${q.group} already scanned`,
        yes: ", Mewtex said yes",
        no: ", Mewtex said no",
      };
      node.setAttribute("aria-label", `${q.text}${why[state]}`);
    },
  };
}

/** The leading words every label shares ("Before " in "Before 1960", "Before 1970"), or "". */
export function sharedStem(labels: string[]): string {
  const first = labels[0];
  if (!first || labels.length < 2) return "";
  for (let end = first.lastIndexOf(" "); end > 0; end = first.lastIndexOf(" ", end - 1)) {
    const stem = first.slice(0, end + 1);
    if (labels.every((l) => l.startsWith(stem) && l.length > stem.length)) return stem;
  }
  return "";
}

/** One row of scans for a group. A shared label stem moves into the row label so the chips stay short. */
export function groupRow(group: string, qs: Question[], onPick: (q: Question) => void): { node: HTMLElement; chips: ChipView[] } {
  const node = el("div", "scan-group");
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", `${group} scans`);
  const name = node.appendChild(el("span", "scan-group-name"));
  name.appendChild(el("b", "", group));
  const stem = sharedStem(qs.map((q) => q.label));
  if (stem) name.appendChild(el("span", "scan-group-stem", stem.trim()));
  const wrap = node.appendChild(el("div", "scan-chips"));
  const chips = qs.map((q) => {
    const chip = chipView(q, () => onPick(q), q.label.slice(stem.length));
    wrap.appendChild(chip.node);
    return chip;
  });
  return { node, chips };
}

const GRADE_TEXT: Record<Grade, string> = { hit: "Sharp", near: "Lucky", miss: "Costly" };

/** One row of the results review: a scan, its answer, what it scratched. */
export function reviewRow(
  n: number,
  q: Question,
  said: boolean,
  scratched: string[],
  left: number,
  grade: Grade | null,
): HTMLLIElement {
  const row = el("li", "review-row");
  row.appendChild(el("span", "review-n", String(n)));
  const body = row.appendChild(el("div", "review-body"));
  const head = body.appendChild(el("div", "review-head"));
  head.appendChild(el("span", "review-q", q.text));
  const answer = head.appendChild(el("span", `review-said ${said ? "yes" : "no"}`));
  answer.innerHTML = said ? ICON.yes : ICON.no;
  answer.appendChild(el("span", "", said ? "Yes" : "No"));
  const list = scratched.join(", ");
  const detail = scratched.length ? `Scratched ${scratched.length}: ${list}${list.endsWith(".") ? "" : "."}` : "Scratched none.";
  body.appendChild(el("p", "review-detail", `${detail} ${left} left.`));
  if (grade) row.appendChild(el("span", `review-grade ${grade}`, GRADE_TEXT[grade]));
  return row;
}

export const GRADE_HELP =
  "Sharp: a scan that keeps par in reach whatever the answer. Lucky: a weaker scan that happened to cost nothing. Costly: a scan that cost you ground.";
