import { createLives, el, introButton, onTap, placeable, showIntro, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import { PAW_SVG } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  allTiles,
  COLORS,
  COUNTS,
  FILLS,
  isTestable,
  isValidPuzzle,
  matches,
  MYSTERY_COUNT,
  type Puzzle,
  restoreState,
  resultOf,
  review,
  type Review,
  SHAPES,
  type State,
  statusOf,
  type Tile,
  triesUsed,
  WRONG_SORT_COST,
} from "./logic";
import "./style.css";
import { evidenceBox, icon, iconLabel, MARK_SVG, tileName, tileNode, tileSvg } from "./view";

const app = document.getElementById("app")!;

const REFUSALS = {
  example: "That one's already an example. Try a new tile.",
  mystery: "Nice try. That's a mystery tile: you have to sort it yourself.",
  tested: "You've already tested that tile.",
} as const;

const triesLeft = (n: number) => `${n} ${n === 1 ? "try" : "tries"} left`;

/** Your tests, then each sort with its mark: the purple paw for right, the red X for wrong. */
function reviewNote({ tests, sorts }: Review): (Node | string)[] {
  const testLine = tests === 0 ? "You didn't test any tiles." : `Dashed tiles are your ${tests} ${tests === 1 ? "test" : "tests"}.`;
  if (sorts.length === 0) return [testLine, "\nYou never checked a sort."];
  const parts: (Node | string)[] = [testLine, "\nSorts: "];
  sorts.forEach((n, i) => {
    const right = n === MYSTERY_COUNT;
    parts.push(...(i ? [", "] : []), verdictMark(right ? "right" : "wrong"), right ? "right" : `wrong (${n} of ${MYSTERY_COUNT} tiles right)`);
  });
  return parts;
}

type Bin = "tray" | "follows" | "breaks";
const binOf = (v: boolean | null): Bin => (v === null ? "tray" : v ? "follows" : "breaks");
const sameSort = (a: readonly (boolean | null)[], b: readonly boolean[]) => a.every((v, i) => v === b[i]);

