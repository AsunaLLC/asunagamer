import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { bounds, closestIndex, formatNumber, isValidPuzzle, offBy, parseGuess, type Puzzle, restoreState, resultOf, type State, statusOf } from "./logic";
import "./style.css";
import { guessRow, questionCard, triesLeft } from "./view";

const app = document.getElementById("app")!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const { answer, unit } = puzzle;
  const withUnit = (n: number) => `${formatNumber(n)}${unit ? ` ${unit}` : ""}`;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  top.appendChild(questionCard(puzzle.question));

  // Not a <form>: the sandbox has no allow-forms, so the browser would block submission.
  const form = el("div", "entry");
  const input = form.appendChild(el("input", "number-input"));
  input.type = "text";
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.placeholder = "Your guess";
  input.setAttribute("aria-label", `Your guess${unit ? ` in ${unit}` : ""}`);
  if (unit) form.appendChild(el("span", "unit", unit));
  const button = form.appendChild(onTap("Guess", "kit-btn primary", () => submit()));

  const message = el("p", "kit-message");
  message.setAttribute("aria-live", "polite");
  const range = el("p", "range");
  const lives = createLives(maxTries);
  // The text is the counter; the paws are decoration.
  lives.node.setAttribute("aria-hidden", "true");
  const left = el("p", "tries-left");
  const counter = el("div", "counter");
  counter.append(lives.node, left);
  const list = el("ol", "guesses");
  list.setAttribute("aria-label", "Your guesses");
  // Sits above the guesses so the answer is on screen without scrolling once the game is over.
  const reveal = el("section", "reveal");
  reveal.setAttribute("aria-label", "The answer");

  app.replaceChildren(top, form, message, range, reveal, counter, list);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submit();
  });

  function submit() {
    if (statusOf(state, puzzle, maxTries) !== "playing") return;
    const guess = parseGuess(input.value);
    if (guess === null) return flash("That isn't a number. Try 1200 or 1.2k.");
    state.guesses.push(guess);
    input.value = "";
    client.saveState(state);
    client.reportGuess(state.guesses.length);
    render();
    const result = resultOf(state, puzzle, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  function flash(text: string) {
    message.textContent = text;
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    input.disabled = over;
    button.disabled = over;
    form.hidden = over;
    lives.update(maxTries - state.guesses.length);
    left.textContent = triesLeft(maxTries - state.guesses.length);
    left.hidden = over;
    // While playing the newest guess sits by the input; the review reads in order, try 1 first.
    list.replaceChildren(
      ...(over
        ? state.guesses.map((g, i) => guessRow(g, answer, unit, i + 1))
        : state.guesses.map((g) => guessRow(g, answer, unit)).reverse()),
    );

    const { above, below } = bounds(state, answer);
    range.hidden = over;
    range.textContent =
      over || (above === null && below === null)
        ? ""
        : above !== null && below !== null
          ? `Somewhere between ${withUnit(above)} and ${withUnit(below)}.`
          : above !== null
            ? `More than ${withUnit(above)}.`
            : `Less than ${withUnit(below!)}.`;

    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = pickLine("lost", puzzleNumber);
    else message.textContent = state.guesses.length ? "" : "Get within 5% to win.";

    reveal.hidden = !over;
    if (over) {
      const best = closestIndex(state, answer);
      const guess = state.guesses[best]!;
      const verdict =
        status === "won"
          ? `Got it on try ${best + 1}: ${withUnit(guess)}, ${offBy(guess, answer).toLowerCase()}.`
          : `Closest: try ${best + 1}, ${withUnit(guess)}, ${offBy(guess, answer).toLowerCase()}.`;
      reveal.replaceChildren(
        el("p", "answer-label", "The answer"),
        el("p", "answer", withUnit(answer)),
        el("p", "verdict", verdict),
        el("p", "source", `Source: ${puzzle.source}`),
      );
    }
  }

  render();
  if (statusOf(state, puzzle, maxTries) === "playing") input.focus({ preventScroll: true });

  const restored = resultOf(state, puzzle, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Fat Cat received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.maxTries);
    if (state.guesses.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
