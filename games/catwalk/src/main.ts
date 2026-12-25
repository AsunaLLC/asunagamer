import { el, giveUpControl, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/giveup.css";
import { openGuess } from "@purrhaps/play/open";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  adjacent,
  type Board,
  boardOf,
  colOf,
  type ExtendProblem,
  extendProblem,
  brokenClues,
  drawnWalk,
  giveUp,
  isCompleteGuess,
  isValidPuzzle,
  knowledge,
  missedGiven,
  type Puzzle,
  restoreState,
  resultOf,
  rowOf,
  sameWalk,
  SIZE,
  type State,
  statusOf,
  submitWalk,
  triesUsed,
} from "./logic";
import "./style.css";
import { createGarden, createYard, tileKind, tileName, tryRow } from "./view";

const app = document.getElementById("app")!;

function refusal(problem: ExtendProblem, board: Board): string {
  switch (problem) {
    case "visited":
      return "A walk can't use the same tile twice.";
    case "too-long":
      return `That's all ${board.length} tiles. Tap Submit walk, or drag back.`;
    case "bowl-early":
      return `The bowl has to be the last tile, tile ${board.length}.`;
    case "bowl-last":
      return `Tile ${board.length} has to be the bowl.`;
    case "not-next":
      return "Step to a tile next to the end of your walk.";
    default:
      return "";
  }
}

const triesText = (n: number) => `${n} ${n === 1 ? "try" : "tries"}`;

/** Most tries the list under the garden draws. */
const LOG_ROWS = 10;
/** This many wrong tries is clearly stuck: "Show answer" gets easier to spot. */
const STUCK = 3;

