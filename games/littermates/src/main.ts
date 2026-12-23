import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  isRevealing,
  isValidPuzzle,
  kinOf,
  type Pick,
  guessProblem,
  type Progress,
  markOf,
  progressOf,
  type Puzzle,
  restoreState,
  resultOf,
  type State,
  toggleSelection,
  toPick,
  TRIES_PER_ROUND,
  voiceLine,
} from "./logic";
import "./style.css";
import {
  MARK_TEXT,
  markRow,
  marksFor,
  pairText,
  guessLog,
  revealState,
  setCardState,
  speciesCard,
  treeDiagram,
} from "./view";

const app = document.getElementById("app")!;
/** Let the reveal land before the host's results dialog opens. */
const COMPLETE_DELAY_MS = 1400;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function start(puzzle: Puzzle, puzzleNumber: number, state: State, client: GameClient<State>) {
  const { rounds } = puzzle;
  const total = rounds.length;
  let selected: number[] = [];
  let note = "";

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");
  /** Live text is set only when it changes, so screen readers don't repeat it on every tap. */
  const setText = (node: HTMLElement, text: string) => {
    if (node.textContent !== text) node.textContent = text;
  };

  // Play screen
  const play = el("section", "play");
  const head = play.appendChild(el("div", "round-head"));
  const roundTitle = head.appendChild(el("p", "round-title"));
  // Paw icons show this round's tries; the text says it plainly (and is what screen readers hear).
  const tries = head.appendChild(el("div", "tries"));
  const lives = createLives(TRIES_PER_ROUND);
  lives.node.classList.add("paws");
  lives.node.setAttribute("aria-hidden", "true");
  tries.appendChild(lives.node);
  const triesLeft = tries.appendChild(el("p", "tries-left"));
  triesLeft.setAttribute("aria-live", "polite");
  // The prompt labels the cards, so they sit a related space apart, closer than the header above.
  const board = play.appendChild(el("div", "board"));
  const prompt = board.appendChild(el("h2", "prompt"));
  prompt.id = "littermates-prompt";
  const grid = board.appendChild(el("div", "grid"));
  grid.setAttribute("role", "group");
  const cards = Array.from({ length: 4 }, (_, i) => grid.appendChild(card(i)));
  const submit = play.appendChild(onTap("Submit", "kit-btn primary wide", doGuess));
  // The reveal keeps the next action where Submit was, with the why and the tree below it.
  const reveal = play.appendChild(el("div", "reveal"));
  const next = reveal.appendChild(onTap("Next round", "kit-btn primary wide", doNext));
  // Focus lands here after a round ends; the outcome ("Correct on try 2" or the pair) is read with it.
  next.setAttribute("aria-describedby", prompt.id);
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
    const send = () => client.complete(resultOf(state, puzzle));
    if (delay > 0) setTimeout(send, delay);
    else send();
  }

  function doGuess() {
    if (selected.length !== 2) return;
    const pick = toPick(selected[0]!, selected[1]!);
    const problem = guessProblem(state, puzzle, pick);
    if (problem) {
      note = problem;
      return render();
    }
    const round = puzzle.rounds[progressOf(state, puzzle).current];
    if (round) playSound(markOf(round, pick) === "hit" ? "correct" : "wrong");
    state.picks.push(pick);
    selected = [];
    note = "";
    save();
    const prog = progressOf(state, puzzle);
    // Lives are per round, so Mewtex counts the tries left in the round being played.
    client.reportGuess(state.picks.length, { livesLeft: prog.left });
    render();
    if (prog.finished) finish(COMPLETE_DELAY_MS);
    if (isRevealing(state, prog)) next.focus({ preventScroll: true });
  }

  function doNext() {
    const prog = progressOf(state, puzzle);
    if (!isRevealing(state, prog)) return;
    state.advanced = prog.resolved;
    save();
    render();
    if (!prog.finished) cards[0]?.focus({ preventScroll: true });
    // Bring the next round (header to Submit) or the review's top back on screen.
    const from = (prog.finished ? review : head).getBoundingClientRect();
    revealInPage(from.top, prog.finished ? from.top : submit.getBoundingClientRect().bottom);
  }

  function renderPlay(prog: Progress) {
    const i = state.advanced;
    const round = rounds[i]!;
    const playRound = prog.rounds[i]!;
    const revealing = isRevealing(state, prog);
    const lastMark = playRound.marks[playRound.marks.length - 1];

    roundTitle.replaceChildren(el("b", "", `Round ${i + 1} of ${total}`), el("span", "level", round.level));
    const left = revealing ? TRIES_PER_ROUND - playRound.picks.length : prog.left;
    lives.update(left);
    setText(triesLeft, `${plural(left, "try", "tries")} left this round · ${plural(prog.points, "point", "points")}`);
    grid.setAttribute("aria-label", `Round ${i + 1} species`);

    round.species.forEach((s, k) => {
      const st = revealing ? revealState(round, k) : selected.includes(k) ? "selected" : "idle";
      const c = cards[k]!;
      c.querySelector(".card-name")!.textContent = s.name;
      c.querySelector(".card-latin")!.textContent = s.latin;
      setCardState(c, s, st, revealing, revealing ? [] : marksFor(k, playRound.picks, playRound.marks));
    });

    submit.hidden = revealing;
    submit.disabled = selected.length !== 2;
    reveal.hidden = !revealing;
    logSlot.replaceChildren(playRound.picks.length ? guessLog(round, playRound.picks, playRound.marks) : "");

    if (revealing) {
      const n = playRound.picks.length;
      prompt.textContent = playRound.found
        ? `Correct on try ${n}: ${plural(playRound.points, "point", "points")}.`
        : `Out of tries. The pair was ${pairText(round, kinOf(round))}.`;
      prompt.className = `prompt ${playRound.found ? "hit" : "miss"}`;
      // The results sheet has Mewtex's last word, so the last round gets no quip.
      const kind = !playRound.found ? "out" : n === 1 ? "hit" : "late";
      setText(message, prog.finished ? "" : voiceLine(kind, prog.used, puzzleNumber));
      treeSlot.replaceChildren(treeDiagram(round));
      why.textContent = round.why;
      next.textContent = prog.finished ? "Review all rounds" : "Next round";
      return;
    }
    prompt.textContent = "Which two are closest relatives?";
    prompt.className = "prompt";
    if (note) setText(message, note);
    else if (lastMark && selected.length === 0) {
      const last = playRound.picks[playRound.picks.length - 1]!;
      setText(message, `${pairText(round, last)}: ${MARK_TEXT[lastMark]}. ${voiceLine(lastMark, prog.used, puzzleNumber)}`);
    } else if (selected.length === 2) setText(message, "Two picked. Tap Submit.");
    else setText(message, "Tap two species, then Submit.");
  }

  // The results sheet shows the tier, the result line and Mewtex; the review is only the puzzle.
  function renderReview(prog: Progress) {
    setText(message, "");

    const list = el("ol", "review-list");
    list.setAttribute("aria-label", "Every round, your guesses and the closest pair");
    rounds.forEach((round, i) => {
      const r = prog.rounds[i]!;
      const item = list.appendChild(el("li", `review-item ${r.found ? "hit" : "miss"}`));
      const row = item.appendChild(el("div", "review-head"));
      row.appendChild(el("span", "review-n", `Round ${i + 1} · ${round.level}`));
      const earned = row.appendChild(el("span", "review-earned"));
      const label = r.marks.map((m) => MARK_TEXT[m]).join(", then ");
      earned.appendChild(markRow(r.marks, `Your guesses: ${label}`));
      earned.appendChild(el("span", `chip ${r.found ? "hit" : "miss"}`, plural(r.points, "point", "points")));
      item.appendChild(el("p", "review-kin", `Closest relatives: ${pairText(round, kinOf(round))}`));
      const misses = r.picks.filter((_, k) => r.marks[k] !== "hit");
      if (misses.length) {
        item.appendChild(el("p", "review-you", `Wrong guesses: ${misses.map((p) => pairText(round, p)).join("; ")}`));
      }
      item.appendChild(treeDiagram(round));
      item.appendChild(el("p", "why", round.why));
    });

    review.replaceChildren(el("h2", "review-title", "Round by round"), list, el("p", "source", puzzle.source));
  }

  function render() {
    const prog = progressOf(state, puzzle);
    const showReview = prog.finished && !isRevealing(state, prog);
    play.hidden = showReview;
    review.hidden = !showReview;
    if (showReview) renderReview(prog);
    else renderPlay(prog);
    message.hidden = message.textContent === "";
  }

  render();
  // A finished puzzle reopens on the review, and re-sends its result.
  const prog = progressOf(state, puzzle);
  if (prog.finished) {
    state.advanced = prog.resolved;
    render();
    finish(0);
  }
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    const { puzzle, maxTries } = init;
    // Every round can use all its tries, so the game's total must cover them.
    if (!isValidPuzzle(puzzle) || !Number.isInteger(maxTries) || maxTries < puzzle.rounds.length * TRIES_PER_ROUND) {
      client.reportError("Littermates received a puzzle it doesn't recognize.");
      return;
    }
    const state = restoreState(init.savedState, puzzle);
    if (init.savedState === null) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
