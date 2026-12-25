import { el, onTap } from "./dom";

export interface GiveUp {
  node: HTMLElement;
  /** `hidden` once the puzzle is over; `struggling` turns the quiet link into a plain button. */
  set(state: { hidden: boolean; struggling: boolean }): void;
}

/**
 * The way out of an open-ended puzzle (no limit on moves): "Show answer",
 * confirmed in place, never in a dialog. It starts as a quiet link, so it
 * doesn't push anyone, and becomes a full button once the player is clearly
 * stuck. `onGiveUp` runs after the confirm: end the puzzle and show the answer.
 */
export function giveUpControl(onGiveUp: () => void): GiveUp {
  const node = el("div", "kit-giveup");
  const ask = onTap("Show answer", "kit-giveup-ask", () => toggle(true));
  const confirm = el("div", "kit-giveup-confirm");
  confirm.setAttribute("role", "group");
  const question = el("p", "kit-giveup-question", "Show the answer and end this puzzle? It scores 0.");
  question.id = "kit-giveup-question";
  confirm.setAttribute("aria-labelledby", question.id);
  const keep = onTap("Keep playing", "kit-btn", () => toggle(false));
  const yes = onTap("Show answer", "kit-btn", () => {
    toggle(false);
    onGiveUp();
  });
  const choices = el("div", "kit-giveup-choices");
  choices.append(keep, yes);
  confirm.append(question, choices);
  confirm.hidden = true;
  confirm.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    toggle(false);
  });
  node.append(ask, confirm);

  function toggle(asking: boolean) {
    ask.hidden = asking;
    confirm.hidden = !asking;
    (asking ? keep : ask).focus({ preventScroll: true });
  }

  return {
    node,
    set({ hidden, struggling }) {
      node.hidden = hidden;
      ask.classList.toggle("kit-btn", struggling);
    },
  };
}
