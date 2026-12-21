import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, currentUnits, type GameClient, playSound, onUnitsChange, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { intro } from "./demo";
import {
  addGuess,
  alreadyCrossedOut,
  betweenQuestions,
  canTighten,
  catches,
  catchPoints,
  crossedOut,
  current,
  insideCatch,
  latestCatch,
  lockIn,
  missesOf,
  MISS_COST,
  questionScore,
  isValidPuzzle,
  MAX_RATIO,
  nextQuestion,
  parseGuess,
  type Puzzle,
  QUESTIONS,
  type Range,
  rangeProblem,
  restoreState,
  resultOf,
  type State,
  solved,
  statusOf,
  triesPerQuestion,
  triesUsed,
} from "./logic";
import "./style.css";
import { measureOf } from "./units";
import { numberLine, questionCard, rangeRow, rangeText, shownMarks, summary, triesLeft } from "./view";

const app = document.getElementById("app")!;

function field(label: string): { wrap: HTMLLabelElement; input: HTMLInputElement; name: HTMLSpanElement } {
  const wrap = el("label", "field");
  const name = wrap.appendChild(el("span", "field-name", label));
  const input = wrap.appendChild(el("input", "number-input"));
  input.type = "text";
  input.inputMode = "decimal";
  input.autocomplete = "off";
  return { wrap, input, name };
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, saved: State, client: GameClient<State>) {
  let state = saved;
  // Ranges are saved in each question's canonical unit; only what's typed and shown uses the player's.
  let units = currentUnits();
  const measure = () => measureOf(current(state, puzzle).question, units);

  const top = el("div", "top");
  top.appendChild(introButton({ ...intro(maxTries), puzzleNumber }));
  const steps = top.appendChild(el("ol", "steps"));
  const stepDots = puzzle.questions.map((_, i) => steps.appendChild(el("li", "step", String(i + 1))));
  const card = top.appendChild(questionCard(""));

  const line = el("div", "line-slot");
  // The question and the ranges crossed out so far: kept on screen with the boxes while the phone keyboard is up.
  card.dataset.keyboardContext = "";
  line.dataset.keyboardContext = "";

  // Not a <form>: the sandbox has no allow-forms, so the browser would block submission.
  const form = el("div", "entry");
  const fields = form.appendChild(el("div", "fields"));
  const from = field("From");
  const to = field("To");
  fields.append(from.wrap, to.wrap);
  const worth = form.appendChild(el("p", "worth"));
  worth.setAttribute("aria-live", "polite");
  // The boxes read out what the range is worth, or why it can't be checked, when they take focus.
  worth.id = "fat-cat-worth";
  from.input.enterKeyHint = "next";
  to.input.enterKeyHint = "go";
  for (const f of [from, to]) f.input.setAttribute("aria-describedby", worth.id);
  const button = form.appendChild(onTap("Check range", "kit-btn primary check", () => submit()));
  // After a catch with tries left: bank it, or tighten it with the boxes above.
  const lock = form.appendChild(onTap("Lock in", "kit-btn lock", () => bank()));

  const message = el("p", "kit-message");
  message.setAttribute("aria-live", "polite");
  // Shown between questions: the answer (caught or not), then a button to move on.
  const solvedCard = el("div", "solved");
  const next = onTap("Next question", "kit-btn primary next", () => advance());
  const perQuestion = triesPerQuestion(maxTries);
  const lives = createLives(perQuestion);
  // The text is the counter; the paws are decoration.
  lives.node.setAttribute("aria-hidden", "true");
  const left = el("p", "tries-left");
  // Tries left are read out after each check's feedback.
  left.setAttribute("aria-live", "polite");
  const counter = el("div", "counter");
  counter.append(lives.node, left);
  const crossedList = el("ol", "ranges");
  crossedList.setAttribute("aria-label", "Ranges crossed out on this question");
  // The finished review: every question with its answer, source and your ranges.
  const review = el("div", "review");
  review.tabIndex = -1;

  app.replaceChildren(top, line, form, message, solvedCard, counter, crossedList, review);

  /** The range typed so far, in the canonical unit, or null when either box isn't a number yet. */
  function typed(): Range | null {
    const low = parseGuess(from.input.value);
    const high = parseGuess(to.input.value);
    return low === null || high === null ? null : measure().canonical([low, high]);
  }

  function preview() {
    const { guesses, question } = current(state, puzzle);
    const crossed = crossedOut(guesses, question.answer);
    const caught = latestCatch(guesses, question.answer);
    const misses = missesOf(guesses, question.answer);
    const range = typed();
    let pending: Range | null = null;
    if (!range) worth.textContent = caught ? "Type a narrower range inside your catch." : "Type the lowest and highest the answer could be.";
    else {
      const problem = rangeProblem(range[0], range[1]);
      if (problem === "order") worth.textContent = "From must be lower than To.";
      else if (problem === "wide") worth.textContent = `Too wide: To can be at most ${MAX_RATIO} times From.`;
      else if (alreadyCrossedOut(crossed, range)) worth.textContent = "That range is already crossed out.";
      else if (caught && !insideCatch(range, caught)) worth.textContent = `To tighten, stay inside ${rangeText(caught, measure())} and make it narrower.`;
      else {
        pending = range;
        worth.textContent = caught
          ? `Worth ${catchPoints(range, misses)} points if the answer is in it. A miss keeps your catch, less ${MISS_COST}.`
          : `Worth ${catchPoints(range, misses)} points if the answer is in it.`;
      }
    }
    worth.classList.toggle("problem", !!range && !pending);
    line.replaceChildren(numberLine(shownMarks(measure(), { crossed, pending, caught })));
  }

  from.input.addEventListener("input", preview);
  to.input.addEventListener("input", preview);
  from.input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") to.input.focus({ preventScroll: true });
  });
  to.input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submit();
  });

  function submit() {
    const range = typed();
    if (!range) return flash("Type a number in both boxes. Shorthand works: 1.2k, 3m.");
    const after = addGuess(state, puzzle, maxTries, range);
    // Refused for free; the line under the boxes already says why.
    if (after === state) return shake();
    const { question } = current(state, puzzle);
    const hadFocus = app.contains(document.activeElement);
    state = after;
    const hit = catches(range, question.answer);
    playSound(hit ? "correct" : "wrong");
    // Keep the range in the boxes: after a miss it's easy to shift or widen, after a catch to narrow.
    from.input.select();
    client.saveState(state);
    client.reportGuess(triesUsed(state));
    render(hit ? "caught" : "missed");
    if (betweenQuestions(state, puzzle, maxTries)) {
      next.focus({ preventScroll: true });
      const box = solvedCard.getBoundingClientRect();
      revealInPage(box.top, box.bottom);
    } else if (hadFocus && !review.hidden) review.focus({ preventScroll: true });
    const result = resultOf(state, puzzle, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  function bank() {
    const after = lockIn(state, puzzle, maxTries);
    if (after === state) return;
    const hadFocus = app.contains(document.activeElement);
    state = after;
    from.input.value = "";
    to.input.value = "";
    client.saveState(state);
    render();
    if (betweenQuestions(state, puzzle, maxTries)) {
      next.focus({ preventScroll: true });
      const box = solvedCard.getBoundingClientRect();
      revealInPage(box.top, box.bottom);
    } else if (hadFocus && !review.hidden) review.focus({ preventScroll: true });
    const result = resultOf(state, puzzle, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  function advance() {
    const after = nextQuestion(state, puzzle, maxTries);
    if (after === state) return;
    state = after;
    client.saveState(state);
    render();
    from.input.focus({ preventScroll: true });
    const box = card.getBoundingClientRect();
    revealInPage(box.top, box.bottom);
  }

  function shake() {
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
  }

  function flash(text: string) {
    message.textContent = text;
    shake();
  }

  function render(last?: "caught" | "missed") {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const waiting = betweenQuestions(state, puzzle, maxTries);
    const { index, question, guesses } = current(state, puzzle);
    const m = measureOf(question, units);
    const remaining = perQuestion - guesses.length;

    steps.hidden = over;
    steps.setAttribute("aria-label", `Question ${index + 1} of ${QUESTIONS}`);
    stepDots.forEach((dot, i) => {
      dot.className = `step${i < index || (i === index && waiting) ? " done" : ""}${i === index ? " current" : ""}`;
      if (i === index) dot.setAttribute("aria-current", "step");
      else dot.removeAttribute("aria-current");
    });
    card.hidden = over;
    card.textContent = m.text;

    const playing = !over && !waiting;
    form.hidden = line.hidden = !playing;
    for (const f of [from, to]) {
      f.input.disabled = !playing;
      f.name.textContent = `${f === from ? "From" : "To"}${m.unit ? ` (${m.unit})` : ""}`;
    }
    button.disabled = !playing;
    const tightening = playing && canTighten(state, puzzle, maxTries);
    const banked = questionScore(guesses, question.answer);
    lock.hidden = !tightening;
    lock.textContent = `Lock in ${banked} points`;
    button.textContent = tightening ? "Tighten" : "Check range";
    if (playing) preview();

    lives.update(remaining);
    const leftText = `${triesLeft(remaining)} on this question`;
    // Only on a change, so a units switch doesn't read it out again.
    if (left.textContent !== leftText) left.textContent = leftText;
    counter.hidden = !playing;

    const crossed = crossedOut(guesses, question.answer);
    crossedList.hidden = !playing || crossed.length === 0;
    // The newest crossed-out range sits nearest the boxes.
    crossedList.replaceChildren(...crossed.map((g) => rangeRow(g, question.answer, m)).reverse());

    // Once it's over the host's results sheet speaks for Mewtex; the game shows only the review.
    message.hidden = over;
    if (over) message.textContent = "";
    else if (waiting) {
      const how = solved(guesses, question.answer) ? "Caught it." : "Out of tries on this one.";
      message.textContent = `${how} ${index === QUESTIONS - 2 ? "One question to go." : "On to the next one."}`;
    }
    else if (tightening) {
      const caught = latestCatch(guesses, question.answer)!;
      const missedTighten = last === "missed";
      message.textContent = `${missedTighten ? "Not in that one: it's crossed out, and your catch drops to" : "Caught! The answer is somewhere in"} ${missedTighten ? `${banked} points.` : `${rangeText(caught, m)}, worth ${banked} points.`} Lock it in, or tighten it with a narrower range inside it.`;
    } else if (last === "missed") message.textContent = "Not in here. It's crossed out: try another range.";
    else message.textContent = guesses.length ? "" : `Question ${index + 1} of ${QUESTIONS}. Catch the answer in a range.`;

    solvedCard.hidden = !waiting;
    if (waiting) {
      const answered = summary(question, m, guesses, solved(guesses, question.answer) ? "Caught" : "Out of tries");
      // Next reads out the answer and verdict it sits under.
      const head = answered.querySelector<HTMLElement>(".reveal-head");
      if (head) {
        head.id = "fat-cat-answer";
        next.setAttribute("aria-describedby", head.id);
      }
      answered.append(next);
      solvedCard.replaceChildren(answered);
    }

    review.hidden = !over;
    if (over) {
      review.replaceChildren(
        ...puzzle.questions.map((q, i) => {
          const section = summary(q, measureOf(q, units), state.guesses[i] ?? [], `Question ${i + 1} of ${QUESTIONS}`, true);
          section.setAttribute("aria-label", `Question ${i + 1}`);
          return section;
        }),
      );
    }
  }

  render();
  onUnitsChange((next) => {
    units = next;
    render();
  });
  if (statusOf(state, puzzle, maxTries) === "playing") {
    (betweenQuestions(state, puzzle, maxTries) ? next : from.input).focus({ preventScroll: true });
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
