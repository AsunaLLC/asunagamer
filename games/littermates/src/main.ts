import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  isRevealing,
  isValidPuzzle,
  kinOf,
  type Pick,
  pounceProblem,
  type Progress,
  progressOf,
  type Puzzle,
  restoreState,
  resultOf,
  type State,
  toggleSelection,
  toPick,
  voiceLine,
} from "./logic";
import "./style.css";
import {
  MARK_TEXT,
  markRow,
  marksFor,
  pairText,
  pounceLog,
  revealState,
  setCardState,
  speciesCard,
  treeDiagram,
} from "./view";

const app = document.getElementById("app")!;
/** Let the reveal land before the host's results dialog opens. */
const COMPLETE_DELAY_MS = 1400;

function start(puzzle: Puzzle, puzzleNumber: number, maxPaws: number, state: State, client: GameClient<State>) {
  const { rounds } = puzzle;
  const total = rounds.length;
  let selected: number[] = [];
  let note = "";

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  // Play screen
  const play = el("section", "play");
  const head = play.appendChild(el("div", "round-head"));
  const roundTitle = head.appendChild(el("p", "round-title"));
  const lives = createLives(maxPaws);
  lives.node.classList.add("paws");
  head.appendChild(lives.node);
  const prompt = play.appendChild(el("h2", "prompt"));
  const grid = play.appendChild(el("div", "grid"));
  grid.setAttribute("role", "group");
  const cards = Array.from({ length: 4 }, (_, i) => grid.appendChild(card(i)));
  const pounce = play.appendChild(onTap("Pounce", "kit-btn primary wide", doPounce));
  // The reveal keeps the next action where Pounce was, with the why and the tree below it.
  const reveal = play.appendChild(el("div", "reveal"));
  const next = reveal.appendChild(onTap("Next round", "kit-btn primary wide", doNext));
  const why = reveal.appendChild(el("p", "why"));
  const treeSlot = reveal.appendChild(el("div", "tree-slot"));
  const logSlot = play.appendChild(el("div", "log-slot"));

  // Results review
  const review = el("section", "review");
  review.setAttribute("aria-label", "Your result");

  app.replaceChildren(top, play, review);

  function card(i: number): HTMLButtonElement {
    const c = speciesCard(rounds[0]!.species[0]!);
    c.addEventListener("click", () => {
      selected = toggleSelection(selected, i);
      note = "";
      render();
    });
    return c;
  }

  function save() {
    client.saveState({ picks: state.picks.map((p) => [p[0], p[1]] as Pick), advanced: state.advanced });
  }

  function finish(delay: number) {
    const send = () => client.complete(resultOf(state, puzzle, maxPaws));
    if (delay > 0) setTimeout(send, delay);
    else send();
  }

  function doPounce() {
    if (selected.length !== 2) return;
    const pick = toPick(selected[0]!, selected[1]!);
    const problem = pounceProblem(state, puzzle, maxPaws, pick);
    if (problem) {
      note = problem;
      return render();
    }
    state.picks.push(pick);
    selected = [];
    note = "";
    save();
    client.reportGuess(state.picks.length);
    const prog = progressOf(state, puzzle, maxPaws);
    render();
    if (prog.finished) finish(COMPLETE_DELAY_MS);
    if (isRevealing(state, prog)) next.focus({ preventScroll: true });
  }

  function doNext() {
    const prog = progressOf(state, puzzle, maxPaws);
    if (!isRevealing(state, prog)) return;
    state.advanced = prog.resolved;
    save();
    render();
    if (!prog.finished) cards[0]?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }

  function renderPlay(prog: Progress) {
    const i = state.advanced;
    const round = rounds[i]!;
    const playRound = prog.rounds[i]!;
    const revealing = isRevealing(state, prog);
    const lastMark = playRound.marks[playRound.marks.length - 1];

    roundTitle.replaceChildren(el("b", "", `Round ${i + 1} of ${total}`), el("span", "level", round.level));
    lives.update(prog.left);
    grid.setAttribute("aria-label", `Round ${i + 1} species`);

    round.species.forEach((s, k) => {
      const st = revealing ? revealState(round, k) : selected.includes(k) ? "selected" : "idle";
      const c = cards[k]!;
      c.querySelector(".card-name")!.textContent = s.name;
      c.querySelector(".card-latin")!.textContent = s.latin;
      setCardState(c, s, st, revealing, revealing ? [] : marksFor(k, playRound.picks, playRound.marks));
    });

    pounce.hidden = revealing;
    pounce.disabled = selected.length !== 2;
    reveal.hidden = !revealing;
    logSlot.replaceChildren(playRound.picks.length ? pounceLog(round, playRound.picks, playRound.marks) : "");

    if (revealing) {
      const n = playRound.picks.length;
      prompt.textContent = playRound.found
        ? `Found in ${n} ${n === 1 ? "pounce" : "pounces"}!`
        : `Out of paws. It was ${pairText(round, kinOf(round))}.`;
      prompt.className = `prompt ${playRound.found ? "hit" : "miss"}`;
      message.textContent = playRound.found
        ? voiceLine(n === 1 ? "hit" : "late", prog.used, puzzleNumber)
        : pickLine("lost", puzzleNumber);
      treeSlot.replaceChildren(treeDiagram(round));
      why.textContent = round.why;
      next.textContent = prog.finished ? "See results" : "Next round";
      return;
    }
    prompt.textContent = "Which two are littermates?";
    prompt.className = "prompt";
    if (note) message.textContent = note;
    else if (lastMark && selected.length === 0) {
      const last = playRound.picks[playRound.picks.length - 1]!;
      message.textContent = `${pairText(round, last)}: ${MARK_TEXT[lastMark]}. ${voiceLine(lastMark, prog.used, puzzleNumber)}`;
    } else if (selected.length === 2) message.textContent = "Locked on. Pounce when ready.";
    else message.textContent = "Tap the two closest relatives.";
  }

  function renderReview(prog: Progress) {
    message.textContent = pickLine(prog.status === "won" ? "won" : "lost", puzzleNumber);
    const result = resultOf(state, puzzle, maxPaws);

    const summary = el("div", "summary");
    summary.appendChild(el("p", "summary-score", result.scoreLabel));
    const spent = createLives(maxPaws);
    spent.update(prog.left);
    spent.node.classList.add("paws");
    summary.appendChild(spent.node);
    summary.appendChild(
      el(
        "p",
        "summary-note",
        prog.status === "won"
          ? `${prog.left} ${prog.left === 1 ? "paw" : "paws"} to spare. Six pounces is Purrfect.`
          : `Find all ${total} pairs within ${maxPaws} pounces to beat Mewtex.`,
      ),
    );

    const list = el("ol", "review-list");
    list.setAttribute("aria-label", "Every round, your pounces and the real littermates");
    rounds.forEach((round, i) => {
      const r = prog.rounds[i]!;
      const kind = r.found ? "hit" : r.picks.length ? "miss" : "todo";
      const item = list.appendChild(el("li", `review-item ${kind}`));
      const row = item.appendChild(el("div", "review-head"));
      row.appendChild(el("span", "review-n", `Round ${i + 1} · ${round.level}`));
      if (r.picks.length) {
        const label = r.marks.map((m) => MARK_TEXT[m]).join(", then ");
        row.appendChild(markRow(r.marks, `Your pounces: ${label}`));
      } else row.appendChild(el("span", "chip todo", "Not reached"));
      item.appendChild(el("p", "review-kin", `Littermates: ${pairText(round, kinOf(round))}`));
      const misses = r.picks.filter((_, k) => r.marks[k] !== "hit");
      if (misses.length) {
        item.appendChild(el("p", "review-you", `Missed: ${misses.map((p) => pairText(round, p)).join("; ")}`));
      }
      item.appendChild(treeDiagram(round));
      item.appendChild(el("p", "why", round.why));
    });

    review.replaceChildren(summary, list, el("p", "source", puzzle.source));
  }

  function render() {
    const prog = progressOf(state, puzzle, maxPaws);
    const showReview = prog.finished && !isRevealing(state, prog);
    play.hidden = showReview;
    review.hidden = !showReview;
    if (showReview) renderReview(prog);
    else renderPlay(prog);
  }

  render();
  // A finished puzzle reopens on the review, and re-sends its result.
  const prog = progressOf(state, puzzle, maxPaws);
  if (prog.finished) {
    state.advanced = prog.resolved;
    render();
    finish(0);
  }
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    const { puzzle, maxTries } = init;
    if (!isValidPuzzle(puzzle) || !Number.isInteger(maxTries) || maxTries < puzzle.rounds.length || maxTries > 30) {
      client.reportError("Littermates received a puzzle it doesn't recognize.");
      return;
    }
    const state = restoreState(init.savedState, puzzle, maxTries);
    if (init.savedState === null) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(puzzle, init.puzzleNumber, maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
