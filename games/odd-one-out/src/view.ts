import { verdictMark, verdictOf } from "@purrhaps/game-kit";
import { element } from "@purrhaps/play";
import { PAW_SVG } from "@purrhaps/theme";
import type { ReviewRow } from "./logic";

function paw(className: string) {
  const icon = element("span", "", className);
  icon.innerHTML = PAW_SVG; // static SVG from the theme
  return icon;
}

function mark(caught: boolean | undefined) {
  return verdictMark(caught === undefined ? undefined : verdictOf(caught));
}

/** One mark per round: a purple paw if you got it right, a red X if not, an empty ring if it's still to come. */
export function roundTracker(results: readonly boolean[], total: number) {
  const row = element("span", "", "marks");
  const right = results.filter(Boolean).length;
  const left = total - results.length;
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", `${right} right, ${results.length - right} wrong${left ? `, ${left} to go` : ""}`);
  row.append(...Array.from({ length: total }, (_, i) => mark(results[i])));
  return row;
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
    if (opts.odd !== undefined && choice === opts.odd) {
      button.className = "correct";
      // The spoken name starts with the visible text (WCAG 2.5.3); colour alone doesn't say which is which.
      button.setAttribute("aria-label", choice === opts.pick ? `${choice}, odd one out, your pick` : `${choice}, odd one out`);
    } else if (opts.odd !== undefined && choice === opts.pick) {
      button.className = "wrong";
      button.prepend(verdictMark("wrong"));
      button.setAttribute("aria-label", `${choice}, your pick, wrong`);
    }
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
  const list = element("ol", "", "review");
  list.setAttribute("aria-label", "All rounds");
  rows.forEach((row, i) => {
    const item = element("li", "", `review-round ${row.caught ? "caught" : "missed"}`);
    const head = element("p", "", "review-head");
    head.append(mark(row.caught), element("strong", `Round ${i + 1} · Connection: ${row.connection}`));
    const items = element("ul", "", "review-items");
    for (const choice of row.choices) {
      const picked = choice === row.pick;
      const chip = element("li", "", choice === row.odd ? "correct" : picked ? "wrong" : "");
      if (picked) chip.append(choice === row.odd ? paw("chip-paw") : verdictMark("wrong"));
      chip.append(choice);
      items.append(chip);
    }
    const verdict = row.caught ? `You picked ${row.pick}. Correct!` : `You picked ${row.pick}. The odd one out was ${row.odd}.`;
    item.append(head, items, element("p", verdict, "review-verdict"), element("p", row.why, "review-why"));
    list.append(item);
  });
  return list;
}
