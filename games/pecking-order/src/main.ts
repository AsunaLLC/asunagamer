import "@purrhaps/play/style.css";
import { createLives, el, introButton, onTap, showIntro, verdictMark } from "@purrhaps/game-kit";
import { PLACE_VERDICT, sortableList } from "@purrhaps/play/order";
import { connectToHost, currentUnits, type GameClient, onUnitsChange, playSound, revealInPage } from "@purrhaps/sdk/game";
import { INTRO } from "./demo";
import { displayOf, isValidPuzzle, markOrder, type Puzzle, restoreState, resultOf, reveal, type State, statusOf } from "./logic";
import "./style.css";
import { drawCard, edgeLabel, markRow } from "./view";

const app = document.getElementById("app")!;

const MARK_TEXT = { hit: "right place", near: "one place off", miss: "not the right place" } as const;

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
}

const livesLeft = (left: number) => `${left} ${left === 1 ? "life" : "lives"} left`;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const n = puzzle.items.length;
  let order: number[] = [...(state.guesses.at(-1) ?? puzzle.items.map((_, i) => i))];
  app.classList.add("ordering");

  const lives = createLives(maxTries);
  const top = el("div", "top");
  const topRow = top.appendChild(el("div", "top-row"));
  topRow.append(introButton({ ...INTRO, puzzleNumber }), lives.node);
  const prompt = top.appendChild(el("h1", "prompt", puzzle.prompt));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");

  const revealHead = el("p", "reveal-head");
  revealHead.append(el("span", "", "The real order"), el("span", "", "You had"));
  revealHead.setAttribute("aria-hidden", "true");

  // While playing: the shared drag-to-reorder list. Once it's over: the real order.
  const list = el("ol");
  list.setAttribute("aria-label", "Your order");
  const review = el("ol", "cards");
  review.setAttribute("aria-label", "The real order");

  const bar = el("div", "bar");
  const history = bar.appendChild(el("div", "history"));
  history.setAttribute("aria-hidden", "true");
  const submit = bar.appendChild(onTap("Submit order", "kit-btn primary", doSubmit));
  // Announces moves; the status line keeps the count and lives in view.
  const announcer = el("p", "sr-only");
  announcer.setAttribute("aria-live", "polite");

  // The end labels and column heads label the list, so they sit closer to it than the blocks around it.
  const board = el("div", "board");
  board.append(edgeLabel(puzzle.top, "top"), revealHead, list, review, edgeLabel(puzzle.bottom, "bottom"));

  app.replaceChildren(top, board, bar, announcer);

  function playing() {
    return statusOf(state, puzzle, maxTries) === "playing";
  }

  const sortable = sortableList(list, {
    labels: puzzle.items.map((it) => it.label),
    order,
    locked: !playing(),
    onMove(next, id, to) {
      order = [...next];
      announcer.textContent = `Moved ${puzzle.items[id]!.label} to #${to + 1}.`;
    },
    // A mark stays on a row only while it sits where it was marked, so it follows the drag live.
    decorate(card, id, pos) {
      const last = state.guesses.at(-1);
      const mark = last && last[pos] === id ? markOrder(last, puzzle)[pos] : undefined;
      card.classList.remove("hit", "near", "miss");
      card.querySelector(".order-label > .kit-mark")?.remove();
      if (!mark) return;
      card.classList.add(mark);
      card.querySelector(".order-label")?.prepend(verdictMark(PLACE_VERDICT[mark]));
      card.setAttribute(
        "aria-label",
        `${pos + 1} of ${n}: ${puzzle.items[id]!.label}, ${MARK_TEXT[mark]}. Drag or press Up or Down arrow to reorder.`,
      );
    },
  });

  function doSubmit() {
    if (!playing()) return;
    sortable.endDrag(true);
    state.guesses.push([...order]);
    const marks = markOrder(order, puzzle);
    playSound(marks.every((m) => m === "hit") ? "correct" : marks.some((m) => m === "hit") ? "close" : "wrong");
    client.saveState(state);
    client.reportGuess(state.guesses.length);
    render();
    if (playing()) return;
    // The player is down by the Submit button: bring up the verdict and the real order.
    revealInPage(prompt.getBoundingClientRect().top, review.getBoundingClientRect().bottom);
    setTimeout(() => client.complete(resultOf(state, puzzle, maxTries)), 1100);
  }

  function drawReview() {
    review.replaceChildren(
      ...reveal(state, puzzle).map((row, pos) => {
        const it = puzzle.items[row.item]!;
        const li = el("li");
        const card = li.appendChild(el("div"));
        drawCard(card, {
          position: pos + 1,
          label: it.label,
          mark: row.mark,
          value: displayOf(it, puzzle, currentUnits()),
          yours: row.mark === "hit" ? true : ordinal(row.yours + 1),
        });
        const said = row.mark === "hit" ? "you had it right" : `you had it ${ordinal(row.yours + 1)}`;
        card.appendChild(el("span", "sr-only", `, ${said}`));
        return li;
      }),
    );
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const left = maxTries - state.guesses.length;
    const last = state.guesses.at(-1);
    const hits = last ? markOrder(last, puzzle).filter((m) => m === "hit").length : 0;

    sortable.setLocked(over);
    sortable.refresh();
    list.hidden = over;
    review.hidden = !over;
    revealHead.hidden = !over;
    if (over) drawReview();
    submit.disabled = over;
    submit.hidden = over;
    lives.update(left);
    history.replaceChildren(...state.guesses.map((g) => markRow(markOrder(g, puzzle))));

    // The results sheet next to the game has the verdict, score and Mewtex's reaction; the game only reviews the puzzle.
    message.hidden = status === "won";
    if (status === "won") message.textContent = "";
    else if (status === "lost") message.textContent = `You had ${hits} of ${n} in the right place.`;
    else if (last) message.textContent = `${hits} of ${n} in the right place. ${livesLeft(left)}.`;
    else message.textContent = "Drag rows into order, then submit.";
  }

  render();
  onUnitsChange(() => {
    if (!playing()) drawReview();
  });

  if (!playing()) client.complete(resultOf(state, puzzle, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Purrecedence received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (state.guesses.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
