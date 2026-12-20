import { createLives, el, introButton, onTap, placeable, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  canPlace,
  checkProblem,
  cluesOf,
  foundAt,
  isValidPuzzle,
  lockedLayout,
  type Mark,
  marksOf,
  moveThing,
  nameOf,
  placedCount,
  type Puzzle,
  restoreState,
  resultOf,
  type State,
  statusOf,
} from "./logic";
import "./style.css";
import { bookcase, checkRow, cluesText, type Cubby, floor, type FloorThing, stillCubbies } from "./view";

const app = document.getElementById("app")!;
const REVEAL_MS = 1700;
const KNOCK_MS = 550;

type Phase = "ready" | "look" | "knock" | "arrange" | "reveal" | "done";

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const ordinal = (n: number) => ["1st", "2nd", "3rd", "4th"][n - 1] ?? `${n}th`;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const board: Board = boardOf(puzzle);
  const n = board.things;
  const over = () => statusOf(state, board, maxTries) !== "playing";
  let phase: Phase = !state.looked ? "ready" : over() ? "done" : "arrange";
  /** Things tumbling onto the floor on this render. */
  let landing: string[] = [];
  /** Cubbies whose things fall off on this render, and the things on their way down. */
  let falling = new Set<number>();
  let knocking: string[] = [];
  let lookTimer = 0;
  let lookEnds = 0;
  let flashing = false;
  let flashTimer = 0;
  let focusAfter: string | null = null;
  /** After Look, Done looking or Check, the button pressed goes away: give focus a place to land. */
  let refocus = false;

  const lives = createLives(maxTries);
  const top = el("div", "top");
  const bar = top.appendChild(el("div", "top-row"));
  // Paws on the left, where the host's watcher bubble can cover them; the button stays clear.
  const livesBox = bar.appendChild(el("div", "lives"));
  livesBox.appendChild(lives.node);
  const livesText = livesBox.appendChild(el("span", "lives-text"));
  livesText.setAttribute("aria-live", "polite");
  const help = bar.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");
  /** Live text is set only when it changes, so screen readers don't repeat it after every move. */
  const setText = (node: HTMLElement, text: string) => {
    if (node.textContent !== text) node.textContent = text;
  };
  const meter = el("p", "meter");
  meter.setAttribute("aria-live", "polite");
  const timer = el("div", "timer");
  timer.setAttribute("role", "timer");
  const timerBar = timer.appendChild(el("span", "timer-bar"));
  const timerText = timer.appendChild(el("span", "timer-text"));
  const stage = el("div", "stage");

  const buttons = el("div", "buttons");
  const lookButton = buttons.appendChild(onTap("Look at the shelf", "kit-btn primary", startLook));
  const doneLooking = buttons.appendChild(onTap("Done looking", "kit-btn", endLook));
  const clearButton = buttons.appendChild(onTap("Clear", "kit-btn", clear));
  const checkButton = buttons.appendChild(onTap("", "kit-btn primary", check));

  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your checks");

  app.replaceChildren(top, meter, timer, stage, buttons, log);

  const cubbyOf = (target: string) => (target.startsWith("c") ? Number(target.slice(1)) : null);

  function accepts(item: string, target: string): boolean {
    const c = cubbyOf(target);
    if (c === null) return state.draft.includes(item);
    return state.draft[c] !== item && canPlace(item, c, state.checks, board);
  }

  const placer = placeable({
    root: stage,
    enabled: () => phase === "arrange",
    accepts,
    label: nameOf,
    onPlace(item, target) {
      state.draft = moveThing(state.draft, item, cubbyOf(target), state.checks, board);
      client.saveState(state);
      focusAfter = item;
      render();
    },
    onHold(item) {
      stage.classList.toggle("holding-shelved", item !== null && state.draft.includes(item));
      if (item) say(cluesText(item, cluesOf(item, state.checks, board)));
      else render();
    },
  });

  // Dragging shows the same clues as picking up.
  stage.addEventListener("pointerdown", (e) => {
    const id = (e.target as Element).closest<HTMLElement>("[data-place-item]")?.dataset.placeItem;
    if (id && phase === "arrange") say(cluesText(id, cluesOf(id, state.checks, board)));
  });
  // A tap the placer refused (it leaves those alone): say why.
  stage.addEventListener("click", (e) => {
    const held = placer.held;
    const cell = (e.target as Element).closest<HTMLElement>(".cubby");
    if (phase !== "arrange" || !held || !cell) return;
    const c = Number(cell.dataset.cubby);
    const locked = board.shelf[c] != null && foundAt(state.checks, board).has(board.shelf[c]!);
    if (locked) flash("That spot is already right. Pick another spot.");
    else if (!accepts(held, `c${c}`) && state.draft[c] !== held) flash(`${cluesText(held, cluesOf(held, state.checks, board))} It can't go there.`);
  });

  function say(text: string) {
    if (flashing) return;
    setText(message, text);
  }

  function flash(text: string) {
    setText(message, text);
    message.classList.add("warn");
    flashing = true;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => {
      flashing = false;
      message.classList.remove("warn");
      render();
    }, 2000);
  }

  function startLook() {
    state.looked = true;
    client.saveState(state); // a reload never shows the shelf again
    phase = "look";
    lookEnds = Date.now() + board.seconds * 1000;
    lookTimer = window.setInterval(() => (Date.now() >= lookEnds ? endLook() : renderTimer()), 200);
    timer.style.setProperty("--secs", `${board.seconds}s`);
    render();
    doneLooking.focus({ preventScroll: true });
  }

  function endLook() {
    if (phase !== "look") return;
    clearInterval(lookTimer);
    refocus = true;
    knock(board.shelf.flatMap((id, c) => (id === null ? [] : [c])), board.floor);
  }

  /** The cat swipes things off the shelf; they land on the floor. */
  function knock(cubbies: number[], lands: string[]) {
    if (reducedMotion()) {
      landing = [];
      phase = "arrange";
      return render();
    }
    falling = new Set(cubbies);
    knocking = lands;
    phase = "knock";
    render();
    setTimeout(() => {
      falling = new Set();
      knocking = [];
      landing = lands;
      phase = "arrange";
      render();
      landing = [];
    }, KNOCK_MS);
  }

  function clear() {
    state.draft = lockedLayout(state.checks, board);
    client.saveState(state);
    render();
  }

  function check() {
    if (phase !== "arrange") return;
    const problem = checkProblem(state, board);
    if (problem === "count") return flash(`Put exactly ${n} things on the shelf first.`);
    if (problem === "same") return flash("You already checked this exact shelf. Move something first.");
    placer.release();
    const foundBefore = foundAt(state.checks, board).size;
    state.checks.push(structuredClone(state.draft));
    const foundNow = foundAt(state.checks, board).size;
    playSound(foundNow === n ? "correct" : foundNow > foundBefore ? "close" : "wrong");
    const checked = state.checks.at(-1)!;
    state.draft = lockedLayout(state.checks, board);
    client.saveState(state);
    client.reportGuess(state.checks.length);
    refocus = true;
    phase = "reveal";
    render();
    const result = resultOf(state, board, maxTries);
    if (result) {
      setTimeout(() => {
        phase = "done";
        render();
        client.complete(result);
      }, REVEAL_MS);
      return;
    }
    setTimeout(() => {
      const marks = marksOf(checked, board);
      const off = marks.flatMap((m, c) => (m && m !== "right" ? [c] : []));
      knock(off, off.map((c) => checked[c]!));
    }, REVEAL_MS);
  }

  function renderTimer() {
    const left = Math.max(0, Math.ceil((lookEnds - Date.now()) / 1000));
    timerText.textContent = `${left} s`;
    timer.setAttribute("aria-label", `${left} seconds left to look`);
  }

  function arrangeCubbies(): Cubby[] {
    const found = foundAt(state.checks, board);
    return state.draft.map((id, c) => {
      const locked = id !== null && found.has(id);
      return { thing: id, draggable: id !== null && !locked, target: !locked, mark: locked ? "right" : null };
    });
  }

  function floorThings(): FloorThing[] {
    const found = foundAt(state.checks, board);
    return board.floor
      .filter((id) => !state.draft.includes(id) && !found.has(id))
      .map((id) => {
        const clues = cluesOf(id, state.checks, board);
        const never = clues.out.length === 3;
        return {
          id,
          clues,
          draggable: !never,
          label: cluesText(id, clues).replace(/\.$/, ""),
          className: never ? "ruled" : "",
          landing: landing.includes(id) ? landing.indexOf(id) : undefined,
        };
      });
  }

  function reviewCubbies(): Cubby[] {
    const found = foundAt(state.checks, board);
    return board.shelf.map((id) => {
      if (id === null) return { thing: null };
      const at = found.get(id);
      return at === undefined
        ? { thing: id, mark: "wrong" as Mark, note: "missed", noteKind: "wrong" as Mark }
        : { thing: id, mark: "right" as Mark, note: at === 0 ? undefined : ordinal(at + 1) };
    });
  }

  function render() {
    app.dataset.phase = phase;
    const placed = placedCount(state.draft);
    const found = foundAt(state.checks, board);
    const last = state.checks.at(-1);
    help.hidden = phase === "look" || phase === "knock";
    timer.hidden = phase !== "look";
    lookButton.hidden = phase !== "ready";
    doneLooking.hidden = phase !== "look";
    clearButton.hidden = checkButton.hidden = !(phase === "arrange" || phase === "reveal");
    buttons.hidden = phase === "done" || phase === "knock";
    const busy = phase !== "arrange";
    checkButton.disabled = busy || placed !== n;
    clearButton.disabled = busy || placed === found.size;
    livesBox.hidden = phase === "ready" || phase === "look" || phase === "done";
    // The host's results sheet carries the score and Mewtex's reaction; the finished screen is just the review.
    message.hidden = phase === "done";
    const left = maxTries - state.checks.length;
    lives.update(left);
    setText(livesText, `${left} ${left === 1 ? "check" : "checks"} left`);
    checkButton.replaceChildren("Check ", el("span", "count", `${placed}/${n}`));
    checkButton.setAttribute("aria-label", `Check (${placed} of ${n} on the shelf)`);
    checkButton.classList.toggle("full", placed === n);

    // The meter only says what the shelf is; while arranging, the count lives on the Check button.
    meter.replaceChildren();
    meter.hidden = !(phase === "ready" || phase === "done");
    if (phase === "ready") meter.append(el("b", "", `${n} things`), `, ${board.seconds} seconds`);
    else if (phase === "done") meter.append(el("b", "", "The real shelf"));

    let shelf: HTMLElement;
    let ground: HTMLElement | null = null;
    let extra: HTMLElement | null = null;
    if (phase === "ready") {
      shelf = bookcase(stillCubbies(board.shelf).map(() => ({ thing: null, covered: true })), "Mewtex's shelf, covered");
    } else if (phase === "look") {
      shelf = bookcase(stillCubbies(board.shelf));
    } else if (phase === "knock") {
      const source = state.checks.length ? state.checks.at(-1)! : board.shelf;
      const marks = state.checks.length ? marksOf(source, board) : undefined;
      shelf = bookcase(stillCubbies(source, marks).map((cubby, c) => ({ ...cubby, falling: falling.has(c) })));
      ground = floor(floorThings().filter((t) => !knocking.includes(t.id)), { emptyText: "" });
    } else if (phase === "reveal") {
      shelf = bookcase(stillCubbies(last!, marksOf(last!, board)), "Mewtex's shelf, checked");
      ground = floor(floorThings().filter((t) => !last!.includes(t.id)));
    } else if (phase === "done") {
      shelf = bookcase(reviewCubbies(), "The real shelf");
      extra = el("p", "review-key", "No label: right on the first check. 2nd, 3rd, 4th: the check that got it right. Missed: never put back.");
      ground = floor(
        board.floor.filter((id) => !board.home.has(id)).map((id) => ({ id, draggable: false, className: "decoy" })),
        { title: "Never on the shelf" },
      );
    } else {
      shelf = bookcase(arrangeCubbies());
      ground = floor(floorThings(), { target: true });
      ground.prepend(onTap("Put it on the floor", "kit-btn floor-drop", () => {}));
    }
    stage.replaceChildren(shelf, ...(extra ? [extra] : []), ...(ground ? [ground] : []));
    stage.classList.toggle("done", phase === "done");
    if (phase === "look") renderTimer();

    log.replaceChildren(...state.checks.map((layout, i) => checkRow(i + 1, marksOf(layout, board).filter((m): m is Mark => m !== null))));

    if (focusAfter) {
      const id = focusAfter;
      focusAfter = null;
      [...stage.querySelectorAll<HTMLElement>("[data-place-item]")].find((x) => x.dataset.placeItem === id)?.focus({ preventScroll: true });
    }
    if (refocus && phase === "arrange") {
      refocus = false;
      const active = document.activeElement as HTMLElement | null;
      const lost = !active || active === document.body || !active.isConnected || active.hidden || (active as HTMLButtonElement).disabled;
      if (lost) (stage.querySelector<HTMLElement>(".floor [data-place-item]") ?? stage.querySelector<HTMLElement>("[data-place-item]"))?.focus({ preventScroll: true });
    }

    if (flashing) return;
    message.classList.remove("warn");
    const status = statusOf(state, board, maxTries);
    if (phase === "ready") setText(message, `You get one ${board.seconds}-second look. Remember where each thing goes.`);
    else if (phase === "look") setText(message, "Remember where each thing goes.");
    else if (phase === "knock") setText(message, state.checks.length ? "The wrong ones go back on the floor." : "The cat knocked everything off the shelf!");
    else if (phase === "reveal") {
      const marks = marksOf(last!, board);
      const count = (m: Mark) => marks.filter((x) => x === m).length;
      setText(message, status === "won"
        ? `All ${n} right.`
        : `${count("right")} right, ${count("shelf")} right shelf but wrong spot, ${count("wrong")} wrong.`);
    } else if (phase === "done") setText(message, "");
    else if (placed > n) setText(message, `The shelf held ${n} things. Take ${placed - n} off.`);
    else if (placed === n) setText(message, `${n} things on the shelf. Press Check when you're ready.`);
    else if (!state.checks.length && placed === 0) {
      setText(message, `Put the ${n} things back. Some on the floor were never on the shelf.`);
    } else if (state.checks.length && placed === found.size) {
      setText(message, `The ${found.size} right ones stay. X: another shelf, or never on it.`);
    } else setText(message, "Drag things onto the shelf. Drop on a full spot to swap.");
  }

  render();

  const restored = resultOf(state, board, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Shelf Esteem received an invalid puzzle.");
      return;
    }
    const board = boardOf(init.puzzle);
    const state = restoreState(init.savedState, board, init.maxTries);
    if (!state.looked) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
