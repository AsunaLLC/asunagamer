import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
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
  const pounceButton = guessRow.appendChild(onTap("Pounce", "kit-btn primary pounce", submit));
  const list = guess.appendChild(el("ul", "suggest"));
  list.id = "suggestions";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Names");
  list.hidden = true;
  // Keep the input focused (and the phone keyboard up) while tapping a name.
  list.addEventListener("pointerdown", (e) => e.preventDefault());

  const status = bar.appendChild(el("div", "status"));
  const lives = createLives(maxTries);
  status.appendChild(lives.node);
  const missed = status.appendChild(el("ul", "misses"));
  missed.setAttribute("aria-label", "Wrong pounces");

  const fileSlot = el("div", "file-slot");
  const review = el("div", "review");
  review.setAttribute("aria-live", "polite");

  app.replaceChildren(bar, fileSlot, review);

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
  }

  function choose(name: string) {
    input.value = name;
    showOptions([]);
    input.focus();
  }

  function submit() {
    const text = input.value.trim();
    if (!text) return say("Type a name first, human.");
    const r = resolve(index, text);
    if (r.kind === "unknown") return say("Never heard of them. Pick a name from the list.");
    if (r.kind === "ambiguous") {
      showOptions(r.options);
      return say("Which one? Pick a name.");
    }
    const move: Move = { kind: "pounce", name: r.name };
    if (refusal(state, puzzle, maxTries, move) === "repeat") return say(`You already pounced on ${r.name}.`);
    input.value = "";
    showOptions([]);
    const wrong = act(move) && statusOf(state, puzzle, maxTries) === "playing";
    if (wrong) note = `Not ${r.name}. ${voice()}`;
    render();
  }

  function peek(field: number) {
    const move: Move = { kind: "peek", field };
    if (refusal(state, puzzle, maxTries, move) === "last-life") return say("Last life. No more peeking: pounce.");
    if (!act(move)) return;
    justPeeked = field;
    note = voice();
    render();
    fileSlot.querySelector<HTMLElement>(".file-value.flip")?.focus({ preventScroll: true });
  }

  function voice(): string {
    const left = livesLeft(state, puzzle, maxTries);
    if (left === 1) return "Last life. No more peeking: pounce.";
    if (left === 2) return pickLine("lowLives", puzzleNumber + state.moves.length);
    return pickLine("watch", puzzleNumber + state.moves.length);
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
      return { kind: "closed", label: f.label, locked, onPeek: () => peek(i) };
    });
    justPeeked = null;
    fileSlot.replaceChildren(
      fileCard(over ? fileHead(puzzle.answer, puzzle.description) : fileHead(null), rows, over ? "done" : ""),
    );

    lives.update(left);
    const wrong = misses(state, puzzle);
    missed.replaceChildren(...wrong.map((name) => el("li", "miss", name)));
    missed.hidden = wrong.length === 0;

    guess.hidden = over;
    input.disabled = over;
    pounceButton.disabled = over;
    if (over) showOptions([]);

    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = `${pickLine("lost", puzzleNumber)} It was ${puzzle.answer}.`;
    else if (note) message.textContent = note;
    else if (state.moves.length === 0) message.textContent = `${maxTries} lives. Peek at a row, or pounce if you know.`;
    else message.textContent = locked ? "Last life. No more peeking: pounce." : `${left} lives left. Peek or pounce.`;

    review.hidden = !over;
    if (over) drawReview();
  }

  function drawReview() {
    const result = resultOf(state, puzzle, maxTries);
    const seen = peeked(state).length;
    const parts: HTMLElement[] = [el("p", "review-score", result.scoreLabel)];
    parts.push(
      el(
        "p",
        "review-line",
        `You peeked at ${seen} of ${puzzle.fields.length} rows. The faded rows stayed hidden.`,
      ),
    );
    const wrong = misses(state, puzzle);
    if (wrong.length > 0) parts.push(el("p", "review-line", `Wrong pounces: ${wrong.join(", ")}.`));
    const { item, retrieved } = puzzle.source;
    parts.push(
      el("p", "review-source", `Facts from Wikidata item ${item} (CC0)${retrieved ? `, retrieved ${retrieved}` : ""}.`),
    );
    review.replaceChildren(...parts);
  }

  render();

  if (statusOf(state, puzzle, maxTries) !== "playing") client.complete(resultOf(state, puzzle, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Curiosity received an invalid fact file.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (state.moves.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
