import { el, introButton, showIntro, verdictTag, type Verdict } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { type Board, boardOf, isValidPuzzle, resultOf, restoreState, stackAfter, type State, statusOf, tap } from "./logic";
import "./style.css";
import { createStack, miniStack } from "./view";

const app = document.getElementById("app")!;

/** A row of small stacks: the start, then the stack before each flip with the tapped box marked, then the end. */
function flipStrip(board: Board, flips: readonly number[], label: string): HTMLElement {
  const strip = el("ol", "strip");
  strip.setAttribute("aria-label", label);
  for (let i = 0; i <= flips.length; i++) {
    const li = strip.appendChild(el("li", "strip-step"));
    li.appendChild(miniStack(stackAfter(board.puzzle, flips.slice(0, i)), flips[i]));
    li.appendChild(el("span", "strip-num", i === 0 ? "Start" : `${i}`));
  }
  return strip;
}

function review(board: Board, state: State): HTMLElement {
  const box = el("section", "review");
  const used = state.flips.length;
  const won = statusOf(state, board) === "won";
  const verdict: Verdict = !won ? "wrong" : used <= board.par ? "right" : "close";
  const word = !won ? "Not sorted" : used <= board.par ? "Purrfect" : `${used - board.par} over Purrfect`;
  const head = box.appendChild(el("div", "review-head"));
  head.append(verdictTag(verdict, word));
  box.append(
    el("h2", "review-title", `Your flips: ${used}`),
    flipStrip(board, state.flips, "Your flips, one stack per flip"),
    el("h2", "review-title", `Fewest: ${board.par} ${board.par === 1 ? "flip" : "flips"}`),
    flipStrip(board, board.best, "Mewtex's flips, one stack per flip"),
  );
  return box;
}

function start(board: Board, puzzleNumber: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let busy = false;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const meter = el("p", "meter");
  meter.setAttribute("aria-live", "polite");

  const stack = createStack("The stack of cat boxes, top first", onTapBox);
  const reviewSlot = el("div", "review-slot");
  app.replaceChildren(top, meter, stack.node, reviewSlot);

  function onTapBox(k: number) {
    if (busy || statusOf(state, board) !== "playing") return;
    if (k === 0) {
      message.textContent = "The top box has nothing on it. Tap a box lower down.";
      return;
    }
    const next = tap(state, board, k);
    if (next === state) return;
    busy = true;
    playSound("grab");
    const current = stackAfter(board.puzzle, state.flips);
    stack.set(current, { highlight: k });
    void stack.animateFlip(k).then(() => {
      state = next;
      busy = false;
      client.saveState(state);
      client.reportGuess(state.flips.length, { livesLeft: null });
      const status = statusOf(state, board);
      playSound(status === "won" ? "correct" : status === "lost" ? "wrong" : "drop");
      render();
      const result = resultOf(state, board);
      if (result) setTimeout(() => client.complete(result), 700);
    });
  }

  function render() {
    const status = statusOf(state, board);
    const done = status !== "playing";
    const used = state.flips.length;
    stack.set(stackAfter(board.puzzle, state.flips));
    stack.node.classList.toggle("done", done);
    for (const row of stack.rows) (row as HTMLButtonElement).disabled = done;

    meter.replaceChildren(el("b", "", `${used}`), ` ${used === 1 ? "flip" : "flips"} · Purrfect in ${board.par}`);
    if (!done) meter.append(" · ", el("b", "", `${board.cap - used}`), " left");

    message.hidden = done;
    if (!done) {
      const left = board.cap - used;
      message.textContent =
        used === 0
          ? "Tap a box to flip it and every box on top of it."
          : left <= 3
            ? `${left} ${left === 1 ? "flip" : "flips"} left. Biggest at the bottom, smallest on top.`
            : "Keep flipping: biggest at the bottom, smallest on top.";
    }
    reviewSlot.replaceChildren(...(done ? [review(board, state)] : []));
  }

  render();
  const restored = resultOf(state, board);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Purrflip received an invalid puzzle.");
      return;
    }
    const board = boardOf(init.puzzle);
    if (board.cap > init.maxTries) {
      client.reportError("Purrflip's flip limit is over the game's maxTries.");
      return;
    }
    const state = restoreState(init.savedState, board);
    if (state.flips.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(board, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
