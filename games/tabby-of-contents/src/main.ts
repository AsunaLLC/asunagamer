import { createLives, el, introButton, landInTurn, onDarkFill, onTap, placeable, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  ARTICLE_COUNT,
  hits,
  isFull,
  isValidPuzzle,
  LICENSE,
  letter,
  place,
  pounce,
  pounceBlocker,
  type Puzzle,
  restoreState,
  resultOf,
  rightSince,
  type State,
  statusOf,
  titleOrder,
  tray,
  unplace,
} from "./logic";
import "./style.css";
import { cardHead, creditLine, emptySlot, pounceChip, revealedTitle, titleSocket, titleTag, tocFlow, tocList, triedList } from "./view";

const app = document.getElementById("app")!;

/** Mewtex after a check: how many are right, never which. */
function checkLine(right: number): string {
  if (right === 0) return `0 of ${ARTICLE_COUNT} right. Bold choices.`;
  if (right === ARTICLE_COUNT - 2) return `${right} of ${ARTICLE_COUNT} right. So close it hurts. You, not me.`;
  return `${right} of ${ARTICLE_COUNT} right. Which ones? Not telling.`;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  /** The latest thing worth saying about the player's last move. */
  let note: string | null = null;
  /** After the next render, focus this title tag, so keyboard players keep their place. */
  let focusTag: number | null = null;
  /** The last check asks twice, so a stray tap can't spend it. */
  let armed = false;
  const titleOf = (i: number) => puzzle.articles[i]?.title ?? "";
  const over = () => statusOf(state, maxTries) !== "playing";

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  // Mewtex's notes sit up top, right above the titles they talk about.
  const message = top.appendChild(el("p", "kit-message top-message"));
  message.setAttribute("aria-live", "polite");
  const log = top.appendChild(el("ol", "pounce-log"));
  log.setAttribute("aria-label", "Your checks");

  let cards = el("ol", "cards");
  cards.setAttribute("aria-label", "Contents cards");
  const cardNodes = puzzle.articles.map((_, i) => {
    const node = cards.appendChild(el("li", "card"));
    node.dataset.placeTarget = `card-${i}`;
    return node;
  });

  // The titles not yet on a card, the tries left and the one button that uses a try, above the cards:
  // on a phone the first screen shows the titles together with the cards they go on.
  const dock = el("section", "dock");
  dock.dataset.placeTarget = "tray";
  dock.dataset.placePool = "";
  dock.setAttribute("aria-label", "Titles to place");
  const rack = dock.appendChild(el("div", "rack"));
  rack.setAttribute("role", "group");
  rack.setAttribute("aria-label", "Titles not on a card yet");
  const bar = dock.appendChild(el("div", "check-bar"));
  // Paws show the tries; the text beside them says it plainly.
  const lives = createLives(maxTries);
  lives.node.setAttribute("aria-hidden", "true");
  bar.appendChild(lives.node);
  const status = bar.appendChild(el("p", "check-status"));
  const triesLeft = status.appendChild(el("b", "tries-left"));
  const statusText = status.appendChild(el("span"));
  const checkButton = bar.appendChild(onTap("Check", "kit-btn primary check", doCheck));

  // Screen-reader only: tries left after a check, and the final check once the visible note is gone.
  const announcer = document.body.appendChild(el("p", "kit-sr"));
  announcer.setAttribute("role", "status");

  const credits = el("p", "credits");
  credits.textContent = `Headings from English Wikipedia articles, available under ${LICENSE}. Each card names the revision it was read from. Reference sections such as "References" and "External links" are left out.`;

  // The status row, the tray and the cards are one board; the credits are a section below it.
  const board = el("div", "board");
  board.append(top, dock, cards);
  app.replaceChildren(board, credits);

  const placer = placeable({
    root: app,
    enabled: () => !over(),
    label: (item) => titleOf(Number(item)),
    onHold(item) {
      // The kit already reads out which title was picked up; the note stays short so it never grows a line.
      note = item === null ? null : "Now tap the card it belongs to.";
      renderMessage();
    },
    onPlace(item, target) {
      const article = Number(item);
      const card = target === "tray" ? -1 : Number(target.replace("card-", ""));
      const next = card === -1 ? unplace(state, maxTries, article) : place(state, maxTries, article, card);
      if (next === state) return;
      state = next;
      armed = false;
      client.saveState(state);
      note = card === -1 ? `${titleOf(article)} is back with the titles.` : `${titleOf(article)} is on card ${letter(card)}.`;
      focusTag = article;
      render();
    },
  });

  // Tapping an empty slot with nothing held: say how to fill it, and show the note and the titles
  // (on a small phone they can be above the screen by the bottom cards).
  cards.addEventListener("click", (e) => {
    if ((e.target as Element).closest(".slot") && placer.held === null && !over()) {
      note = "Pick a title first, then tap the card.";
      renderMessage();
      revealInPage(message.getBoundingClientRect().top, rack.getBoundingClientRect().bottom);
    }
  });

  function doCheck() {
    const blocked = pounceBlocker(state, maxTries);
    if (blocked === "incomplete") note = "Every card needs a title before you can check.";
    if (blocked === "repeat") note = "You already checked these exact titles. Move one first.";
    if (blocked !== null) return renderMessage();
    const lastCheck = maxTries - state.pounces.length === 1;
    if (lastCheck && !armed) {
      armed = true;
      note = maxTries === 1 ? "Sure? You only get one check. Tap Lock in to use it." : "Last check. Tap Lock in to use it.";
      return render();
    }
    armed = false;
    placer.release();
    state = pounce(state, maxTries);
    client.saveState(state);
    client.reportGuess(state.pounces.length);
    note = checkLine(hits(state.shelf));
    render();
    const left = maxTries - state.pounces.length;
    announcer.textContent = over()
      ? `Last check: ${hits(state.shelf)} of ${ARTICLE_COUNT} right. The answers are shown on the cards.`
      : `${left} ${left === 1 ? "try" : "tries"} left.`;
    if (!over()) return;
    cards.tabIndex = -1;
    cards.focus({ preventScroll: true });
    // The reveal: each card turns over in turn, right ones sealed.
    const shelf = state.pounces.at(-1)!;
    void landInTurn(cardNodes.map((node, i) => ({ el: node, kind: shelf[i] === i ? "hit" : "miss" } as const)), 200).then(() =>
      setTimeout(() => client.complete(resultOf(state, maxTries)), 300),
    );
  }

  function renderMessage() {
    message.textContent =
      !over() ? (note ?? (state.pounces.length ? checkLine(hits(state.pounces.at(-1)!)) : "Drag each title onto its contents.")) : "";
  }

  function renderCard(list: number, done: boolean) {
    const node = cardNodes[list]!;
    const article = puzzle.articles[list]!;
    const history = state.pounces.map((p) => titleOf(p[list]!));
    const parts: HTMLElement[] = [];
    if (done) {
      const right = state.shelf[list] === list;
      node.className = `card ${right ? "matched" : "missed"}`;
      node.setAttribute("aria-label", `Card ${letter(list)}: ${article.title}`);
      const head = cardHead(list, revealedTitle(article.title, right));
      if (right) onDarkFill(head);
      parts.push(head, tocList(article));
      const review = el("div", "review");
      if (article.description) review.appendChild(el("p", "review-desc", article.description));
      const since = rightSince(state, list);
      const verdict =
        since === null ? `Your last pick was ${titleOf(state.shelf[list]!)}` : since === 0 ? "Right from your first check" : `Right from check ${since + 1}`;
      review.appendChild(el("p", `verdict ${right ? "hit" : "miss"}`, verdict));
      review.appendChild(triedList(history, article.title));
      review.appendChild(el("p", "credit", creditLine(article)));
      parts.push(review);
    } else {
      node.className = "card";
      node.setAttribute("aria-label", `Card ${letter(list)}`);
      const on = state.shelf[list];
      const slot = on === null || on === undefined ? emptySlot(list) : titleTag(titleOf(on), on);
      if (on !== null && on !== undefined) slot.setAttribute("aria-label", `${titleOf(on)}, on card ${letter(list)}`);
      parts.push(cardHead(list, slot), tocFlow(article));
      if (history.length) parts.push(triedList(history));
    }
    node.replaceChildren(...parts);
  }

  function render() {
    const status = statusOf(state, maxTries);
    const done = status !== "playing";
    lives.update(maxTries - state.pounces.length);
    log.replaceChildren(...state.pounces.map((p, i) => pounceChip(i + 1, hits(p), ARTICLE_COUNT)));
    log.hidden = state.pounces.length === 0;
    // While playing, six compact cards side by side so they fit one phone screen; the review gets room.
    if (done && cards.classList.contains("compact")) {
      // The review is a new list of cards where the tray and board were, not the board sliding up into it.
      const review = el("ol", "cards");
      review.setAttribute("aria-label", "Contents cards");
      cardNodes.forEach((_, i) => {
        const fresh = review.appendChild(el("li", "card"));
        fresh.dataset.placeTarget = `card-${i}`;
        cardNodes[i] = fresh;
      });
      cards.replaceWith(review);
      cards = review;
    }
    cards.classList.toggle("compact", !done);
    for (let i = 0; i < ARTICLE_COUNT; i++) renderCard(i, done);

    // Every title keeps its spot in the tray: a placed one leaves an empty socket, so the cards never move.
    const waiting = tray(state, puzzle);
    rack.replaceChildren(
      ...titleOrder(puzzle).map((a) => {
        if (!waiting.includes(a)) return titleSocket(titleOf(a));
        const tag = titleTag(titleOf(a), a);
        tag.setAttribute("aria-label", `${titleOf(a)}, not placed yet`);
        return tag;
      }),
    );
    const placed = state.shelf.filter((x) => x !== null).length;
    const blocked = pounceBlocker(state, maxTries);
    const last = state.pounces.at(-1);
    const left = maxTries - state.pounces.length;
    triesLeft.textContent = `${left} ${left === 1 ? "try" : "tries"} left`;
    statusText.textContent = !isFull(state.shelf)
      ? `${placed}/${ARTICLE_COUNT} titles placed`
      : blocked === "repeat"
        ? "Already checked"
        : last
          ? `Last check: ${hits(last)}/${ARTICLE_COUNT} right`
          : "Ready to check";
    checkButton.disabled = blocked !== null;
    checkButton.textContent = armed ? "Lock in" : "Check";
    checkButton.classList.toggle("armed", armed);
    const tries = `${left} ${left === 1 ? "try" : "tries"} left`;
    checkButton.setAttribute("aria-label", armed ? `Lock in your last check (${tries})` : `Check how many cards are right (uses 1 of ${tries})`);
    renderMessage();

    dock.hidden = done;
    message.hidden = done;
    credits.hidden = !done;

    if (focusTag !== null) {
      app.querySelector<HTMLElement>(`[data-place-item="${focusTag}"]`)?.focus({ preventScroll: true });
      focusTag = null;
    }
  }

  render();
  if (over()) client.complete(resultOf(state, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle) || !Number.isInteger(init.maxTries) || init.maxTries < 1) {
      client.reportError("Tabby of Contents received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.maxTries);
    const fresh = state.pounces.length === 0 && state.shelf.every((x) => x === null);
    if (fresh) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
