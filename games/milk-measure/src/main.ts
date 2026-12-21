import { el, introButton, onTap, placeable, showIntro, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { parsePuzzle } from "./content";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  empty,
  finished,
  levelsOf,
  type Move,
  play,
  restoreState,
  resultOf,
  type State,
  statusOf,
  tryMove,
} from "./logic";
import { pour } from "./solver";
import "./style.css";
import { createCounter, JUG, LETTERS, moveRow, moveText, SINK, targetCard } from "./view";

const app = document.getElementById("app")!;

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
  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your moves");
  const review = el("section", "review");
  review.setAttribute("aria-label", "Review");
  // Out of scored moves, a player who'd rather not finish can see the answer.
  let showAnswer = false;
  const answerButton = onTap("Show the fewest moves", "kit-btn", () => {
    showAnswer = true;
    render();
    const box = review.getBoundingClientRect();
    revealInPage(box.top, box.bottom);
    focusReview();
  });

  app.replaceChildren(top, goal, counter.node, answerButton, log, review);

  const placer = placeable({
    root: counter.node,
    enabled: () => !finished(state, board),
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

  /** The result goes to the host once: when the target is measured or the scored moves run out. */
  let completed = false;
  function commit(move: Move) {
    const scoring = statusOf(state, board) === "playing";
    const next = play(state, board, move);
    if (next === state) return;
    state = next;
    client.saveState(state);
    if (scoring) client.reportGuess(state.moves.length, { livesLeft: null });
    const result = resultOf(state, board);
    const first = result !== null && !completed;
    if (first) {
      completed = true;
      playSound(result.outcome === "won" ? "correct" : "wrong");
    } else if (!scoring && finished(state, board)) {
      playSound("correct");
    }
    render(true);
    announce(move, scoring);
    if (finished(state, board)) focusReview();
    if (first) setTimeout(() => client.complete(result), 900);
  }

  /** Speak what the move did: the bowls after it and the moves left, or how it ended. */
  function announce(move: Move, scoring: boolean) {
    const levels = levelsOf(state, board);
    const bowls = levels.map((x, i) => `${LETTERS[i]} ${x} of ${board.sizes[i]}`).join(", ");
    const used = state.moves.length;
    const left = board.limit - used;
    let after: string;
    if (finished(state, board)) {
      const hit = levels.findIndex((x) => x === board.target);
      after = `Measured ${board.target} in bowl ${LETTERS[hit]} in ${plural(used, "move", "moves")}. Purrfect in ${board.par}.`;
    } else if (statusOf(state, board) === "lost") {
      after = scoring ? "Out of scored moves. Keep going to measure it." : plural(used, "move", "moves") + ".";
    } else after = `${plural(used, "move", "moves")}, ${left} left.`;
    status.textContent = `${moveText(move)}. Bowls: ${bowls}. ${after}`;
  }

  /** The bowls are disabled once it's measured: keep focus on the page, on the review. */
  function focusReview() {
    const head = review.querySelector<HTMLElement>(".review-head");
    if (!head) return;
    head.tabIndex = -1;
    head.focus({ preventScroll: true });
  }

  function render(animate = false) {
    const levels = levelsOf(state, board);
    const status = statusOf(state, board);
    // The bowls are done once a bowl holds the target; past the scored moves they stay live till then.
    const done = finished(state, board);
    const unscored = status === "lost" && !done;
    const used = state.moves.length;
    counter.set(levels, { target: board.target, animate: animate && !reducedMotion() });
    counter.node.classList.toggle("done", done);
    for (const b of [counter.jug, counter.sink, ...counter.bowls.map((x) => x.button)]) b.disabled = done;
    answerButton.hidden = !unscored || showAnswer;

    const scoring = status === "playing";
    const left = board.limit - used;
    const parts = [
      el("span", "meter-moves", plural(used, "move", "moves")),
      el("span", "meter-par", `Purrfect in ${board.par}`),
      el("span", "meter-left", scoring ? `${left} left` : ""),
    ];
    for (const p of parts) p.setAttribute("aria-hidden", "true");
    // A paragraph can't take aria-label: the spoken line is hidden text instead.
    const spoken = el(
      "span",
      "kit-sr",
      scoring ? `${plural(used, "move", "moves")} made, Purrfect in ${board.par}, ${left} left` : `${plural(used, "move", "moves")}, Purrfect in ${board.par}`,
    );
    meter.replaceChildren(...parts, spoken);

    message.hidden = done;
    if (!done && placer.held === null) {
      if (unscored) message.textContent = "Out of scored moves. Keep going to measure it.";
      else if (used === 0) message.textContent = "Drag or tap the jug, then a bowl.";
      else if (left <= 3) message.textContent = `Careful: ${plural(left, "move", "moves")} left.`;
      else message.textContent = "Drag a bowl onto another to pour, or onto the sink to empty it.";
    }

    const showReview = done || showAnswer;
    let after = empty(board);
    const rows = state.moves.map((m, i) => {
      after = pour(board.sizes, after, m) ?? after;
      return moveRow(i + 1, m, after, board.sizes, board.target);
    });
    log.replaceChildren(...rows);
    log.hidden = showReview || rows.length === 0;
    review.hidden = !showReview;
    if (showReview) drawReview(status === "won", done);
  }

  function drawReview(won: boolean, measured: boolean) {
    const n = state.moves.length;
    const mine = el("div", "review-col");
    const head = mine.appendChild(el("h2", "review-head"));
    const words = won
      ? ` Your ${plural(n, "move", "moves")}`
      : measured
        ? ` Out of scored moves: measured in ${plural(n, "move", "moves")}`
        : ` Out of scored moves: ${plural(n, "move", "moves")} so far`;
    head.append(verdictMark(won ? "right" : "wrong", won ? "Measured." : undefined), document.createTextNode(words));
    const ol = mine.appendChild(el("ol", "log"));
    let after = empty(board);
    state.moves.forEach((m, i) => {
      after = pour(board.sizes, after, m) ?? after;
      ol.appendChild(moveRow(i + 1, m, after, board.sizes, board.target));
    });

    const par = el("div", "review-col");
    par.appendChild(el("h2", "review-head", `Fewest: ${plural(board.par, "move", "moves")}`));
    const pl = par.appendChild(el("ol", "log"));
    after = empty(board);
    board.solution.forEach((m, i) => {
      after = pour(board.sizes, after, m) ?? after;
      pl.appendChild(moveRow(i + 1, m, after, board.sizes, board.target));
    });
    review.replaceChildren(mine, par);
  }

  render();
  const restored = resultOf(state, board);
  if (restored) {
    completed = true;
    client.complete(restored);
  }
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
    if (state.moves.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(board, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
