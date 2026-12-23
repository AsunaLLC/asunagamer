import { createLives, el, introButton, onTap, placeable, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  activeRun,
  type Board,
  boardOf,
  canCushion,
  canStartRun,
  dash,
  dashProblem,
  DIRS,
  type Dir,
  finished,
  isValidPuzzle,
  quit,
  replay,
  restoreState,
  resultOf,
  rowOf,
  colOf,
  SIZE,
  type State,
  statusOf,
} from "./logic";
import "./style.css";
import { createRoom, cushionNode, dpad, tileName } from "./view";

const app = document.getElementById("app")!;
const KEYS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

function start(board: Board, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  /** Cushion i sits on slots[i], or in the basket (null). */
  let slots: (number | null)[] = Array.from({ length: board.cushions }, (_, i) => state.draft[i] ?? null);

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const meter = el("p", "meter");

  // Screen readers only: how to play by keyboard, and the finish (the status line steps aside then).
  const hint = document.body.appendChild(
    el(
      "p",
      "kit-sr",
      "Arrow keys make the cat dash, or use the Dash buttons. To place a cushion, press Enter on it, pick a floor tile with the arrow keys and press Enter. Delete puts a placed cushion back in the basket.",
    ),
  );
  hint.id = "sl-hint";
  const finale = document.body.appendChild(el("p", "kit-sr"));
  finale.setAttribute("role", "status");
  const stopped = document.body.appendChild(el("p", "kit-sr"));
  stopped.setAttribute("aria-live", "polite");

  const play = el("div", "play");
  const room = createRoom("The room: swipe to make the cat dash");
  room.node.tabIndex = 0;
  room.node.setAttribute("aria-describedby", hint.id);
  play.appendChild(room.node);
  const basket = play.appendChild(el("div", "basket"));
  basket.dataset.placeTarget = "basket";
  basket.setAttribute("data-place-pool", "");
  basket.setAttribute("role", "group");
  basket.setAttribute("aria-label", "Your cushion basket");

  const pad = dpad((d) => tryDash(d));
  const controls = el("div", "controls");
  controls.appendChild(pad.node);
  const side = controls.appendChild(el("div", "side"));
  const backButton = side.appendChild(onTap("Call the cat back", "kit-btn", callBack));

  // Out of scored runs, a player who'd rather not finish can see Mewtex's route, and come back to the room.
  let showAnswer = false;
  const answerButton = onTap("Show Mewtex's route", "kit-btn", () => {
    showAnswer = !showAnswer;
    render();
  });

  const lives = createLives(maxTries);
  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your runs");

  app.replaceChildren(top, meter, play, controls, answerButton, lives.node, log);

  /** The room is done: a run ate every bowl (or, in a very long game, no run is left). */
  const over = () => finished(state, board) || (!activeRun(state, board) && !canStartRun(state, board));
  /** Showing Mewtex's route instead of the player's room. */
  const reviewing = () => over() || showAnswer;
  const placing = () => !showAnswer && canStartRun(state, board);

  placeable({
    root: play,
    enabled: placing,
    accepts: (_item, target) => target === "basket" || (target.startsWith("t") && canCushion(board, Number(target.slice(1)))),
    onPlace(item, target) {
      const i = Number(item.slice(1));
      const to = target === "basket" ? null : Number(target.slice(1));
      if (to !== null && slots.includes(to)) return;
      const fromKeys = keyed;
      setSlot(i, to);
      if (fromKeys) focusItem(item);
    },
    onHold: (item) => {
      if (item) say("Now tap a floor tile for it, or the basket to put it back.");
      // Picked up by keyboard: go to the first free tile, so arrow keys and Enter can place it.
      if (item && keyed) room.grid.querySelector<HTMLElement>("[data-place-target]")?.focus({ preventScroll: true });
    },
  });

  function setSlot(i: number, to: number | null) {
    slots = slots.map((s, j) => (j === i ? to : s));
    state = { ...state, draft: slots.filter((s): s is number => s !== null) };
    client.saveState(state);
    render();
  }

  const focusItem = (id: string) => play.querySelector<HTMLElement>(`[data-place-item="${id}"]`)?.focus({ preventScroll: true });

  // Was the last input a key? Keyboard players get focus moved for them; pointer and screen reader taps don't.
  let keyed = false;
  document.addEventListener("keydown", () => (keyed = true), true);
  document.addEventListener("pointerdown", () => (keyed = false), true);

  function tryDash(d: Dir) {
    if (showAnswer) return;
    const problem = dashProblem(state, board, d);
    if (problem === "bump") return flash("Bonk. Nothing to dash into that way.");
    if (problem) return;
    const before = state.runs.length;
    const scoring = statusOf(state, board, maxTries) === "playing";
    state = dash(state, board, d);
    playSound(finished(state, board) ? "correct" : "bounce");
    client.saveState(state);
    if (scoring && state.runs.length > before) client.reportGuess(state.runs.length);
    afterMove();
    const run = activeRun(state, board);
    if (run) stopped.textContent = `Dashed ${d}. The cat stopped at ${tileName(replay(board, run.cushions, run.dashes).pos)}.`;
  }

  function callBack() {
    if (!activeRun(state, board)) return;
    state = quit(state, board);
    client.saveState(state);
    afterMove();
  }

  /** The result goes to the host once: when a scored run eats every bowl or the scored runs are over. */
  let completed = false;
  function afterMove() {
    render();
    const result = resultOf(state, board, maxTries);
    if (!result || completed) return;
    completed = true;
    setTimeout(() => client.complete(result), 900);
  }

  // Swipe anywhere on the room (not on a cushion you're moving).
  let swipe: { x: number; y: number; id: number } | null = null;
  room.node.addEventListener("pointerdown", (e) => {
    if (reviewing() || (e.target as Element).closest("[data-place-item]")) return;
    swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  room.node.addEventListener("pointerup", (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    tryDash(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  });
  room.node.addEventListener("pointercancel", () => {
    swipe = null;
  });
  room.node.addEventListener("keydown", (e) => {
    const d = KEYS[e.key];
    const target = e.target as HTMLElement;
    if (target === room.node) {
      if (!d) return;
      e.preventDefault();
      tryDash(d);
      return;
    }
    // A floor tile being picked for a cushion: arrows move between free tiles, Enter or Space places it there.
    if (target.dataset.placeTarget !== undefined) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        target.click();
      } else if (d) {
        e.preventDefault();
        nextTarget(Number(target.dataset.cell), d)?.focus({ preventScroll: true });
      }
      return;
    }
    // A cushion on the floor: Delete or Backspace puts it back in the basket.
    const item = target.dataset.placeItem;
    if (item && (e.key === "Delete" || e.key === "Backspace") && placing() && slots[Number(item.slice(1))] != null) {
      e.preventDefault();
      setSlot(Number(item.slice(1)), null);
      focusItem(item);
      say(`Cushion ${Number(item.slice(1)) + 1} is back in your basket.`);
    }
  });

  function nextTarget(from: number, d: Dir): HTMLElement | null {
    const STEP: Record<Dir, readonly [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
    const [dr, dc] = STEP[d];
    let r = rowOf(from) + dr;
    let c = colOf(from) + dc;
    while (r >= 0 && c >= 0 && r < SIZE && c < SIZE) {
      const t = room.tiles[r * SIZE + c];
      if (t?.dataset.placeTarget !== undefined) return t;
      r += dr;
      c += dc;
    }
    return null;
  }

  let flashTimer = 0;
  function flash(text: string) {
    say(text);
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(render, 1800);
  }
  function say(text: string) {
    message.textContent = text;
  }

  function render() {
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.placeItem;
    const status = statusOf(state, board, maxTries);
    // Past the scored runs the room stays live until a run eats every bowl.
    const unscored = status === "lost" && !over();
    if (!unscored) showAnswer = false;
    const done = reviewing();
    const run = activeRun(state, board);
    const cushions = done ? board.solution.cushions : run ? run.cushions : state.draft;
    const dashes = done ? board.solution.dashes : run ? run.dashes : [];
    const { stops, eaten, pos } = replay(board, cushions, dashes);
    // Movable cushions keep their identity (slot index); fixed ones are just drawn.
    const shown = placing() ? slots.filter((s): s is number => s !== null) : cushions;
    room.set({
      cat: board.cat,
      bowls: board.bowls,
      eaten: done ? new Set() : eaten,
      furniture: board.furniture,
      cushions: shown,
      movable: false,
      pos: done ? board.cat : pos,
      stops,
      targets: placing(),
    });
    if (placing()) {
      // Swap the drawn cushions for draggable ones that know their slot.
      slots.forEach((s, i) => {
        if (s === null) return;
        const tile = room.tiles[s]!;
        tile.querySelector(".cushion")?.replaceWith(cushionNode(i, true, s));
        // The cushion button names itself and its tile.
        tile.removeAttribute("aria-label");
      });
    }
    room.node.classList.toggle("done", done);
    basket.hidden = !placing();
    basket.replaceChildren(el("span", "basket-label", "Cushions"));
    slots.forEach((s, i) => {
      if (s === null) basket.appendChild(cushionNode(i, true, null));
    });

    for (const d of DIRS) pad.buttons[d].disabled = done || !!dashProblem(state, board, d);
    backButton.disabled = !run;
    controls.hidden = done;
    answerButton.hidden = !unscored;
    answerButton.textContent = showAnswer ? "Keep playing" : "Show Mewtex's route";

    meter.replaceChildren();
    if (done) meter.append(el("b", "", "Mewtex's route"), ` · Purrfect in ${board.par} dashes`);
    else {
      const used = run ? run.dashes.length : 0;
      meter.append(el("b", "", `${used}`), ` of ${board.budget} dashes · `, el("b", "", `${eaten.size}`), ` of ${board.bowls.length} bowls`);
    }
    // The paws count the scored runs; once those are spent the result is in, so they step aside.
    lives.update(Math.max(0, maxTries - state.runs.length));
    lives.node.hidden = status === "lost";
    log.replaceChildren(
      ...state.runs
        .map((r, i) => {
          const rp = replay(board, r.cushions, r.dashes);
          const li = el("li", "run");
          li.appendChild(el("b", "", `Run ${i + 1}`));
          const won = rp.eaten.size === board.bowls.length;
          const live = r === run;
          const how = won ? "every bowl!" : live ? "running" : r.quit ? "called back" : "out of dashes";
          const scored = i < maxTries ? "" : " · not scored";
          li.appendChild(el("span", "", `${r.dashes.length} dashes · ${rp.eaten.size}/${board.bowls.length} bowls · ${how}${scored}`));
          li.classList.toggle("won", won);
          return li;
        })
        .reverse(),
    );

    // Re-rendering replaced the cushion buttons: keep a keyboard player's place.
    if (focused && document.activeElement === document.body) focusItem(focused);

    // The results sheet carries Mewtex's reaction; the review shows only the puzzle.
    message.hidden = done;
    if (over() && !finale.textContent) {
      finale.textContent = finished(state, board)
        ? `Every bowl eaten! Showing Mewtex's route, Purrfect in ${board.par} dashes.`
        : `No runs left. Showing Mewtex's route, Purrfect in ${board.par} dashes.`;
    }
    if (done) return;
    const left = run ? board.budget - run.dashes.length : 0;
    if (unscored) {
      if (run) say(`Out of scored runs. ${board.bowls.length - eaten.size} to go, ${left} dashes left.`);
      else say("Out of scored runs. Keep going to eat every bowl: move your cushions if you like, then dash.");
    } else if (run) say(eaten.size ? `${board.bowls.length - eaten.size} to go. ${left} dashes left.` : "Dashing! Stop on a bowl to eat it.");
    else if (state.runs.length) say("That run's over. Move your cushions if you like, then dash again.");
    else if (state.draft.length < board.cushions) say("Drag your cushions onto the floor, then swipe to dash.");
    else say("Cushions down. Swipe the room or use the arrows to dash.");
  }

  render();
  const restored = resultOf(state, board, maxTries);
  if (restored) {
    completed = true;
    client.complete(restored);
  }
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Slippurry received an invalid puzzle.");
      return;
    }
    const board = boardOf(init.puzzle);
    const state = restoreState(init.savedState, board);
    if (state.runs.length === 0 && state.draft.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(board, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
