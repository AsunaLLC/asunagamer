import {
  el,
  introButton,
  landInTurn,
  onDarkFill,
  onTap,
  placeable,
  showIntro,
  verdictList,
  verdictMark,
  verdictOf,
  verdictRow,
} from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  answerOf,
  compareRows,
  fileWord,
  isValidPuzzle,
  marks,
  NEW_WORDS,
  PASS_AT,
  type Puzzle,
  restoreState,
  resultOf,
  type State,
  statusOf,
  submit,
  submitBlocker,
  trayOrder,
} from "./logic";
import "./style.css";
import { alphabet, clueChip, icon, letters, pageRow, wordCard } from "./view";

const app = document.getElementById("app")!;
const upper = (w: string) => w.toUpperCase();

/** Where gap g sits, in words: "between SPEED and DISC", "at the top", "at the bottom". */
export function gapName(dictionary: readonly string[], g: number): string {
  if (g <= 0) return `at the top, above ${upper(dictionary[0]!)}`;
  if (g >= dictionary.length) return `at the bottom, below ${upper(dictionary.at(-1)!)}`;
  return `between ${upper(dictionary[g - 1]!)} and ${upper(dictionary[g]!)}`;
}

function start(puzzle: Puzzle, puzzleNumber: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let note: string | null = null;
  /** The first row tapped for a comparison. */
  let picked: number | null = null;
  /** The last comparison: the two rows and the letter index where they differ. */
  let compared: { rows: [number, number]; at: number } | null = null;
  /** Submitting asks twice, so a stray tap can't spend it. */
  let armed = false;
  /** After the next render, focus this word card, so keyboard players keep their place. */
  let focusCard: number | null = null;
  const words = puzzle.newWords;
  const dict = puzzle.dictionary;
  const over = () => state.submitted !== null;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message top-message"));
  message.setAttribute("aria-live", "polite");

  const cluesBox = el("section", "clues-box");
  cluesBox.setAttribute("aria-label", "Clues you found");
  cluesBox.appendChild(el("h2", "box-title", "Clues"));
  const clueList = cluesBox.appendChild(el("ul", "clues"));
  const clueHint = cluesBox.appendChild(el("p", "hint", "Tap two words on the page to compare them. Where they first differ, the upper word's letter comes first."));

  const pageBox = el("section", "page-box");
  pageBox.appendChild(el("h2", "box-title", "Mewtex's dictionary"));
  const page = pageBox.appendChild(el("ol", "page"));
  page.setAttribute("aria-label", "Dictionary page, in Mewtex's alphabet order");

  const dock = el("section", "dock");
  dock.dataset.placeTarget = "tray";
  dock.dataset.placePool = "";
  dock.setAttribute("aria-label", "Words to file");
  dock.appendChild(el("h2", "box-title", "Words to file"));
  const rack = dock.appendChild(el("div", "rack"));
  const bar = dock.appendChild(el("div", "dock-bar"));
  const status = bar.appendChild(el("p", "dock-status"));
  const submitButton = bar.appendChild(onTap("Submit", "kit-btn primary submit", doSubmit));

  const review = el("section", "review");
  review.setAttribute("aria-label", "Review");

  app.replaceChildren(top, cluesBox, pageBox, dock, review);

  const placer = placeable({
    root: app,
    enabled: () => !over(),
    label: (item) => upper(words[Number(item)] ?? ""),
    onHold(item) {
      note = item === null ? null : `Where does ${upper(words[Number(item)]!)} go? Tap a gap on the page.`;
      if (item !== null && picked !== null) {
        picked = null;
        renderPage(false);
      }
      renderMessage();
    },
    onPlace(item, target) {
      const word = Number(item);
      const gap = target === "tray" ? null : Number(target.replace("gap-", ""));
      const next = fileWord(state, puzzle, word, gap);
      if (next === state) return;
      state = next;
      armed = false;
      client.saveState(state);
      note = gap === null ? `${upper(words[word]!)} is back with the words to file.` : `${upper(words[word]!)} is filed ${gapName(dict, gap)}.`;
      focusCard = word;
      render();
    },
  });

  function tapRow(i: number) {
    if (over()) return;
    if (placer.held !== null) {
      note = `Tap a gap between the words to file ${upper(words[Number(placer.held)]!)} there.`;
      return render();
    }
    if (picked === null || picked === i) {
      picked = picked === i ? null : i;
      note = picked === null ? null : `Now tap another word to compare with ${upper(dict[i]!)}.`;
      return render();
    }
    const result = compareRows(state, puzzle, picked, i);
    const [hi, lo] = [Math.min(picked, i), Math.max(picked, i)];
    picked = null;
    if (result.clue === null) {
      note = "Those two can't be compared.";
      return render();
    }
    const fresh = result.state !== state;
    state = result.state;
    if (fresh) client.saveState(state);
    compared = { rows: [hi, lo], at: result.at };
    const [a, b] = [upper(result.clue[0]!), upper(result.clue[1]!)];
    note = `${upper(dict[hi]!)} is above ${upper(dict[lo]!)} and they first differ at ${a} and ${b}: ${a} comes before ${b}.${fresh ? "" : " (Already in your clues.)"}`;
    render();
  }

  function doSubmit() {
    const blocked = submitBlocker(state);
    if (blocked === "incomplete") {
      note = `File all ${NEW_WORDS} words before you submit.`;
      return render();
    }
    if (blocked !== null) return;
    if (!armed) {
      armed = true;
      note = "Sure? You only submit once. Tap Submit again to lock it in.";
      return render();
    }
    armed = false;
    placer.release();
    state = submit(state);
    client.saveState(state);
    client.reportGuess(1, { livesLeft: null });
    note = null;
    render();
    const m = marks(state, puzzle)!;
    const cards = words.map((_, i) => app.querySelector<HTMLElement>(`.page [data-word="${i}"]`));
    void landInTurn(
      trayOrder(puzzle)
        .map((i) => ({ el: cards[i]!, kind: m[i] ? "hit" : "miss" }) as const)
        .filter((x) => x.el),
      220,
    ).then(() => setTimeout(() => client.complete(resultOf(state, puzzle)!), 300));
  }

  function card(i: number, done: boolean, answerMark?: boolean): HTMLElement {
    if (!done) {
      const c = wordCard(words[i]!, i);
      c.dataset.word = String(i);
      return c;
    }
    const c = el("span", `card filed ${answerMark ? "hit" : "miss"}`);
    c.dataset.word = String(i);
    c.appendChild(verdictMark(verdictOf(!!answerMark)));
    c.appendChild(letters(words[i]!));
    if (answerMark) onDarkFill(c);
    c.setAttribute("aria-label", `${upper(words[i]!)}: ${answerMark ? "filed right" : "filed wrong"}`);
    return c;
  }

  function renderPage(done: boolean) {
    const m = marks(state, puzzle);
    const answer = answerOf(puzzle);
    const order = trayOrder(puzzle);
    const nodes: HTMLElement[] = [];
    for (let g = 0; g <= dict.length; g++) {
      const gap = el("li", "gap");
      const here = order.filter((i) => state.slots[i] === g);
      if (!done) {
        gap.dataset.placeTarget = `gap-${g}`;
        gap.setAttribute("aria-label", `Gap ${gapName(dict, g)}`);
        for (const i of here) gap.appendChild(card(i, false));
        const drop = gap.appendChild(el("button", "drop", "File here"));
        drop.type = "button";
        drop.setAttribute("aria-label", `File here, ${gapName(dict, g)}`);
      } else {
        for (const i of here) gap.appendChild(card(i, true, m?.[i]));
        // Words filed elsewhere show where they belonged.
        for (const i of order.filter((i) => answer[i] === g && m?.[i] === false)) {
          const ghost = gap.appendChild(el("span", "card answer"));
          ghost.appendChild(icon("arrow", "mark"));
          ghost.appendChild(letters(words[i]!));
          ghost.appendChild(el("span", "answer-note", "goes here"));
          ghost.setAttribute("aria-label", `${upper(words[i]!)} belongs here`);
        }
      }
      gap.classList.toggle("full", gap.querySelector(".card") !== null);
      nodes.push(gap);
      if (g < dict.length) {
        const item = el("li", "row-item");
        const mark = compared && compared.rows.includes(g) ? compared.at : -1;
        const row = item.appendChild(pageRow(dict[g]!, { mark, picked: picked === g }));
        row.setAttribute("aria-label", `${upper(dict[g]!)}, word ${g + 1} of ${dict.length}${done ? "" : ". Tap to compare."}`);
        if (done) row.disabled = true;
        else row.addEventListener("click", () => tapRow(g));
        nodes.push(item);
      }
    }
    page.replaceChildren(...nodes);
  }

  function renderReview() {
    const m = marks(state, puzzle);
    if (!m) return review.replaceChildren();
    const answer = answerOf(puzzle);
    const parts: HTMLElement[] = [el("h2", "box-title", "Mewtex's alphabet"), alphabet(puzzle.letters)];
    const list = verdictList("Your filing");
    for (const i of trayOrder(puzzle)) {
      list.appendChild(
        verdictRow({
          verdict: verdictOf(m[i]!),
          title: upper(words[i]!),
          pick: gapName(dict, state.submitted![i]!),
          answer: gapName(dict, answer[i]!),
        }),
      );
    }
    parts.push(list);
    review.replaceChildren(...parts);
  }

  function renderMessage() {
    if (over()) {
      message.textContent = "";
      return;
    }
    message.textContent = note ?? "Work out Mewtex's letter order from the page, then file each new word in its gap.";
  }

  function render() {
    const done = over();
    clueList.replaceChildren(...state.clues.map(clueChip));
    clueHint.hidden = state.clues.length > 0 || done;
    cluesBox.hidden = done && state.clues.length === 0;
    renderPage(done);
    const waiting = trayOrder(puzzle).filter((i) => state.slots[i] === null);
    rack.replaceChildren(...waiting.map((i) => card(i, false)));
    rack.hidden = waiting.length === 0;
    const filed = NEW_WORDS - waiting.length;
    status.textContent = filed < NEW_WORDS ? `${filed}/${NEW_WORDS} words filed` : `All filed. ${PASS_AT} right clears it.`;
    submitButton.disabled = submitBlocker(state) !== null;
    submitButton.textContent = armed ? "Submit: final answer" : "Submit";
    submitButton.classList.toggle("armed", armed);
    submitButton.setAttribute("aria-label", armed ? "Submit: final answer" : "Submit your filing (you only submit once)");
    dock.hidden = done;
    message.hidden = done;
    renderMessage();
    renderReview();
    if (focusCard !== null) {
      app.querySelector<HTMLElement>(`[data-place-item="${focusCard}"]`)?.focus({ preventScroll: true });
      focusCard = null;
    }
  }

  render();
  if (over()) {
    if (statusOf(state, puzzle) !== "playing") client.complete(resultOf(state, puzzle)!);
  }
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Mewphabet received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle);
    const fresh = state.submitted === null && state.clues.length === 0 && state.slots.every((s) => s === null);
    if (fresh) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
