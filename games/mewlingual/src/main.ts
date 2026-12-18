import { createLives, el, introButton, onTap, placeable, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  answerOf,
  check,
  checkBlocker,
  clearLine,
  english,
  grammarNotes,
  insertTile,
  isOpen,
  isRight,
  isValidPuzzle,
  linePoints,
  marks,
  moveTile,
  type Puzzle,
  removeTile,
  restoreState,
  resultOf,
  type State,
  statusOf,
  trayTiles,
} from "./logic";
import "./style.css";
import { catLine, dragTile, exampleCard, mark, pointsChip } from "./view";

const app = document.getElementById("app")!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let note: string | null = null;
  /** The tile lit up in every line (a reading aid), or null. */
  let lit: string | null = null;
  /** The last check asks twice, so a stray tap can't spend it. */
  let armed = false;
  const over = () => statusOf(puzzle, state, maxTries) !== "playing";
  const tray = trayTiles(puzzle);
  const n = puzzle.targets.length;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message top-message"));
  message.setAttribute("aria-live", "polite");

  const examples = el("section", "examples");
  examples.setAttribute("aria-labelledby", "examples-title");
  const exTitle = examples.appendChild(el("h2", "section-title", "Mewtex's lines"));
  exTitle.id = "examples-title";
  examples.appendChild(el("p", "hint", "Tap any word or ending to light it up everywhere it turns up."));
  const exList = examples.appendChild(el("ol", "example-list"));
  for (const s of puzzle.examples) exList.appendChild(exampleCard(puzzle, s, true));

  const targets = el("section", "targets");
  targets.setAttribute("aria-labelledby", "targets-title");
  const tTitle = targets.appendChild(el("h2", "section-title", "Your turn: translate"));
  tTitle.id = "targets-title";
  const tList = targets.appendChild(el("ol", "target-list"));
  const cards = puzzle.targets.map(() => tList.appendChild(el("li", "target")));

  const dock = el("section", "dock");
  dock.dataset.placeTarget = "tray";
  dock.dataset.placePool = "";
  dock.setAttribute("aria-label", "Tiles");
  dock.appendChild(el("p", "hint", "Tiles: use any as often as you like. Some are never used."));
  const rack = dock.appendChild(el("div", "rack"));
  for (const t of tray) rack.appendChild(dragTile(t, `tray:${t}`, `${t}, tile`));
  const bar = dock.appendChild(el("div", "dock-bar"));
  const lives = createLives(maxTries);
  lives.node.setAttribute("aria-hidden", "true");
  bar.appendChild(lives.node);
  const status = bar.appendChild(el("p", "dock-status"));
  const checksLeft = status.appendChild(el("b"));
  const statusText = status.appendChild(el("span"));
  const checkButton = bar.appendChild(onTap("Check", "kit-btn primary check", doCheck));

  const review = el("section", "grammar");
  review.appendChild(el("h2", "section-title", "How Mewtex's language works"));
  const notes = review.appendChild(el("ul", "grammar-notes"));
  for (const line of grammarNotes(puzzle)) notes.appendChild(el("li", "", line));

  app.replaceChildren(top, examples, targets, dock, review);

  const parseSlot = (target: string) => {
    const [, t, i] = target.split(":");
    return { t: Number(t), i: Number(i) };
  };
  const tileOf = (item: string) => (item.startsWith("tray:") ? item.slice(5) : (state.lines[Number(item.split(":")[1])]?.[Number(item.split(":")[2])] ?? ""));

  placeable({
    root: app,
    enabled: () => !over(),
    label: (item) => tileOf(item),
    accepts(item, target) {
      if (target === "tray") return item.startsWith("line:");
      return isOpen(puzzle, state, parseSlot(target).t, maxTries);
    },
    onHold(item) {
      note = item === null ? null : item.startsWith("tray:") ? `Where does ${tileOf(item)} go? Tap a spot in a line.` : `Move ${tileOf(item)}: tap a spot, or the tiles to take it out.`;
      renderMessage();
    },
    onPlace(item, target) {
      let next = state;
      if (item.startsWith("tray:")) {
        if (target === "tray") return;
        const { t, i } = parseSlot(target);
        next = insertTile(puzzle, state, t, i, item.slice(5), maxTries);
      } else {
        const [, from, index] = item.split(":").map(Number) as [number, number, number];
        if (target === "tray") next = removeTile(puzzle, state, from, index, maxTries);
        else {
          const { t, i } = parseSlot(target);
          next = moveTile(puzzle, state, from, index, t, i, maxTries);
        }
      }
      if (next === state) return;
      state = next;
      armed = false;
      note = null;
      client.saveState(state);
      render();
    },
  });

  // Reading aid: light up one tile everywhere.
  app.addEventListener("click", (e) => {
    const piece = (e.target as Element).closest<HTMLElement>(".piece[data-tile]");
    if (!piece) return;
    lit = lit === piece.dataset.tile ? null : (piece.dataset.tile ?? null);
    paintLit();
  });

  function paintLit() {
    for (const node of app.querySelectorAll<HTMLElement>("[data-tile]")) {
      const on = node.dataset.tile === lit;
      node.classList.toggle("lit", on);
      if (node.classList.contains("piece") && node.tagName === "BUTTON") node.setAttribute("aria-pressed", String(on));
    }
  }

  function doCheck() {
    const blocked = checkBlocker(puzzle, state, maxTries);
    if (blocked === "empty") note = "Every line needs tiles before you can check.";
    if (blocked === "unchanged") note = "You already checked these exact lines. Change one first.";
    if (blocked !== null) return renderMessage();
    if (maxTries - state.checks.length === 1 && !armed) {
      armed = true;
      note = "Last check. Tap Check again to lock it in.";
      return render();
    }
    armed = false;
    const open = puzzle.targets.map((_, t) => t).filter((t) => isOpen(puzzle, state, t, maxTries));
    state = check(puzzle, state, maxTries);
    client.saveState(state);
    client.reportGuess(state.checks.length);
    const right = open.filter((t) => isRight(puzzle, t, state.lines[t]!)).length;
    note =
      right === open.length
        ? "All right. I did not see that coming."
        : right === 0
          ? `0 of ${open.length} right. My grammar holds.`
          : `${right} of ${open.length} right. The rest? Still mine.`;
    render();
    const result = resultOf(puzzle, state, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  function renderMessage() {
    message.hidden = over();
    message.textContent = note ?? "Read my lines, then build yours from the tiles below.";
  }

  function renderTarget(t: number) {
    const card = cards[t]!;
    const target = puzzle.targets[t]!;
    const done = over();
    const open = isOpen(puzzle, state, t, maxTries);
    const row = marks(puzzle, state)[t]!;
    const solved = row.at(-1) === true;
    card.className = `target${solved ? " solved" : ""}${done && !solved ? " missed" : ""}`;
    const parts: HTMLElement[] = [];
    const head = el("div", "target-head");
    head.appendChild(el("span", "target-num", String(t + 1)));
    head.appendChild(el("p", "en-line target-en", english(puzzle, target)));
    if (solved || done) head.appendChild(pointsChip(linePoints(puzzle, state, t)));
    parts.push(head);

    if (open) {
      const line = el("div", "build");
      line.setAttribute("aria-label", `Line ${t + 1}`);
      const tiles = state.lines[t]!;
      tiles.forEach((tile, i) => {
        const slot = line.appendChild(el("span", "slot"));
        slot.dataset.placeTarget = `slot:${t}:${i}`;
        slot.appendChild(dragTile(tile, `line:${t}:${i}`, `${tile}, tile ${i + 1} in line ${t + 1}`));
      });
      const end = line.appendChild(el("button", "end", tiles.length ? "" : "Drag tiles here"));
      end.type = "button";
      end.dataset.placeTarget = `slot:${t}:${tiles.length}`;
      end.setAttribute("aria-label", `End of line ${t + 1}`);
      parts.push(line);
    } else {
      // Right, or the game is over: the line as checked, then (when over) the answer.
      const shown = solved ? answerOf(puzzle, t) : (state.checks.at(-1)?.[t] ?? state.lines[t]!);
      const yours = el("div", "done-line");
      yours.appendChild(catLine(shown));
      parts.push(yours);
      if (!solved) {
        const ans = el("div", "answer");
        ans.appendChild(el("span", "answer-label", "Answer"));
        ans.appendChild(catLine(answerOf(puzzle, t)));
        parts.push(ans);
      }
    }

    const foot = el("div", "target-foot");
    if (row.length) {
      const hist = foot.appendChild(el("span", "history"));
      hist.setAttribute("aria-label", row.map((r, i) => `check ${i + 1} ${r ? "right" : "wrong"}`).join(", "));
      row.forEach((r) => hist.appendChild(mark(r)));
    }
    if (done && row.length > 1) {
      const tried = el("ol", "tried");
      tried.setAttribute("aria-label", "Your checks");
      row.forEach((r, i) => {
        const li = tried.appendChild(el("li", r ? "hit" : "miss"));
        li.appendChild(el("span", "tried-n", `Check ${i + 1}`));
        li.appendChild(catLine(state.checks[i]![t]!));
      });
      parts.push(tried);
    }
    if (open && state.lines[t]!.length) {
      foot.appendChild(
        onTap("Clear", "kit-btn clear", () => {
          state = clearLine(puzzle, state, t, maxTries);
          armed = false;
          client.saveState(state);
          render();
        }),
      ).setAttribute("aria-label", `Clear line ${t + 1}`);
    }
    if (foot.childElementCount) parts.push(foot);
    card.replaceChildren(...parts);
  }

  function render() {
    const done = over();
    for (let t = 0; t < n; t++) renderTarget(t);
    const left = maxTries - state.checks.length;
    lives.update(left);
    checksLeft.textContent = `${left} ${left === 1 ? "check" : "checks"} left`;
    const blocked = checkBlocker(puzzle, state, maxTries);
    statusText.textContent = blocked === "empty" ? " · fill every line" : blocked === "unchanged" ? " · change a line first" : " · ready";
    checkButton.disabled = blocked !== null;
    checkButton.textContent = armed ? "Check: final answer" : "Check";
    checkButton.classList.toggle("armed", armed);
    checkButton.setAttribute("aria-label", armed ? "Check: final answer" : `Check (uses 1 of ${left} ${left === 1 ? "check" : "checks"} left)`);
    dock.hidden = done;
    review.hidden = !done;
    tTitle.textContent = done ? "Your translations" : "Your turn: translate";
    renderMessage();
    paintLit();
  }

  render();
  if (over()) client.complete(resultOf(puzzle, state, maxTries)!);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle) || !Number.isInteger(init.maxTries) || init.maxTries < 1) {
      client.reportError("Mewlingual received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    const fresh = init.savedState === null || (state.checks.length === 0 && state.lines.every((l) => l.length === 0));
    if (fresh) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
