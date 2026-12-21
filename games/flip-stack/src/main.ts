import { el, introButton, onTap, showIntro, verdictTag, type Verdict } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { type Board, boardOf, finished, isValidPuzzle, MAX_MOVES, resultOf, restoreState, stackAfter, type State, statusOf, tap } from "./logic";
import "./style.css";
import { createStack, miniStack, stackWords } from "./view";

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
  box.tabIndex = -1;
  const used = state.flips.length;
  const won = statusOf(state, board) === "won";
  const verdict: Verdict = !won ? "wrong" : used <= board.par ? "right" : "close";
  const word = !won ? "Out of scored flips" : used <= board.par ? "Purrfect" : `${used - board.par} over Purrfect`;
  const yours = won ? `Your flips: ${used}` : finished(state, board) ? `Your flips: ${used}, ${board.cap} scored` : `Your flips so far: ${used}`;
  const head = box.appendChild(el("div", "review-head"));
  head.append(verdictTag(verdict, word));
  box.append(
    el("h2", "review-title", yours),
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
  // Screen readers hear each flip's new stack, the flips left and the finish from one hidden live region.
  const message = top.appendChild(el("p", "kit-message"));
  const meter = el("p", "meter");
  const said = document.body.appendChild(el("p", "fs-sr"));
  said.setAttribute("role", "status");
  const say = (text: string) => (said.textContent = text);

  const stack = createStack("The stack of cat boxes, top first", onTapBox);
  // Out of scored flips, a player who'd rather not finish can see the answer.
  let showAnswer = false;
  const buttons = el("div", "buttons");
  buttons.appendChild(
    onTap("Show the fewest flips", "kit-btn", () => {
      showAnswer = true;
      render();
      reviewSlot.querySelector<HTMLElement>(".review")?.focus({ preventScroll: true });
      const box = reviewSlot.getBoundingClientRect();
      revealInPage(box.top, box.bottom);
    }),
  );
  const reviewSlot = el("div", "review-slot");
  app.replaceChildren(top, meter, stack.node, buttons, reviewSlot);

  /** The result goes to the host once: when the stack is sorted or the scored flips run out. */
  let completed = false;

  function onTapBox(k: number) {
    if (busy || finished(state, board)) return;
    if (k === 0) {
      message.textContent = "The top box has nothing on it. Tap a box lower down.";
      say(message.textContent);
      return;
    }
    const next = tap(state, board, k);
    if (next === state) return;
    busy = true;
    playSound("grab");
    const current = stackAfter(board.puzzle, state.flips);
    stack.set(current, { highlight: k });
    void stack.animateFlip(k).then(() => {
      const scoring = statusOf(state, board) === "playing";
      state = next;
      busy = false;
      client.saveState(state);
      if (scoring) client.reportGuess(Math.min(state.flips.length, board.cap), { livesLeft: null });
      const status = statusOf(state, board);
      playSound(finished(state, board) ? "correct" : scoring && status === "lost" ? "wrong" : "drop");
      const hadFocus = stack.node.contains(document.activeElement);
      render();
      // Sorted: the rows are disabled now, so a keyboard player moves on to the review.
      if (hadFocus && finished(state, board)) reviewSlot.querySelector<HTMLElement>(".review")?.focus({ preventScroll: true });
      const used = state.flips.length;
      const order = `Top to bottom: ${stackWords(stackAfter(board.puzzle, state.flips))}.`;
      if (finished(state, board)) say(`Sorted in ${used} ${used === 1 ? "flip" : "flips"}! ${order}`);
      else if (scoring && status === "lost") say(`Flip ${used}. ${order} Out of scored flips. Keep going to sort the stack.`);
      else if (status === "playing") say(`Flip ${used}. ${order} ${board.cap - used} ${board.cap - used === 1 ? "flip" : "flips"} left.`);
      else say(`Flip ${used}. ${order}`);
      const result = resultOf(state, board);
      if (result && !completed) {
        completed = true;
        setTimeout(() => client.complete(result), 700);
      }
    });
  }

  function render() {
    const status = statusOf(state, board);
    // The stack is done once sorted; past the scored flips it stays live till then.
    const done = finished(state, board);
    const unscored = status === "lost" && !done;
    const used = state.flips.length;
    stack.set(stackAfter(board.puzzle, state.flips));
    stack.node.classList.toggle("done", done);
    for (const row of stack.rows) (row as HTMLButtonElement).disabled = done || used >= MAX_MOVES;

    meter.replaceChildren(el("b", "", `${used}`), ` ${used === 1 ? "flip" : "flips"} · Purrfect in ${board.par}`);
    if (status === "playing") meter.append(" · ", el("b", "", `${board.cap - used}`), " left");

    buttons.hidden = !unscored || showAnswer;
    message.hidden = done;
    if (!done) {
      const left = board.cap - used;
      message.textContent = unscored
        ? "Out of scored flips. Keep going to sort the stack."
        : used === 0
          ? "Tap a box to flip it and every box on top of it."
          : left <= 3
            ? `${left} ${left === 1 ? "flip" : "flips"} left. Biggest at the bottom, smallest on top.`
            : "Keep flipping: biggest at the bottom, smallest on top.";
    }
    reviewSlot.replaceChildren(...(done || showAnswer ? [review(board, state)] : []));
  }

  render();
  const restored = resultOf(state, board);
  if (restored) {
    completed = true;
    client.complete(restored);
  }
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
