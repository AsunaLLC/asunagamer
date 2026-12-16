import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { bounds, formatNumber, isValidPuzzle, parseGuess, type Puzzle, restoreState, shareBody, type State, statusOf } from "./logic";
import "./style.css";
import { guessRow, questionCard } from "./view";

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
  const button = form.appendChild(onTap("Pounce", "kit-btn primary", () => submit()));

  const message = el("p", "kit-message");
  message.setAttribute("aria-live", "polite");
  const range = el("p", "range");
  const lives = createLives(maxTries);
  const list = el("ol", "guesses");
  list.setAttribute("aria-label", "Your guesses");
  const reveal = el("div", "reveal");

  app.replaceChildren(top, form, message, range, lives.node, list, reveal);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submit();
  });

  function submit() {
    if (statusOf(state, puzzle, maxTries) !== "playing") return;
    const guess = parseGuess(input.value);
    if (guess === null) return flash("Can't parse that. Try 1200 or 1.2k.");
    state.guesses.push(guess);
    input.value = "";
    client.saveState(state);
    client.reportGuess(state.guesses.length);
    render();
    const status = statusOf(state, puzzle, maxTries);
    if (status !== "playing") {
      setTimeout(() => client.complete({ outcome: status, tries: state.guesses.length, shareBody: shareBody(state, puzzle) }), 900);
    }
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
    list.replaceChildren(...state.guesses.map((g) => guessRow(g, answer, unit)).reverse());

    const { above, below } = bounds(state, answer);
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
    else message.textContent = state.guesses.length ? "" : "Within 5% wins.";

    if (over) {
      reveal.replaceChildren(el("p", "answer", withUnit(answer)), el("p", "source", `Source: ${puzzle.source}`));
    }
  }

  render();
  if (statusOf(state, puzzle, maxTries) === "playing") input.focus({ preventScroll: true });

  const restored = statusOf(state, puzzle, maxTries);
  if (restored !== "playing") {
    client.complete({ outcome: restored, tries: state.guesses.length, shareBody: shareBody(state, puzzle) });
  }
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
