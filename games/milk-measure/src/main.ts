import { el, giveUpControl, introButton, placeable, showIntro, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/giveup.css";
import "@purrhaps/game-kit/place.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { openGuess, struggling } from "@purrhaps/play/open";
import { parsePuzzle } from "./content";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  empty,
  firstLevels,
  giveUp,
  levelsAfter,
  levelsOf,
  type Move,
  movesUsed,
  play,
  restoreState,
  resultOf,
  type State,
  statusOf,
  tryMove,
} from "./logic";
import type { Levels } from "./solver";
import "./style.css";
import { createCounter, JUG, LETTERS, moveRow, moveText, SINK, targetCard } from "./view";

const app = document.getElementById("app")!;

/** Most of the player's moves a list shows: a long game shows its latest ones. */
const MAX_ROWS = 20;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Placeable ids to a move: "jug" → "b1" fills B, "b0" → "sink" empties A, "b0" → "b2" pours A into C. */
function moveOf(item: string, target: string): Move | null {
  const bowl = (id: string) => (/^b[0-2]$/.test(id) ? Number(id.slice(1)) : null);
  const to = target === SINK ? "sink" : bowl(target);
  if (to === null) return null;
  if (item === JUG) return to === "sink" ? null : { from: "jug", to };
  const from = bowl(item);
  return from === null ? null : { from, to };
}

/** A list of moves with the bowls after each: `first`, then `moves`. `before` moves came earlier. */
function moveList(board: Board, first: Levels, moves: readonly Move[], before = 0): HTMLElement {
  const list = el("ol", "log");
  let levels = [...first];
  moves.forEach((m, i) => {
    levels = levelsAfter(board, levels, [m]);
    list.appendChild(moveRow(before + i + 1, m, levels, board.sizes, board.target));
  });
  return list;
}

/** The player's latest moves, and how many of them the list shows. */
function latestMoves(board: Board, state: State): { list: HTMLElement; shown: number } {
  const moves = state.moves.slice(-MAX_ROWS);
  const first = levelsAfter(board, firstLevels(state, board), state.moves.slice(0, state.moves.length - moves.length));
  const list = moveList(board, first, moves, movesUsed(state) - moves.length);
  list.setAttribute("aria-label", "Your moves");
  return { list, shown: moves.length };
}

