import { createLives, el, introButton, onTap, placeable, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  answerBoard,
  check,
  checkBlocker,
  dotPairs,
  isFull,
  isValidPuzzle,
  linesOf,
  overlapMatrix,
  pairTotal,
  place,
  type Puzzle,
  restoreState,
  resultOf,
  scoreBoard,
  type State,
  statusOf,
  tray,
  unplace,
} from "./logic";
import "./style.css";
import { checkChip, fixedTag, lifespans, nameTag, type WebLine, webView } from "./view";

const app = document.getElementById("app")!;

/** Mewtex after a check: how many pairs are right, never which. */
function checkLine(right: number, total: number, seed: number): string {
  if (right === total) return "Fine. Every pair is right.";
  if (right >= total - 2) return `${right} of ${total} pairs right. One swap from glory. Or two.`;
  const lines = [
    `${right} of ${total} pairs right. Which ones? Not telling.`,
    `${right} of ${total} pairs right. Compiling your excuse…`,
    `${right} of ${total} pairs right. History is hard, huh.`,
  ];
  return lines[seed % lines.length]!;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let note: string | null = null;
  /** After the next render, focus this name, so keyboard players keep their place. */
  let focusName: number | null = null;
  /** The last check asks twice, so a stray tap can't spend it. */
  let armed = false;
  const n = puzzle.dots.length;
  const total = pairTotal(n);
  const lines = linesOf(puzzle);
  const overlap = overlapMatrix(puzzle.people);
  const nameOf = (i: number) => puzzle.people[i]?.name ?? "";
  const over = () => statusOf(puzzle, state, maxTries) !== "playing";
  const webLines: WebLine[] = dotPairs(n)
    .filter(([a, b]) => lines[a]![b])
    .map(([a, b]) => ({ a, b, kind: "line" }));

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message top-message"));
  message.setAttribute("aria-live", "polite");
  const log = top.appendChild(el("ol", "check-log"));
  log.setAttribute("aria-label", "Your checks");

  const board = el("div", "board");

  // The names not yet on a dot, the tries left and the one button that uses a try.
  const dock = el("section", "dock");
  dock.dataset.placeTarget = "tray";
  dock.dataset.placePool = "";
  dock.setAttribute("aria-label", "Names to place");
  const rack = dock.appendChild(el("div", "rack"));
  const bar = dock.appendChild(el("div", "dock-bar"));
  const lives = createLives(maxTries);
  lives.node.setAttribute("aria-hidden", "true");
  bar.appendChild(lives.node);
  const status = bar.appendChild(el("p", "dock-status"));
  const triesLeft = status.appendChild(el("b", "tries-left"));
  const statusText = status.appendChild(el("span"));
  const checkButton = bar.appendChild(onTap("Check", "kit-btn primary check", doCheck));

  const review = el("section", "review");
  review.setAttribute("aria-label", "Review");

  app.replaceChildren(top, board, dock, review);

  placeable({
    root: app,
    enabled: () => !over(),
    label: (item) => nameOf(Number(item)),
    onHold(item) {
      note = item === null ? null : `Where does ${nameOf(Number(item))} go? Tap a dot.`;
      renderMessage();
    },
    onPlace(item, target) {
      const person = Number(item);
      const dot = target === "tray" ? -1 : Number(target.replace("dot-", ""));
      const next = dot === -1 ? unplace(puzzle, state, maxTries, person) : place(puzzle, state, maxTries, person, dot);
      if (next === state) return;
      state = next;
      armed = false;
      client.saveState(state);
      note = dot === -1 ? `${nameOf(person)} is back in the list.` : null;
      focusName = person;
      render();
    },
  });

  function doCheck() {
    const blocked = checkBlocker(puzzle, state, maxTries);
    if (blocked === "incomplete") note = "Every dot needs a name before you can check.";
    if (blocked === "repeat") note = "You already checked this exact web. Move someone first.";
    if (blocked !== null) return renderMessage();
    if (maxTries - state.checks.length === 1 && !armed) {
      armed = true;
      note = "Last check. Tap Check again to lock it in.";
      return render();
    }
    armed = false;
    state = check(puzzle, state, maxTries);
    client.saveState(state);
    client.reportGuess(state.checks.length);
    const right = scoreBoard(puzzle, state.checks.at(-1)!);
    note = checkLine(right, total, puzzleNumber + state.checks.length);
    render();
    if (over()) setTimeout(() => client.complete(resultOf(puzzle, state, maxTries)!), 700);
  }

  function renderMessage() {
    if (over()) return void (message.textContent = "");
    const last = state.checks.at(-1);
    message.textContent =
      note ??
      (last
        ? checkLine(scoreBoard(puzzle, last), total, puzzleNumber + state.checks.length)
        : "Lines join people who were alive at the same time. Drag each name onto a dot.");
  }

  function renderPlay() {
    board.replaceChildren(
      webView(puzzle.dots, webLines, (dot) => {
        const who = state.board[dot];
        if (who === null || who === undefined) return null;
        const tag = nameTag(nameOf(who), who);
        tag.setAttribute("aria-label", `${nameOf(who)}, on dot ${dot + 1}`);
        return tag;
      }),
    );
    const waiting = tray(puzzle, state);
    rack.replaceChildren(
      ...waiting.map((p) => {
        const tag = nameTag(nameOf(p), p);
        tag.setAttribute("aria-label", `${nameOf(p)}, not placed yet`);
        return tag;
      }),
    );
    rack.hidden = waiting.length === 0;
    const placed = state.board.filter((x) => x !== null).length;
    const blocked = checkBlocker(puzzle, state, maxTries);
    const left = maxTries - state.checks.length;
    triesLeft.textContent = `${left} ${left === 1 ? "try" : "tries"} left`;
    statusText.textContent = !isFull(state.board) ? `${placed}/${n} names placed` : blocked === "repeat" ? "Already checked" : "Ready to check";
    checkButton.disabled = blocked !== null;
    checkButton.textContent = armed ? "Check: final answer" : "Check";
    checkButton.classList.toggle("armed", armed);
    checkButton.setAttribute("aria-label", armed ? "Check: final answer" : `Check how many pairs are right (uses 1 of ${left} ${left === 1 ? "try" : "tries"} left)`);
  }

  /** The finished puzzle: the last web checked with its wrong pairs marked, the answer if missed, and the lifetimes. */
  function renderReview() {
    const won = statusOf(puzzle, state, maxTries) === "won";
    const last = state.checks.at(-1)!;
    const marked: WebLine[] = dotPairs(n).flatMap(([a, b]): WebLine[] => {
      const together = overlap[last[a]!]![last[b]!]!;
      if (lines[a]![b]) return [{ a, b, kind: together ? "line" : "wrong-line" }];
      return together ? [{ a, b, kind: "wrong-gap" }] : [];
    });
    const wrong = marked.filter((l) => l.kind !== "line").length;
    board.replaceChildren(
      el("h2", "review-title", won ? "Your web" : "Your last check"),
      webView(puzzle.dots, marked, (dot) => fixedTag(nameOf(last[dot]!)), { targets: false, label: won ? "Your web" : "Your last check" }),
    );
    const parts: HTMLElement[] = [];
    if (!won) {
      const key = parts[parts.push(el("ul", "legend")) - 1]!;
      key.appendChild(el("li", "legend-line", `Tangerine dashes: a line, but those two never met (${marked.filter((l) => l.kind === "wrong-line").length})`));
      key.appendChild(el("li", "legend-gap", `Purple dots: no line, but they did overlap (${marked.filter((l) => l.kind === "wrong-gap").length})`));
      key.setAttribute("aria-label", `${wrong} pairs wrong`);
      const ans = answerBoard(puzzle);
      parts.push(el("h2", "review-title", "The answer"));
      parts.push(webView(puzzle.dots, webLines, (dot) => fixedTag(nameOf(ans[dot]!), "answer"), { targets: false, label: "The answer" }));
    }
    parts.push(el("h2", "review-title", "Who was alive when"));
    parts.push(lifespans(puzzle.people));
    parts.push(
      el(
        "p",
        "credits",
        `Birth and death years from Wikidata (CC0): ${puzzle.people.map((p) => `${p.name} ${p.wikidata}`).join(", ")}.`,
      ),
    );
    review.replaceChildren(...parts);
  }

  function render() {
    const done = over();
    lives.update(maxTries - state.checks.length);
    log.replaceChildren(...state.checks.map((c, i) => checkChip(i + 1, scoreBoard(puzzle, c), total)));
    log.hidden = state.checks.length === 0;
    if (done) renderReview();
    else renderPlay();
    dock.hidden = done;
    review.hidden = !done;
    message.hidden = done;
    renderMessage();
    if (focusName !== null) {
      app.querySelector<HTMLElement>(`[data-place-item="${focusName}"]`)?.focus({ preventScroll: true });
      focusName = null;
    }
  }

  render();
  if (over()) client.complete(resultOf(puzzle, state, maxTries)!);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle) || !Number.isInteger(init.maxTries) || init.maxTries < 1) {
      client.reportError("Contempurraries received an invalid puzzle.");
      return;
    }
    const puzzle = init.puzzle;
    const state = restoreState(puzzle, init.savedState, init.maxTries);
    const fresh = state.checks.length === 0 && state.board.every((x) => x === null);
    if (fresh) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
