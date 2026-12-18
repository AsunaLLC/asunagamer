import { createLives, el, introButton, onTap, placeable, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import { connectToHost, type GameClient, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  blanksOf,
  isValidPuzzle,
  juggle,
  patternOf,
  place,
  type Puzzle,
  restoreState,
  resultOf,
  run,
  runBlocker,
  solutionOf,
  type State,
  statusOf,
  trayOf,
  unplace,
} from "./logic";
import "./style.css";
import { type Beat, card, legend, patternRow, ring, runDuration, runSummary } from "./view";

const app = document.getElementById("app")!;
const STEP_MS = 420;

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let note: string | null = null;
  /** A run is animating: nothing can move until it lands. */
  let busy = false;
  /** Animate the last run on the next render (only right after Juggle). */
  let animate = false;
  const over = () => statusOf(state, maxTries) !== "playing";
  const blanks = blanksOf(puzzle);

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const livesBox = top.appendChild(el("div", "lives-box"));
  const lives = createLives(maxTries);
  lives.node.setAttribute("aria-hidden", "true");
  livesBox.appendChild(lives.node);
  const triesLeft = livesBox.appendChild(el("span", "tries-left"));

  const message = el("p", "kit-message msg");
  message.setAttribute("aria-live", "polite");
  const board = el("div", "board");
  const key = el("div", "key");
  const handBox = el("section", "hand");
  handBox.dataset.placeTarget = "hand";
  handBox.dataset.placePool = "";
  handBox.setAttribute("aria-label", "Your cards");
  const handLabel = handBox.appendChild(el("p", "hand-label", "Your cards"));
  const handRow = handBox.appendChild(el("div", "hand-row"));
  const actions = el("div", "actions");
  const clearButton = actions.appendChild(onTap("Clear", "kit-btn clear", doClear));
  const juggleButton = actions.appendChild(onTap("Juggle", "kit-btn primary juggle", doJuggle));
  const log = el("section", "runs");
  const review = el("section", "review");

  app.replaceChildren(top, message, board, key, handBox, actions, log, review);

  const heightOfItem = (item: string) => puzzle.hand[Number(item.slice(1))]!;

  placeable({
    root: app,
    enabled: () => !over() && !busy,
    label: (item) => `throw ${heightOfItem(item)}`,
    onHold(item) {
      note = item === null ? null : `Throw ${heightOfItem(item)} picked up. Tap a gap to deal it there.`;
      renderMessage();
    },
    onPlace(item, target) {
      const c = Number(item.slice(1));
      const next = target === "hand" ? unplace(state, c) : place(puzzle, state, c, Number(target.replace("beat-", "")));
      if (next === state) return;
      state = next;
      client.saveState(state);
      note = target === "hand" ? `Throw ${puzzle.hand[c]} is back in your hand.` : `Throw ${puzzle.hand[c]} on beat ${Number(target.replace("beat-", "")) + 1}.`;
      render();
    },
  });

  board.addEventListener("click", (e) => {
    if ((e.target as Element).closest(".gap-btn") && !over() && !busy && !app.querySelector(".kit-place-held")) {
      note = "Drag a card here from your hand, or tap a card and then this gap.";
      renderMessage();
    }
  });

  function doClear() {
    if (busy || over()) return;
    state = { ...state, slots: state.slots.map(() => null) };
    client.saveState(state);
    note = "All cards back in your hand.";
    render();
  }

  function doJuggle() {
    if (busy) return;
    const blocked = runBlocker(puzzle, state, maxTries);
    if (blocked === "incomplete") {
      const left = blanks.filter((b) => state.slots[b] === null).length;
      note = `Fill every gap first: ${left} to go.`;
      return renderMessage();
    }
    if (blocked === "repeat") {
      note = "You already juggled exactly this. Move a card first.";
      return renderMessage();
    }
    if (blocked !== null) return;
    state = run(puzzle, state, maxTries);
    client.saveState(state);
    client.reportGuess(state.runs.length);
    const result = juggle(state.runs.at(-1)!);
    const wait = reducedMotion() ? 0 : runDuration(puzzle.beats, STEP_MS);
    busy = wait > 0;
    animate = wait > 0;
    note = "Juggling…";
    render();
    revealInPage(board.getBoundingClientRect().top, board.getBoundingClientRect().bottom);
    setTimeout(() => {
      busy = false;
      animate = false;
      const left = maxTries - state.runs.length;
      note = result.ok ? null : `${runSummary(result)} ${left > 0 ? `${left} ${left === 1 ? "try" : "tries"} left.` : ""}`.trim();
      render();
      const done = resultOf(state, puzzle, maxTries);
      if (done) setTimeout(() => client.complete(done), 400);
    }, wait);
  }

  function renderMessage() {
    if (over() && !busy) {
      message.textContent = "";
      return;
    }
    message.textContent = note ?? (state.runs.length === 0 ? "Deal a card onto every gap, then press Juggle." : "Move cards to fix the crashes, then juggle again.");
  }

  function playingBeats(): Beat[] {
    return puzzle.fixed.map((h, i) => {
      if (h !== null) return { kind: "fixed", height: h };
      const c = state.slots[i];
      return c === null || c === undefined ? { kind: "gap" } : { kind: "card", height: puzzle.hand[c]!, id: `c${c}` };
    });
  }

  function renderRuns(truth: number[] | null) {
    log.replaceChildren();
    if (state.runs.length === 0) return;
    log.appendChild(el("h2", "runs-title", truth ? "Your runs" : "Earlier runs"));
    const list = log.appendChild(el("ol", "runs-list"));
    state.runs.forEach((pattern, i) => {
      const result = juggle(pattern);
      const li = list.appendChild(el("li", `run-item${result.ok ? " ok" : ""}`));
      li.appendChild(el("b", "run-n", `Run ${i + 1}`));
      li.appendChild(patternRow(pattern, result, truth));
      li.appendChild(el("p", "run-said", runSummary(result)));
    });
  }

  function render() {
    const status = statusOf(state, maxTries);
    const finished = status !== "playing" && !busy;
    const left = maxTries - state.runs.length;
    lives.update(left);
    triesLeft.textContent = `${left} ${left === 1 ? "try" : "tries"} left`;

    if (finished) {
      const truth = solutionOf(puzzle);
      const used = new Set(blanks.map((b) => truth[b]!));
      const leftovers = [...puzzle.hand];
      for (const b of blanks) leftovers.splice(leftovers.indexOf(truth[b]!), 1);
      board.replaceChildren(
        ring({
          beats: truth.map((h, i) => (puzzle.fixed[i] !== null ? { kind: "fixed", height: h } : { kind: "card", height: h, id: null })),
          run: { pattern: truth, result: juggle(truth), stepMs: 0 },
          className: "review-ring",
        }),
      );
      key.replaceChildren();
      handBox.hidden = true;
      actions.hidden = true;
      review.replaceChildren();
      review.appendChild(el("h2", "review-title", "The working loop"));
      review.appendChild(patternRow(truth, null));
      review.appendChild(
        el("p", "review-said", `${puzzle.balls} balls in the air, ${puzzle.beats} beats round. The cards you needed were ${[...used].sort((a, b) => a - b).join(", ")}.`),
      );
      if (leftovers.length) {
        const decoys = review.appendChild(el("div", "decoys"));
        decoys.appendChild(el("span", "decoys-label", "Left over:"));
        for (const h of leftovers) {
          const c = decoys.appendChild(card(h, null, "decoy"));
          c.tabIndex = -1;
          c.setAttribute("aria-label", `Left over card ${h}`);
        }
      }
      renderRuns(truth);
      renderMessage();
      return;
    }

    const last = state.runs.at(-1);
    const showing = last && same(patternOf(puzzle, state), last) ? last : null;
    board.replaceChildren(
      ring({
        beats: playingBeats(),
        run: showing ? { pattern: showing, result: juggle(showing), stepMs: animate ? STEP_MS : 0 } : null,
        interactive: !busy && status === "playing",
      }),
    );
    key.replaceChildren(...(showing ? [legend()] : []));
    handBox.hidden = false;
    actions.hidden = false;
    review.replaceChildren();

    const tray = trayOf(puzzle, state).sort((a, b) => puzzle.hand[a]! - puzzle.hand[b]! || a - b);
    handRow.replaceChildren(
      ...tray.map((c) => {
        const b = card(puzzle.hand[c]!, `c${c}`);
        b.setAttribute("aria-label", `Throw height ${puzzle.hand[c]}, in your hand`);
        return b;
      }),
    );
    handLabel.textContent = tray.length ? "Your cards" : "Your cards (all dealt)";

    const blocked = runBlocker(puzzle, state, maxTries);
    juggleButton.disabled = busy || blocked === "over";
    juggleButton.setAttribute("aria-label", `Juggle (uses 1 of ${left} ${left === 1 ? "try" : "tries"} left)`);
    juggleButton.classList.toggle("ready", blocked === null);
    clearButton.disabled = busy || state.slots.every((s) => s === null);
    renderRuns(null);
    // The run being shown is already on the ring; list only the earlier ones.
    if (showing) log.querySelector(".runs-list > li:last-child")?.remove();
    if (log.querySelector(".runs-list")?.children.length === 0) log.replaceChildren();
    renderMessage();
  }

  render();
  if (over()) client.complete(resultOf(state, puzzle, maxTries)!);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle) || !Number.isInteger(init.maxTries) || init.maxTries < 1) {
      client.reportError("Purrabola received an invalid puzzle.");
      return;
    }
    const puzzle = init.puzzle;
    const state = restoreState(init.savedState, puzzle, init.maxTries);
    const fresh = state.runs.length === 0 && state.slots.every((s) => s === null);
    if (fresh) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
