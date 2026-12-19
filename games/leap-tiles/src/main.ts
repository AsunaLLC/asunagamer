import { el, introButton, onTap, showIntro, verdictList, verdictRow } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  canUndo,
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

  const meter = el("p", "meter");
  meter.setAttribute("aria-live", "polite");
  const usedText = meter.appendChild(el("span", "used"));
  const leftText = meter.appendChild(el("span", "left"));

  const floor = createFloor(board.size, "The floor: tap a ringed tile to jump there", jump);

  const buttons = el("div", "buttons");
  const undoButton = buttons.appendChild(onTap("Undo", "kit-btn", undo));

  const play = el("div", "board");
  play.append(top, meter, floor.node, buttons);
  const review = el("section", "review");
  review.setAttribute("aria-label", "Your route and a shortest route");
  review.hidden = true;
  app.replaceChildren(play, review);

  function commit(move: number) {
    state.moves.push(move);
    client.saveState({ moves: [...state.moves] });
    const { used } = replay(state, board);
    client.reportGuess(Math.max(1, used), { livesLeft: board.cap - used });
    render();
    const result = resultOf(state, board);
    if (result) {
      playSound(result.outcome === "won" ? "correct" : "wrong");
      setTimeout(() => client.complete(result), 700);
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
    const done = status !== "playing";
    const { route, used } = replay(state, board);
    const at = route.at(-1)!;
    const targets = legalJumps(state, board);
    floor.set({ numbers: board.numbers, fish: board.fish, route, targets });

    undoButton.disabled = !canUndo(state, board);
    buttons.hidden = done;
    message.hidden = done;
    const left = board.cap - used;
    usedText.replaceChildren(el("b", "", String(used)), ` ${used === 1 ? "jump" : "jumps"} · Purrfect in ${board.par}`);
    leftText.replaceChildren(el("b", "", String(left)), ` left`);
    leftText.classList.toggle("low", left <= 2);
    leftText.hidden = done;

    if (!done) {
      const n = board.numbers[at]!;
      if (targets.length === 0) message.textContent = `No jump of ${n} fits from here. Tap Undo to go back (the jump still counts).`;
      else if (used === 0) message.textContent = `Tap a ringed tile to jump ${n} ${n === 1 ? "square" : "squares"}. Reach the fish in ${jumps(board.par)} for Purrfect.`;
      else message.textContent = `On a ${n}: jump ${n} ${n === 1 ? "square" : "squares"}. ${jumps(left)} left.`;
    }
    renderReview(done, status === "won", used);
  }

  function renderReview(done: boolean, won: boolean, used: number) {
    review.hidden = !done;
    if (!done) return;
    const { route } = replay(state, board);
    const best = shortestRoute(board);
    const list = verdictList("Your result");
    const verdict = !won ? "wrong" : used === board.par ? "right" : "close";
    list.append(
      verdictRow({
        verdict,
        title: "Jumps to the fish",
        word: !won ? "Fish got away" : used === board.par ? "Purrfect" : `${used - board.par} over Purrfect`,
        pick: won ? jumps(used) : `${jumps(used)}, no fish`,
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
  if (restored) client.complete(restored);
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
