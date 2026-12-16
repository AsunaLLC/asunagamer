import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { flip, positions, sortable } from "./drag";
import { isValidPuzzle, markOrder, move, type Puzzle, restoreState, resultOf, reveal, type State, statusOf } from "./logic";
import "./style.css";
import { drawCard, edgeLabel, icon, markRow } from "./view";

const app = document.getElementById("app")!;

const MARK_TEXT = { hit: "right place", near: "one place off", miss: "further off" } as const;

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
}

interface Slot {
  li: HTMLLIElement;
  card: HTMLDivElement;
  up: HTMLButtonElement;
  down: HTMLButtonElement;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const n = puzzle.items.length;
  let order: number[] = [...(state.guesses.at(-1) ?? puzzle.items.map((_, i) => i))];
  let hint = false;

  const lives = createLives(maxTries);
  const top = el("div", "top");
  const topRow = top.appendChild(el("div", "top-row"));
  topRow.append(introButton({ ...INTRO, puzzleNumber }), lives.node);
  top.appendChild(el("h1", "prompt", puzzle.prompt));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const revealHead = el("p", "reveal-head");
  revealHead.append(el("span", "", "The real order"), el("span", "", "You had"));
  revealHead.setAttribute("aria-hidden", "true");

  const list = el("ol", "cards");
  const slots: Slot[] = Array.from({ length: n }, (_, pos) => {
    const li = list.appendChild(el("li", "slot"));
    const card = li.appendChild(el("div", "card"));
    card.addEventListener("keydown", (e) => {
      const to =
        e.key === "ArrowUp" ? pos - 1 : e.key === "ArrowDown" ? pos + 1 : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
      if (to === null) return;
      e.preventDefault();
      if (!playing() || to < 0 || to >= n || to === pos) return;
      reorder(pos, to);
      slots[to]!.card.focus({ preventScroll: true });
    });
    const nudge = li.appendChild(el("span", "nudge"));
    const up = nudge.appendChild(onTap("", "nudge-btn", () => nudgeBy(pos, -1)));
    const down = nudge.appendChild(onTap("", "nudge-btn", () => nudgeBy(pos, 1)));
    up.appendChild(icon("up"));
    down.appendChild(icon("down"));
    return { li, card, up, down };
  });
  const lis = slots.map((s) => s.li);

  const bar = el("div", "bar");
  const history = bar.appendChild(el("div", "history"));
  history.setAttribute("aria-hidden", "true");
  const submit = bar.appendChild(onTap("Submit order", "kit-btn primary", doSubmit));
  // Announces moves; the message line above is for the game's own news.
  const announcer = el("p", "sr-only");
  announcer.setAttribute("aria-live", "polite");

  app.replaceChildren(
    top,
    edgeLabel(puzzle.top, "top"),
    revealHead,
    list,
    edgeLabel(puzzle.bottom, "bottom"),
    bar,
    announcer,
  );

  function playing() {
    return statusOf(state, puzzle, maxTries) === "playing";
  }

  sortable(lis, {
    canDrag: playing,
    onDrop: (from, to) => reorder(from, to),
    onTap() {
      hint = true;
      render();
    },
  });

  function reorder(from: number, to: number) {
    const before = positions(lis, order);
    order = move(order, from, to);
    hint = false;
    render();
    flip(lis, order, before);
    announcer.textContent = `${puzzle.items[order[to]!]!.label} moved to ${ordinal(to + 1)}.`;
  }

  /** The non-drag way to move one place: the arrow buttons on each card. */
  function nudgeBy(pos: number, dir: -1 | 1) {
    const to = pos + dir;
    if (!playing() || to < 0 || to >= n) return;
    const pressed = dir < 0 ? slots[pos]!.up : slots[pos]!.down;
    const hadFocus = document.activeElement === pressed;
    reorder(pos, to);
    if (!hadFocus) return;
    // Keep focus with the item that moved, so repeated presses keep moving it.
    const s = slots[to]!;
    const same = dir < 0 ? s.up : s.down;
    (same.disabled ? s.card : same).focus({ preventScroll: true });
  }

  function doSubmit() {
    state.guesses.push([...order]);
    hint = false;
    client.saveState(state);
    client.reportGuess(state.guesses.length);
    render();
    if (!playing()) setTimeout(() => client.complete(resultOf(state, puzzle, maxTries)), 1100);
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const last = state.guesses.at(-1);
    const lastMarks = last ? markOrder(last, puzzle) : [];
    // Once it's over, show the real order with every value, and where the player had each item.
    const rows = over ? reveal(state, puzzle) : null;

    list.classList.toggle("over", over);
    list.setAttribute("aria-label", over ? "The real order" : "Your order");
    revealHead.hidden = !over;

    slots.forEach((s, pos) => {
      const row = rows?.[pos];
      const item = row ? row.item : order[pos]!;
      const it = puzzle.items[item]!;
      // While playing, a mark stays on a card only while it sits where it was marked.
      const mark = row ? row.mark : last && last[pos] === item ? lastMarks[pos] : undefined;
      drawCard(s.card, {
        position: pos + 1,
        label: it.label,
        mark,
        value: over ? it.display : undefined,
        yours: row ? (row.mark === "hit" ? true : ordinal(row.yours + 1)) : undefined,
      });
      if (row) {
        s.card.removeAttribute("tabindex");
        s.card.removeAttribute("role");
        s.card.removeAttribute("aria-roledescription");
        s.card.removeAttribute("aria-label");
        const said = row.mark === "hit" ? "you had it right" : `you had it ${ordinal(row.yours + 1)}`;
        s.card.appendChild(el("span", "sr-only", `, ${said}`));
      } else {
        s.card.tabIndex = 0;
        s.card.setAttribute("role", "group");
        s.card.setAttribute("aria-roledescription", "sortable item");
        s.card.setAttribute(
          "aria-label",
          `${pos + 1} of ${n}: ${it.label}${mark ? `, ${MARK_TEXT[mark]}` : ""}. Drag, or press Up or Down arrow to move.`,
        );
      }
      s.up.disabled = over || pos === 0;
      s.down.disabled = over || pos === n - 1;
      s.up.setAttribute("aria-label", `Move ${it.label} up`);
      s.down.setAttribute("aria-label", `Move ${it.label} down`);
    });
    submit.disabled = over;
    submit.hidden = over;
    lives.update(maxTries - state.guesses.length);
    history.replaceChildren(...state.guesses.map((g) => markRow(markOrder(g, puzzle))));

    const hits = rows ? rows.filter((r) => r.mark === "hit").length : lastMarks.filter((m) => m === "hit").length;
    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = `${pickLine("lost", puzzleNumber)} You had ${hits} of ${n} right.`;
    else if (hint) message.textContent = "Drag a card, or use its arrows.";
    else if (last) message.textContent = `${hits} of ${n} in the right place.`;
    else message.textContent = "Drag the cards into order, then submit.";
  }

  render();

  if (!playing()) client.complete(resultOf(state, puzzle, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Pecking Order received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (state.guesses.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
