import { createLives, el, introButton, onTap, showIntro, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  isValidPuzzle,
  misses,
  normalize,
  pounce,
  type PounceProblem,
  pounceProblem,
  type Puzzle,
  restoreState,
  resultOf,
  shedLetter,
  solved,
  type State,
  statusOf,
} from "./logic";
import "./style.css";
import { createFurBall, createLadder } from "./view";

const app = document.getElementById("app")!;

function refusal(problem: PounceProblem, p: Puzzle, rung: number): string {
  const n = p.rungs[rung]!.word.length;
  switch (problem) {
    case "length":
      return `That rung takes ${n} letters.`;
    case "letters":
      return "The fur ball doesn't have those letters.";
    case "above":
      return `It has to be the rung above minus one letter.`;
    case "below":
      return `Take one letter away and it has to make the rung below.`;
    case "again":
      return "You already tried that one here.";
    case "solved":
      return "That rung's done. Pick another.";
    default:
      return "";
  }
}

function start(p: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  const firstOpen = () => Math.max(0, solved(state, p).indexOf(false));
  let selected = firstOpen();

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const fur = createFurBall(p, (ch) => {
    if (over()) return;
    input.value = normalize(input.value + ch).slice(0, p.rungs[selected]!.word.length);
    render();
  });
  const ladder = createLadder(p, (i) => {
    if (over()) return;
    selected = i;
    input.value = "";
    render();
    input.focus({ preventScroll: true });
  });

  // The letters to use and the ladder around the rung being typed: kept on screen with the box while the phone keyboard is up.
  fur.dataset.keyboardContext = "";
  ladder.node.dataset.keyboardContext = "";

  const entry = el("div", "entry");
  const input = entry.appendChild(el("input", "word-input"));
  input.type = "text";
  input.autocomplete = "off";
  input.autocapitalize = "characters";
  input.spellcheck = false;
  input.setAttribute("aria-label", "Your word for the selected rung");
  const back = entry.appendChild(onTap("Delete", "kit-btn", () => {
    const keyed = keyboardFocused(back);
    input.value = input.value.slice(0, -1);
    render();
    if (keyed && back.disabled) input.focus({ preventScroll: true });
  }));
  const go = entry.appendChild(onTap("Submit", "kit-btn primary", submit));

  const lives = createLives(maxTries);
  // Says how the game ended once the visible message steps aside for the review.
  const ending = el("p", "ss-sr");
  ending.setAttribute("role", "status");
  app.replaceChildren(top, fur, ladder.node, entry, lives.node);
  document.body.appendChild(ending);

  const over = () => statusOf(state, p, maxTries) !== "playing";

  input.addEventListener("input", () => {
    input.value = normalize(input.value).slice(0, p.rungs[selected]!.word.length);
    render();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    }
  });

  function submit() {
    if (over()) return;
    // A keyboard player who pressed Submit goes back to the box, since the button disables itself.
    const keyed = keyboardFocused(go);
    const word = normalize(input.value);
    const problem = pounceProblem(state, p, maxTries, selected, word);
    if (problem) return flash(refusal(problem, p, selected));
    state = pounce(state, p, maxTries, selected, word);
    client.saveState(state);
    const right = p.rungs[selected]!.word === word;
    playSound(right ? "correct" : "wrong");
    if (!right) client.reportGuess(misses(state, p));
    input.value = "";
    if (right) {
      // Move on to the nearest open rung, preferring a neighbour.
      const done = solved(state, p);
      const order = [selected + 1, selected - 1, ...p.rungs.map((_, i) => i)];
      selected = order.find((i) => i >= 0 && i < p.rungs.length && !done[i]) ?? selected;
    }
    render(right ? "right" : "slip", word);
    if (keyed && !over()) input.focus({ preventScroll: true });
    const result = resultOf(state, p, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  let flashTimer = 0;
  function flash(text: string) {
    message.textContent = text;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => render(), 2200);
  }

  function render(last?: "right" | "slip", word?: string) {
    const status = statusOf(state, p, maxTries);
    const done = status !== "playing";
    const isSolved = solved(state, p);
    const slips = p.rungs.map((r, i) => state.pounces.filter(([j, w]) => j === i && w !== r.word).map(([, w]) => w));
    ladder.set({ solved: isSolved, slips, selected, draft: input.value, reveal: done });
    entry.hidden = done;
    fur.classList.toggle("done", done);
    for (const b of fur.querySelectorAll("button")) b.disabled = done;
    const need = p.rungs[selected]!.word.length;
    input.maxLength = need;
    input.placeholder = `${need} letters`;
    go.disabled = done || input.value.length !== need;
    back.disabled = done || !input.value;
    lives.update(maxTries - misses(state, p));

    // The results sheet carries Mewtex's reaction; the review shows only the puzzle.
    message.hidden = status !== "playing";
    if (status !== "playing") {
      if (last) ending.textContent = isSolved.every(Boolean) ? `${word}! Every rung solved.` : `Not ${word}. Out of lives. The ladder now shows every word.`;
      return;
    }
    const left = maxTries - misses(state, p);
    if (last === "slip") message.replaceChildren(verdictMark("wrong"), ` Not ${word}. Slip! That costs a paw.`, el("span", "ss-sr", ` ${left} ${left === 1 ? "life" : "lives"} left.`));
    else if (last === "right") {
      const i = p.rungs.findIndex((r) => r.word === word);
      const below = p.rungs[i + 1];
      const hint = below && isSolved[i + 1] ? ` It sheds ${shedLetter(word!, below.word)}.` : "";
      message.replaceChildren(verdictMark("right"), ` ${word}!${hint}`);
    } else message.textContent = `Rung ${selected + 1}: "${p.rungs[selected]!.clue}". Type ${need} letters and submit.`;
  }

  render();
  const restored = resultOf(state, p, maxTries);
  if (restored) client.complete(restored);
}

function keyboardFocused(button: HTMLButtonElement): boolean {
  return document.activeElement === button && button.matches(":focus-visible");
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Shedding Season received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (state.pounces.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
