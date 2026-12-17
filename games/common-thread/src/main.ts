import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  CLUE_COUNT,
  currentRound,
  hints,
  isCorrect,
  isValidPuzzle,
  misses,
  normalize,
  type Puzzle,
  restoreState,
  resultOf,
  reviewLine,
  type Round,
  type RoundPlay,
  roundsPlayed,
  type State,
  statusOf,
} from "./logic";
import "./style.css";
import { threadBoard } from "./view";

const app = document.getElementById("app")!;

const triesLeft = (n: number) => `${n} ${n === 1 ? "try" : "tries"} left`;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const total = puzzle.rounds.length;
  let cluesShown = 0; // so only newly revealed clues animate
  let shownRound = -1;
  /** A round just solved stays on screen, with its links, until the player taps Next word. */
  let pausedOn: number | null = null;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const progress = el("div", "progress");
  const roundLabel = progress.appendChild(el("p", "round-label"));
  const steps = progress.appendChild(el("ol", "steps"));
  steps.setAttribute("aria-hidden", "true");
  const dots = puzzle.rounds.map(() => steps.appendChild(el("li", "step")));

  const board = el("div", "board-slot");

  // Not a <form>: the sandbox has no allow-forms, so the browser would block submission.
  const form = el("div", "entry");
  const input = form.appendChild(el("input", "word-input"));
  input.type = "text";
  input.autocomplete = "off";
  input.autocapitalize = "characters";
  input.spellcheck = false;
  input.maxLength = 24;
  input.placeholder = "The hidden word";
  input.setAttribute("aria-label", "Your guess");
  const button = form.appendChild(onTap("Guess", "kit-btn primary", () => submit()));
  const next = onTap("Next word", "kit-btn primary next", () => advance());

  // The text is the counter; the paws are decoration.
  const lives = createLives(maxTries);
  lives.node.setAttribute("aria-hidden", "true");
  const left = el("p", "tries-left");
  const counter = el("div", "counter");
  counter.append(lives.node, left);

  const list = el("ul", "misses");
  list.setAttribute("aria-label", "Wrong guesses");
  const summary = el("p", "summary");
  const review = el("div", "review");

  app.replaceChildren(top, progress, board, form, next, counter, list, summary, review);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submit();
  });

  function submit() {
    if (statusOf(state, puzzle, maxTries) !== "playing" || pausedOn !== null) return;
    const guess = input.value.trim();
    const play = currentRound(state, puzzle);
    if (!normalize(guess)) return flash("Type a word first.");
    if (play.guesses.some((g) => normalize(g) === normalize(guess))) return flash("You already tried that one.");
    state.guesses.push(guess);
    input.value = "";
    client.saveState(state);
    client.reportGuess(state.guesses.length);
    const status = statusOf(state, puzzle, maxTries);
    const hit = isCorrect(guess, play.round);
    if (hit && status === "playing") pausedOn = roundsPlayed(state, puzzle).length - 2;
    render();
    if (hit && status === "playing") {
      message.textContent = `Got it: ${play.round.answer.toUpperCase()}. On to word ${pausedOn! + 2} of ${total}.`;
      next.focus({ preventScroll: true });
    } else if (!hit && status === "playing") flash("Nope. Here's a hint.", false);
    if (status !== "playing") setTimeout(() => client.complete(resultOf(state, puzzle, maxTries)), 900);
  }

  function advance() {
    pausedOn = null;
    render();
    input.focus({ preventScroll: true });
  }

  function flash(text: string, shake = true) {
    message.textContent = text;
    if (!shake) return;
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
  }

  function guessChips(guesses: string[], round: Round, labelled: boolean) {
    return guesses.map((g) => {
      const hit = isCorrect(g, round);
      const chip = el("li", hit ? "hit" : "miss", g.toUpperCase());
      if (labelled) chip.setAttribute("aria-label", `${g.toUpperCase()}, ${hit ? "correct" : "wrong"}`);
      return chip;
    });
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const played = roundsPlayed(state, puzzle);
    const index = pausedOn ?? played.length - 1;
    const play = played[index]!;
    const solvedCount = played.filter((r) => r.solved).length;

    dots.forEach((dot, i) => {
      dot.className = `step${i < solvedCount ? " done" : ""}${!over && i === index ? " current" : ""}`;
    });
    roundLabel.textContent = over ? `${solvedCount} of ${total} words found` : `Word ${index + 1} of ${total}`;
    progress.setAttribute("aria-label", roundLabel.textContent);

    board.hidden = over;
    if (!over) {
      if (index !== shownRound) cluesShown = 0;
      shownRound = index;
      const h = hints(play.round, misses(play));
      // A solved round shows every clue, the answer and the phrase it makes with each clue.
      const shown = play.solved ? { ...h, clues: play.round.clues } : h;
      board.replaceChildren(threadBoard(shown, play.solved ? play.round.answer : undefined, cluesShown, play.round.links));
      cluesShown = shown.clues.length;
    }

    form.hidden = over || pausedOn !== null;
    input.disabled = over;
    button.disabled = over;
    next.hidden = over || pausedOn === null;
    counter.hidden = over;
    lives.update(maxTries - state.guesses.length);
    left.textContent = triesLeft(maxTries - state.guesses.length);
    list.hidden = over;
    list.replaceChildren(...guessChips(play.guesses.filter((g) => !isCorrect(g, play.round)), play.round, false));

    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = pickLine("lost", puzzleNumber);
    else if (!state.guesses.length) message.textContent = "What word goes with all of these?";
    summary.textContent = over ? reviewLine(state, puzzle, maxTries) : "";
    summary.hidden = !over;
    review.hidden = !over;
    if (over) review.replaceChildren(...puzzle.rounds.map((round, i) => reviewRound(round, i, played[i])));
  }

  /** One finished round: its answer, how it links each clue, and the guesses made on it. */
  function reviewRound(round: Round, i: number, play: RoundPlay | undefined): HTMLElement {
    const section = el("section", "review-round");
    const heading = section.appendChild(el("h2", "review-head", `Word ${i + 1}`));
    const status = !play || play.guesses.length === 0 ? "not reached" : play.solved ? `${play.guesses.length} ${play.guesses.length === 1 ? "guess" : "guesses"}` : "missed";
    heading.appendChild(el("span", `review-status${play?.solved ? " solved" : ""}`, status));
    section.setAttribute("aria-label", `Word ${i + 1}: ${round.answer.toUpperCase()}, ${status}`);
    section.appendChild(threadBoard({ clues: round.clues, length: null, first: null }, round.answer, CLUE_COUNT, round.links));
    if (play && play.guesses.length > 0) {
      const chips = section.appendChild(el("ul", "misses"));
      chips.setAttribute("aria-label", `Your guesses for word ${i + 1}`);
      chips.append(...guessChips(play.guesses, round, true));
    }
    return section;
  }

  render();
  if (statusOf(state, puzzle, maxTries) === "playing") input.focus({ preventScroll: true });

  if (statusOf(state, puzzle, maxTries) !== "playing") client.complete(resultOf(state, puzzle, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Common Thread received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.maxTries);
    if (state.guesses.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
