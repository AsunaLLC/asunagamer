import { el, giveUpControl, introButton, onTap, showIntro, verdictList, verdictRow } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/giveup.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { openGuess, struggling } from "@purrhaps/play/open";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  canUndo,
  giveUp,
  isValidPuzzle,
  legalJumps,
  replay,
  restoreState,
  resultOf,
  shortestRoute,
  type State,
  statusOf,
  step,
  UNDO,
} from "./logic";
import "./style.css";
import { createFloor, MAX_TRAIL } from "./view";

const app = document.getElementById("app")!;

const jumps = (n: number) => `${n} ${n === 1 ? "jump" : "jumps"}`;

function start(board: Board, puzzleNumber: number, initial: State, client: GameClient<State>) {
  let state = initial;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  const meter = el("p", "meter");
  // Screen readers hear each jump, what the cat stands on and the finish from one hidden live region.
  const said = document.body.appendChild(el("p", "lt-sr"));
  said.setAttribute("role", "status");
  const say = (text: string) => (said.textContent = text);

  const floor = createFloor(board.size, "The floor: tap a ringed tile to jump there", move);

  const buttons = el("div", "buttons");
  const undoButton = buttons.appendChild(onTap("Undo", "kit-btn", () => move(UNDO)));
  const answer = giveUpControl(() => {
    state = giveUp(state, board);
    client.saveState(state);
    render();
    say(`The answer: the fish in ${jumps(board.par)}.`);
    review.focus({ preventScroll: true });
    const box = review.getBoundingClientRect();
    revealInPage(box.top, box.bottom);
    finish();
  });

  const play = el("div", "board");
  play.append(top, meter, floor.node, buttons, answer.node);
  const review = el("section", "review");
  review.setAttribute("aria-label", "Your route and a shortest route");
  review.hidden = true;
  review.tabIndex = -1;
  app.replaceChildren(play, review);

  /** The result goes to the host once: when the cat reaches the fish or the player gives up. */
  function finish() {
    const result = resultOf(state, board);
    if (result) setTimeout(() => client.complete(result), 700);
  }

  function move(to: number) {
    const next = step(state, board, to);
    if (next === state) return;
    const hadFocus = play.contains(document.activeElement);
    state = next;
    client.saveState(state);
    const { used } = replay(state, board);
    client.reportGuess(openGuess(used), { livesLeft: null });
    render();
    const won = statusOf(state, board) === "won";
    // The tile just used is disabled now: keep keyboard players on the floor (or on the review once the fish is reached).
    const focus = document.activeElement as HTMLButtonElement | null;
    if (hadFocus && (!focus || focus === document.body || focus.disabled)) {
      if (won) review.focus({ preventScroll: true });
      else (floor.tiles.find((t) => !t.disabled) ?? undoButton).focus({ preventScroll: true });
    }
    if (won) {
      playSound("correct");
      say(`The cat reached the fish in ${jumps(used)}.`);
      finish();
    } else say(`${to === UNDO ? "Undone. " : ""}${jumps(used)} so far. ${message.textContent}`);
  }

  function render() {
    const done = statusOf(state, board) !== "playing";
    const { route, used } = replay(state, board);
    const n = board.numbers[route.at(-1)!]!;
    const targets = legalJumps(state, board);
    floor.set({ numbers: board.numbers, fish: board.fish, route, targets });

    undoButton.disabled = !canUndo(state, board);
    buttons.hidden = done;
    answer.set({ hidden: done, struggling: struggling(used, board.par) });
    meter.replaceChildren(el("b", "", String(used)), ` ${used === 1 ? "jump" : "jumps"} · Purrfect in ${board.par}`);

    message.hidden = done;
    const squares = `${n} ${n === 1 ? "square" : "squares"}`;
    if (targets.length === 0) message.textContent = `No jump of ${n} fits from here. Tap Undo to go back (the jump still counts).`;
    else if (used === 0) message.textContent = `Tap a ringed tile to jump ${squares}. Reach the fish in ${jumps(board.par)} for Purrfect.`;
    else message.textContent = `On a ${n}: jump ${squares}.`;

    review.hidden = !done;
    review.replaceChildren(...(done ? reviewParts(route, used) : []));
  }

  function reviewParts(route: readonly number[], used: number): HTMLElement[] {
    const parts: HTMLElement[] = [];
    // Folded moves don't say which jumps were undone.
    const undone = state.from ? 0 : used - (route.length - 1);
    const made = `${jumps(used)}${undone > 0 ? `, ${undone} undone` : ""}`;
    if (statusOf(state, board) === "won") {
      const list = verdictList("Your result");
      list.append(
        verdictRow({
          verdict: used === board.par ? "right" : "close",
          title: "Jumps to the fish",
          word: used === board.par ? "Purrfect" : `${used - board.par} over Purrfect`,
          pick: made,
          answer: `Purrfect in ${board.par}`,
        }),
      );
      parts.push(list);
    } else if (used > 0) parts.push(el("p", "review-note", `You made ${made}.`));
    if (route.length - 1 > MAX_TRAIL) parts.push(el("p", "review-note", `The line on the floor above shows the last ${MAX_TRAIL} jumps of your route.`));

    const best = shortestRoute(board);
    const theirs = createFloor(board.size, "A shortest route");
    theirs.set({ numbers: board.numbers, fish: board.fish, route: best, targets: [], best, trail: false });
    const shortest = el("div", "review-board");
    shortest.append(el("p", "", `A shortest route: ${jumps(board.par)}`), theirs.node);
    return [...parts, shortest];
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
    if (state.moves.length === 0 && !state.gaveUp) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(board, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
