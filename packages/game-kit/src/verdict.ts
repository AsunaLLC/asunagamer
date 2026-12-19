/**
 * Showing right and wrong: marks, round trackers, revealed answers and review
 * rows. Import `@purrhaps/game-kit/verdict.css` too. Right is the purple paw,
 * wrong a red X, close an amber ~ and skipped a dash, plus the word where there
 * is room; never colour alone. See docs/creating-a-game.md, "Showing right and wrong".
 */
import { type Verdict, VERDICT_SVG, VERDICT_WORDS, verdictTally } from "@purrhaps/theme";
import { el } from "./dom";

export type { Verdict };

/** True/false as right/wrong, for games that score rounds as booleans. */
export const verdictOf = (right: boolean): Verdict => (right ? "right" : "wrong");

/**
 * One round's mark: a purple paw or a red X (an amber ~ for close, a dash for
 * skipped), or a faint ring while the round is still to come. Decorative unless given
 * a label; trackers and rows label themselves.
 */
export function verdictMark(verdict: Verdict | undefined, label?: string): HTMLElement {
  const mark = el("span", `kit-mark ${verdict ?? "pending"}`);
  if (verdict) mark.innerHTML = VERDICT_SVG[verdict]; // static SVG from the theme
  if (label) {
    mark.setAttribute("role", "img");
    mark.setAttribute("aria-label", label);
  } else mark.setAttribute("aria-hidden", "true");
  return mark;
}

/**
 * Mark `node` as a purple or other dark fill (or clear it with `dark = false`):
 * every verdict mark inside then draws in paper, so a paw never vanishes on purple.
 */
export function onDarkFill<T extends HTMLElement>(node: T, dark = true): T {
  if (dark) node.dataset.kitFill = "dark";
  else delete node.dataset.kitFill;
  return node;
}

/** A row of marks, one per round, read aloud as "3 right, 2 close, 1 wrong, 1 to go". */
export function verdictTracker(results: readonly (Verdict | undefined)[], total = results.length): HTMLElement {
  const row = el("span", "kit-tracker");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", verdictTally(results, total));
  row.append(...Array.from({ length: total }, (_, i) => verdictMark(results[i])));
  return row;
}

/** Mark plus word, e.g. a paw and "Right". `text` replaces the word ("2 loops wrong"). */
export function verdictTag(verdict: Verdict, text: string = VERDICT_WORDS[verdict]): HTMLElement {
  const tag = el("span", `kit-verdict-tag ${verdict}`);
  tag.append(verdictMark(verdict), el("span", "", text));
  return tag;
}

/**
 * Paint a revealed answer (a choice button, chip or tile) in its verdict
 * colour with its mark in front of the text. Opt-in: a game that already
 * styles its revealed answers keeps that look and just adds verdictMark.
 */
export function markAnswer(node: HTMLElement, verdict: Verdict): HTMLElement {
  node.classList.add("kit-answer", verdict);
  node.prepend(verdictMark(verdict));
  if (!node.hasAttribute("aria-label") && node.textContent) {
    node.setAttribute("aria-label", `${node.textContent}: ${VERDICT_WORDS[verdict].toLowerCase()}`);
  }
  return node;
}

export interface VerdictRowOptions {
  verdict: Verdict;
  /** What was asked: the round, item or question. */
  title: string;
  /** The player's answer. Omit for a skipped item. */
  pick?: string;
  /** The right answer. */
  answer: string;
  /** Replaces the verdict word, e.g. "2 loops wrong". */
  word?: string;
  /** Extra line under the picks, e.g. the reason. */
  note?: string;
  /** Shown between the title and the picks, e.g. the round's items. */
  extra?: Node;
}

/** A list for verdict rows. */
export function verdictList(label?: string): HTMLOListElement {
  const list = el("ol", "kit-verdicts");
  if (label) list.setAttribute("aria-label", label);
  return list;
}

/** One review row: mark, title, word, then "Your pick: X · Answer: Y". */
export function verdictRow(opts: VerdictRowOptions): HTMLLIElement {
  const row = el("li", `kit-verdict ${opts.verdict}`);
  const text = el("div", "kit-verdict-text");
  const head = el("span", "kit-verdict-head");
  head.append(el("b", "", opts.title), el("span", "kit-verdict-word", opts.word ?? VERDICT_WORDS[opts.verdict]));
  const picks = opts.pick === undefined ? `No pick · Answer: ${opts.answer}` : `Your pick: ${opts.pick} · Answer: ${opts.answer}`;
  text.append(head);
  if (opts.extra) text.append(opts.extra);
  text.append(el("span", "kit-verdict-detail", picks));
  if (opts.note) text.append(el("span", "kit-verdict-note", opts.note));
  row.append(verdictMark(opts.verdict), text);
  return row;
}
