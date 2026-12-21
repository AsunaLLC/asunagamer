import { el, introButton, onTap, showIntro, verdictList, verdictRow } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  canUndo,
  finished,
  isValidPuzzle,
  legalJumps,
  replay,
  restoreState,
  resultOf,
  shortestRoute,
  type State,
  statusOf,
  UNDO,
} from "./logic";
import "./style.css";
import { createFloor } from "./view";

const app = document.getElementById("app")!;

const jumps = (n: number) => `${n} ${n === 1 ? "jump" : "jumps"}`;

function start(board: Board, puzzleNumber: number, state: State, client: GameClient<State>) {
  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  // The status line above says the jumps left after every jump; the meter is for the eye.
  const meter = el("p", "meter");
  // Screen readers only: the finish, once the status line has stepped aside.
  const finale = document.body.appendChild(el("p", "lt-sr"));
  finale.setAttribute("role", "status");
  const usedText = meter.appendChild(el("span", "used"));
  const leftText = meter.appendChild(el("span", "left"));

  const floor = createFloor(board.size, "The floor: tap a ringed tile to jump there", jump);

  const buttons = el("div", "buttons");
  const undoButton = buttons.appendChild(onTap("Undo", "kit-btn", undo));
  // Out of scored jumps, a player who'd rather not finish can see the answer.
  let showAnswer = false;
  const answerButton = buttons.appendChild(
    onTap("Show a shortest route", "kit-btn", () => {
      showAnswer = true;
      render();
      review.focus({ preventScroll: true });
      const box = review.getBoundingClientRect();
      revealInPage(box.top, box.bottom);
    }),
  );

  const play = el("div", "board");
  play.append(top, meter, floor.node, buttons);
  const review = el("section", "review");
  review.setAttribute("aria-label", "Your route and a shortest route");
  review.hidden = true;
  review.tabIndex = -1;
  app.replaceChildren(play, review);

  /** The result goes to the host once: when the fish is reached or the scored jumps run out. */
  let completed = false;
  function commit(move: number) {
    const hadFocus = play.contains(document.activeElement);
    const scoring = statusOf(state, board) === "playing";
    state.moves.push(move);
    client.saveState({ moves: [...state.moves] });
    const { used } = replay(state, board);
    if (scoring) client.reportGuess(Math.max(1, Math.min(used, board.cap)), { livesLeft: Math.max(0, board.cap - used) });
    render();
    // The tile just used is disabled now: keep keyboard players on the floor (or on the review once the fish is reached).
    const focus = document.activeElement as HTMLButtonElement | null;
    if (hadFocus && (!focus || focus === document.body || focus.disabled)) {
      if (finished(state, board)) review.focus({ preventScroll: true });
      else (floor.tiles.find((t) => !t.disabled) ?? (undoButton.disabled ? null : undoButton))?.focus({ preventScroll: true });
    }
    if (finished(state, board) && !finale.textContent) finale.textContent = `The cat reached the fish in ${jumps(replay(state, board).used)}.`;
    const result = resultOf(state, board);
    if (result && !completed) {
      completed = true;
      playSound(result.outcome === "won" ? "correct" : "wrong");
      setTimeout(() => client.complete(result), 700);
    } else if (!scoring && finished(state, board)) {
      playSound("correct");
    }
  }

  function jump(cell: number) {
    if (!legalJumps(state, board).includes(cell)) return;
    commit(cell);
  }

  function undo() {
    if (canUndo(state, board)) commit(UNDO);
  }

  function render() {
    const status = statusOf(state, board);
    // The floor is done once the cat is on the fish; past the scored jumps it stays live till then.
    const done = finished(state, board);
    const unscored = status === "lost" && !done;
    const { route, used } = replay(state, board);
    const at = route.at(-1)!;
    const targets = legalJumps(state, board);
    floor.set({ numbers: board.numbers, fish: board.fish, route, targets });

    undoButton.disabled = !canUndo(state, board);
    buttons.hidden = done;
    answerButton.hidden = !unscored || showAnswer;
    message.hidden = done;
    const left = board.cap - used;
    usedText.replaceChildren(el("b", "", String(used)), ` ${used === 1 ? "jump" : "jumps"} · Purrfect in ${board.par}`);
    leftText.replaceChildren(el("b", "", String(left)), ` left`);
    leftText.classList.toggle("low", left <= 2);
    leftText.hidden = status !== "playing";

    if (!done) {
      const n = board.numbers[at]!;
      if (targets.length === 0) message.textContent = `No jump of ${n} fits from here. Tap Undo to go back${unscored ? "" : " (the jump still counts)"}.`;
      else if (unscored) message.textContent = `Out of scored jumps. Keep going to reach the fish: on a ${n}, jump ${n} ${n === 1 ? "square" : "squares"}.`;
      else if (used === 0) message.textContent = `Tap a ringed tile to jump ${n} ${n === 1 ? "square" : "squares"}. Reach the fish in ${jumps(board.par)} for Purrfect.`;
      else message.textContent = `On a ${n}: jump ${n} ${n === 1 ? "square" : "squares"}. ${jumps(left)} left.`;
    }
    renderReview(done || showAnswer, done, status === "won", used);
  }

  function renderReview(show: boolean, reached: boolean, won: boolean, used: number) {
    review.hidden = !show;
    if (!show) return;
    const { route } = replay(state, board);
    const best = shortestRoute(board);
    const list = verdictList("Your result");
    const verdict = !won ? "wrong" : used === board.par ? "right" : "close";
    list.append(
      verdictRow({
        verdict,
        title: "Jumps to the fish",
        word: !won ? "Out of scored jumps" : used === board.par ? "Purrfect" : `${used - board.par} over Purrfect`,
        pick: won ? jumps(used) : reached ? `${jumps(used)}, ${board.cap} scored` : `${jumps(used)}, no fish yet`,
        answer: `Purrfect in ${board.par}`,
      }),
    );
    const theirs = createFloor(board.size, "A shortest route");
    theirs.set({ numbers: board.numbers, fish: board.fish, route: best, targets: [], best, trail: false });
    const shortest = el("div", "review-board");
    shortest.append(el("p", "", `A shortest route: ${jumps(board.par)}`), theirs.node);
    const undone = used - (route.length - 1);
    const note = `Your route above: ${jumps(route.length - 1)}${undone > 0 ? `, plus ${undone} undone` : ""}.`;
    review.replaceChildren(list, el("p", "review-note", note), shortest);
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
      client.reportError("Purrhop received an invalid puzzle.");
      return;
    }
    const board = boardOf(init.puzzle);
    const state = restoreState(init.savedState, board);
    if (state.moves.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(board, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
