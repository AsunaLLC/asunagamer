import { el, introButton, isDrag, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient, onPageChange, pageView, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  fits,
  lift,
  movesLeft,
  newState,
  place,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  type State,
  statusOf,
  turn,
  turned,
} from "./logic";
import { solve } from "./solver";
import "./style.css";
import { bedView, pieceNode, previewSquares } from "./view";

/** A tray slot fits the piece at any turn. */
const spanOf = (cells: readonly (readonly [number, number])[]) =>
  Math.max(...cells.map(([r, c]) => Math.max(r, c))) + 1;

const traySize = (cell: number) => Math.max(12, Math.min(22, Math.round(cell * 0.5)));

const app = document.getElementById("app")!;
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

interface Drag {
  piece: number;
  pointerId: number;
  fromBed: boolean;
  startX: number;
  startY: number;
  /** Where in the piece it was grabbed, in squares. */
  gx: number;
  gy: number;
  lift: number;
  ghost: HTMLElement | null;
  spot: { r: number; c: number } | null;
}

function start(puzzle: Puzzle, puzzleNumber: number, initial: State, client: GameClient<State>) {
  const board: Board = boardOf(puzzle);
  let state = initial;
  let drag: Drag | null = null;
  let swallowClick = false;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const meter = el("p", "meter");
  meter.setAttribute("aria-live", "polite");

  const bed = bedView(board, `The cat bed, ${board.bed.size} squares. Drag pieces onto it.`);
  const tray = el("div", "tray");
  tray.setAttribute("aria-label", "Pieces");
  const buttons = el("div", "buttons");
  const clearButton = buttons.appendChild(
    onTap("Clear bed", "kit-btn", () => {
      let next = state;
      next.spots.forEach((s, i) => {
        if (s) next = lift(board, next, i) ?? next;
      });
      commit(next, false);
    }),
  );

  const review = el("div", "review");
  const play = el("div", "board");
  play.append(top, meter, bed.node, tray, buttons);
  app.replaceChildren(play, review);

  const over = () => statusOf(board, state) !== "playing";

  /**
   * Square sizes: as big as the width allows, but small enough that the bed and
   * the whole tray fit on one screen together, so a piece never has to be
   * dragged off screen. Sized from the screen the host reports, never the frame.
   */
  function sizeCells() {
    const width = Math.min(app.clientWidth || 320, 460) - 20;
    const screen = pageView().screen || window.innerHeight;
    // Room for the help button, the status line, the move count and their gaps above the bed.
    const room = screen - 190;
    const spans = board.pieces.map(spanOf);
    /** The tray's height at a tray square size: its slots wrapped into rows, as flexbox lays them out. */
    const trayHeight = (small: number) => {
      let height = 16;
      let used = 0;
      let tallest = 0;
      for (const span of spans) {
        const slot = span * small + 10;
        if (used > 0 && used + 8 + slot > width) {
          height += tallest + 8;
          used = 0;
          tallest = 0;
        }
        used += (used > 0 ? 8 : 0) + slot;
        tallest = Math.max(tallest, slot);
      }
      return height + tallest;
    };
    let cell = Math.max(22, Math.min(52, Math.floor((width - 8) / board.cols)));
    // Finished: no tray, so the review bed takes the width.
    if (!over()) while (cell > 22 && board.rows * cell + trayHeight(traySize(cell)) > room) cell--;
    app.style.setProperty("--cell", `${cell}px`);
    app.style.setProperty("--tray-cell", `${traySize(cell)}px`);
  }
  const bedCell = () => parseFloat(app.style.getPropertyValue("--cell")) || 40;

  let flashTimer = 0;
  function flash(text: string) {
    message.textContent = text;
    message.classList.add("warn");
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(render, 2200);
  }

  function commit(next: State, moved: boolean) {
    state = next;
    client.saveState(state);
    if (moved) client.reportGuess(state.log.length, { livesLeft: movesLeft(board, state) });
    render();
    const result = resultOf(board, state);
    if (result) {
      playSound(result.outcome === "won" ? "correct" : "wrong");
      setTimeout(() => client.complete(result), 900);
    }
  }

  // ------------------------------------------------------------ dragging

  function pieceAt(target: EventTarget | null): { piece: number; node: HTMLElement; fromBed: boolean } | null {
    const node = (target as Element | null)?.closest<HTMLElement>("[data-piece]");
    if (!node || !play.contains(node)) return null;
    const piece = Number(node.dataset.piece);
    const fromBed = node.classList.contains("placed");
    if (!fromBed && state.spots[piece]) return null;
    return { piece, node: fromBed ? node : (node.querySelector<HTMLElement>(".piece") ?? node), fromBed };
  }

  function ghostPosition(d: Drag, x: number, y: number) {
    const cell = bedCell();
    return { left: x - d.gx * cell, top: y - d.gy * cell - d.lift };
  }

  function updateDrag(d: Drag, x: number, y: number) {
    if (!d.ghost) return;
    const { left, top } = ghostPosition(d, x, y);
    d.ghost.style.left = `${left}px`;
    d.ghost.style.top = `${top}px`;
    const cell = bedCell();
    const box = bed.node.getBoundingClientRect();
    const shape = turned(board.pieces[d.piece]!, state.turns[d.piece] ?? 0);
    const rows = Math.max(...shape.map(([r]) => r)) + 1;
    const cols = Math.max(...shape.map(([, c]) => c)) + 1;
    const cx = left + (cols * cell) / 2;
    const cy = top + (rows * cell) / 2;
    const near = cx > box.left - cell && cx < box.right + cell && cy > box.top - cell && cy < box.bottom + cell;
    d.spot = near ? { r: Math.round((top - box.top) / cell), c: Math.round((left - box.left) / cell) } : null;
    const preview = d.spot
      ? { squares: previewSquares(board, d.piece, state.turns[d.piece] ?? 0, d.spot), ok: fits(board, state, d.piece, d.spot) }
      : null;
    bed.set(state, { preview, hide: d.piece });
    tray.classList.toggle("drop-back", d.fromBed && !d.spot);
  }

  play.addEventListener("pointerdown", (e) => {
    if (drag || over() || (e.pointerType === "mouse" && e.button !== 0)) return;
    const hit = pieceAt(e.target);
    if (!hit) return;
    const box = hit.node.getBoundingClientRect();
    const shape = turned(board.pieces[hit.piece]!, state.turns[hit.piece] ?? 0);
    const cols = Math.max(...shape.map(([, c]) => c)) + 1;
    const cell = box.width / cols || 1;
    drag = {
      piece: hit.piece,
      pointerId: e.pointerId,
      fromBed: hit.fromBed,
      startX: e.clientX,
      startY: e.clientY,
      gx: (e.clientX - box.left) / cell,
      gy: (e.clientY - box.top) / cell,
      lift: e.pointerType === "touch" ? 28 : 0,
      ghost: null,
      spot: null,
    };
  });

  play.addEventListener("pointermove", (e) => {
    const d = drag;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!d.ghost) {
      if (!isDrag(e.clientX - d.startX, e.clientY - d.startY)) return;
      const ghost = pieceNode(turned(board.pieces[d.piece]!, state.turns[d.piece] ?? 0), d.piece);
      ghost.classList.add("ghost");
      ghost.style.setProperty("--cell", `${bedCell()}px`);
      document.body.appendChild(ghost);
      d.ghost = ghost;
      // Capture only once it's a drag, so a tap still clicks the piece it landed on (and turns it).
      play.setPointerCapture?.(e.pointerId);
      play.classList.add("dragging");
      tray.querySelector(`[data-piece="${d.piece}"]`)?.classList.add("source");
      playSound("grab");
    }
    e.preventDefault();
    updateDrag(d, e.clientX, e.clientY);
  });

  function endDrag(e: PointerEvent, cancelled: boolean) {
    const d = drag;
    if (!d || e.pointerId !== d.pointerId) return;
    drag = null;
    play.classList.remove("dragging");
    tray.classList.remove("drop-back");
    if (!d.ghost) {
      // A tap. Tray pieces turn on their click (keyboard too); a piece on the bed stays put.
      if (d.fromBed && !cancelled) flash("To turn a piece on the bed, drag it back to the tray first.");
      return;
    }
    swallowClick = true;
    d.ghost.remove();
    if (cancelled) return render();
    if (d.spot) {
      if (!fits(board, state, d.piece, d.spot)) {
        playSound("deselect");
        flash("It doesn't fit there: every square must be on an empty part of the bed.");
        return render();
      }
      const next = place(board, state, d.piece, d.spot);
      if (!next) return render(); // dropped where it already was: no move spent
      playSound("drop");
      return commit(next, true);
    }
    if (d.fromBed) {
      playSound("deselect");
      return commit(lift(board, state, d.piece) ?? state, false);
    }
    playSound("deselect");
    render();
  }
  play.addEventListener("pointerup", (e) => endDrag(e, false));
  play.addEventListener("pointercancel", (e) => endDrag(e, true));
  play.addEventListener("lostpointercapture", (e) => endDrag(e, true));

  // Taps and keys on tray pieces turn them.
  tray.addEventListener(
    "click",
    (e) => {
      if (swallowClick) {
        swallowClick = false;
        e.stopPropagation();
        return;
      }
      const slot = (e.target as Element).closest<HTMLElement>("[data-piece]");
      if (!slot || over()) return;
      const piece = Number(slot.dataset.piece);
      const next = turn(board, state, piece);
      if (!next) return;
      playSound("nudge");
      commit(next, false);
      tray.querySelector<HTMLElement>(`[data-piece="${piece}"]`)?.focus();
    },
    true,
  );
  document.addEventListener("pointerdown", () => {
    swallowClick = false;
  }, true);

  // ------------------------------------------------------------ drawing

  function renderTray() {
    const slots = board.pieces.map((_, i) => {
      const slot = el("button", "slot");
      slot.type = "button";
      slot.dataset.piece = String(i);
      slot.style.setProperty("--span", String(spanOf(board.pieces[i]!)));
      slot.appendChild(pieceNode(turned(board.pieces[i]!, state.turns[i] ?? 0), i));
      if (state.spots[i] !== null) {
        slot.classList.add("empty");
        slot.disabled = true;
        slot.setAttribute("aria-label", `Piece ${i + 1}: on the bed`);
      } else {
        slot.setAttribute("aria-label", `Piece ${i + 1}, ${board.pieces[i]!.length} squares. Tap to turn it; drag it onto the bed.`);
      }
      return slot;
    });
    tray.replaceChildren(...slots);
  }

  function render() {
    const status = statusOf(board, state);
    const done = status !== "playing";
    sizeCells();
    bed.set(state);
    bed.node.classList.toggle("done", done);
    renderTray();
    tray.hidden = done;
    buttons.hidden = done;
    clearButton.disabled = done || state.spots.every((s) => s === null);

    const used = state.log.length;
    const left = movesLeft(board, state);
    meter.replaceChildren();
    if (done) {
      meter.append(el("b", "", status === "won" ? "Your bed" : "Your bed, with gaps"));
    } else {
      meter.append(el("b", "", plural(used, "move", "moves")), ` · par ${board.par} · ${plural(left, "move", "moves")} left`);
    }
    meter.classList.toggle("low", !done && left <= 1);

    message.classList.remove("warn");
    message.hidden = done;
    const toGo = state.spots.filter((s) => s === null).length;
    if (used === 0 && toGo === board.pieces.length) message.textContent = "Drag a piece onto the bed. Tap a piece in the tray to turn it.";
    else message.textContent = `${plural(toGo, "piece", "pieces")} to go. Drag a piece back to the tray to take it off.`;

    review.replaceChildren();
    review.hidden = status !== "lost";
    if (status === "lost") {
      // The review: the bed filled the one way it fits.
      const answer = solve(board, 1)[0] ?? [];
      const solved = newState(board);
      for (const p of answer) {
        solved.turns[p.piece] = p.turn;
        solved.spots[p.piece] = p.spot;
      }
      const view = bedView(board, "The bed filled the way it fits");
      view.set(solved);
      view.node.classList.add("done");
      review.append(el("h2", "review-title", "The way it fits"), view.node);
    }
  }

  window.addEventListener("resize", () => {
    if (!drag) sizeCells();
  });
  // The screen changed size (not a scroll): refit, ignoring small changes like a browser bar sliding.
  let lastScreen = pageView().screen;
  onPageChange(() => {
    const screen = pageView().screen;
    if (drag || Math.abs(screen - lastScreen) < 80) return;
    lastScreen = screen;
    sizeCells();
  });
  if (reducedMotion()) app.classList.add("still");
  render();

  const restored = resultOf(board, state);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    // The same checks as parsePuzzle (content.ts), without pulling the bots into the bundle.
    if (puzzleProblem(init.puzzle) || solve(boardOf(init.puzzle as Puzzle), 1).length === 0) {
      client.reportError("Purrcel received an invalid puzzle.");
      return;
    }
    const puzzle = init.puzzle as Puzzle;
    const state = restoreState(init.savedState, boardOf(puzzle));
    if (state.log.length === 0 && state.spots.every((s) => s === null)) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
