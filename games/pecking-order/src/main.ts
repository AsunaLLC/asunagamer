import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { isValidPuzzle, markOrder, type Puzzle, restoreState, shareBody, solution, type State, statusOf, swap } from "./logic";
import "./style.css";
import { drawCard, edgeLabel } from "./view";

const app = document.getElementById("app")!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const n = puzzle.items.length;
  let order: number[] = state.guesses.at(-1) ?? puzzle.items.map((_, i) => i);
  let selected: number | null = null;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  top.appendChild(el("h1", "prompt", puzzle.prompt));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const list = el("ol", "cards");
  list.setAttribute("aria-label", "Your order");
  const cards = Array.from({ length: n }, (_, pos) => {
    const li = list.appendChild(el("li"));
    return li.appendChild(onTap("", "card", () => tap(pos)));
  });

  const submit = onTap("Submit order", "kit-btn primary", doSubmit);
  const lives = createLives(maxTries);
  const history = el("div", "history");
  history.setAttribute("aria-hidden", "true");

  app.replaceChildren(top, edgeLabel(puzzle.top, "▲"), list, edgeLabel(puzzle.bottom, "▼"), submit, lives.node, history);

  function tap(pos: number) {
    if (statusOf(state, puzzle, maxTries) !== "playing") return;
    if (selected === null) selected = pos;
    else {
      if (selected !== pos) order = swap(order, selected, pos);
      selected = null;
    }
    render();
  }

  function doSubmit() {
    state.guesses.push([...order]);
    selected = null;
    client.saveState(state);
    client.reportGuess(state.guesses.length);
    render();
    const status = statusOf(state, puzzle, maxTries);
    if (status !== "playing") {
      setTimeout(() => client.complete({ outcome: status, tries: state.guesses.length, shareBody: shareBody(state, puzzle) }), 1100);
    }
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const last = state.guesses.at(-1);
    const lastMarks = last ? markOrder(last, puzzle) : [];
    // Once it's over, show the true order with every value revealed.
    const shown = status === "lost" ? solution(puzzle) : order;

    cards.forEach((card, pos) => {
      const item = shown[pos]!;
      const it = puzzle.items[item]!;
      // A mark stays on a card only while it sits where it was marked.
      const mark = status === "lost" ? undefined : last && last[pos] === item ? lastMarks[pos] : undefined;
      drawCard(card, { position: pos + 1, label: it.label, mark, selected: selected === pos, value: over ? it.display : undefined });
      card.disabled = over;
      const markText = mark === "hit" ? ", right place" : mark === "near" ? ", one place off" : mark === "miss" ? ", further off" : "";
      card.setAttribute("aria-label", `${pos + 1}: ${it.label}${markText}${selected === pos ? ", selected" : ""}`);
    });
    submit.disabled = over;
    submit.hidden = over;
    lives.update(maxTries - state.guesses.length);

    history.replaceChildren(
      ...state.guesses.map((g) => {
        const row = el("div", "history-row");
        for (const m of markOrder(g, puzzle)) row.appendChild(el("span", `history-pip ${m}`));
        return row;
      }),
    );

    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = `${pickLine("lost", puzzleNumber)} Here's the real order.`;
    else if (selected !== null) message.textContent = "Now tap where it should go.";
    else if (last) {
      const hits = lastMarks.filter((m) => m === "hit").length;
      message.textContent = `${hits} of ${n} in the right place.`;
    } else message.textContent = "Tap two items to swap them.";
  }

  render();

  const restored = statusOf(state, puzzle, maxTries);
  if (restored !== "playing") {
    client.complete({ outcome: restored, tries: state.guesses.length, shareBody: shareBody(state, puzzle) });
  }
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
