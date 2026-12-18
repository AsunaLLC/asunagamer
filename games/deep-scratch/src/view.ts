/** Drawing helpers shared by the game and its how-to-play demo. */
import { el, verdictMark } from "@purrhaps/game-kit";
import { DEEP_POINTS, formatViews } from "./logic";

export type Depth = "deep" | "mid" | "surface";

export function depthOf(points: number): Depth {
  return points >= DEEP_POINTS ? "deep" : points >= 10 ? "mid" : "surface";
}

const DEPTH_NAMES: Record<Depth, string> = { deep: "deep cut", mid: "less known", surface: "well known" };

export function depthName(points: number): string {
  return DEPTH_NAMES[depthOf(points)];
}

/** Mewtex's list: the category card at the top. */
export function promptCard(prompt: string, detail: string, count: number): HTMLElement {
  const card = el("section", "prompt");
  card.setAttribute("aria-label", "Today's list");
  card.appendChild(el("p", "prompt-kicker", "Mewtex's list"));
  card.appendChild(el("h2", "prompt-title", prompt));
  card.appendChild(el("p", "prompt-detail", `${detail ? `${detail} · ` : ""}${count} answers`));
  return card;
}

export interface Found {
  name: string;
  views: number;
  points: number;
}

/** A points sticker, coloured by depth. */
export function pointsBadge(points: number): HTMLElement {
  const badge = el("span", `points ${depthOf(points)}`);
  badge.appendChild(el("b", "", String(points)));
  badge.appendChild(el("small", "", "pts"));
  return badge;
}

/** One answer slot: empty (`next` marks the one being filled), or a found answer with its reads and points. */
export function slotRow(n: number, found: Found | null, next = false): HTMLLIElement {
  const li = el("li", found ? `slot filled ${depthOf(found.points)}` : `slot${next ? " next" : ""}`);
  li.appendChild(el("span", "slot-n", String(n)));
  if (!found) {
    if (next) li.appendChild(el("span", "slot-empty", "Your next answer"));
    li.setAttribute("aria-label", `Answer ${n}: empty`);
    return li;
  }
  const body = li.appendChild(el("span", "slot-body"));
  const name = body.appendChild(el("span", "slot-name"));
  name.append(verdictMark("right"), found.name);
  const meta = body.appendChild(el("span", "slot-meta"));
  meta.appendChild(el("span", "", `${formatViews(found.views)} reads`));
  if (depthOf(found.points) === "deep") meta.appendChild(el("span", "deep-tag", "Deep cut"));
  const bar = body.appendChild(el("span", "depth-bar"));
  bar.appendChild(el("span", "depth-fill")).style.width = `${Math.round((found.points / DEEP_POINTS) * 100)}%`;
  li.appendChild(pointsBadge(found.points));
  li.setAttribute(
    "aria-label",
    `Answer ${n}: ${found.name}, ${formatViews(found.views)} reads, ${found.points} points, ${depthName(found.points)}`,
  );
  return li;
}

/** A wrong answer: it used a try and scored nothing. */
export function wrongRow(name: string, note: string): HTMLLIElement {
  const li = el("li", "wrong");
  li.appendChild(verdictMark("wrong"));
  li.appendChild(el("s", "wrong-name", name));
  li.appendChild(el("span", "wrong-note", note));
  li.setAttribute("aria-label", `Wrong: ${name} ${note}`);
  return li;
}

/** The answer box and Submit button (no <form>: the sandbox blocks submits). */
export function answerBox(onSubmit: (text: string) => void): { node: HTMLElement; input: HTMLInputElement; button: HTMLButtonElement } {
  const node = el("div", "answer");
  const input = node.appendChild(el("input", "answer-input"));
  input.type = "text";
  input.placeholder = "Type an answer";
  input.maxLength = 60;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("autocapitalize", "words");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("enterkeyhint", "go");
  input.setAttribute("aria-label", "Your answer");
  const button = node.appendChild(el("button", "kit-btn primary answer-go", "Submit"));
  button.type = "button";
  button.addEventListener("click", () => onSubmit(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onSubmit(input.value);
    }
  });
  return { node, input, button };
}
