import { createLives, el, introButton, onTap, placeable, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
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
  scoreOf,
  type State,
  statusOf,
  tray,
  unplace,
} from "./logic";
import "./style.css";
import { cardHead, creditLine, emptySlot, pounceChip, revealedTitle, titleTag, tocList, triedList } from "./view";

const app = document.getElementById("app")!;

/** Mewtex on a pounce: how many are right, never which. */
function pounceLine(right: number): string {
  if (right === 0) return "None of them. Bold shelving.";
  if (right === ARTICLE_COUNT - 2) return `${right} of ${ARTICLE_COUNT} right. So close it hurts. You, not me.`;
  return `${right} of ${ARTICLE_COUNT} right. Which ones? Not telling.`;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  /** The latest thing worth saying about the player's last move. */
  let note: string | null = null;
  /** After the next render, focus this title tag, so keyboard players keep their place. */
  let focusTag: number | null = null;
  const titleOf = (i: number) => puzzle.articles[i]?.title ?? "";
  const over = () => statusOf(state, maxTries) !== "playing";

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const log = top.appendChild(el("ol", "pounce-log"));
  log.setAttribute("aria-label", "Your pounces");
  const summary = top.appendChild(el("p", "summary"));
  const ending = top.appendChild(el("p", "kit-message"));

  const cards = el("ol", "cards");
  cards.setAttribute("aria-label", "Contents cards");
  const cardNodes = puzzle.articles.map((_, i) => {
    const node = cards.appendChild(el("li", "card"));
    node.dataset.placeTarget = `card-${i}`;
    return node;
  });

  // The shelf of titles not yet on a card, Mewtex's notes, the paws and the one button that costs a paw.
  const dock = el("section", "dock");
  dock.dataset.placeTarget = "tray";
  dock.dataset.placePool = "";
  dock.setAttribute("aria-label", "Shelf");
  const message = dock.appendChild(el("p", "kit-message dock-message"));
  message.setAttribute("aria-live", "polite");
  const rack = dock.appendChild(el("div", "rack"));
  rack.setAttribute("aria-label", "Titles not on a card yet");
  const bar = dock.appendChild(el("div", "dock-bar"));
  const lives = createLives(maxTries);
  bar.appendChild(lives.node);
  const statusText = bar.appendChild(el("p", "dock-status"));
  const pounceButton = bar.appendChild(onTap("Pounce", "kit-btn primary pounce", doPounce));

  const credits = el("p", "credits");
  credits.textContent = `Headings from English Wikipedia articles, available under ${LICENSE}. Each card names the revision it was read from. Reference sections such as "References" and "External links" are left out.`;

  app.replaceChildren(top, cards, dock, credits);

  const placer = placeable({
    root: app,
    enabled: () => !over(),
    label: (item) => titleOf(Number(item)),
    edges: () => ({ top: 0, bottom: dock.hidden ? 0 : dock.getBoundingClientRect().height }),
    onHold(item) {
      note = item === null ? null : `Where does ${titleOf(Number(item))} go? Tap its card.`;
      renderMessage();
    },
    onPlace(item, target) {
      const article = Number(item);
      const card = target === "tray" ? -1 : Number(target.replace("card-", ""));
      const next = card === -1 ? unplace(state, maxTries, article) : place(state, maxTries, article, card);
      if (next === state) return;
      state = next;
      client.saveState(state);
      note = card === -1 ? `${titleOf(article)} is back on the shelf.` : `${titleOf(article)} is on card ${letter(card)}.`;
      focusTag = article;
      render();
    },
  });

  // Tapping an empty slot with nothing held: say how to fill it.
  cards.addEventListener("click", (e) => {
    if ((e.target as Element).closest(".slot") && placer.held === null && !over()) {
      note = "Drag a title here from the shelf below, or tap a title and then this card.";
      renderMessage();
    }
  });

  function doPounce() {
    const blocked = pounceBlocker(state, maxTries);
    if (blocked === "incomplete") note = "Every card needs a title before you pounce.";
    if (blocked === "repeat") note = "You already pounced on this exact shelf. Move something first.";
    if (blocked !== null) return renderMessage();
    placer.release();
    state = pounce(state, maxTries);
    client.saveState(state);
    client.reportGuess(state.pounces.length);
    note = pounceLine(hits(state.shelf));
    render();
    if (over()) setTimeout(() => client.complete(resultOf(state, maxTries)), 900);
  }

  function renderMessage() {
    message.textContent =
      !over() ? (note ?? (state.pounces.length ? pounceLine(hits(state.pounces.at(-1)!)) : "Drag each title onto the contents it belongs to.")) : "";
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
      parts.push(cardHead(list, revealedTitle(article.title, right)), tocList(article));
      const review = el("div", "review");
      if (article.description) review.appendChild(el("p", "review-desc", article.description));
      const since = rightSince(state, list);
      const verdict =
        since === null ? `Your last pick was ${titleOf(state.shelf[list]!)}` : since === 0 ? "Right from your first pounce" : `Right from pounce ${since + 1}`;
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
      parts.push(cardHead(list, slot), tocList(article));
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
    for (let i = 0; i < ARTICLE_COUNT; i++) renderCard(i, done);

    const waiting = tray(state, puzzle);
    rack.replaceChildren(
      ...(waiting.length
        ? waiting.map((a) => {
            const tag = titleTag(titleOf(a), a);
            tag.setAttribute("aria-label", `${titleOf(a)}, on the shelf`);
            return tag;
          })
        : [el("p", "rack-empty", "All six titles are on cards.")]),
    );
    const placed = state.shelf.filter((x) => x !== null).length;
    const blocked = pounceBlocker(state, maxTries);
    const last = state.pounces.at(-1);
    statusText.textContent = !isFull(state.shelf)
      ? `${placed}/${ARTICLE_COUNT} placed`
      : blocked === "repeat"
        ? "Shelf already tried"
        : last
          ? `Last pounce: ${hits(last)}/${ARTICLE_COUNT} right`
          : "Ready to pounce";
    pounceButton.disabled = blocked !== null;
    pounceButton.setAttribute("aria-label", `Pounce: check the shelf (costs a paw, ${maxTries - state.pounces.length} left)`);
    renderMessage();

    dock.hidden = done;
    credits.hidden = !done;
    summary.hidden = !done;
    ending.hidden = !done;
    summary.textContent = done ? scoreOf(state, maxTries).scoreLabel : "";
    ending.textContent = status === "won" ? pickLine("won", puzzleNumber) : status === "lost" ? pickLine("lost", puzzleNumber) : "";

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
