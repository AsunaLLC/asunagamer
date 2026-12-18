import { createLives, el, introButton, onTap, placeable, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import { connectToHost, currentUnits, type GameClient, onUnitsChange, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  cardsOf,
  hits,
  isValidPuzzle,
  measurable,
  measure,
  type Puzzle,
  restoreState,
  resultOf,
  type Stack,
  type State,
  stackTotal,
  statusOf,
  verdictOf,
} from "./logic";
import "./style.css";
import { cardNode, measureRow, qty, stackNames, stackSummary, targetNode } from "./view";

const app = document.getElementById("app")!;

const triesLeft = (n: number) => `${n} ${n === 1 ? "try" : "tries"} left`;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  // The stack being built. Starts as the last measured one, so a swap is one drag away.
  let draft: Stack = state.measures.at(-1) ?? 0;
  let fresh = false;
  let focusAfter: string | null = null;
  const units = () => currentUnits();

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  top.appendChild(el("p", "prompt", puzzle.prompt));

  const targetSlot = el("div", "target-slot");

  const traySection = el("section", "tray-section");
  const tray = traySection.appendChild(el("div", "tray"));
  tray.dataset.placeTarget = "tray";
  tray.dataset.placePool = "";
  tray.setAttribute("role", "group");
  tray.setAttribute("aria-label", "Cards");
  // A button, so tap and keyboard players can put a held card back here.
  tray.appendChild(onTap("Cards: three sizes printed, five secret", "zone-head", () => {}));
  const trayCards = tray.appendChild(el("div", "tray-cards"));

  const stackSection = el("section", "stack-section");
  const stackZone = stackSection.appendChild(el("div", "stack"));
  stackZone.dataset.placeTarget = "stack";
  stackZone.setAttribute("role", "group");
  stackZone.setAttribute("aria-label", "Your stack");
  const stackHead = stackZone.appendChild(onTap("", "zone-head", () => {}));
  const stackCards = stackZone.appendChild(el("div", "stack-cards"));
  const buttons = stackSection.appendChild(el("div", "buttons"));
  const clearButton = buttons.appendChild(onTap("Clear", "kit-btn", () => {
    draft = 0;
    render();
  }));
  const measureButton = buttons.appendChild(onTap("Measure", "kit-btn primary", doMeasure));
  const message = stackSection.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");
  const livesRow = stackSection.appendChild(el("div", "lives-row"));
  const lives = createLives(maxTries);
  const triesText = el("p", "tries-left");
  livesRow.append(lives.node, triesText);

  const logSection = el("section", "log-section");
  logSection.appendChild(el("h2", "section-title", "Measures"));
  const log = logSection.appendChild(el("ol", "log"));

  const review = el("section", "review");
  review.appendChild(el("h2", "section-title", "Every size"));
  const reviewNote = review.appendChild(el("p", "review-note"));
  const reviewCards = review.appendChild(el("ul", "review-cards"));
  const reviewTarget = review.appendChild(el("p", "review-source"));

  app.replaceChildren(top, targetSlot, traySection, stackSection, logSection, review);

  placeable({
    root: app,
    enabled: () => statusOf(state, puzzle, maxTries) === "playing",
    label: (item) => puzzle.cards[Number(item.slice(1))]!.label,
    onPlace(item, target) {
      const i = Number(item.slice(1));
      if (target === "stack") draft |= 1 << i;
      else draft &= ~(1 << i);
      focusAfter = item;
      render();
    },
  });

  onUnitsChange(() => render());

  function doMeasure() {
    if (measurable(state, draft) !== "ok" || statusOf(state, puzzle, maxTries) !== "playing") return;
    state = measure(state, draft);
    client.saveState(state);
    client.reportGuess(state.measures.length);
    fresh = true;
    render();
    const status = statusOf(state, puzzle, maxTries);
    const row = log.lastElementChild?.getBoundingClientRect();
    if (status !== "playing") {
      const box = review.getBoundingClientRect();
      revealInPage(row?.top ?? box.top, box.top + 120);
      setTimeout(() => client.complete(resultOf(state, puzzle, maxTries)), 900);
    } else if (row) {
      revealInPage(row.top, row.bottom);
    }
  }

  function render() {
    const u = units();
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";

    targetSlot.replaceChildren(targetNode(puzzle, u));

    trayCards.replaceChildren(
      ...puzzle.cards.flatMap((card, i) => (draft & (1 << i) ? [] : [cardNode(card, puzzle, u, { id: `c${i}` })])),
    );
    if (!trayCards.childElementCount) trayCards.appendChild(el("p", "empty", "Every card is on the stack."));

    stackCards.replaceChildren(...cardsOf(draft).map((i) => cardNode(puzzle.cards[i]!, puzzle, u, { id: `c${i}`, compact: true })));
    stackHead.textContent = `Your stack. ${stackSummary(puzzle, draft, u)}`;

    const can = measurable(state, draft);
    measureButton.textContent = can === "empty" ? "Add a card to measure" : can === "measured" ? "Already measured" : "Measure";
    measureButton.disabled = over || can !== "ok";
    clearButton.disabled = over || draft === 0;

    log.replaceChildren(...state.measures.map((s, k) => {
      const row = measureRow(puzzle, s, k + 1, u);
      if (!over && s !== draft) {
        const reuse = row.appendChild(onTap("Reuse", "reuse", () => {
          draft = s;
          render();
          const box = stackZone.getBoundingClientRect();
          revealInPage(box.top, box.bottom);
        }));
        reuse.setAttribute("aria-label", `Put measure ${k + 1} back on the stack`);
      }
      return row;
    }));
    if (fresh) log.lastElementChild?.classList.add("kit-pop");
    fresh = false;
    if (!state.measures.length) log.appendChild(el("li", "empty", "Nothing measured yet."));

    const left = Math.max(0, maxTries - state.measures.length);
    lives.update(left);
    triesText.textContent = triesLeft(left);

    const last = state.measures.at(-1);
    if (last === undefined) message.textContent = "Drag cards onto your stack, then press Measure. Each measure costs a try.";
    else {
      const v = verdictOf(puzzle, last);
      const total = qty(stackTotal(puzzle, last), puzzle, u);
      message.textContent =
        v.kind === "hit" ? `${total}: on target.` : `${total}: ${v.percent}% ${v.kind}. ${v.kind === "over" ? "Too tall." : "Too short."} Swap a card and measure again.`;
    }

    traySection.hidden = over;
    stackSection.hidden = over;
    review.hidden = !over;
    if (over) renderReview();

    if (focusAfter) {
      const id = focusAfter;
      focusAfter = null;
      app.querySelector<HTMLElement>(`[data-place-item="${id}"]`)?.focus({ preventScroll: true });
    }
  }

  function renderReview() {
    const u = units();
    const winners = hits(puzzle);
    const inWinner = (i: number) => winners.some((s) => s & (1 << i));
    reviewNote.textContent =
      winners.length === 1
        ? `The stack that lands: ${stackNames(puzzle, winners[0]!)} = ${qty(stackTotal(puzzle, winners[0]!), puzzle, u)}.`
        : `Stacks that land: ${winners.map((s) => `${stackNames(puzzle, s)} = ${qty(stackTotal(puzzle, s), puzzle, u)}`).join("; ")}.`;
    reviewCards.replaceChildren(
      ...puzzle.cards.map((card, i) => {
        const li = el("li", `review-card${inWinner(i) ? " winner" : ""}`);
        li.appendChild(cardNode(card, puzzle, u, { reveal: true }));
        li.appendChild(el("span", "review-source-line", `${inWinner(i) ? "In a winning stack. " : ""}${card.shown ? "Printed" : "Secret"}. Source: ${card.source}`));
        return li;
      }),
    );
    reviewTarget.textContent = `${puzzle.target.label} (${puzzle.target.detail}): ${qty(puzzle.target.value, puzzle, u)}. Source: ${puzzle.target.source}`;
  }

  render();

  if (statusOf(state, puzzle, maxTries) !== "playing") client.complete(resultOf(state, puzzle, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Tallywhisker received an invalid puzzle.");
      return;
    }
    const puzzle = init.puzzle;
    const state = restoreState(init.savedState, init.maxTries, puzzle);
    if (state.measures.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
