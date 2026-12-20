/** Drawing the fur ball and the ladder. Used by the game and by the how-to-play demo. */
import { el, onDarkFill, verdictMark } from "@purrhaps/game-kit";
import { furBall, type Puzzle, shedLetter } from "./logic";

export interface LadderView {
  solved: readonly boolean[];
  /** Wrong words pounced on each rung. */
  slips: readonly string[][];
  selected: number;
  /** What the player is typing, shown on the selected rung. */
  draft: string;
  /** Show every word (the review). */
  reveal: boolean;
}

export interface Ladder {
  node: HTMLElement;
  rungs: HTMLButtonElement[];
  set(v: LadderView): void;
}

export function createFurBall(p: Puzzle, onLetter?: (ch: string) => void): HTMLElement {
  const node = el("div", "furball");
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", "The fur ball: the top word's letters, jumbled");
  for (const ch of furBall(p)) {
    const b = node.appendChild(el(onLetter ? "button" : "span", "letter", ch));
    if (onLetter && b instanceof HTMLButtonElement) {
      b.type = "button";
      b.setAttribute("aria-label", `Type ${ch}`);
      b.addEventListener("click", () => onLetter(ch));
    }
  }
  return node;
}

export function createLadder(p: Puzzle, onPick?: (i: number) => void): Ladder {
  const node = el("ol", "ladder");
  node.setAttribute("aria-label", "The ladder, longest word first");
  const rungs = p.rungs.map((r, i) => {
    const li = node.appendChild(el("li", "step"));
    const b = li.appendChild(el("button", "rung"));
    b.type = "button";
    if (onPick) b.addEventListener("click", () => onPick(i));
    else b.tabIndex = -1;
    b.dataset.rung = String(i);
    return b;
  });

  function set(v: LadderView) {
    p.rungs.forEach((r, i) => {
      const b = rungs[i]!;
      const shown = v.solved[i] || v.reveal ? r.word : i === v.selected ? v.draft.slice(0, r.word.length) : "";
      b.className = `rung${v.solved[i] ? " solved" : v.reveal ? " missed" : ""}${i === v.selected && !v.reveal ? " selected" : ""}`;
      onDarkFill(b, v.solved[i] === true);
      b.setAttribute("aria-pressed", String(i === v.selected && !v.reveal));
      b.replaceChildren();
      const slots = b.appendChild(el("span", "slots"));
      for (let k = 0; k < r.word.length; k++) slots.appendChild(el("span", `slot${shown[k] ? " filled" : ""}`, shown[k] ?? ""));
      // Spaces between the parts (not rendered in the grid) keep the visible words apart for label-in-name checks.
      b.append(" ", el("span", "clue", r.clue));
      const slips = v.slips[i] ?? [];
      if (slips.length) {
        const line = el("span", "slips");
        line.append(verdictMark("wrong"), el("span", "", `Not ${slips.join(", ")}`));
        b.append(" ", line);
      }
      if (v.solved[i] || v.reveal) b.prepend(verdictMark(v.solved[i] ? "right" : "wrong"));
      const state = v.solved[i] ? "right" : v.reveal ? "missed" : "not solved yet";
      // The name holds what the rung shows, in order (its letters, clue and slips), so voice control can say it (WCAG 2.5.3).
      const clue = /[.!?]$/.test(r.clue) ? r.clue : `${r.clue}.`;
      const visible = `${shown ? `${shown} ` : ""}${clue}${slips.length ? ` Not ${slips.join(", ")}.` : ""}`;
      b.setAttribute("aria-label", `Rung ${i + 1}, ${r.word.length} letters: ${visible} ${state[0]!.toUpperCase()}${state.slice(1)}.`);
      // The shed letter, between two solved rungs.
      const li = b.parentElement!;
      li.querySelector(".shed")?.remove();
      const below = p.rungs[i + 1];
      if (below && ((v.solved[i] && v.solved[i + 1]) || v.reveal)) {
        li.appendChild(el("span", "shed", `sheds ${shedLetter(r.word, below.word)}`));
      }
    });
  }
  return { node, rungs, set };
}
