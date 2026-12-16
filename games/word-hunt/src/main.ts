import { introButton, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { PAW_SVG, pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import {
  isAllowedGuess,
  isValidPuzzle,
  letterMarks,
  type Puzzle,
  restoreState,
  scoreGuess,
  shareBody,
  type State,
  statusOf,
  WORD_LENGTH,
} from "./logic";
import "./style.css";
import { INTRO } from "./demo";

const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "+zxcvbnm-"]; // + = enter, - = backspace

const app = document.getElementById("app")!;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, saved: unknown, client: GameClient<State>) {
  const answer = puzzle.answer;
  const state = restoreState(saved, maxTries);
  let current = "";
  let revealedRows = state.guesses.length; // rows restored from storage don't animate

  const help = introButton({ ...INTRO, puzzleNumber });
  const message = el("p", "message");
  const board = el("div", "board");
  const keyboard = el("div", "keyboard");
  const lives = el("div", "lives");
  lives.setAttribute("role", "img");
  app.replaceChildren(help, message, board, lives, keyboard);

  // One paw per life; a guess spends one. PAW_SVG is a static constant.
  const paws = Array.from({ length: maxTries }, () => {
    const paw = lives.appendChild(el("span", "paw"));
    paw.innerHTML = PAW_SVG;
    return paw;
  });

  const rows = Array.from({ length: maxTries }, () => {
    const row = el("div", "row");
    const tiles = Array.from({ length: WORD_LENGTH }, () => row.appendChild(el("div", "tile")));
    board.appendChild(row);
    return { row, tiles };
  });

  const keys = new Map<string, HTMLButtonElement>();
  for (const line of KEY_ROWS) {
    const row = el("div", "keyrow");
    for (const ch of line) {
      const label = ch === "+" ? "Enter" : ch === "-" ? "⌫" : ch;
      const key = el("button", ch === "+" || ch === "-" ? "key wide" : "key", label);
      key.type = "button";
      key.setAttribute("aria-label", ch === "+" ? "Enter" : ch === "-" ? "Backspace" : ch);
      key.addEventListener("click", () => press(ch === "+" ? "Enter" : ch === "-" ? "Backspace" : ch));
      keys.set(ch, key);
      row.appendChild(key);
    }
    keyboard.appendChild(row);
  }

  function render() {
    rows.forEach(({ tiles }, r) => {
      const guess = state.guesses[r];
      const marks = guess ? scoreGuess(guess, answer) : null;
      const text = guess ?? (r === state.guesses.length ? current : "");
      tiles.forEach((tile, i) => {
        tile.textContent = text[i] ?? "";
        tile.className = "tile" + (marks ? ` ${marks[i]}` : text[i] ? " filled" : "");
        tile.style.animationDelay = marks && r >= revealedRows ? `${i * 120}ms` : "";
      });
    });
    revealedRows = state.guesses.length;
    const left = maxTries - state.guesses.length;
    paws.forEach((paw, i) => paw.classList.toggle("spent", i >= left));
    lives.setAttribute("aria-label", `${left} ${left === 1 ? "life" : "lives"} left`);
    for (const [letter, mark] of letterMarks(state, answer)) {
      keys.get(letter)?.classList.add(mark);
    }
    const status = statusOf(state, answer, maxTries);
    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = `${pickLine("lost", puzzleNumber)} It was ${answer.toUpperCase()}.`;
  }

  function flash(text: string) {
    message.textContent = text;
    const row = rows[state.guesses.length]?.row;
    row?.classList.remove("shake");
    void row?.offsetWidth; // restart the animation
    row?.classList.add("shake");
    setTimeout(() => {
      if (message.textContent === text) message.textContent = "";
    }, 1500);
  }

  function press(key: string) {
    if (statusOf(state, answer, maxTries) !== "playing") return;
    if (key === "Enter") {
      if (current.length < WORD_LENGTH) return flash("Not enough letters. Hiss.");
      if (!isAllowedGuess(current, answer)) return flash("Not a word, purrhaps?");
      state.guesses.push(current);
      current = "";
      client.saveState(state);
      client.reportGuess(state.guesses.length);
      const status = statusOf(state, answer, maxTries);
      if (status !== "playing") {
        // Let the reveal animation finish before the host shows its result panel.
        setTimeout(
          () => client.complete({ outcome: status, tries: state.guesses.length, shareBody: shareBody(state, answer) }),
          900,
        );
      }
    } else if (key === "Backspace") {
      current = current.slice(0, -1);
    } else if (/^[a-z]$/.test(key) && current.length < WORD_LENGTH) {
      current += key;
    }
    render();
  }

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter" || e.key === "Backspace") press(e.key);
    else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
  });

  render();

  // A finished game restored from storage re-reports its result, in case the
  // player left before the host recorded it. The host keeps the first result.
  const restoredStatus = statusOf(state, answer, maxTries);
  if (restoredStatus !== "playing") {
    client.complete({ outcome: restoredStatus, tries: state.guesses.length, shareBody: shareBody(state, answer) });
  }
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Pounce received an invalid puzzle.");
      return;
    }
    // A fresh puzzle starts with the how-to-play screen.
    if (restoreState(init.savedState, init.maxTries).guesses.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, init.savedState, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "message", err.message));
  });
