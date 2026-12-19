import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  type Cat,
  catOf,
  FAR,
  isUp,
  isValidPuzzle,
  type Move,
  moveProblem,
  type MoveProblem,
  MOVES,
  play,
  type Puzzle,
  replay,
  restoreState,
  resultOf,
  type RunEnd,
  solve,
  type State,
  statusOf,
  target,
} from "./logic";
import "./style.css";
import { cellName, createPond, positionAt } from "./view";

const app = document.getElementById("app")!;
/** How far ahead the look-ahead slider can show the pond. */
const LOOK_AHEAD = 6;

const triesText = (left: number) => `${left} ${left === 1 ? "try" : "tries"} left`;
const beats = (n: number) => `${n} ${n === 1 ? "beat" : "beats"}`;

function refusal(problem: MoveProblem, beat: number): string {
  switch (problem) {
    case "water":
      return "That's open water. Hop onto a pad.";
    case "sinks":
      return `That pad is under water on beat ${beat}.`;
    case "fish-left":
      return "Pick up every fish before the far bank.";
    case "off":
      return "Hop one pad up, down, left or right.";
    default:
      return "";
  }
}

function endText(end: RunEnd, beat: number, board: Board): string {
  return end === "stuck"
    ? `Splash! On beat ${beat + 1} there was no pad left to stand on.`
    : `Too slow: from there the far bank can't be reached by beat ${board.budget}.`;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  const board = boardOf(puzzle);
  const parRoute = solve(board) ?? [];
  let state = initial;
  let look = 1;
  /** What ended the last run, shown until the next move. */
  let lastEnd: string | null = null;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const stats = el("p", "stats");
  stats.setAttribute("aria-live", "polite");

  const pond = createPond(board, "The pond: tap a pad next to the cat to hop there");
  pond.node.tabIndex = 0;

  const scrub = el("label", "scrub");
  const scrubText = scrub.appendChild(el("span", "scrub-text"));
  const slider = scrub.appendChild(el("input", "scrub-range"));
  slider.type = "range";
  slider.min = "1";
  slider.max = String(LOOK_AHEAD);
  slider.step = "1";
  slider.value = "1";
  slider.addEventListener("input", () => {
    look = Number(slider.value) || 1;
    render();
  });

  const buttons = el("div", "buttons");
  const waitButton = buttons.appendChild(onTap("Wait a beat", "kit-btn primary", () => move("W")));

  const counter = el("div", "counter");
  const lives = createLives(maxTries);
  lives.node.setAttribute("aria-hidden", "true");
  const triesLeft = el("p", "tries-left");
  counter.append(lives.node, triesLeft);

  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your runs");
  const review = el("div", "review");

  app.replaceChildren(top, stats, pond.node, scrub, buttons, counter, log, review);

  const over = () => statusOf(board, state, maxTries) !== "playing";

  function move(m: Move) {
    if (over()) return;
    const cat = catOf(board, state);
    const runsBefore = state.runs.length;
    const next = play(board, state, m, maxTries);
    if (next.problem) return flash(refusal(next.problem, cat.beat + 1));
    state = next.state;
    look = 1;
    lastEnd = null;
    client.saveState(state);
    if (state.runs.length > runsBefore) {
      client.reportGuess(state.runs.length);
      const run = replay(board, state.runs.at(-1)!);
      if (run.end !== "home") lastEnd = endText(run.end!, run.path.length - 1, board);
    }
    render();
    const result = resultOf(board, state, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  /** The move that takes the cat to `pos`, if it's one hop (or the cat's own spot: wait). */
  function moveTo(cat: Cat, pos: number): Move | null {
    return MOVES.find((m) => target(board, cat.pos, m) === pos) ?? null;
  }

  let downAt: { x: number; y: number } | null = null;
  pond.svg.addEventListener("pointerdown", (e) => {
    downAt = { x: e.clientX, y: e.clientY };
  });
  pond.svg.addEventListener("pointerup", (e) => {
    if (!downAt || over()) return;
    const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
    downAt = null;
    if (moved > 24) return;
    const pos = positionAt(board, pond.svg, e.clientX, e.clientY);
    if (pos === null) return;
    const cat = catOf(board, state);
    const m = moveTo(cat, pos);
    if (!m) return flash(pos === cat.pos ? "" : "Hop to a pad right next to the cat.");
    move(m);
  });

  pond.node.addEventListener("keydown", (e) => {
    const keys: Record<string, Move> = { ArrowUp: "U", ArrowDown: "D", ArrowLeft: "L", ArrowRight: "R", " ": "W", w: "W" };
    const m = keys[e.key];
    if (!m) return;
    e.preventDefault();
    move(m);
  });

  let flashTimer = 0;
  function flash(text: string) {
    if (!text) return;
    message.textContent = text;
    message.classList.add("warn");
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(render, 2200);
  }

  function statusLine(cat: Cat): string {
    if (lastEnd) return `${lastEnd} Run ${state.runs.length + 1} starts from the near bank.`;
    if (cat.beat === 0) {
      return state.runs.length === 0
        ? "Tap a ringed pad to hop, or wait. Each hop or wait takes one beat."
        : `Run ${state.runs.length + 1}. Tap a ringed pad to hop, or wait.`;
    }
    const pad = cat.pos >= 0 ? board.pads.get(cat.pos) : undefined;
    if (pad && !isUp(pad, cat.beat + 1)) return `This pad sinks on beat ${cat.beat + 1}. Hop off!`;
    const anyMove = MOVES.some((m) => moveProblem(board, cat, m) === null);
    if (!anyMove) return "Nowhere to go.";
    if (cat.got !== board.allFish) return "Hop to a ringed pad, or wait.";
    return "Every fish picked up. Head for the far bank.";
  }

  function render() {
    const done = over();
    const runs = state.runs.map((r) => replay(board, r));
    const cat = catOf(board, state);
    const fishTotal = board.fish.size;
    const fishGot = [...board.fish.values()].filter((bit) => cat.got & bit).length;

    message.classList.remove("warn");
    message.hidden = done;
    message.textContent = done ? "" : statusLine(cat);

    stats.hidden = done;
    stats.replaceChildren(
      el("span", "stat", `Beat ${cat.beat} of ${board.budget}`),
      el("span", "stat", `Par ${board.par}`),
      ...(fishTotal ? [el("span", "stat", `Fish ${fishGot}/${fishTotal}`)] : []),
    );

    const shown = cat.beat + look;
    const targets = done || look !== 1 ? [] : MOVES.filter((m) => m !== "W" && moveProblem(board, cat, m) === null).map((m) => target(board, cat.pos, m)!);
    pond.node.hidden = done;
    pond.set({ cat, beat: shown, targets, trail: state.current });
    pond.svg.setAttribute(
      "aria-label",
      `The pond on beat ${shown}. The cat is ${cat.pos === -1 ? "on the near bank" : cat.pos === FAR ? "on the far bank" : `on the pad at ${cellName(board, cat.pos)}`}. Tap a ringed pad or use the arrow keys to hop; space waits.`,
    );

    scrub.hidden = done;
    slider.value = String(look);
    scrubText.textContent = look === 1 ? `Showing the next beat (${shown})` : `Looking ahead: beat ${shown}`;
    scrub.classList.toggle("ahead", look !== 1);

    buttons.hidden = done;
    waitButton.disabled = done || moveProblem(board, cat, "W") !== null;
    waitButton.textContent = waitButton.disabled && !done ? "Can't wait here" : "Wait a beat";

    counter.hidden = done;
    lives.update(maxTries - state.runs.length);
    triesLeft.textContent = triesText(maxTries - state.runs.length);

    log.replaceChildren(
      ...runs.map((r, i) => {
        const li = el("li", `run ${r.end === "home" ? "home" : "lost"}`);
        const n = r.path.length - 1;
        li.append(el("b", "", `Run ${i + 1}`), el("span", "", r.end === "home" ? `Far bank in ${beats(n)}` : r.end === "stuck" ? `Splash on beat ${n + 1}` : `Too slow after beat ${n}`));
        return li;
      }),
    );
    log.hidden = runs.length === 0;

    review.hidden = !done;
    if (done) renderReview(runs);
  }

  function renderReview(runs: ReturnType<typeof replay>[]) {
    review.replaceChildren();
    const home = runs.findIndex((r) => r.end === "home");
    const mine = home >= 0 ? state.runs[home]! : state.runs.at(-1) ?? [];
    const myRun = replay(board, mine);
    const yours = review.appendChild(el("section", "review-pond"));
    yours.appendChild(
      el("h2", "", home >= 0 ? `Your crossing: ${beats(mine.length)}` : `Your last run: ${myRun.end === "stuck" ? `splash on beat ${mine.length + 1}` : `too slow after beat ${mine.length}`}`),
    );
    const p1 = createPond(board, "Your route");
    p1.set({ cat: myRun.path.at(-1)!, beat: 0, still: true, trail: mine });
    yours.appendChild(p1.node);

    const theirs = review.appendChild(el("section", "review-pond"));
    theirs.appendChild(el("h2", "", `Mewtex's crossing: ${beats(parRoute.length)} (par)`));
    const p2 = createPond(board, "Mewtex's route");
    p2.set({ cat: null, beat: 0, still: true, ghost: parRoute });
    theirs.appendChild(p2.node);
    review.appendChild(el("p", "review-note", "Numbers on a pad count the beats spent waiting there."));
  }

  render();
  const restored = resultOf(board, state, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Ripplehop received an invalid puzzle.");
      return;
    }
    const board = boardOf(init.puzzle);
    const state = restoreState(init.savedState, board, init.maxTries);
    if (state.runs.length === 0 && state.current.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
