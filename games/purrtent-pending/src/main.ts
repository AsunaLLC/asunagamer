import { createLives, el, introButton, onTap, placeable, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { DRAWINGS } from "./drawings";
import {
  answersOf,
  assign,
  cardsOf,
  countsOf,
  DRAWING_COUNT,
  type Draft,
  isComplete,
  isRepeat,
  isValidPuzzle,
  letterOf,
  type Puzzle,
  restoreState,
  resultOf,
  startingDraft,
  type State,
  statusOf,
  unassign,
} from "./logic";
import "./style.css";
import { card, caseNotes, createViewer, reviewList, setCard, setThumb, showZoom, thumb } from "./view";

const app = document.getElementById("app")!;
const SWIPE_PX = 40;
/** placeable() target id of the invention tray. Drawings are "d0".."d4". */
const POOL = "pool";
const drawingOf = (target: string) => Number(target.slice(1));

/** Mewtex's verdict on a filing: the count, and never which ones. */
function filedLine(count: number): string {
  if (count === 0) return "0 of 5 right. Impressive, in a way.";
  if (count >= DRAWING_COUNT - 1) return `${count} of 5 right. So close. Not saying which.`;
  return `${count} of 5 right. Which ones? Not telling.`;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const cards = cardsOf(puzzle);
  const answers = answersOf(puzzle);
  const srcs = puzzle.drawings.map((d) => DRAWINGS[d.image]);
  let draft: Draft = state.draft ? [...state.draft] : startingDraft(state);
  let current = nextEmpty(-1) ?? 0;
  /** A one-off line (after a filing or a refusal) shown until the next change. */
  let note: string | null = null;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  let swiped = false;
  const viewer = createViewer(() => {
    if (!swiped) showZoom(srcs[current]!, `Drawing ${letterOf(current)}`);
  });
  let downX: number | null = null;
  viewer.sheet.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    swiped = false;
  });
  viewer.sheet.addEventListener("pointerup", (e) => {
    if (downX === null) return;
    const dx = e.clientX - downX;
    downX = null;
    if (Math.abs(dx) < SWIPE_PX) return;
    swiped = true;
    go(current + (dx < 0 ? 1 : -1));
  });

  const strip = el("div", "strip");
  strip.setAttribute("role", "group");
  strip.setAttribute("aria-label", "Drawings");
  const thumbs = srcs.map((src, i) => {
    const b = strip.appendChild(thumb(i, src));
    b.addEventListener("click", () => go(i));
    return b;
  });

  // The tray of inventions. Dropping a card back here takes it off its drawing.
  const deck = el("div", "deck");
  deck.dataset.placeTarget = POOL;
  deck.setAttribute("data-place-pool", "");
  deck.setAttribute("role", "group");
  deck.setAttribute("aria-label", "Inventions");
  const cardButtons = cards.map((label) => deck.appendChild(card(label)));

  const footer = el("div", "footer");
  const lives = createLives(maxTries);
  footer.appendChild(lives.node);
  const fileButton = footer.appendChild(onTap("File claim", "kit-btn primary", file));

  const notesSlot = el("div", "notes-slot");
  const reviewSlot = el("div", "review-slot");

  app.replaceChildren(top, viewer.node, strip, deck, footer, notesSlot, reviewSlot);

  // Drag a card onto the big drawing or a drawing's tab; or tap a card, then tap where it goes.
  let holding: string | null = null;
  placeable({
    root: app,
    enabled: playing,
    accepts: (label, target) => (target === POOL ? draft.includes(label) : draft[drawingOf(target)] !== label),
    onPlace(label, target) {
      if (target === POOL) {
        change(unassign(draft, label));
        render();
      } else place(label, drawingOf(target));
    },
    onHold(label) {
      holding = label;
      render();
    },
  });

  document.addEventListener("keydown", (e) => {
    if (statusOf(state, puzzle, maxTries) !== "playing") return;
    if (e.key === "ArrowLeft") go(current - 1);
    else if (e.key === "ArrowRight") go(current + 1);
  });

  /** The next drawing after `from` (wrapping) that still needs a match. */
  function nextEmpty(from: number): number | null {
    for (let step = 1; step <= DRAWING_COUNT; step++) {
      const i = (((from + step) % DRAWING_COUNT) + DRAWING_COUNT) % DRAWING_COUNT;
      if (draft[i] === null) return i;
    }
    return null;
  }

  function playing() {
    return statusOf(state, puzzle, maxTries) === "playing";
  }

  function go(i: number) {
    current = ((i % DRAWING_COUNT) + DRAWING_COUNT) % DRAWING_COUNT;
    render();
  }

  function save() {
    const filings = state.filings.map((f) => [...f]);
    state.draft = playing() ? [...draft] : undefined;
    client.saveState(playing() ? { filings, draft: [...draft] } : { filings });
  }

  function change(next: Draft) {
    draft = next;
    note = null;
    save();
  }

  /** Put a card on a drawing. Matching the drawing on show moves on to the next empty one. */
  function place(label: string, drawing: number) {
    if (!playing() || draft[drawing] === label) return;
    change(assign(draft, drawing, label));
    if (drawing === current) current = nextEmpty(current) ?? current;
    render();
  }

  function file() {
    if (!playing() || !isComplete(draft) || isRepeat(draft, state)) return;
    state.filings.push([...draft]);
    draft = startingDraft(state);
    save();
    client.reportGuess(state.filings.length);
    note = filedLine(countsOf(state, puzzle).at(-1) ?? 0);
    render();
    const result = resultOf(state, puzzle, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";

    const earlier = [...new Set(state.filings.map((f) => f[current]!))].filter((l) => l !== draft[current]);
    viewer.set(current, srcs[current]!, draft[current] ?? null, earlier);
    thumbs.forEach((b, i) => setThumb(b, i, i === current, draft[i] ?? null));
    cardButtons.forEach((b, n) => {
      const at = draft.indexOf(cards[n]!);
      setCard(b, cards[n]!, at >= 0 ? at : null, current);
    });
    const complete = isComplete(draft);
    const repeat = complete && isRepeat(draft, state);
    fileButton.disabled = !complete || repeat;
    lives.update(maxTries - state.filings.length);

    notesSlot.replaceChildren();
    if (state.filings.length) notesSlot.appendChild(caseNotes(state.filings, countsOf(state, puzzle), over ? answers : undefined));

    for (const node of [viewer.node, strip, deck, fileButton]) node.hidden = over;
    app.classList.toggle("over", over);

    if (over) {
      message.textContent = pickLine(status, puzzleNumber);
      if (!reviewSlot.firstChild) reviewSlot.appendChild(review());
    } else if (holding) message.textContent = `Now tap the drawing ${holding} goes on.`;
    else if (note) message.textContent = note;
    else if (!complete) message.textContent = `What did drawing ${letterOf(current)} become?`;
    else if (repeat) message.textContent = "Already filed. Change a match first.";
    else message.textContent = "All matched. File your claim?";
  }

  function review(): HTMLElement {
    const entries = puzzle.drawings.map((d, i) => {
      const first = state.filings.findIndex((f) => f[i] === answers[i]);
      return {
        ...d,
        drawing: i,
        src: srcs[i]!,
        matchedOn: first >= 0 ? first + 1 : null,
        lastPick: state.filings.at(-1)?.[i] ?? "",
      };
    });
    return reviewList(entries, [...puzzle.decoys].sort((a, b) => a.localeCompare(b, "en")), puzzle.source);
  }

  render();

  const restored = resultOf(state, puzzle, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Purrtent Pending received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (init.savedState === null) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