function stepHeading(n: number, title: string): HTMLElement {
  const h = el("h2", "step-title");
  h.append(el("span", "step-number", String(n)), title);
  return h;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  // Start the builder on a tile that can actually be tested.
  let draft: Tile = allTiles().find((t) => isTestable(puzzle, state, t) === "ok") ?? allTiles()[0]!;
  // Where each mystery tile sits (null: still in the tray). Starts from the last checked sort.
  const lastSort = [...state.actions].reverse().find((a) => a.kind === "sort");
  const verdicts: (boolean | null)[] = lastSort?.kind === "sort" ? [...lastSort.verdicts] : Array(MYSTERY_COUNT).fill(null);
  let fresh: Tile | null = null;
  let focusAfter: string | null = null;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  // Results: the rule, revealed once the puzzle is over (and on every reopen after that).
  const reveal = el("section", "reveal");
  reveal.setAttribute("aria-label", "The rule");
  reveal.appendChild(iconLabel("h2", "section-title", PAW_SVG, "Mewtex's secret rule"));
  const revealRule = reveal.appendChild(el("p", "reveal-rule"));
  const revealNote = reveal.appendChild(el("p", "reveal-note"));
  revealRule.setAttribute("aria-live", "polite");

  const board = el("div", "board");

  // Step 1: build a tile and test it.
  const testStep = el("section", "step");
  testStep.append(
    stepHeading(1, "Test a tile"),
    el("p", "step-hint", "Build any tile and test it to see which side it goes on. Each test costs 1 try."),
  );
  const builder = testStep.appendChild(el("div", "builder"));
  const preview = builder.appendChild(el("span", "tile big"));
  const options = builder.appendChild(el("div", "options"));
  const optionButtons: { button: HTMLButtonElement; key: keyof Tile; value: Tile[keyof Tile] }[] = [];
  const optionRow = <K extends keyof Tile>(key: K, values: readonly Tile[K][], label: (v: Tile[K]) => HTMLElement | string) => {
    const row = options.appendChild(el("div", "option-row"));
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", key);
    for (const value of values) {
      const button = row.appendChild(onTap("", "option", () => {
        draft = { ...draft, [key]: value };
        render();
      }));
      const content = label(value);
      if (typeof content === "string") button.textContent = content;
      else button.appendChild(content);
      button.setAttribute("aria-label", String(value));
      optionButtons.push({ button, key, value });
    }
  };
  const sample = (patch: Partial<Tile>) => {
    const node = el("span", "tile mini");
    node.innerHTML = tileSvg({ shape: "circle", color: "purple", count: 1, fill: "solid", ...patch });
    return node;
  };
  optionRow("shape", SHAPES, (shape) => sample({ shape, color: "tangerine" }));
  optionRow("color", COLORS, (color) => sample({ color }));
  optionRow("count", COUNTS, (count) => String(count));
  optionRow("fill", FILLS, (fill) => sample({ fill, color: "pink" }));
  const testButton = testStep.appendChild(el("div", "buttons")).appendChild(onTap("Test this tile", "kit-btn primary", doTest));
  // The latest result, next to the button that caused it (the message at the top may be scrolled away).
  const testNote = testStep.appendChild(el("p", "step-note"));

  // Step 2: drag the mystery tiles into Follows or Breaks, then check.
  const sortStep = el("section", "step");
  sortStep.append(
    stepHeading(2, "Sort the mystery tiles"),
    el(
      "p",
      "step-hint",
      `Drag each tile into Follows or Breaks, then check. A right sort wins. A wrong sort costs ${WRONG_SORT_COST} tries and doesn't say which tiles are wrong.`,
    ),
  );
  const sortArea = sortStep.appendChild(el("div", "sort-area"));
  const sortButton = sortStep.appendChild(el("div", "buttons")).appendChild(onTap("Check sort", "kit-btn primary", doSort));
  const sortNote = sortStep.appendChild(el("p", "step-note"));

  // After the game: the last sort against the answers.
  const answers = el("section", "answers");
  answers.appendChild(el("h2", "section-title", "Your last sort vs the answers"));
  const answerGrid = answers.appendChild(el("div", "answer-grid"));

  const livesRow = el("div", "lives-row");
  const lives = createLives(maxTries);
  const triesText = el("p", "tries-left");
  livesRow.append(lives.node, triesText);

  app.replaceChildren(top, reveal, board, testStep, sortStep, answers, livesRow);

  placeable({
    root: sortArea,
    enabled: () => statusOf(state, puzzle, maxTries) === "playing",
    label: (item) => tileName(puzzle.mystery[Number(item.slice(1))]!),
    onPlace(item, target) {
      const i = Number(item.slice(1));
      verdicts[i] = target === "follows" ? true : target === "breaks" ? false : null;
      focusAfter = item;
      render();
    },
  });

  function act(action: State["actions"][number]) {
    state.actions.push(action);
    client.saveState(state);
    client.reportGuess(Math.min(maxTries, triesUsed(state, puzzle)));
    fresh = action.kind === "test" ? action.tile : null;
    render();
    const status = statusOf(state, puzzle, maxTries);
    playSound(action.kind === "test" ? "reveal" : status === "won" ? "correct" : "wrong");
    if (status !== "playing") {
      const box = reveal.getBoundingClientRect();
      revealInPage(box.top, box.bottom);
      setTimeout(() => client.complete(resultOf(state, puzzle, maxTries)), 1000);
    }
  }

  function doTest() {
    const verdict = isTestable(puzzle, state, draft);
    if (verdict !== "ok") {
      message.textContent = REFUSALS[verdict];
      return;
    }
    act({ kind: "test", tile: { ...draft } });
  }

  function doSort() {
    if (verdicts.some((v) => v === null)) {
      message.textContent = "Put every mystery tile in Follows or Breaks first.";
      return;
    }
    act({ kind: "sort", verdicts: [...verdicts] as boolean[] });
  }

  function bin(id: Bin, title: string, svg: string | null): HTMLElement {
    const node = el("div", `bin bin-${id}`);
    node.dataset.placeTarget = id;
    if (id === "tray") node.dataset.placePool = "";
    node.setAttribute("role", "group");
    node.setAttribute("aria-label", title);
    // A button, so tap and keyboard players can drop the held tile here.
    const head = node.appendChild(onTap(title, "bin-title", () => {}));
    if (svg) head.prepend(icon(svg));
    const tiles = node.appendChild(el("div", "bin-tiles"));
    verdicts.forEach((v, i) => {
      if (binOf(v) !== id) return;
      const tile = tiles.appendChild(el("button", "mystery-tile"));
      tile.type = "button";
      tile.dataset.placeItem = `m${i}`;
      tile.innerHTML = tileSvg(puzzle.mystery[i]!);
      tile.setAttribute("aria-label", tileName(puzzle.mystery[i]!));
    });
    if (!tiles.childElementCount) tiles.appendChild(el("p", "bin-empty", id === "tray" ? "All placed" : "Drop tiles here"));
    return node;
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const tested = state.actions.flatMap((a) => (a.kind === "test" ? [a.tile] : []));
    board.replaceChildren(
      evidenceBox("follows", puzzle.follows, tested.filter((t) => matches(puzzle.rule, t)), fresh),
      evidenceBox("breaks", puzzle.breaks, tested.filter((t) => !matches(puzzle.rule, t)), fresh),
    );
    fresh = null; // pop in once, not on every redraw

    preview.innerHTML = tileSvg(draft);
    preview.setAttribute("aria-label", `Your tile: ${tileName(draft)}`);
    for (const { button, key, value } of optionButtons) {
      const on = draft[key] === value;
      button.classList.toggle("chosen", on);
      button.setAttribute("aria-pressed", String(on));
    }
    const testable = isTestable(puzzle, state, draft);
    testButton.textContent = testable === "ok" ? "Test this tile" : testable === "tested" ? "Already tested" : "Can't test this one";
    testButton.disabled = over || testable !== "ok";

    const bins = el("div", "bins");
    bins.append(bin("follows", "Follows", MARK_SVG.yes), bin("breaks", "Breaks", MARK_SVG.no));
    sortArea.replaceChildren(bin("tray", "Mystery tiles", null), bins);
    const unplaced = verdicts.filter((v) => v === null).length;
    const checked = state.actions.some((a) => a.kind === "sort" && sameSort(verdicts, a.verdicts));
    sortButton.textContent = unplaced ? `Place ${unplaced} more ${unplaced === 1 ? "tile" : "tiles"}` : checked ? "Already checked" : "Check sort";
    sortButton.disabled = over || unplaced > 0 || checked;

    if (focusAfter) {
      const id = focusAfter;
      focusAfter = null;
      sortArea.querySelector<HTMLElement>(`[data-place-item="${id}"]`)?.focus({ preventScroll: true });
    }

    testStep.hidden = sortStep.hidden = over;
    answers.hidden = !over;
    if (over) {
      const result = review(state, puzzle);
      answerGrid.replaceChildren(
        ...puzzle.mystery.map((tile, i) => {
          const { truth, said } = result.tiles[i]!;
          const cell = el("div", `answer${said === null ? "" : said === truth ? " right" : " wrong"}`);
          cell.appendChild(tileNode(tile));
          cell.appendChild(iconLabel("span", "answer-side", truth ? MARK_SVG.yes : MARK_SVG.no, truth ? "Follows" : "Breaks"));
          const mark = cell.appendChild(el("span", "mark"));
          if (said === null) mark.textContent = "Not sorted";
          else if (said === truth) mark.append(verdictMark("right"), "Right");
          else mark.append(verdictMark("wrong"), `You said ${said ? "follows" : "breaks"}`);
          return cell;
        }),
      );
    }

    const left = Math.max(0, maxTries - triesUsed(state, puzzle));
    lives.update(left);
    triesText.textContent = triesLeft(left);

    const last = state.actions.at(-1);
    const lastTest = [...state.actions].reverse().find((a) => a.kind === "test");
    testNote.textContent = lastTest?.kind === "test" ? `${tileName(lastTest.tile)}: ${matches(puzzle.rule, lastTest.tile) ? "follows" : "breaks"} the rule.` : "";
    // While playing, every checked sort was wrong.
    const wrongSort = () => [verdictMark("wrong"), `Not right: at least one tile is on the wrong side. That cost ${WRONG_SORT_COST} tries.`];
    sortNote.replaceChildren(...(state.actions.some((a) => a.kind === "sort") ? wrongSort() : []));
    // Once it's over, the host's results sheet has the score and Mewtex's reaction; the game shows only the review.
    message.hidden = livesRow.hidden = over;
    if (over) message.textContent = "";
    else if (last?.kind === "test") message.textContent = testNote.textContent;
    else if (last?.kind === "sort") message.replaceChildren(...wrongSort());
    else message.textContent = "What's the rule? Test tiles to find out, then sort the mystery tiles.";
    reveal.hidden = !over;
    revealRule.textContent = over ? puzzle.explanation : "";
    revealNote.replaceChildren(...(over ? reviewNote(review(state, puzzle)) : []));
  }

  render();

  if (statusOf(state, puzzle, maxTries) !== "playing") client.complete(resultOf(state, puzzle, maxTries));
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Rule Breaker received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.maxTries);
    if (state.actions.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
