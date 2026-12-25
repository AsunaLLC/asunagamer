import { el, giveUpControl, introButton, showIntro, verdictTag, type Verdict } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/giveup.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { openGuess, struggling } from "@purrhaps/play/open";
import { INTRO } from "./demo";
import { type Board, boardOf, firstStack, flipsUsed, giveUp, isValidPuzzle, resultOf, restoreState, stackAfter, stackOf, type State, statusOf, tap } from "./logic";
import "./style.css";
import { createStack, miniStack, stackWords } from "./view";

const app = document.getElementById("app")!;

/** Most of the player's flips the review draws: a long solve shows its last ones. */
const MAX_STRIP = 20;

/** A row of small stacks: `first`, then the stack after each flip, with the box tapped next marked. `before` flips came earlier. */
function flipStrip(first: readonly number[], flips: readonly number[], label: string, before = 0): HTMLElement {
  const strip = el("ol", "strip");
  strip.setAttribute("aria-label", label);
  for (let i = 0; i <= flips.length; i++) {
    const li = strip.appendChild(el("li", "strip-step"));
    li.appendChild(miniStack(stackAfter({ stack: [...first] }, flips.slice(0, i)), flips[i]));
    li.appendChild(el("span", "strip-num", before + i === 0 ? "Start" : `${before + i}`));
  }
  return strip;
}

function review(board: Board, state: State): HTMLElement {
  const box = el("section", "review");
  box.tabIndex = -1;
  const used = flipsUsed(state);
  if (statusOf(state, board) === "won") {
    const verdict: Verdict = used <= board.par ? "right" : "close";
    const head = box.appendChild(el("div", "review-head"));
    head.append(verdictTag(verdict, used <= board.par ? "Purrfect" : `${used - board.par} over Purrfect`));
  }
  const fewest = [
    el("h2", "review-title", `Fewest: ${board.par} ${board.par === 1 ? "flip" : "flips"}`),
    flipStrip(board.puzzle.stack, board.best, "Mewtex's flips, one stack per flip"),
  ];
  // Asked for the answer: it comes first.
  if (state.gaveUp) box.append(...fewest);
  if (used > 0) {
    const shown = state.flips.slice(-MAX_STRIP);
    const hidden = state.flips.length - shown.length;
    const first = stackAfter({ stack: firstStack(state, board) }, state.flips.slice(0, hidden));
    const earlier = used - shown.length;
    box.append(
      el("h2", "review-title", `Your flips: ${used}${earlier > 0 ? `, the last ${shown.length} shown` : ""}`),
      flipStrip(first, shown, "Your flips, one stack per flip", earlier),
    );
  }
  if (!state.gaveUp) box.append(...fewest);
  return box;
}

function start(board: Board, puzzleNumber: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let busy = false;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  // Screen readers hear each flip's new stack and the finish from one hidden live region.
  const message = top.appendChild(el("p", "kit-message"));
  const meter = el("p", "meter");
  const said = document.body.appendChild(el("p", "fs-sr"));
  said.setAttribute("role", "status");
  const say = (text: string) => (said.textContent = text);

  const stack = createStack("The stack of cat boxes, top first", onTapBox);
  const reviewSlot = el("div", "review-slot");
  const answer = giveUpControl(() => {
    if (busy) return;
    state = giveUp(state, board);
    client.saveState(state);
    render();
    say(`The answer: sorted in ${board.par} flips.`);
    reviewSlot.querySelector<HTMLElement>(".review")?.focus({ preventScroll: true });
    const box = reviewSlot.getBoundingClientRect();
    revealInPage(box.top, box.bottom);
    finish();
  });
  app.replaceChildren(top, meter, stack.node, answer.node, reviewSlot);

  /** The result goes to the host once: when the stack is sorted or the player gives up. */
  function finish() {
    const result = resultOf(state, board);
    if (result) setTimeout(() => client.complete(result), 700);
  }

  function onTapBox(k: number) {
    if (busy || statusOf(state, board) !== "playing") return;
    if (k === 0) {
      message.textContent = "The top box has nothing on it. Tap a box lower down.";
      say(message.textContent);
      return;
    }
    const next = tap(state, board, k);
    if (next === state) return;
    busy = true;
    playSound("grab");
    const current = stackOf(state, board);
    stack.set(current, { highlight: k });
    void stack.animateFlip(k).then(() => {
      state = next;
      busy = false;
      client.saveState(state);
      const used = flipsUsed(state);
      client.reportGuess(openGuess(used), { livesLeft: null });
      const won = statusOf(state, board) === "won";
      playSound(won ? "correct" : "drop");
      const hadFocus = stack.node.contains(document.activeElement);
      render();
      // Sorted: the rows are disabled now, so a keyboard player moves on to the review.
      if (hadFocus && won) reviewSlot.querySelector<HTMLElement>(".review")?.focus({ preventScroll: true });
      const order = `Top to bottom: ${stackWords(stackOf(state, board))}.`;
      say(won ? `Sorted in ${used} ${used === 1 ? "flip" : "flips"}! ${order}` : `Flip ${used}. ${order}`);
      finish();
    });
  }

  function render() {
    const status = statusOf(state, board);
    const done = status !== "playing";
    const used = flipsUsed(state);
    stack.set(stackOf(state, board));
    stack.node.classList.toggle("done", done);
    for (const row of stack.rows) (row as HTMLButtonElement).disabled = done;

    meter.replaceChildren(el("b", "", `${used}`), ` ${used === 1 ? "flip" : "flips"} · Purrfect in ${board.par}`);
    answer.set({ hidden: done, struggling: struggling(used, board.par) });
    message.hidden = done;
    message.textContent = used === 0 ? "Tap a box to flip it and every box on top of it." : "Keep flipping: biggest at the bottom, smallest on top.";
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
    const state = restoreState(init.savedState, board);
    if (flipsUsed(state) === 0 && !state.gaveUp) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(board, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
