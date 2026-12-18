import { markAnswer, verdictList, verdictMark, verdictOf, verdictRow, verdictTracker } from "@purrhaps/game-kit";
import { element } from "@purrhaps/play";
import type { ReviewRow } from "./logic";

/** One mark per round: a check if you got it right, an X if not, an empty ring if it's still to come. */
export function roundTracker(results: readonly boolean[], total: number) {
  return verdictTracker(results.map(verdictOf), total);
}

/** The reveal heading: a check and "Right!", or an X and what the odd one out was. */
export function revealTitle(right: boolean, odd: string) {
  const title = element("h2", "", "reveal-title");
  title.append(verdictMark(verdictOf(right)), right ? "Right!" : `Wrong: the odd one out was ${odd}.`);
  return title;
}

interface GridOptions {
  /** The item currently chosen but not yet locked in. */
  selected?: string;
  /** The locked-in pick. With `odd`, marks the odd one out and a wrong pick. */
  pick?: string;
  odd?: string;
  /** Makes the items tappable: one tap selects. */
  onSelect?(choice: string): void;
}

/** The four items of a round. */
export function choiceGrid(choices: readonly string[], opts: GridOptions = {}) {
  const grid = element("div", "", "choices");
  const buttons = choices.map((choice) => {
    const button = element("button", choice);
    button.type = "button";
    button.disabled = !opts.onSelect;
    if (opts.odd !== undefined && choice === opts.odd) markAnswer(button, "right");
    else if (opts.odd !== undefined && choice === opts.pick) markAnswer(button, "wrong");
    grid.append(button);
    return button;
  });
  const select = (selected: string | undefined) => {
    buttons.forEach((button, i) => {
      const on = choices[i] === selected;
      button.classList.toggle("selected", on);
      if (opts.onSelect) button.setAttribute("aria-pressed", String(on));
    });
  };
  select(opts.odd === undefined ? opts.selected : undefined);
  if (opts.onSelect) {
    buttons.forEach((button, i) => {
      button.onclick = () => {
        select(choices[i]);
        opts.onSelect!(choices[i]!);
      };
    });
  }
  return grid;
}

/** Every round: its four items, the player's pick, the odd one out and the connection. */
export function reviewList(rows: readonly ReviewRow[]) {
  const list = verdictList("All rounds");
  rows.forEach((row, i) => {
    const items = element("ul", "", "review-items");
    for (const choice of row.choices) {
      const chip = items.appendChild(element("li", choice));
      if (choice === row.odd) markAnswer(chip, "right");
      else if (choice === row.pick) markAnswer(chip, "wrong");
    }
    list.append(verdictRow({
      verdict: verdictOf(row.caught),
      title: `Round ${i + 1} · ${row.connection}`,
      pick: row.pick,
      answer: row.odd,
      extra: items,
      note: row.why,
    }));
  });
  return list;
}
