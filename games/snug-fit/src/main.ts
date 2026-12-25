import { el, giveUpControl, introButton, isDrag, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/giveup.css";
import { connectToHost, type GameClient, onPageChange, pageView, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { openGuess, struggling } from "@purrhaps/play/open";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  coverAt,
  fits,
  giveUp,
  lift,
  movesUsed,
  newState,
  place,
  type Puzzle,
  puzzleProblem,
  occupancy,
  restoreState,
  resultOf,
  type Spot,
  type State,
  statusOf,
  turn,
  turned,
} from "./logic";
import "./style.css";
import { laidOut, solve } from "./solver";
import { bedView, describeRows, describeShape, pieceNode, previewSquares } from "./view";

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
  const meter = el("p", "meter");
  // The message and meter redraw on every render; what each action did is spoken once, here.
  const status = document.body.appendChild(el("p", "purrcel-sr"));
  status.setAttribute("role", "status");
  const say = (text: string) => {
    status.textContent = text;
  };

  const cellAt = (i: number) => [Math.floor(i / board.cols), i % board.cols] as const;
  const bedCells = [...board.bed].map(cellAt);
  const bed = bedView(board, `The cat bed, ${board.bed.size} squares.`);
  const tray = el("div", "tray");
  tray.setAttribute("role", "group");
  tray.setAttribute("aria-label", "Pieces");
  const buttons = el("div", "buttons");
  // Turns the piece picked up from the tray. Always in the row (hidden, not removed, when nothing is picked up), so nothing moves when it shows.
  const turnButton = buttons.appendChild(el("button", "kit-btn turn", "Turn") as HTMLButtonElement);
  turnButton.type = "button";
  turnButton.addEventListener("click", () => {
    if (held !== null) turnPiece(held);
  });
  const clearButton = buttons.appendChild(
    onTap("Clear bed", "kit-btn", () => {
      held = null;
      let next = state;
      next.spots.forEach((s, i) => {
        if (s) next = lift(board, next, i) ?? next;
      });
      commit(next, false);
      say("Bed cleared. Every piece is back in the tray.");
    }),
  );

  const answer = giveUpControl(() => {
    if (drag?.ghost) return; // another finger is still holding a piece
    drag = null;
    held = null;
    keyMove = null;
    state = giveUp(board, state);
    client.saveState(state);
    render();
    say(`The answer is on the bed: ${board.par} pieces, one move each.`);
    finish();
    revealInPage(meter.getBoundingClientRect().top, bed.node.getBoundingClientRect().bottom);
  });

  const play = el("div", "board");
  play.append(top, meter, bed.node, tray, buttons, answer.node);
  app.replaceChildren(play);

  const over = () => statusOf(board, state) !== "playing";

  /** The puzzle is over: send the result. The tray is gone, so keyboard focus moves to the line above the bed. */
  function finish() {
    const result = resultOf(board, state);
    if (!result) return;
    meter.tabIndex = -1;
    meter.focus({ preventScroll: true });
    setTimeout(() => client.complete(result), 900);
  }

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
    say(text);
    message.classList.add("warn");
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(render, 2200);
  }

  function commit(next: State, moved: boolean) {
    state = next;
    client.saveState(state);
    if (moved) client.reportGuess(openGuess(movesUsed(state)), { livesLeft: null });
    render();
    if (moved) {
      const used = movesUsed(state);
      const toGo = state.spots.filter((s) => s === null).length;
      say(
        over()
          ? `Bed filled in ${plural(used, "move", "moves")}. Purrfect in ${board.par}.`
          : `Piece ${(state.log.at(-1) ?? 0) + 1} placed. ${plural(used, "move", "moves")}, ${plural(toGo, "piece", "pieces")} to go.`,
      );
    }
    if (over()) playSound("correct");
    finish();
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
      held = null;
      keyMove = null;
      // Capture only once it's a drag, so a tap still clicks the piece it landed on (and picks it up).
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
    // A tap: its click picks the piece up (see "tapping").
    if (!d.ghost) return;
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
      commit(lift(board, state, d.piece) ?? state, false);
      return say(`Piece ${d.piece + 1} back in the tray.`);
    }
    playSound("deselect");
    render();
  }
  play.addEventListener("pointerup", (e) => endDrag(e, false));
  play.addEventListener("pointercancel", (e) => endDrag(e, true));
  play.addEventListener("lostpointercapture", (e) => endDrag(e, true));

  // ------------------------------------------------------------ tapping

  /**
   * The tap path (also a screen reader's double-tap and Enter): tap a piece to
   * pick it up, then tap the bed square where its top-left square goes. Turn
   * turns a piece picked up from the tray; tapping the tray puts a piece from
   * the bed back. Dragging works exactly as before and drops the selection.
   */
  let held: number | null = null;

  /** True when a click is the tail of a drag or a keyboard drop, not a tap. */
  function swallowed(e: Event): boolean {
    if (!swallowClick && !keyClick) return false;
    swallowClick = keyClick = false;
    e.stopPropagation();
    return true;
  }

  function hold(piece: number | null) {
    if (piece === held) return;
    held = piece;
    if (keyMove && keyMove.piece !== piece) keyMove = null;
    playSound(piece === null ? "deselect" : "grab");
    render();
    if (piece === null) return say("Put down.");
    say(
      state.spots[piece]
        ? `Piece ${piece + 1} picked up from the bed. Choose a bed square for its top-left square to move it, or its empty slot in the tray to take it off.`
        : `Piece ${piece + 1} picked up. Choose the bed square for its top-left square, or Turn it first.`,
    );
  }

  function turnPiece(piece: number) {
    const next = turn(board, state, piece);
    if (!next) return;
    playSound("nudge");
    commit(next, false);
    say(`Piece ${piece + 1} turned. ${describeShape(shapeOf(piece))}`);
  }

  /** Where `piece` lies when its top-left square (the first square of its top row) goes on bed square `sq`. */
  function spotAt(piece: number, sq: number): Spot {
    const first = Math.min(...shapeOf(piece).filter(([r]) => r === 0).map(([, c]) => c));
    return { r: Math.floor(sq / board.cols), c: (sq % board.cols) - first };
  }

  /** Put a piece down by tap or keyboard: one move, the same rules as a drop. */
  function putDown(piece: number, spot: Spot) {
    if (!fits(board, state, piece, spot)) {
      playSound("deselect");
      flash("It doesn't fit there: every square must be on an empty part of the bed.");
      return;
    }
    held = null;
    keyMove = null;
    const next = place(board, state, piece, spot);
    if (!next) {
      render();
      return say(`Piece ${piece + 1} stays where it was. No move used.`);
    }
    playSound("drop");
    commit(next, true);
    if (over()) return;
    // On to the next piece still in the tray, or back to this one's slot.
    const n = board.pieces.length;
    const nextPiece = Array.from({ length: n }, (_, k) => (piece + 1 + k) % n).find((p) => state.spots[p] === null);
    focusSlot(nextPiece ?? piece);
  }

  tray.addEventListener(
    "click",
    (e) => {
      if (swallowed(e) || over()) return;
      const slot = (e.target as Element).closest<HTMLElement>("[data-piece]");
      if (!slot) {
        // The tray itself: a piece picked up from the bed goes back.
        if (held !== null && state.spots[held]) {
          const piece = held;
          held = null;
          playSound("deselect");
          commit(lift(board, state, piece) ?? state, false);
          say(`Piece ${piece + 1} back in the tray.`);
        }
        return;
      }
      const piece = Number(slot.dataset.piece);
      if (held === piece && state.spots[piece]) {
        // Its own empty slot: back to the tray (the screen-reader way to take a piece off).
        held = null;
        playSound("deselect");
        commit(lift(board, state, piece) ?? state, false);
        say(`Piece ${piece + 1} back in the tray.`);
        return focusSlot(piece);
      }
      hold(held === piece ? null : piece);
      focusSlot(piece);
    },
    true,
  );

  bed.node.addEventListener("click", (e) => {
    if (swallowed(e) || over()) return;
    const target = e.target as Element;
    const placed = target.closest<HTMLElement>(".piece.placed");
    let sq: number | null = null;
    const square = target.closest<HTMLElement>("[data-sq]");
    if (square) sq = Number(square.dataset.sq);
    else if (e.detail > 0) {
      // A piece's box covers the empty corners of its shape too: find the square under the finger.
      const box = bed.node.getBoundingClientRect();
      const r = Math.floor((e.clientY - box.top) / bedCell());
      const c = Math.floor((e.clientX - box.left) / bedCell());
      if (r >= 0 && c >= 0 && r < board.rows && c < board.cols && board.bed.has(r * board.cols + c)) sq = r * board.cols + c;
    }
    const owner = sq !== null ? occupancy(board, state).get(sq) : placed ? Number(placed.dataset.piece) : undefined;
    if (owner !== undefined) return hold(held === owner ? null : owner);
    if (sq !== null && held !== null) putDown(held, spotAt(held, sq));
  });
  document.addEventListener("pointerdown", () => {
    swallowClick = false;
  }, true);

  // ------------------------------------------------------------ keyboard

  /**
   * The keyboard path for dragging. Arrow keys on a piece in the tray (or on the
   * empty slot of a piece on the bed) slide it over the bed as the drop preview;
   * Enter or Space puts it down (a move, like a drop), Escape cancels, R turns a
   * tray piece and Delete takes a piece on the bed back to the tray. Otherwise
   * Enter is a tap: it picks the piece up.
   */
  const ARROWS: Record<string, readonly [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  let keyMove: { piece: number; spot: Spot } | null = null;
  /** Enter or Space that put a piece down: swallow the click it makes, so it isn't also a tap. */
  let keyClick = false;

  const shapeOf = (piece: number) => turned(board.pieces[piece]!, state.turns[piece] ?? 0);
  const spanOfShape = (piece: number) => {
    const cells = shapeOf(piece);
    return { rows: Math.max(...cells.map(([r]) => r)) + 1, cols: Math.max(...cells.map(([, c]) => c)) + 1 };
  };
  const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

  function focusSlot(piece: number) {
    tray.querySelector<HTMLElement>(`[data-piece="${piece}"]`)?.focus({ preventScroll: true });
  }

  /** Where a keyboard move starts: where the piece lies, or the first spot it fits. */
  function firstSpot(piece: number): Spot {
    const at = state.spots[piece];
    if (at) return { ...at };
    const { rows, cols } = spanOfShape(piece);
    for (let r = 0; r <= board.rows - rows; r++) {
      for (let c = 0; c <= board.cols - cols; c++) if (fits(board, state, piece, { r, c })) return { r, c };
    }
    return { r: 0, c: 0 };
  }

  function showKeyMove(): string {
    if (!keyMove) return "";
    const { piece, spot } = keyMove;
    const ok = fits(board, state, piece, spot);
    bed.set(state, { preview: { squares: previewSquares(board, piece, state.turns[piece] ?? 0, spot), ok }, hide: piece, held });
    return `Row ${spot.r + 1}, column ${spot.c + 1}: ${ok ? "fits" : "doesn't fit"}.`;
  }


  tray.addEventListener("keydown", (e) => {
    keyClick = false;
    if (over() || drag || e.altKey || e.ctrlKey || e.metaKey) return;
    const slot = (e.target as Element).closest<HTMLElement>("[data-piece]");
    if (!slot) return;
    const piece = Number(slot.dataset.piece);
    const step = ARROWS[e.key];
    if (step) {
      e.preventDefault();
      if (keyMove?.piece !== piece) {
        keyMove = { piece, spot: firstSpot(piece) };
        held = piece;
        render();
        focusSlot(piece);
        return say(`Moving piece ${piece + 1}. ${showKeyMove()} Arrow keys move it, Enter puts it down, Escape cancels.`);
      }
      const { rows, cols } = spanOfShape(piece);
      keyMove.spot = { r: clamp(keyMove.spot.r + step[0], 0, board.rows - rows), c: clamp(keyMove.spot.c + step[1], 0, board.cols - cols) };
      return say(showKeyMove());
    }
    if ((e.key === "Enter" || e.key === " ") && keyMove?.piece === piece) {
      e.preventDefault();
      keyClick = true;
      return putDown(piece, keyMove.spot);
    }
    if ((e.key === "r" || e.key === "R") && !state.spots[piece]) {
      e.preventDefault();
      turnPiece(piece);
      return focusSlot(piece);
    }
    if (e.key === "Escape" && (keyMove || held !== null)) {
      e.preventDefault();
      keyMove = null;
      held = null;
      render();
      focusSlot(piece);
      return say("Cancelled.");
    }
    if ((e.key === "Delete" || e.key === "Backspace") && state.spots[piece]) {
      e.preventDefault();
      keyMove = null;
      held = null;
      const next = lift(board, state, piece);
      if (!next) return;
      playSound("deselect");
      commit(next, false);
      say(`Piece ${piece + 1} back in the tray.`);
      focusSlot(piece);
    }
  });
  // A finger takes over from the keyboard.
  document.addEventListener("pointerdown", () => {
    keyMove = null;
    keyClick = false;
  }, true);

  // ------------------------------------------------------------ drawing

  function renderTray() {
    const slots = board.pieces.map((_, i) => {
      const slot = el("button", "slot");
      slot.type = "button";
      slot.dataset.piece = String(i);
      slot.style.setProperty("--span", String(spanOf(board.pieces[i]!)));
      slot.appendChild(pieceNode(turned(board.pieces[i]!, state.turns[i] ?? 0), i));
      slot.setAttribute("aria-pressed", String(held === i));
      if (state.spots[i] !== null) {
        // Stays a live button (it looks the same as when disabled): a tap picks the piece up off the bed; keys move it or take it off.
        slot.classList.add("empty");
        slot.setAttribute("aria-label", `Piece ${i + 1}: on the bed. Tap to pick it up; arrow keys move it; Delete takes it off.`);
      } else {
        slot.classList.toggle("tapped", held === i);
        const shape = describeShape(turned(board.pieces[i]!, state.turns[i] ?? 0));
        slot.setAttribute(
          "aria-label",
          `Piece ${i + 1}, ${board.pieces[i]!.length} squares, ${shape} Tap to pick it up, then tap the bed; or drag it, or use the arrow keys. R turns it.`,
        );
      }
      return slot;
    });
    tray.replaceChildren(...slots);
  }

  function render() {
    const done = over();
    // Given up: the bed shows the answer. It's only drawn, never part of the player's state.
    const placements = state.gaveUp ? (solve(board, 1)[0] ?? []) : null;
    const shown = placements ? laidOut(board, placements) : state;
    if (done) held = null;
    sizeCells();
    bed.set(shown, { held });
    bed.node.classList.toggle("done", done);
    renderTray();
    const turnable = held !== null && !state.spots[held];
    turnButton.classList.toggle("off", !turnable);
    turnButton.disabled = !turnable;
    tray.hidden = done;
    buttons.hidden = done;
    clearButton.disabled = done || state.spots.every((s) => s === null);

    const used = movesUsed(state);
    answer.set({ hidden: done, struggling: struggling(used, board.par) });
    meter.replaceChildren();
    if (state.gaveUp) meter.append(el("b", "", "The answer"), ` · Purrfect in ${board.par}`);
    else if (done) meter.append(el("b", "", "Your bed"), ` · ${plural(used, "move", "moves")} · Purrfect in ${board.par}`);
    else meter.append(el("b", "", plural(used, "move", "moves")), ` · Purrfect in ${board.par}`);

    message.classList.remove("warn");
    message.hidden = done;
    const toGo = state.spots.filter((s) => s === null).length;
    if (held !== null && state.spots[held]) message.textContent = "Tap the bed to move it there, or the tray to take it off.";
    else if (held !== null) message.textContent = "Tap the bed where its top-left square goes, or Turn it.";
    else if (used === 0 && toGo === board.pieces.length) message.textContent = "Drag a piece onto the bed, or tap it and then the bed.";
    else message.textContent = `${plural(toGo, "piece", "pieces")} to go. Drag a piece back to the tray to take it off.`;

    const taken = occupancy(board, shown);
    const empty = bedCells.filter(([r, c]) => !taken.has(r * board.cols + c));
    bed.node.setAttribute(
      "aria-label",
      placements
        ? `The answer. ${placements.map((p) => `Piece ${p.piece + 1}: ${describeRows((coverAt(board, p.piece, p.turn, p.spot) ?? []).map(cellAt))}`).join(" ")}`
        : `The cat bed, ${board.bed.size} squares, ${empty.length} empty. ${describeRows(bedCells)}` +
            (empty.length && empty.length < bedCells.length ? ` Empty squares: ${describeRows(empty)}` : ""),
    );
    bed.setTargets(held === null || done ? null : new Set(empty.map(([r, c]) => r * board.cols + c)));
    if (keyMove && !done) showKeyMove();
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
    if (movesUsed(state) === 0 && !state.gaveUp && state.spots.every((s) => s === null)) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
