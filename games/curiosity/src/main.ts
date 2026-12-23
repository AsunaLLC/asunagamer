import { createLives, el, introButton, onTap, showIntro, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import CANDIDATES from "./candidates.json";
import { INTRO } from "./demo";
import {
  isValidPuzzle,
  livesLeft,
  misses,
  type Move,
  peeked,
  play,
  type Puzzle,
  refusal,
  restoreState,
  resultOf,
  type State,
  statusOf,
} from "./logic";
import { buildIndex, resolve, suggest } from "./match";
import "./style.css";
import { fileCard, fileHead, type RowView } from "./view";

const app = document.getElementById("app")!;
const LAST_LIFE = "Last life: you can only guess now.";

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  const index = buildIndex(CANDIDATES.names, puzzle.answer, puzzle.accept);
  let state = initial;
  let note = "";
  let justPeeked: number | null = null;
  let options: string[] = [];
  let active = -1;

  const bar = el("div", "bar");
  const top = bar.appendChild(el("div", "top"));
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const guess = bar.appendChild(el("div", "guess"));
  const guessRow = guess.appendChild(el("div", "guess-row"));
  const input = guessRow.appendChild(el("input", "guess-input"));
  input.type = "text";
  input.placeholder = "Who is it?";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("autocapitalize", "words");
  input.setAttribute("enterkeyhint", "go");
  input.setAttribute("aria-label", "Who is in the file?");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "suggestions");
  input.setAttribute("aria-expanded", "false");
  const guessButton = guessRow.appendChild(onTap("Guess", "kit-btn primary guess-button", submit));
  const list = guess.appendChild(el("ul", "suggest"));
  list.id = "suggestions";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Names");
  list.hidden = true;
  // Keep the input focused (and the phone keyboard up) while tapping a name.
  list.addEventListener("pointerdown", (e) => e.preventDefault());

  const statusBar = bar.appendChild(el("div", "status"));
  const livesBox = statusBar.appendChild(el("div", "lives"));
  const lives = createLives(maxTries);
  livesBox.appendChild(lives.node);
  const livesText = livesBox.appendChild(el("span", "lives-count"));
  livesText.setAttribute("aria-hidden", "true"); // the paws carry the same count for screen readers
  const missed = statusBar.appendChild(el("ul", "misses"));
  missed.setAttribute("aria-label", "Wrong guesses");

  const fileSlot = el("div", "file-slot");
  // The revealed facts: kept on screen with the guess box while the phone keyboard is up.
  fileSlot.dataset.keyboardContext = "";
  const review = el("div", "review");
  review.setAttribute("aria-live", "polite");

  // Lives left after a reveal or a wrong guess, and how the game ended: the paws and the message don't say it aloud.
  const said = el("p", "cu-sr");
  said.setAttribute("role", "status");

  app.replaceChildren(bar, fileSlot, review);
  document.body.appendChild(said);

  input.addEventListener("input", () => {
    showOptions(suggest(index, input.value));
    if (note) say("");
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (options.length === 0) return;
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      active = (active + step + options.length) % options.length;
      drawOptions();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const pick = options[active];
      if (pick) choose(pick);
      else submit();
    } else if (e.key === "Escape") showOptions([]);
  });
  document.addEventListener("pointerdown", (e) => {
    if (!guess.contains(e.target as Node)) showOptions([]);
  });

  function showOptions(names: string[]) {
    options = names;
    active = -1;
    drawOptions();
  }

  function drawOptions() {
    list.replaceChildren(
      ...options.map((name, i) => {
        const li = el("li", `option${i === active ? " active" : ""}`, name);
        li.id = `option-${i}`;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", String(i === active));
        li.addEventListener("click", () => choose(name));
        return li;
      }),
    );
    list.hidden = options.length === 0;
    input.setAttribute("aria-expanded", String(options.length > 0));
    if (active >= 0) input.setAttribute("aria-activedescendant", `option-${active}`);
    else input.removeAttribute("aria-activedescendant");
    // The page scrolls, not the game: keep the guess box and its names on screen.
    if (options.length > 0) revealInPage(guess.getBoundingClientRect().top, list.getBoundingClientRect().bottom);
  }

  function choose(name: string) {
    input.value = name;
    showOptions([]);
    input.focus();
  }

  function submit() {
    const text = input.value.trim();
    if (!text) return say("Type a name first.");
    const r = resolve(index, text);
    if (r.kind === "unknown") return say("That name isn't on the list, so no life lost. Pick one from the suggestions.");
    if (r.kind === "ambiguous") {
      showOptions(r.options);
      return say("Which one? Pick a name from the list.");
    }
    const move: Move = { kind: "pounce", name: r.name };
    if (refusal(state, puzzle, maxTries, move) === "repeat") return say(`You already guessed ${r.name}. No life lost.`);
    input.value = "";
    showOptions([]);
    const wrong = act(move) && statusOf(state, puzzle, maxTries) === "playing";
    if (wrong) note = `Not ${r.name}. ${nextStep()}`;
    render();
    const status = statusOf(state, puzzle, maxTries);
    said.textContent =
      status === "won" ? `Got it: ${puzzle.answer}!` : status === "lost" ? `Not ${r.name}. Out of lives. It was ${puzzle.answer}.` : livesLine();
  }

  function reveal(field: number) {
    const move: Move = { kind: "peek", field };
    if (refusal(state, puzzle, maxTries, move) === "last-life") return say(LAST_LIFE);
    if (!act(move)) return;
    justPeeked = field;
    note = "";
    render();
    said.textContent = livesLine();
    fileSlot.querySelector<HTMLElement>(".file-value.flip")?.focus({ preventScroll: true });
  }

  /** What the player can do now, in plain words. */
  function nextStep(): string {
    if (livesLeft(state, puzzle, maxTries) <= 1) return LAST_LIFE;
    return state.moves.length === 0 ? "Reveal a row, or guess if you know." : "Reveal another row, or guess.";
  }

  function livesLine(): string {
    const left = livesLeft(state, puzzle, maxTries);
    return `${left} ${left === 1 ? "life" : "lives"} left.`;
  }

  function say(text: string) {
    note = text;
    render();
  }

  /** Apply a move, save it and tell the host. False if the move isn't allowed. */
  function act(move: Move): boolean {
    const next = play(state, puzzle, maxTries, move);
    if (!next) return false;
    state = next;
    const won = statusOf(state, puzzle, maxTries) === "won";
    playSound(move.kind === "peek" ? "reveal" : won ? "correct" : "wrong");
    client.saveState(state);
    client.reportGuess(state.moves.length);
    if (statusOf(state, puzzle, maxTries) !== "playing") {
      const result = resultOf(state, puzzle, maxTries);
      setTimeout(() => client.complete(result), 900);
    }
    return true;
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const order = peeked(state);
    const left = livesLeft(state, puzzle, maxTries);
    const locked = !over && left <= 1;

    const rows: RowView[] = puzzle.fields.map((f, i) => {
      const n = order.indexOf(i);
      if (n >= 0) return { kind: "open", label: f.label, value: f.value, order: n + 1, flip: i === justPeeked };
      if (over) return { kind: "unseen", label: f.label, value: f.value };
      return { kind: "closed", label: f.label, locked, onPeek: () => reveal(i) };
    });
    justPeeked = null;
    fileSlot.replaceChildren(
      fileCard(over ? fileHead(puzzle.answer, puzzle.description) : fileHead(null), rows, over ? "done" : ""),
    );

    lives.update(left);
    livesText.textContent = left === 0 ? "No lives left" : `${left} ${left === 1 ? "life" : "lives"} left`;
    const wrong = misses(state, puzzle);
    missed.replaceChildren(
      ...wrong.map((name) => {
        const li = el("li", "miss");
        li.append(verdictMark("wrong"), name);
        return li;
      }),
    );
    missed.hidden = wrong.length === 0;

    // Finished: the host's results sheet has the score, lives and Mewtex's reaction; the page keeps the review.
    guess.hidden = over;
    statusBar.hidden = over;
    message.hidden = over;
    input.disabled = over;
    guessButton.disabled = over;
    if (over) showOptions([]);

    if (!over) message.textContent = note || nextStep();

    review.hidden = !over;
    if (over) drawReview();
  }

  function drawReview() {
    const seen = peeked(state).length;
    const lines = el("div", "review-lines");
    lines.append(
      el("p", "review-line", `You revealed ${seen} of ${puzzle.fields.length} rows. Faded rows were never revealed.`),
    );
    const wrong = misses(state, puzzle);
    if (wrong.length > 0) lines.append(el("p", "review-line", `Wrong guesses: ${wrong.join(", ")}.`));
    const { item, retrieved } = puzzle.source;
    const source = el("p", "review-source", `Facts from Wikidata item ${item} (CC0)${retrieved ? `, retrieved ${retrieved}` : ""}.`);
    review.replaceChildren(lines, source);
  }

  render();

  if (statusOf(state, puzzle, maxTries) !== "playing") client.complete(resultOf(state, puzzle, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Purrsona received an invalid fact file.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (state.moves.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