function start(puzzle: Puzzle, puzzleNumber: number, initial: State, client: GameClient<State>) {
  const board = boardOf(puzzle);
  let state = initial;
  // The walk being drawn. A wrong try stays on the board, with the clues it broke marked, so it can be fixed.
  let path = drawnWalk(state, board);
  let dragging = false;
  let lastProblemTile = -1;
  const known = knowledge(board);

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  // Screen readers hear the walk and each outcome from one hidden live region, not the visible lines.
  const message = top.appendChild(el("p", "kit-message"));
  const meter = el("p", "meter");
  const said = document.body.appendChild(el("p", "cw-sr"));
  said.setAttribute("role", "status");
  const hint = document.body.appendChild(
    el(
      "p",
      "cw-sr",
      `Draw a ${board.length}-tile walk from the cat flap to the bowl. Arrow keys step from the end of your walk, Backspace undoes a step and Enter submits. You can also pick the tile next to the end of your walk.`,
    ),
  );
  hint.id = "cw-hint";
  let sayTimer = 0;
  function say(text: string) {
    clearTimeout(sayTimer);
    said.textContent = "";
    sayTimer = window.setTimeout(() => (said.textContent = text), 120);
  }

  const garden = createGarden("The garden");
  const yard = createYard(garden, board.rowCounts, board.colCounts);

  const buttons = el("div", "buttons");
  const undoButton = buttons.appendChild(onTap("Undo", "kit-btn", undo));
  const clearButton = buttons.appendChild(onTap("Clear", "kit-btn", () => setPath([board.start])));
  const sendButton = buttons.appendChild(onTap("Submit walk", "kit-btn primary", send));

  const answer = giveUpControl(() => {
    state = giveUp(state, board);
    client.saveState(state);
    render();
    // Focus reads the garden's label: it now shows the cat's real walk.
    garden.node.focus({ preventScroll: true });
    const box = yard.node.getBoundingClientRect();
    revealInPage(box.top, box.bottom);
    finish();
  });
  const counter = el("p", "counter");
  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your tries");

  const play = el("div", "board");
  play.append(top, meter, yard.node, buttons, answer.node, counter);
  app.replaceChildren(play, log);

  const over = () => statusOf(state, board) !== "playing";

  /** The result goes to the host once: when the walk is found or the player gives up. */
  function finish() {
    const result = resultOf(state, board);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  /** Save the walk being drawn. A drag saves where it lets go, not on every tile. */
  function savePath() {
    if (dragging || over() || sameWalk(path, drawnWalk(state, board))) return;
    state = { ...state, path };
    client.saveState(state);
  }

  function setPath(next: number[]) {
    path = next;
    savePath();
    render();
    sayWalk();
  }

  function sayWalk() {
    const head = path.at(-1)!;
    // Focused on the garden, the screen reader already reads the new end of the walk (the grid's active tile).
    if (document.activeElement === garden.node) {
      if (isCompleteGuess(path, board)) say("All tiles drawn. Submit walk when ready.");
      return;
    }
    if (path.length === 1) return say(`At the cat flap, ${tileName(head)}. 1 of ${board.length} tiles.`);
    const done = isCompleteGuess(path, board) ? " All tiles drawn. Submit walk when ready." : "";
    say(`${path.length} of ${board.length} tiles: ${tileName(head)}, ${tileKind(head, board.start, board.end, known)}.${done}`);
  }

  /** Pick one tile (a click or a screen reader's double tap): step onto it or back up to it. */
  function tapTile(c: number) {
    if (over()) return;
    lastProblemTile = -1;
    const at = path.indexOf(c);
    if (at >= 0) setPath(path.slice(0, at + 1));
    else step(c, true);
  }

  function undo() {
    if (path.length > 1) setPath(path.slice(0, -1));
  }

  /** Step onto `c` from the head of the walk, or back up if it's the previous tile. */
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
      flash(refusal(problem, board));
    }
    return false;
  }

  /** Follow the pointer to `c`, filling in tiles a fast drag skipped over. */
  function dragTo(c: number) {
    for (let guard = 0; guard < SIZE * 2; guard++) {
      const head = path.at(-1)!;
      if (head === c) return;
      if (adjacent(head, c)) {
        step(c, true);
        return;
      }
      const dr = rowOf(c) - rowOf(head);
      const dc = colOf(c) - colOf(head);
      const next = Math.abs(dr) >= Math.abs(dc) ? head + Math.sign(dr) * SIZE : head + Math.sign(dc);
      if (!step(next, true)) return;
    }
  }

  // A pointer press already acted; its click doesn't act again. A click with no press (a screen reader) picks the tile.
  let pressedAt = -Infinity;
  garden.node.addEventListener("pointerdown", (e) => {
    pressedAt = e.timeStamp;
    if (over()) return;
    const c = garden.tileAt(e.clientX, e.clientY);
    if (c === null) return;
    e.preventDefault();
    lastProblemTile = -1;
    const at = path.indexOf(c);
    if (at >= 0) {
      // Grab the walk at any tile to redraw it from there.
      setPath(path.slice(0, at + 1));
      dragging = true;
    } else {
      dragging = step(c, true) || adjacent(path.at(-1)!, c);
    }
    if (dragging) garden.node.setPointerCapture(e.pointerId);
  });
  garden.node.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const c = garden.tileAt(e.clientX, e.clientY);
    if (c !== null) dragTo(c);
  });
  const stop = () => {
    dragging = false;
    savePath();
  };
  garden.node.addEventListener("pointerup", stop);
  garden.node.addEventListener("pointercancel", () => {
    stop();
    pressedAt = -Infinity;
  });
  garden.node.addEventListener("click", (e) => {
    if (e.timeStamp - pressedAt < 3000) {
      pressedAt = -Infinity;
      return;
    }
    const tile = (e.target as Element).closest<HTMLElement>("[data-cell]");
    if (tile) tapTile(Number(tile.dataset.cell));
  });

  garden.node.addEventListener("keydown", (e) => {
    if (over()) return;
    const head = path.at(-1)!;
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      const r = rowOf(head) + m[0];
      const c = colOf(head) + m[1];
      if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return;
      lastProblemTile = -1;
      step(r * SIZE + c, true);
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
    if (!isCompleteGuess(path, board)) {
      return flash(`Draw all ${board.length} tiles, from the cat flap to the bowl, then submit.`);
    }
    if (missedGiven(path, board).length) {
      return flash("Your walk has to pass every paw print.");
    }
    if (state.guesses.some((g) => sameWalk(g, path))) {
      return flash("You already tried that walk. Change at least one tile.");
    }
    state = submitWalk(state, board, path);
    client.saveState(state);
    const n = triesUsed(state);
    client.reportGuess(openGuess(n), { livesLeft: null });
    fresh = true;
    render();
    if (over()) {
      say(`That's the cat's walk! Solved on try ${n}.`);
      playSound("correct");
      return finish();
    }
    const b = brokenClues(path, board);
    const names = [...b.rows.map((r) => `row ${r + 1}`), ...b.cols.map((c) => `column ${c + 1}`)];
    say(`Try ${n} broke ${names.length} ${names.length === 1 ? "clue" : "clues"}: ${names.join(", ")}. Fix your walk and submit it again.`);
    playSound("wrong");
  }

  /** A walk was just scored: highlight its row in the tries once. */
  let fresh = false;
  let flashTimer = 0;
  function flash(text: string) {
    message.textContent = text;
    message.classList.add("warn");
    say(text);
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(render, 1800);
  }

  function render() {
    const status = statusOf(state, board);
    const done = status !== "playing";
    const last = state.guesses.at(-1);

    garden.set({
      start: board.start,
      end: board.end,
      known,
      path: done ? [] : path,
      truth: done ? board.route : undefined,
    });
    garden.node.classList.toggle("done", done);
    // Playing, the garden is one keyboard stop: the arrow keys step the walk and the end of the walk is its active tile.
    garden.node.setAttribute("aria-label", done ? "The garden, showing the cat's real walk" : "The garden");
    garden.node.setAttribute("aria-readonly", String(done));
    garden.node.tabIndex = done ? -1 : 0;
    if (done) {
      garden.node.removeAttribute("aria-describedby");
      garden.node.removeAttribute("aria-activedescendant");
    } else {
      garden.node.setAttribute("aria-describedby", hint.id);
      garden.node.setAttribute("aria-activedescendant", garden.tiles[path.at(-1)!]!.id);
    }
    // Nothing drawn yet: the flap pulses to say where the next walk starts.
    garden.node.classList.toggle("start-here", !done && path.length === 1);

    const complete = isCompleteGuess(path, board);
    undoButton.disabled = done || path.length <= 1;
    clearButton.disabled = done || path.length <= 1;
    sendButton.disabled = done || !complete;
    buttons.hidden = done;

    meter.replaceChildren();
    if (done) {
      meter.append(el("b", "", "The cat's real walk"), ` · ${board.length} tiles`);
    } else {
      meter.append(el("b", "", `${path.length}`), ` of ${board.length} tiles`);
      meter.classList.toggle("full", complete);
    }

    const used = triesUsed(state);
    counter.textContent = `${triesText(used)} · Purrfect in 1`;
    answer.set({ hidden: done, struggling: used >= STUCK });
    // Finished: the host's results sheet has the score and Mewtex's reaction; the review is the real walk and the tries.
    counter.hidden = done || used === 0;
    message.hidden = done;
    const broken = (g: number[]) => {
      const b = brokenClues(g, board);
      return b.rows.length + b.cols.length;
    };
    const shown = state.guesses.slice(-LOG_ROWS);
    const earlier = used - shown.length;
    const rows = shown.map((g, i) => tryRow(earlier + i + 1, g, broken(g), board.start, board.end));
    // The clues the last try broke stay red while the walk on the board is still that try.
    const lastBroke = last && !done && sameWalk(last, path) ? brokenClues(last, board) : { rows: [], cols: [] };
    yard.setBroken(lastBroke.rows, lastBroke.cols);
    if (fresh) rows.at(-1)?.classList.add("new");
    log.replaceChildren(...rows.reverse());
    if (earlier > 0) log.appendChild(el("li", "earlier", `and ${earlier} earlier ${earlier === 1 ? "try" : "tries"}`));
    fresh = false;

    message.classList.remove("warn");
    if (done) message.textContent = "";
    else if (last && sameWalk(last, path)) {
      const b = broken(last);
      message.textContent = `That walk broke ${b} ${b === 1 ? "clue" : "clues"}, marked in pink. Fix it and submit again.`;
    } else if (complete) message.textContent = `All ${board.length} tiles drawn. Tap Submit walk.`;
    else if (path.length === 1) {
      message.textContent = `Draw a ${board.length}-tile walk from the cat flap to the bowl that fits the numbers on the edges.`;
    }
    else message.textContent = "Keep going. Drag back to undo.";
  }

  render();

  const restored = resultOf(state, board);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Catwalk received an invalid puzzle.");
      return;
    }
    const board = boardOf(init.puzzle);
    const state = restoreState(init.savedState, board);
    const started = triesUsed(state) > 0 || drawnWalk(state, board).length > 1 || state.gaveUp;
    if (!started) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
