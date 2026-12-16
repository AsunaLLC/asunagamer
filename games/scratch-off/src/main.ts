import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  type Action,
  type Board,
  checkPounce,
  checkScratch,
  isMatch,
  livesLeft,
  parsePuzzle,
  pounces,
  restoreState,
  resultOf,
  scratchedBlanks,
  type State,
  statusOf,
} from "./logic";
import "./style.css";
import { credit, guessRow, legend, paragraph, pawIcon } from "./view";

const app = document.getElementById("app")!;

const POUNCE_REFUSALS = {
  empty: "Type the article's name first.",
  repeat: "You already pounced on that one.",
  "too-long": "That's too long for an article name.",
  over: "",
} as const;

function start(board: Board, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  let selected: number | null = null;
  let fresh: number | null = null;
  let flashing = false;
  let flashTimer: ReturnType<typeof setTimeout> | undefined;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const reviewHead = el("header", "review-head");
  const sheet = el("div", "sheet");
  const note = el("p", "note", "From a real Wikipedia article. Full credit when you finish.");
  const lives = createLives(maxTries);
  const tried = el("div", "pounces");
  tried.appendChild(el("span", "pounces-label", "Pounces"));
  const triedList = tried.appendChild(el("ul", "pounce-list"));
  triedList.setAttribute("aria-label", "Your pounces");

  const controls = el("div", "controls");
  const actionRow = controls.appendChild(el("div", "action-row"));
  actionRow.appendChild(lives.node);
  const scratchButton = actionRow.appendChild(onTap("", "kit-btn scratch", doScratch));
  const scratchLabel = el("span");
  scratchButton.append(pawIcon(), scratchLabel);
  const guess = guessRow();
  controls.appendChild(guess.node);
  guess.button.addEventListener("click", doPounce);
  guess.input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.repeat) {
      e.preventDefault();
      doPounce();
    }
  });

  const reviewTail = el("div", "review-tail");

  app.replaceChildren(top, reviewHead, sheet, note, tried, controls, reviewTail);

  const status = () => statusOf(state, board, maxTries);

  function pick(blank: number) {
    if (status() !== "playing") return;
    selected = selected === blank ? null : blank;
    render();
  }

  function act(action: Action) {
    state.actions.push(action);
    client.saveState({ actions: state.actions.map((a) => ({ ...a })) });
    client.reportGuess(state.actions.length);
    render();
    if (status() !== "playing") setTimeout(() => client.complete(resultOf(state, board, maxTries)), 1200);
  }

  function doScratch() {
    if (selected === null) return flash("Tap a sticker first.");
    const check = checkScratch(state, board, maxTries, selected);
    if (check === "last-paw") return flash("Your last paw is for pouncing.");
    if (check !== "ok") return;
    fresh = selected;
    const blank = selected;
    selected = null;
    act({ kind: "scratch", blank });
  }

  function doPounce() {
    const text = guess.input.value;
    const check = checkPounce(state, board, maxTries, text);
    if (check !== "ok") {
      if (POUNCE_REFUSALS[check]) flash(POUNCE_REFUSALS[check]);
      return;
    }
    guess.input.value = "";
    guess.input.blur();
    selected = null;
    act({ kind: "pounce", guess: text.trim() });
  }

  function flash(text: string) {
    flashing = true;
    message.textContent = text;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flashing = false;
      render();
    }, 1800);
  }

  function playingMessage(): string {
    const left = livesLeft(state, maxTries);
    const last = state.actions[state.actions.length - 1];
    if (left === 1) return "Last paw. No more scratching: name the article.";
    if (selected !== null) return "Scratch it off for a paw, or tap another sticker.";
    if (last?.kind === "scratch") return `Scratched off: “${board.blanks[last.blank] ?? ""}”.`;
    if (last?.kind === "pounce") return `Not “${last.guess}”. ${left} paws left.`;
    return "Tap a sticker to choose it. Purple stickers hide the answer.";
  }

  function drawReview(now: "won" | "lost") {
    const scratchedCount = scratchedBlanks(state).length;
    reviewHead.replaceChildren(
      el("p", "review-kicker", now === "won" ? "You pounced on it" : "It got away"),
      el("h2", "review-title", board.puzzle.answer),
      el(
        "p",
        "review-sub",
        `${scratchedCount} of ${board.blanks.length} stickers scratched · ${state.actions.length} of ${maxTries} paws spent`,
      ),
    );
    reviewTail.replaceChildren(legend(), credit(board.puzzle.source));
  }

  function render() {
    const now = status();
    const over = now !== "playing";
    const scratched = new Set(scratchedBlanks(state));
    const focusedBlank = (document.activeElement as HTMLElement | null)?.dataset?.blank;

    sheet.replaceChildren(
      paragraph(board.tokens, {
        mode: over ? "review" : "play",
        scratched,
        selected,
        fresh,
        onPick: over ? undefined : pick,
      }),
    );
    fresh = null;
    if (focusedBlank !== undefined) sheet.querySelector<HTMLElement>(`[data-blank="${focusedBlank}"]`)?.focus();

    const left = livesLeft(state, maxTries);
    lives.update(left);

    scratchButton.disabled = over || selected === null || left <= 1;
    scratchLabel.textContent = left <= 1 ? "Last paw" : selected === null ? "Pick a sticker" : "Scratch it";
    scratchButton.setAttribute(
      "aria-label",
      left <= 1 ? "No scratching on the last paw" : selected === null ? "Scratch: pick a sticker first" : "Scratch it off for a paw",
    );
    scratchButton.classList.toggle("ready", !scratchButton.disabled);
    guess.input.disabled = over;
    guess.button.disabled = over;

    const all = pounces(state);
    triedList.replaceChildren(
      ...all.map((g) => {
        const hit = isMatch(g, board.puzzle);
        const li = el("li", `pounce-chip ${hit ? "hit" : "miss"}`, g);
        li.setAttribute("aria-label", `${g}: ${hit ? "correct" : "wrong"}`);
        return li;
      }),
    );
    tried.hidden = all.length === 0;

    controls.hidden = over;
    note.hidden = over;
    reviewHead.hidden = !over;
    reviewTail.hidden = !over;
    if (over) drawReview(now);

    if (over) message.textContent = pickLine(now, puzzleNumber);
    else if (!flashing) message.textContent = playingMessage();
  }

  render();

  if (status() !== "playing") client.complete(resultOf(state, board, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    const board = parsePuzzle(init.puzzle);
    if (!board) {
      client.reportError("Scratch Off received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, board, init.maxTries);
    if (state.actions.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(board, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
