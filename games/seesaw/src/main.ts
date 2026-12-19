import { createLives, el, introButton, onTap, placeable, showIntro, verdictMark, verdictOf } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  check,
  checkBlocker,
  isFull,
  isValidPuzzle,
  nearestSolution,
  place,
  type Puzzle,
  pushes,
  restoreState,
  resultOf,
  type Seating,
  type State,
  statusOf,
  tilt,
  tiltText,
  toSeating,
  unseat,
  waiting,
} from "./logic";
import "./style.css";
import { catSocket, catToken, readout, seatName, seesaw } from "./view";

const app = document.getElementById("app")!;

const sameSeats = (a: Seating, b: Seating) => a.every((x, i) => x === b[i]);

/** The seating as the player reads it, left end to right end: "6 7 11 | 4 6 9" (a dash for an empty seat). */
function seatingText(puzzle: Puzzle, s: Seating): string {
  const w = s.map((c) => (c === null ? "-" : String(puzzle.weights[c])));
  return `${w.slice(0, 3).join(" ")} | ${w.slice(3).join(" ")}`;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let note: string | null = null;
  /** After the next render, focus this cat, so keyboard players keep their place. */
  let focusCat: number | null = null;
  const over = () => statusOf(state, puzzle, maxTries) !== "playing";
  const weightOf = (cat: number) => puzzle.weights[cat] ?? 0;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message top-message"));
  message.setAttribute("aria-live", "polite");

  const stage = el("section", "stage");
  stage.setAttribute("aria-label", "The seesaw");

  const dock = el("section", "dock");
  dock.dataset.placeTarget = "tray";
  dock.dataset.placePool = "";
  dock.setAttribute("aria-label", "Cats waiting for a seat");
  const rack = dock.appendChild(el("div", "rack"));
  const bar = dock.appendChild(el("div", "check-bar"));
  const lives = createLives(maxTries);
  lives.node.setAttribute("aria-hidden", "true");
  bar.appendChild(lives.node);
  const status = bar.appendChild(el("p", "check-status"));
  const triesLeft = status.appendChild(el("b", "tries-left"));
  const statusText = status.appendChild(el("span"));
  const checkButton = bar.appendChild(onTap("Check", "kit-btn primary check", doCheck));

  const log = el("ol", "check-log");
  log.setAttribute("aria-label", "Your checks");

  const review = el("section", "review");
  review.setAttribute("aria-label", "Review");

  const board = el("div", "board");
  board.append(top, stage, dock, log);
  app.replaceChildren(board, review);

  const placer = placeable({
    root: board,
    enabled: () => !over(),
    label: (item) => `Cat weighing ${weightOf(Number(item))}`,
    onHold(item) {
      note = item === null ? null : "Now tap a seat for it.";
      renderMessage();
    },
    onPlace(item, target) {
      const cat = Number(item);
      const seat = target === "tray" ? -1 : Number(target.replace("seat-", ""));
      const next = seat === -1 ? unseat(state, puzzle, maxTries, cat) : place(state, puzzle, maxTries, cat, seat);
      if (next === state) return;
      state = next;
      client.saveState(state);
      note = seat === -1 ? `The ${weightOf(cat)} is back in the line.` : `The ${weightOf(cat)} is on the ${seatName(seat).toLowerCase()}.`;
      focusCat = cat;
      render();
    },
  });

  function doCheck() {
    const blocked = checkBlocker(state, puzzle, maxTries);
    if (blocked === "incomplete") note = "Every cat needs a seat before you can check.";
    if (blocked === "repeat") note = "You already checked a seesaw just like this. Move a cat first.";
    if (blocked !== null) return renderMessage();
    placer.release();
    state = check(state, puzzle, maxTries);
    client.saveState(state);
    client.reportGuess(state.checks.length);
    const t = tilt(puzzle, state.seats);
    playSound(t === 0 ? "correct" : Math.abs(t) <= 3 ? "close" : "wrong");
    note = t === 0 ? "Balanced!" : `${tiltText(t)}. Move some cats and try again.`;
    render();
    if (over()) setTimeout(() => client.complete(resultOf(state, puzzle, maxTries)), 900);
  }

  function renderMessage() {
    message.textContent = over() ? "" : (note ?? (state.checks.length ? "Move some cats and check again." : "Drag every cat onto a seat."));
  }

  function renderStage() {
    const last = state.checks.at(-1);
    const checked = last !== undefined && sameSeats(toSeating(last), state.seats);
    const t = checked ? tilt(puzzle, state.seats) : null;
    const done = over();
    const fig = seesaw({
      weights: puzzle.weights,
      seats: state.seats,
      tilt: t,
      interactive: !done,
      showPushes: done,
      label: done ? "Your last seesaw" : "The seesaw",
    });
    stage.replaceChildren(fig, readout(t, t === null ? undefined : pushes(puzzle, state.seats)));
  }

  function renderReview() {
    const status = statusOf(state, puzzle, maxTries);
    if (status === "playing") return review.replaceChildren();
    const parts: HTMLElement[] = [];
    if (status === "lost") {
      const answer = toSeating(nearestSolution(puzzle, state.seats));
      const block = el("div", "review-block");
      block.appendChild(el("h2", "review-title", "One way to balance it"));
      block.appendChild(seesaw({ weights: puzzle.weights, seats: answer, tilt: 0, showPushes: true, label: "A balanced seesaw" }));
      block.appendChild(readout(0, pushes(puzzle, answer)));
      parts.push(block);
    }
    const checks = el("div", "review-block");
    checks.appendChild(el("h2", "review-title", "Your checks"));
    const list = checks.appendChild(el("ol", "review-checks"));
    state.checks.forEach((c, i) => {
      const s = toSeating(c);
      const t = tilt(puzzle, s);
      const row = list.appendChild(el("li", `review-check ${t === 0 ? "right" : "wrong"}`));
      row.appendChild(verdictMark(verdictOf(t === 0)));
      const text = row.appendChild(el("div", "review-check-text"));
      const head = text.appendChild(el("span", "review-check-head"));
      head.append(el("b", "", `Check ${i + 1}`), el("span", "", tiltText(t)));
      const { left, right } = pushes(puzzle, s);
      text.appendChild(el("span", "review-check-detail", `${seatingText(puzzle, s)} · left ${left}, right ${right}`));
    });
    parts.push(checks);
    review.replaceChildren(...parts);
  }

  function render() {
    const done = over();
    lives.update(maxTries - state.checks.length);
    renderStage();

    const free = waiting(state, puzzle);
    rack.replaceChildren(...puzzle.weights.map((w, cat) => (free.includes(cat) ? catToken(cat, w, true) : catSocket())));
    const blocked = checkBlocker(state, puzzle, maxTries);
    const left = maxTries - state.checks.length;
    triesLeft.textContent = `${left} ${left === 1 ? "check" : "checks"} left`;
    const seated = state.seats.filter((x) => x !== null).length;
    statusText.textContent = !isFull(puzzle, state.seats)
      ? `${seated}/${puzzle.weights.length} cats seated`
      : blocked === "repeat"
        ? "Already checked"
        : "Ready to check";
    checkButton.disabled = blocked !== null;
    checkButton.setAttribute("aria-label", `Check the seesaw (uses 1 of ${left} ${left === 1 ? "check" : "checks"} left)`);

    log.replaceChildren(
      ...state.checks.map((c, i) => {
        const t = tilt(puzzle, toSeating(c));
        const chip = el("li", t === 0 ? "check-chip level" : "check-chip");
        chip.append(el("b", "", String(i + 1)), el("span", "", tiltText(t)));
        return chip;
      }),
    );
    log.hidden = state.checks.length === 0 || done;
    dock.hidden = done;
    message.hidden = done;
    renderMessage();
    renderReview();

    if (focusCat !== null) {
      board.querySelector<HTMLElement>(`[data-place-item="${focusCat}"]`)?.focus({ preventScroll: true });
      focusCat = null;
    }
  }

  render();
  if (over()) client.complete(resultOf(state, puzzle, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle) || !Number.isInteger(init.maxTries) || init.maxTries < 1) {
      client.reportError("Furlcrum received an invalid puzzle.");
      return;
    }
    const puzzle: Puzzle = { weights: [...init.puzzle.weights] };
    const state = restoreState(init.savedState, puzzle, init.maxTries);
    const fresh = state.checks.length === 0 && state.seats.every((x) => x === null);
    if (fresh) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