function start(board: Board, puzzleNumber: number, initial: State, client: GameClient<State>) {
  let state = initial;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  // The hint line is visible only; what a move did is spoken from `status` (picking up is spoken by placeable).
  const message = top.appendChild(el("p", "kit-message"));
  const status = document.body.appendChild(el("p", "kit-sr"));
  status.setAttribute("role", "status");

  const goal = el("div", "goal");
  goal.appendChild(targetCard(board.target));
  const meter = goal.appendChild(el("p", "meter"));

  const counter = createCounter(board.sizes);
  const log = el("div", "moves");
  const review = el("section", "review");
  review.setAttribute("aria-label", "Review");
  const answer = giveUpControl(() => {
    if (placer.held !== null) placer.release();
    state = giveUp(state, board);
    client.saveState(state);
    render();
    status.textContent = `The answer: ${board.target} measured in ${plural(board.par, "move", "moves")}.`;
    focusReview();
    const box = review.getBoundingClientRect();
    revealInPage(box.top, box.bottom);
    finish();
  });

  app.replaceChildren(top, goal, counter.node, answer.node, log, review);

  const placer = placeable({
    root: counter.node,
    enabled: () => statusOf(state, board) === "playing",
    accepts(item, target) {
      const move = moveOf(item, target);
      return move !== null && tryMove(state, board, move) !== null;
    },
    label: (item) => (item === JUG ? "the jug" : `bowl ${LETTERS[Number(item.slice(1))]}`),
    onHold(item) {
      if (item === null) return render();
      if (item === JUG) message.textContent = "Tap a bowl to fill it from the jug.";
      else message.textContent = `Tap a bowl to pour ${LETTERS[Number(item.slice(1))]} into it, or the sink to empty it.`;
    },
    onPlace(item, target) {
      const move = moveOf(item, target);
      if (move) commit(move);
    },
  });

  /** The result goes to the host once: when the target is measured or the player gives up. */
  function finish() {
    const result = resultOf(state, board);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  function commit(move: Move) {
    const next = play(state, board, move);
    if (next === state) return;
    state = next;
    client.saveState(state);
    client.reportGuess(openGuess(movesUsed(state)), { livesLeft: null });
    render(true);
    announce(move);
    if (statusOf(state, board) !== "won") return;
    playSound("correct");
    focusReview();
    finish();
  }

  /** Speak what the move did: the bowls after it and the moves so far, or how it ended. */
  function announce(move: Move) {
    const levels = levelsOf(state, board);
    const bowls = levels.map((x, i) => `${LETTERS[i]} ${x} of ${board.sizes[i]}`).join(", ");
    const used = plural(movesUsed(state), "move", "moves");
    const hit = levels.indexOf(board.target);
    const after = hit >= 0 ? `Measured ${board.target} in bowl ${LETTERS[hit]} in ${used}. Purrfect in ${board.par}.` : `${used}.`;
    status.textContent = `${moveText(move)}. Bowls: ${bowls}. ${after}`;
  }

  /** The bowls are disabled once it's over: keep focus on the page, on the review. */
  function focusReview() {
    const head = review.querySelector<HTMLElement>(".review-head");
    if (!head) return;
    head.tabIndex = -1;
    head.focus({ preventScroll: true });
  }

  function render(animate = false) {
    const levels = levelsOf(state, board);
    const done = statusOf(state, board) !== "playing";
    const used = movesUsed(state);
    counter.set(levels, { target: board.target, animate: animate && !reducedMotion() });
    counter.node.classList.toggle("done", done);
    for (const b of [counter.jug, counter.sink, ...counter.bowls.map((x) => x.button)]) b.disabled = done;
    answer.set({ hidden: done, struggling: struggling(used, board.par) });

    // The space keeps the two apart in the text (flex ignores it).
    meter.replaceChildren(el("span", "", plural(used, "move", "moves")), " ", el("span", "meter-par", `Purrfect in ${board.par}`));

    message.hidden = done;
    if (!done && placer.held === null) {
      message.textContent = used === 0 ? "Drag or tap the jug, then a bowl." : "Drag a bowl onto another to pour, or onto the sink to empty it.";
    }

    log.hidden = done || used === 0;
    review.hidden = !done;
    if (done) drawReview();
    else drawLog();
  }

  function drawLog() {
    const { list, shown } = latestMoves(board, state);
    const used = movesUsed(state);
    log.replaceChildren(...(used > shown ? [el("p", "moves-note", `The last ${shown} of ${used} moves`)] : []), list);
  }

  function drawReview() {
    const won = statusOf(state, board) === "won";
    const used = movesUsed(state);
    const cols: HTMLElement[] = [];
    if (used > 0) {
      const { list, shown } = latestMoves(board, state);
      const mine = el("div", "review-col");
      const head = mine.appendChild(el("h2", "review-head"));
      if (won) head.appendChild(verdictMark("right", "Measured."));
      head.append(`Your moves: ${used}${used > shown ? `, the last ${shown} shown` : ""}`);
      mine.appendChild(list);
      cols.push(mine);
    }
    const fewest = el("div", "review-col");
    fewest.append(el("h2", "review-head", `Fewest: ${plural(board.par, "move", "moves")}`), moveList(board, empty(board), board.solution));
    // A player who asked for the answer gets it first.
    if (won) cols.push(fewest);
    else cols.unshift(fewest);
    review.replaceChildren(...cols);
  }

  render();
  const restored = resultOf(state, board);
  if (restored) client.complete(restored);
}

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    let board: Board;
    try {
      board = boardOf(parsePuzzle(init.puzzle));
    } catch {
      client.reportError("Milk Measure received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, board);
    if (movesUsed(state) === 0 && !state.gaveUp) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(board, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
