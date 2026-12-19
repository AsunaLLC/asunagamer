import { createLives, DRAG_THRESHOLD, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { HIDDEN_COUNT, isValidPuzzle, MAX_LEN, MIN_LEN } from "./content";
import { INTRO } from "./demo";
import {
  type Board,
  boardOf,
  check,
  foundSet,
  LIVES,
  livesLeft,
  outcomes,
  type Puzzle,
  type Refusal,
  refusalOf,
  restoreState,
  resultOf,
  type State,
  statusOf,
  THEME_AT,
  themeShown,
} from "./logic";
import "./style.css";
import type { Span } from "./text";
import { type Paint, slotsView, storyView, themeView } from "./view";

const app = document.getElementById("app")!;

const REFUSED: Record<Refusal, string> = {
  short: `Too short: hidden words are ${MIN_LEN} to ${MAX_LEN} letters.`,
  long: `Too long: hidden words are ${MIN_LEN} to ${MAX_LEN} letters.`,
  "same-word": "That's inside one word. Hidden words always cross a gap.",
  found: "Those letters are already part of a find.",
  repeat: "You already checked that run.",
  over: "The hunt is over.",
};

const livesText = (n: number) => `${n} ${n === 1 ? "life" : "lives"} left`;

function start(puzzle: Puzzle, puzzleNumber: number, saved: State, client: GameClient<State>) {
  const board: Board = boardOf(puzzle);
  let state = saved;
  /** The run being picked: anchor and focus letters, in either order. */
  type Pick = { a: number; f: number };
  let sel: Pick | null = null;
  let flash: Paint["flash"] = null;
  let freshSlot = -1;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const head = el("header", "head");
  head.appendChild(el("h2", "title", puzzle.title));
  const themeSlot = head.appendChild(el("div", "theme-slot"));
  const slots = head.appendChild(el("div", "slots-slot"));

  const story = storyView(puzzle.story);
  const storyBox = el("div", "story-box");
  storyBox.appendChild(story.node);
  storyBox.tabIndex = 0;
  storyBox.setAttribute("role", "application");
  storyBox.setAttribute(
    "aria-label",
    `Story: ${puzzle.story} Drag across letters to pick a run, or use the arrow keys and Shift plus arrows. Enter checks it.`,
  );

  const bar = el("div", "bar");
  const picked = bar.appendChild(el("p", "picked"));
  picked.setAttribute("aria-live", "polite");
  const buttons = bar.appendChild(el("div", "buttons"));
  const clearBtn = buttons.appendChild(onTap("Clear", "kit-btn", () => select(null)));
  const checkBtn = buttons.appendChild(onTap("Check", "kit-btn primary", () => submit()));

  const lives = createLives(LIVES);
  lives.node.setAttribute("aria-hidden", "true");
  const left = el("p", "lives-left");
  const counter = el("div", "counter");
  counter.append(lives.node, left);

  const missList = el("ul", "misses");
  missList.setAttribute("aria-label", "Wrong checks");
  const review = el("section", "review");
  review.setAttribute("aria-label", "Review");

  app.replaceChildren(top, head, storyBox, bar, counter, missList, review);

  const span = (): Span | null => (sel ? [Math.min(sel.a, sel.f), Math.max(sel.a, sel.f) + 1] : null);

  function select(next: Pick | null) {
    sel = next;
    flash = null;
    render();
  }

  function submit() {
    const s = span();
    if (!s || statusOf(state, board) !== "playing") return;
    const refusal = refusalOf(s, state, board);
    if (refusal) {
      message.textContent = REFUSED[refusal];
      return;
    }
    const before = foundSet(state, board).size;
    state = check(state, s);
    client.saveState(state);
    const status = statusOf(state, board);
    client.reportGuess(state.checks.length, { livesLeft: livesLeft(state, board) });
    const hit = foundSet(state, board).size > before;
    flash = { span: s, hit };
    freshSlot = hit ? before : -1;
    sel = null;
    const text = board.letters.chars.slice(s[0], s[1]).toUpperCase();
    if (status !== "playing") message.textContent = "";
    else if (hit) message.textContent = foundSet(state, board).size === THEME_AT ? `${text} found. The theme is out.` : `${text} found.`;
    else message.textContent = `${text} isn't one of them.`;
    render();
    freshSlot = -1;
    if (status !== "playing") setTimeout(() => client.complete(resultOf(state, board)!), 900);
  }

  // ---------------------------------------------------------------- picking letters

  let press: { id: number; x: number; y: number; at: number; dragging: boolean; prev: Pick | null } | null = null;

  storyBox.addEventListener("pointerdown", (e) => {
    if (statusOf(state, board) !== "playing" || (e.pointerType === "mouse" && e.button !== 0)) return;
    const at = story.letterAt(e.clientX, e.clientY);
    if (at === null) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, at, dragging: false, prev: sel };
    // Touch starts as a possible scroll (touch-action: pan-y); only a sideways start becomes a pick.
    if (e.pointerType === "mouse") storyBox.setPointerCapture(e.pointerId);
  });

  storyBox.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!press.dragging) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_THRESHOLD) return;
      press.dragging = true;
      if (!storyBox.hasPointerCapture(e.pointerId)) storyBox.setPointerCapture(e.pointerId);
    }
    const at = story.letterAt(e.clientX, e.clientY);
    if (at !== null) select({ a: press.at, f: at });
    e.preventDefault();
  });

  const end = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    if (p.dragging) return showCheck();
    // A tap: the first letter, then the last; tapping a lone picked letter again clears it.
    const prev = p.prev;
    if (prev && prev.a === prev.f) {
      select(prev.a === p.at ? null : { a: prev.a, f: p.at });
      showCheck();
    } else select({ a: p.at, f: p.at });
  };

  /** Once a run is picked, bring the Check button on screen (the story can be taller than the phone). */
  function showCheck() {
    const s = span();
    if (!s || s[1] - s[0] < 2) return;
    const r = bar.getBoundingClientRect();
    revealInPage(r.top, r.bottom);
  }
  storyBox.addEventListener("pointerup", end);
  storyBox.addEventListener("pointercancel", () => (press = null));

  storyBox.addEventListener("keydown", (e) => {
    if (statusOf(state, board) !== "playing") return;
    const n = board.letters.chars.length;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const step = e.key === "ArrowRight" ? 1 : -1;
      const f = Math.max(0, Math.min(n - 1, (sel?.f ?? (step > 0 ? -1 : n)) + step));
      select(e.shiftKey && sel ? { a: sel.a, f } : { a: f, f });
    } else if (e.key === "Enter") submit();
    else if (e.key === "Escape") select(null);
    else return;
    e.preventDefault();
  });

  // ---------------------------------------------------------------- drawing

  function render() {
    const status = statusOf(state, board);
    const over = status !== "playing";
    const found = [...foundSet(state, board)];
    const results = outcomes(state, board);
    const s = span();

    story.paint({
      found: found.map((i) => board.hidden[i]!.span),
      revealed: over ? board.hidden.filter((_, i) => !found.includes(i)).map((h) => h.span) : [],
      missed: over ? [] : results.filter((o) => o.found === null).map((o) => o.span),
      selection: over ? null : s,
      flash: over ? null : flash,
    });
    storyBox.classList.toggle("over", over);
    storyBox.tabIndex = over ? -1 : 0;

    const foundWords = results.flatMap((o) => (o.found === null ? [] : [board.hidden[o.found]!.word]));
    slots.replaceChildren(slotsView(foundWords, HIDDEN_COUNT, freshSlot));
    themeSlot.replaceChildren(themeView(themeShown(state, board) ? puzzle.theme : null, THEME_AT - found.length));

    bar.hidden = over;
    counter.hidden = over;
    const lifeCount = livesLeft(state, board);
    lives.update(lifeCount);
    left.textContent = livesText(lifeCount);
    if (s) {
      const text = board.letters.chars.slice(s[0], s[1]).toUpperCase();
      picked.textContent = s[1] - s[0] === 1 ? `${text}: now tap or drag to the last letter` : text;
    } else picked.textContent = "Drag across the letters of a hidden word";
    picked.classList.toggle("empty", !s);
    checkBtn.disabled = !s || s[1] - s[0] < 2;
    clearBtn.disabled = !s;

    missList.hidden = over;
    missList.replaceChildren(...results.filter((o) => o.found === null).map((o) => el("li", "miss", o.text.toUpperCase())));

    if (!over && !state.checks.length && !message.textContent) message.textContent = "Six words are tucked across the gaps. Find them.";
    message.hidden = over;
    review.hidden = !over;
    if (over) review.replaceChildren(...reviewView());
  }

  /** The finished hunt: the theme, every hidden word (found or not) and the wrong checks. */
  function reviewView(): HTMLElement[] {
    const found = foundSet(state, board);
    const words = el("ul", "review-words");
    words.setAttribute("aria-label", `The six ${puzzle.theme.toLowerCase()}`);
    board.hidden.forEach((h, i) => {
      const ok = found.has(i);
      const li = words.appendChild(el("li", `review-word ${ok ? "found" : "revealed"}`));
      li.append(el("span", "review-name", h.word.toUpperCase()), el("span", "review-status", ok ? "Found" : "Not found"));
      const from = board.letters.pos[h.span[0]]!;
      const to = board.letters.pos[h.span[1] - 1]! + 1;
      li.append(el("span", "review-where", `in "${puzzle.story.slice(from, to)}"`));
    });
    const out = [el("h3", "review-head", `Theme: ${puzzle.theme}`), words];
    const misses = outcomes(state, board).filter((o) => o.found === null);
    if (misses.length) {
      const list = el("ul", "misses");
      list.setAttribute("aria-label", "Your wrong checks");
      list.append(...misses.map((o) => el("li", "miss", o.text.toUpperCase())));
      out.push(el("p", "review-sub", "Your wrong checks"), list);
    }
    return out;
  }

  render();
  if (statusOf(state, board) !== "playing") client.complete(resultOf(state, board)!);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Tailtuck received an invalid puzzle.");
      return;
    }
    const puzzle = init.puzzle;
    const state = restoreState(init.savedState, boardOf(puzzle));
    if (state.checks.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
