import { createLives, el, introButton, land, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { CLUE_COUNT, hints, isCorrect, isValidPuzzle, misses, normalize, PASS, type Puzzle, restoreState, resultOf, reviewLine, type State, statusOf } from "./logic";
import "./style.css";
import { threadBoard } from "./view";

const app = document.getElementById("app")!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  let cluesShown = 0; // so only newly revealed clues animate
  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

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
  const button = form.appendChild(onTap("Pounce", "kit-btn primary", () => submit()));

  const skip = onTap("Show another clue (uses a paw)", "kit-btn skip", () => pass());
  const lives = createLives(maxTries);
  const list = el("ul", "misses");
  list.setAttribute("aria-label", "Wrong guesses");
  const summary = el("p", "summary");

  app.replaceChildren(top, board, form, skip, lives.node, summary, list);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submit();
  });

  function submit() {
    if (statusOf(state, puzzle, maxTries) !== "playing") return;
    const guess = input.value.trim();
    if (!normalize(guess)) return flash("Type a word first.");
    if (state.guesses.some((g) => normalize(g) === normalize(guess))) return flash("You already tried that one.");
    input.value = "";
    play(guess);
  }

  function pass() {
    if (statusOf(state, puzzle, maxTries) !== "playing" || hints(puzzle, misses(state, puzzle)).clues.length >= CLUE_COUNT) return;
    play(PASS);
  }

  function play(guess: string) {
    state.guesses.push(guess);
    client.saveState(state);
    client.reportGuess(state.guesses.length);
    render();
    const status = statusOf(state, puzzle, maxTries);
    // The guess lands: a miss thuds into the list, a find seals the knot.
    const chip = list.lastElementChild as HTMLElement | null;
    if (status === "won") {
      const knot = board.querySelector<HTMLElement>(".knot");
      if (knot) land(knot, "hit", { streak: 4 - state.guesses.length });
    } else if (chip) land(chip, guess === PASS ? "near" : "miss");
    if (status === "playing") {
      flash(guess === PASS ? "Here's another clue." : "Nope. Here's another clue.", guess !== PASS);
    } else {
      setTimeout(() => client.complete(resultOf(state, puzzle, maxTries)), 1100);
    }
  }

  function flash(text: string, shake = true) {
    message.textContent = text;
    if (!shake) return;
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const h = hints(puzzle, misses(state, puzzle));
    // When it's over, show every clue, the answer and the phrase it makes with each clue.
    const shown = over ? { ...h, clues: puzzle.clues } : h;
    board.replaceChildren(threadBoard(shown, over ? puzzle.answer : undefined, cluesShown, puzzle.links));
    cluesShown = shown.clues.length;
    form.hidden = over;
    skip.hidden = over || h.clues.length >= CLUE_COUNT;
    input.disabled = over;
    button.disabled = over;
    lives.update(maxTries - state.guesses.length);
    // While playing, the wrong guesses; afterwards, every guess in order, including the one that found it.
    const listed = over ? state.guesses : state.guesses.filter((g) => !isCorrect(g, puzzle));
    list.setAttribute("aria-label", over ? "Your guesses" : "Wrong guesses");
    list.replaceChildren(
      ...listed.map((g) => {
        const hit = isCorrect(g, puzzle);
        const skipped = g === PASS;
        const chip = el("li", hit ? "hit" : skipped ? "miss pass" : "miss", skipped ? "Skipped" : g.toUpperCase());
        if (over) chip.setAttribute("aria-label", skipped ? "Skipped for a clue" : `${g.toUpperCase()}, ${hit ? "correct" : "wrong"}`);
        return chip;
      }),
    );

    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = pickLine("lost", puzzleNumber);
    else if (!state.guesses.length) message.textContent = "What word goes with both of these?";
    summary.textContent = over ? reviewLine(state, puzzle, maxTries) : "";
    summary.hidden = !over;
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
