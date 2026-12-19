import { createLives, el, introButton, onTap, showIntro, type Verdict, verdictList, verdictRow } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  adjacent,
  type Board,
  bestTotal,
  boardOf,
  colOf,
  type ExtendProblem,
  extendProblem,
  isComplete,
  isValidPuzzle,
  noise,
  type Puzzle,
  restoreState,
  resultOf,
  rowOf,
  sameRoute,
  scoreFor,
  type State,
  statusOf,
} from "./logic";
import "./style.css";
import { createFloor, routeThumb } from "./view";

const app = document.getElementById("app")!;

const creaks = (n: number) => `${n} ${n === 1 ? "creak" : "creaks"}`;
const triesText = (left: number) => `${left} ${left === 1 ? "try" : "tries"} left`;

function refusal(problem: ExtendProblem): string {
  switch (problem) {
    case "visited":
      return "The cat never steps on the same board twice. Drag back to undo.";
    case "arrived":
      return "The cat is at the fridge. Tap Submit, or drag back to change the route.";
    case "not-next":
      return "Step to a board next to the end of the route: up, down, left or right.";
    default:
      return "";
  }
}

/** How a try did: the quietest route, some credit, or none. */
function verdictFor(total: number, board: Board): Verdict {
  if (total === board.par) return "right";
  return scoreFor(total, board.par) > 0 ? "close" : "wrong";
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const board = boardOf(puzzle);
  // The route being drawn. After a try it stays on the floor, so the next one can start from it.
  let path: number[] = state.tries.at(-1)?.slice() ?? [board.start];
  let dragging = false;
  let lastProblemTile = -1;

  // One row for How to play and the running total, so the floor and its buttons fit a small phone.
  const top = el("div", "top");
  const meter = el("p", "meter");
  meter.setAttribute("aria-live", "polite");
  top.append(introButton({ ...INTRO, puzzleNumber }), meter);
  const message = el("p", "kit-message");
  message.setAttribute("aria-live", "polite");

  const floor = createFloor(board, "The floor: drag from the cat to draw a route to the fridge");
  floor.node.tabIndex = 0;

  const legend = el("p", "legend");
  const buttons = el("div", "buttons");
  const undoButton = buttons.appendChild(onTap("Undo", "kit-btn", undo));
  const clearButton = buttons.appendChild(onTap("Clear", "kit-btn", () => setPath([board.start])));
  const sendButton = buttons.appendChild(onTap("Submit", "kit-btn primary", send));

  // Paw icons show the tries; the text says it plainly (and is what screen readers hear).
  const counter = el("div", "counter");
  const lives = createLives(maxTries);
  lives.node.setAttribute("aria-hidden", "true");
  const triesLeft = el("p", "tries-left");
  counter.append(lives.node, triesLeft);

  const log = el("div", "log");

  const play = el("div", "board");
  play.append(top, message, floor.node, legend, buttons, counter);
  app.replaceChildren(play, log);

  const over = () => statusOf(state, board, maxTries) !== "playing";

  function setPath(next: number[]) {
    path = next;
    render();
  }

  function undo() {
    if (path.length > 1) setPath(path.slice(0, -1));
  }

  /** Step onto `c` from the head of the route, or back up if it's the board before. */
  function step(c: number, explain: boolean): boolean {
    if (c === path.at(-2)) {
      setPath(path.slice(0, -1));
      return true;
    }
    const problem = extendProblem(path, c, board);
    if (problem === null) {
      setPath([...path, c]);
      return true;
    }
    if (explain && c !== lastProblemTile) {
      lastProblemTile = c;
      flash(refusal(problem));
    }
    return false;
  }

  /** Follow the pointer to `c`, filling in boards a fast drag skipped over. */
  function dragTo(c: number) {
    for (let guard = 0; guard < board.rows + board.cols; guard++) {
      const head = path.at(-1)!;
      if (head === c) return;
      if (adjacent(head, c, board.cols) || c === path.at(-2)) {
        step(c, true);
        return;
      }
      const dr = rowOf(c) - rowOf(head);
      const dc = colOf(c) - colOf(head);
      const next = Math.abs(dr) >= Math.abs(dc) ? head + Math.sign(dr) * board.cols : head + Math.sign(dc);
      if (!step(next, true)) return;
    }
  }

  floor.node.addEventListener("pointerdown", (e) => {
    if (over()) return;
    const c = floor.tileAt(e.clientX, e.clientY);
    if (c === null) return;
    e.preventDefault();
    lastProblemTile = -1;
    const at = path.indexOf(c);
    if (at >= 0) {
      // Grab the route at any board to redraw it from there (a tap on it cuts the route back to it).
      if (at < path.length - 1) setPath(path.slice(0, at + 1));
      dragging = true;
    } else {
      dragging = step(c, true);
    }
    if (dragging) floor.node.setPointerCapture(e.pointerId);
  });
  floor.node.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const c = floor.tileAt(e.clientX, e.clientY);
    if (c !== null) dragTo(c);
  });
  const stop = () => {
    dragging = false;
  };
  floor.node.addEventListener("pointerup", stop);
  floor.node.addEventListener("pointercancel", stop);

  floor.node.addEventListener("keydown", (e) => {
    if (over()) return;
    const head = path.at(-1)!;
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      const r = rowOf(head) + m[0];
      const c = colOf(head) + m[1];
      if (r < 0 || c < 0 || r >= board.rows || c >= board.cols) return;
      lastProblemTile = -1;
      step(r * board.cols + c, true);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      undo();
    } else if (e.key === "Enter") {
      e.preventDefault();
      send();
    }
  });

  function send() {
    if (over()) return;
    if (!isComplete(path, board)) return flash("Draw the route all the way to the fridge, then submit.");
    if (state.tries.some((t) => sameRoute(t, path))) return flash("You already tried that route. Change at least one board.");
    const before = bestTotal(state, board);
    state.tries.push(structuredClone(path));
    client.saveState(state);
    client.reportGuess(state.tries.length);
    const total = noise(path, board);
    const verdict = verdictFor(total, board);
    playSound(verdict === "right" ? "correct" : verdict === "close" ? "close" : "wrong");
    fresh = true;
    note = verdict === "right" ? "" : before !== null && total >= before ? `${creaks(total)}: no quieter than your best.` : `${creaks(total)}. Mewtex knows a quieter route.`;
    render();
    const result = resultOf(state, board, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  /** A try was just scored: highlight its row once. */
  let fresh = false;
  /** What the last try earned, shown until the route changes. */
  let note = "";
  let flashTimer = 0;
  function flash(text: string) {
    message.textContent = text;
    message.classList.add("warn");
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(render, 2200);
  }

  /** Your tries: while playing, each route and its total; once finished, each against the quietest. */
  function tryRows(finished: boolean): HTMLElement {
    const list = finished ? verdictList() : el("ol", "tries");
    list.setAttribute("aria-label", "Your tries");
    state.tries.forEach((t, i) => {
      const total = noise(t, board);
      let row: HTMLElement;
      if (finished) {
        row = verdictRow({
          verdict: verdictFor(total, board),
          title: `Try ${i + 1}`,
          pick: creaks(total),
          answer: creaks(board.par),
          word: total === board.par ? "Quietest" : undefined,
          extra: routeThumb(t, board),
        });
      } else {
        row = el("li", "try");
        row.appendChild(routeThumb(t, board));
        const text = row.appendChild(el("span", "try-text"));
        text.append(el("b", "", `Try ${i + 1}`), el("span", "", creaks(total)));
      }
      if (fresh && i === state.tries.length - 1) row.classList.add("new");
      list.appendChild(row);
    });
    return list;
  }
  const done = () => over();

  function render() {
    const finished = done();
    const best = bestTotal(state, board);
    const bestRoute = state.tries.find((t) => noise(t, board) === best);

    floor.set(finished ? { path: bestRoute ?? [], truth: board.best } : { path });
    floor.node.classList.toggle("done", finished);
    floor.node.classList.toggle("start-here", !finished && path.length === 1);

    const complete = isComplete(path, board);
    const repeat = state.tries.some((t) => sameRoute(t, path));
    undoButton.disabled = finished || path.length <= 1;
    clearButton.disabled = finished || path.length <= 1;
    sendButton.disabled = finished || !complete || repeat;
    buttons.hidden = finished;
    counter.hidden = finished;
    message.hidden = finished;

    meter.replaceChildren();
    meter.classList.toggle("full", !finished && complete);
    if (finished) {
      meter.append("Quietest: ", el("b", "", creaks(board.par)));
    } else {
      meter.append(el("b", "", String(noise(path, board))), ` ${noise(path, board) === 1 ? "creak" : "creaks"} so far`);
    }

    legend.replaceChildren();
    legend.hidden = !finished;
    if (finished && best !== null) {
      const item = (key: string, text: string) => {
        const span = el("span", "legend-item");
        span.append(el("span", `key ${key}`), text);
        return span;
      };
      legend.append(item("truth-key", `Quietest route, ${creaks(board.par)}`));
      if (best !== board.par) legend.append(item("best-key", `Your best, ${creaks(best)}`));
    }

    lives.update(maxTries - state.tries.length);
    triesLeft.textContent = triesText(maxTries - state.tries.length);
    log.replaceChildren();
    if (state.tries.length) log.appendChild(tryRows(finished));
    fresh = false;

    message.classList.remove("warn");
    if (finished) message.textContent = "";
    else if (repeat && note) message.textContent = `${note} Change the route to try again.`;
    else if (repeat) message.textContent = "You already tried that route. Change at least one board.";
    else if (complete) message.textContent = `The cat reaches the fridge: ${creaks(noise(path, board))}. Tap Submit.`;
    else if (path.length === 1) message.textContent = "Drag from the cat to the fridge, one board at a time.";
    else message.textContent = "Keep going. Drag back to undo.";
    if (!repeat) note = "";
  }

  render();

  const restored = resultOf(state, board, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Purrquet received an invalid puzzle.");
      return;
    }
    const board = boardOf(init.puzzle);
    const state = restoreState(init.savedState, board, init.maxTries);
    if (state.tries.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
