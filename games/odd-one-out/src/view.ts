import { element } from "@purrhaps/play";
import { PAW_SVG } from "@purrhaps/theme";
import type { ReviewRow } from "./logic";

function paw(className: string) {
  const icon = element("span", "", className);
  icon.innerHTML = PAW_SVG; // static SVG from the theme
  return icon;
}

function mark(caught: boolean) {
  return caught ? paw("mark caught") : element("span", "", "mark missed");
}

/** One mark per round: a paw for each misfit caught. */
export function markRow(results: readonly boolean[], label: string) {
  const row = element("span", "", "marks");
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", label);
  row.append(...results.map(mark));
  return row;
}

interface GridOptions {
  /** The item currently chosen but not yet locked in. */
  selected?: string;
  /** The locked-in pick. With `odd`, marks the misfit and a wrong pick. */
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
    if (opts.odd !== undefined && choice === opts.odd) button.className = "correct";
    else if (opts.odd !== undefined && choice === opts.pick) button.className = "wrong";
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

/** Every round: its four items, the player's pick, the misfit and the connection. */
export function reviewList(rows: readonly ReviewRow[]) {
  const list = element("ol", "", "review");
  list.setAttribute("aria-label", "Every round");
  rows.forEach((row, i) => {
    const item = element("li", "", `review-round ${row.caught ? "caught" : "missed"}`);
    const head = element("p", "", "review-head");
    head.append(mark(row.caught), element("strong", `Round ${i + 1} · ${row.connection}`));
    const items = element("ul", "", "review-items");
    for (const choice of row.choices) {
      const picked = choice === row.pick;
      const chip = element("li", "", choice === row.odd ? "correct" : picked ? "wrong" : "");
      if (picked) chip.append(paw("chip-paw"));
      chip.append(choice);
      items.append(chip);
    }
    const verdict = row.caught ? `You pounced on ${row.pick}. Caught it!` : `You pounced on ${row.pick}. The misfit was ${row.odd}.`;
    item.append(head, items, element("p", verdict, "review-verdict"), element("p", row.why, "review-why"));
    list.append(item);
  });
  return list;
}
