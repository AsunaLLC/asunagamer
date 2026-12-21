import { createLives, el, introButton, onTap, showIntro, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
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
  type Round,
  type RoundPlay,
  roundsPlayed,
  type State,
  statusOf,
  triesLeft,
  triesPerWord,
  wordScore,
} from "./logic";
import "./style.css";
import { threadBoard } from "./view";

const app = document.getElementById("app")!;

const triesText = (n: number) => `${n} ${n === 1 ? "try" : "tries"} left for this word`;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const total = puzzle.rounds.length;
  const perWord = triesPerWord(maxTries);
  let cluesShown = 0; // so only newly revealed clues animate
  let shownRound = -1;
  /** A round that just ended (found, or out of tries) stays on screen, with its links, until the player taps Next word. */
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
  // The clues, and below the field the wrong guesses: kept on screen with the field while the phone keyboard is up.
  board.dataset.keyboardContext = "";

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
  const lives = createLives(perWord);
  lives.node.setAttribute("aria-hidden", "true");
  const left = el("p", "tries-left");
  const counter = el("div", "counter");
  counter.append(lives.node, left);

  const list = el("ul", "misses");
  list.setAttribute("aria-label", "Wrong guesses");
  list.dataset.keyboardContext = "";
  const review = el("div", "review");
  // Says how the game ended once the visible message steps aside for the review.
  const ending = el("p", "ct-sr");
  ending.setAttribute("role", "status");

  app.replaceChildren(top, progress, board, form, next, counter, list, review);
  document.body.appendChild(ending);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submit();
  });

  function submit() {
    if (statusOf(state, puzzle, maxTries) !== "playing" || pausedOn !== null) return;
    const guess = input.value.trim();
    const index = roundsPlayed(state, puzzle, maxTries).length - 1;
    const play = currentRound(state, puzzle, maxTries);
    const cluesBefore = hints(play.round, misses(play)).clues.length;
    if (!normalize(guess)) return flash("Type a word first.");
    if (play.guesses.some((g) => normalize(g) === normalize(guess))) return flash("You already tried that one.");
    state.guesses.push(guess);
    input.value = "";
    client.saveState(state);
    const status = statusOf(state, puzzle, maxTries);
    client.reportGuess(state.guesses.length, { livesLeft: status === "playing" ? triesLeft(state, puzzle, maxTries) : 0 });
    const ended = roundsPlayed(state, puzzle, maxTries)[index]!;
    playSound(ended.solved ? "correct" : "wrong");
    if (ended.ended && status === "playing") pausedOn = index;
    render();
    const word = play.round.answer.toUpperCase();
    if (ended.ended && status === "playing") {
      message.textContent = ended.solved
        ? `Got it: ${word}. On to word ${index + 2} of ${total}.`
        : `Out of tries for this word. It was ${word}. On to word ${index + 2} of ${total}.`;
      next.focus({ preventScroll: true });
    } else if (status === "playing") {
      flash("Nope. Here's a hint.", false);
      // Screen readers hear the hint and the tries left, which sighted players see on the board.
      const now = currentRound(state, puzzle, maxTries);
      const h = hints(now.round, misses(now));
      const hint = h.clues.length > cluesBefore ? `New clue: ${h.clues[h.clues.length - 1]}.` : h.length !== null ? `The word has ${h.length} letters.` : "";
      message.appendChild(el("span", "ct-sr", ` ${hint} ${triesText(triesLeft(state, puzzle, maxTries))}.`));
    }
    if (status !== "playing") {
      const found = roundsPlayed(state, puzzle, maxTries).filter((r) => r.solved).length;
      ending.textContent = `${ended.solved ? `Got it: ${word}.` : `Out of tries for this word. It was ${word}.`} That was the last word: ${found} of ${total} found.`;
    }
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
      if (labelled) chip.appendChild(el("span", "ct-sr", `, ${hit ? "correct" : "wrong"}`));
      return chip;
    });
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const played = roundsPlayed(state, puzzle, maxTries);
    const index = pausedOn ?? played.length - 1;
    const play = played[index]!;
    const solvedCount = played.filter((r) => r.solved).length;

    dots.forEach((dot, i) => {
      const r = played[i];
      dot.className = `step${r?.solved ? " done" : r?.ended ? " missed" : ""}${!over && i === index ? " current" : ""}`;
      dot.replaceChildren(...(r?.solved ? [verdictMark("right")] : r?.ended ? [verdictMark("wrong")] : []));
    });
    roundLabel.textContent = over ? `${solvedCount} of ${total} words found` : `Word ${index + 1} of ${total}`;

    board.hidden = over;
    if (!over) {
      if (index !== shownRound) cluesShown = 0;
      shownRound = index;
      const h = hints(play.round, misses(play));
      // A round that ended shows every clue, the answer and the phrase it makes with each clue.
      const shown = play.ended ? { ...h, clues: play.round.clues } : h;
      board.replaceChildren(threadBoard(shown, play.ended ? play.round.answer : undefined, cluesShown, play.round.links, play.ended && !play.solved));
      cluesShown = shown.clues.length;
    }

    form.hidden = over || pausedOn !== null;
    input.disabled = over;
    button.disabled = over;
    next.hidden = over || pausedOn === null;
    counter.hidden = over;
    const leftOnWord = play.ended ? perWord - play.guesses.length : triesLeft(state, puzzle, maxTries);
    lives.update(leftOnWord);
    left.textContent = triesText(leftOnWord);
    list.hidden = over;
    list.replaceChildren(...guessChips(play.guesses.filter((g) => !isCorrect(g, play.round)), play.round, false));

    // The host's results sheet owns the outcome, score and Mewtex's reaction; the finished screen is only the review.
    if (over) message.textContent = "";
    else if (!state.guesses.length) message.textContent = "What word goes with all of these?";
    message.hidden = over;
    review.hidden = !over;
    if (over) review.replaceChildren(...puzzle.rounds.map((round, i) => reviewRound(round, i, played[i])));
  }

  /** One finished round: its answer, how it links each clue, the guesses made on it and what it scored. */
  function reviewRound(round: Round, i: number, play: RoundPlay | undefined): HTMLElement {
    const section = el("section", "review-round");
    const heading = section.appendChild(el("h2", "review-head", `Word ${i + 1}`));
    const points = play ? wordScore(play, maxTries) : 0;
    const n = play?.guesses.length ?? 0;
    const status = play?.solved ? `${n} ${n === 1 ? "guess" : "guesses"} · ${points} points` : `Not found · 0 points`;
    heading.appendChild(el("span", `review-status${play?.solved ? " solved" : ""}`, status));
    section.setAttribute("aria-label", `Word ${i + 1}: ${round.answer.toUpperCase()}, ${status}`);
    section.appendChild(threadBoard({ clues: round.clues, length: null, first: null }, round.answer, CLUE_COUNT, round.links, !play?.solved));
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
