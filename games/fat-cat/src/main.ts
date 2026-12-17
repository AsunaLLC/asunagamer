import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { intro } from "./demo";
import {
  addGuess,
  betweenQuestions,
  bounds,
  current,
  isValidPuzzle,
  nextQuestion,
  parseGuess,
  type Puzzle,
  QUESTIONS,
  restoreState,
  resultOf,
  type State,
  statusOf,
  triesUsed,
} from "./logic";
import "./style.css";
import { guessRow, questionCard, summary, triesLeft, withUnit } from "./view";

const app = document.getElementById("app")!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, saved: State, client: GameClient<State>) {
  let state = saved;

  const top = el("div", "top");
  top.appendChild(introButton({ ...intro(maxTries), puzzleNumber }));
  const steps = top.appendChild(el("ol", "steps"));
  const stepDots = puzzle.questions.map((_, i) => steps.appendChild(el("li", "step", String(i + 1))));
  const card = top.appendChild(questionCard(""));

  // Not a <form>: the sandbox has no allow-forms, so the browser would block submission.
  const form = el("div", "entry");
  const input = form.appendChild(el("input", "number-input"));
  input.type = "text";
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.placeholder = "Your guess";
  const unitLabel = form.appendChild(el("span", "unit"));
  const button = form.appendChild(onTap("Guess", "kit-btn primary", () => submit()));

  const message = el("p", "kit-message");
  message.setAttribute("aria-live", "polite");
  const range = el("p", "range");
  // Shown between questions: the answer just found, then a button to move on.
  const solvedCard = el("div", "solved");
  const next = onTap("Next question", "kit-btn primary next", () => advance());
  const lives = createLives(maxTries);
  // The text is the counter; the paws are decoration.
  lives.node.setAttribute("aria-hidden", "true");
  const left = el("p", "tries-left");
  const counter = el("div", "counter");
  counter.append(lives.node, left);
  const list = el("ol", "guesses");
  list.setAttribute("aria-label", "Your guesses on this question");
  // The finished review: every question with its answer, source and your guesses.
  const review = el("div", "review");

  app.replaceChildren(top, form, message, range, solvedCard, counter, list, review);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submit();
  });

  function submit() {
    const guess = parseGuess(input.value);
    if (guess === null) return flash("That isn't a number. Try 1200 or 1.2k.");
    const after = addGuess(state, puzzle, maxTries, guess);
    if (after === state) return;
    state = after;
    input.value = "";
    client.saveState(state);
    client.reportGuess(triesUsed(state));
    render();
    if (betweenQuestions(state, puzzle, maxTries)) next.focus({ preventScroll: true });
    const result = resultOf(state, puzzle, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  function advance() {
    const after = nextQuestion(state, puzzle, maxTries);
    if (after === state) return;
    state = after;
    client.saveState(state);
    render();
    input.focus({ preventScroll: true });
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
    const waiting = betweenQuestions(state, puzzle, maxTries);
    const { index, question, guesses } = current(state, puzzle);
    const remaining = maxTries - triesUsed(state);

    steps.hidden = over;
    steps.setAttribute("aria-label", `Question ${index + 1} of ${QUESTIONS}`);
    stepDots.forEach((dot, i) => {
      dot.className = `step${i < index || (i === index && waiting) ? " done" : ""}${i === index ? " current" : ""}`;
    });
    card.hidden = over;
    card.textContent = question.question;

    form.hidden = over || waiting;
    input.disabled = button.disabled = over || waiting;
    unitLabel.textContent = question.unit;
    unitLabel.hidden = !question.unit;
    input.setAttribute("aria-label", `Your guess${question.unit ? ` in ${question.unit}` : ""}`);

    lives.update(remaining);
    left.textContent = triesLeft(remaining);
    counter.hidden = over;

    list.hidden = over || waiting;
    // The newest guess sits by the input.
    list.replaceChildren(...guesses.map((g) => guessRow(g, question.answer, question.unit)).reverse());

    const { above, below } = bounds(guesses, question.answer);
    const show = (n: number) => withUnit(n, question.unit);
    range.hidden = over || waiting;
    range.textContent =
      above === null && below === null
        ? ""
        : above !== null && below !== null
          ? `Somewhere between ${show(above)} and ${show(below)}.`
          : above !== null
            ? `More than ${show(above)}.`
            : `Less than ${show(below!)}.`;

    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = pickLine("lost", puzzleNumber);
    else if (waiting) message.textContent = index === QUESTIONS - 2 ? "Solved. One question to go." : "Solved. On to the next one.";
    else message.textContent = guesses.length ? "" : `Question ${index + 1} of ${QUESTIONS}. Get within 5% to solve it.`;

    solvedCard.hidden = !waiting;
    if (waiting) {
      const answered = summary(question, guesses, "Solved");
      answered.append(next);
      solvedCard.replaceChildren(answered);
    }

    review.hidden = !over;
    if (over) {
      review.replaceChildren(
        ...puzzle.questions.map((q, i) => {
          const section = summary(q, state.guesses[i] ?? [], `Question ${i + 1} of ${QUESTIONS}`, true);
          section.setAttribute("aria-label", `Question ${i + 1}`);
          return section;
        }),
      );
    }
  }

  render();
  if (statusOf(state, puzzle, maxTries) === "playing") {
    (betweenQuestions(state, puzzle, maxTries) ? next : input).focus({ preventScroll: true });
  }

  const restored = resultOf(state, puzzle, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Fat Cat received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (triesUsed(state) === 0) await showIntro({ ...intro(init.maxTries), puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
