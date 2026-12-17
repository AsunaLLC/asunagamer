import { createLives, el, introButton, land, landInTurn, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { PAW_SVG, pickLine } from "@purrhaps/theme";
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
  pawsSpent,
  type Puzzle,
  restoreState,
  resultOf,
  review,
  type Review,
  SHAPES,
  type State,
  statusOf,
  testsAllowed,
  testsUsed,
  type Tile,
} from "./logic";
import "./style.css";
import { evidenceBox, icon, iconLabel, MARK_SVG, tileName, tileNode, tileSvg } from "./view";

const app = document.getElementById("app")!;

const REFUSALS = {
  example: "That one's already an example. Try a new tile.",
  mystery: "Nice try. That's a mystery tile: you have to sort it yourself.",
  tested: "You've already tested that tile.",
  paws: "That's all three tests. Time to sort.",
} as const;

function reviewNote({ tests, sorts }: Review): string {
  const testLine = tests === 0 ? "You didn't test any tiles." : `Dashed tiles are your ${tests} ${tests === 1 ? "test" : "tests"}.`;
  const sortLine = sorts.length === 0 ? "You never sorted." : `Your sort: ${sorts[0]}/${MYSTERY_COUNT} right.`;
  return `${testLine}\n${sortLine}`;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  // Start the builder on a tile that can actually be tested.
  let draft: Tile = allTiles().find((t) => isTestable(puzzle, state, t) === "ok") ?? allTiles()[0]!;
  let verdicts: (boolean | null)[] = Array(MYSTERY_COUNT).fill(null);
  let mode: "test" | "sort" = "test";
  /** The one sort asks twice, so a stray tap can't spend it. */
  let armed = false;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const board = el("div", "board");

  const tabs = el("div", "tabs");
  tabs.setAttribute("role", "tablist");
  const testTab = tabs.appendChild(onTap("Test a tile", "tab", () => setMode("test")));
  const sortTab = tabs.appendChild(onTap("Sort", "tab", () => setMode("sort")));
  for (const t of [testTab, sortTab]) t.setAttribute("role", "tab");

  // Test panel: a tile builder.
  const testPanel = el("div", "panel");
  const builder = testPanel.appendChild(el("div", "builder"));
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
  const testButton = testPanel.appendChild(el("div", "buttons")).appendChild(onTap("Test this tile", "kit-btn primary", doTest));

  // Sort panel: decide each mystery tile. Once it's over, it shows the answers against your last sort.
  const sortPanel = el("div", "panel");
  const mysteryTitle = sortPanel.appendChild(el("h2", "section-title", "Your last sort vs the answers"));
  const mysteryGrid = sortPanel.appendChild(el("div", "mystery"));
  const verdictButtons = puzzle.mystery.map((tile, i) => {
    const cell = mysteryGrid.appendChild(el("div", "mystery-cell"));
    cell.appendChild(tileNode(tile));
    const pair = cell.appendChild(el("div", "verdicts"));
    const yes = pair.appendChild(onTap("", "verdict yes", () => decide(i, true)));
    const no = pair.appendChild(onTap("", "verdict no", () => decide(i, false)));
    yes.appendChild(icon(MARK_SVG.yes));
    no.appendChild(icon(MARK_SVG.no));
    yes.setAttribute("aria-label", `${tileName(tile)} follows`);
    no.setAttribute("aria-label", `${tileName(tile)} breaks`);
    const mark = cell.appendChild(el("span", "mark"));
    return { yes, no, cell, mark };
  });
  const sortButton = sortPanel.appendChild(el("div", "buttons")).appendChild(onTap("Submit sort", "kit-btn primary", doSort));

  const lives = createLives(maxTries);

  // Results: the rule, revealed once the puzzle is over (and on every reopen after that).
  const reveal = el("section", "reveal");
  reveal.setAttribute("aria-label", "The rule");
  reveal.appendChild(iconLabel("h2", "section-title", PAW_SVG, "Mewtex's secret rule"));
  const revealRule = reveal.appendChild(el("p", "reveal-rule"));
  const revealNote = reveal.appendChild(el("p", "reveal-note"));
  revealRule.setAttribute("aria-live", "polite");

  app.replaceChildren(top, reveal, board, tabs, testPanel, sortPanel, lives.node);

  function setMode(m: typeof mode) {
    mode = m;
    render();
  }

  function decide(i: number, v: boolean) {
    armed = false;
    verdicts[i] = verdicts[i] === v ? null : v;
    render();
  }

  function act(action: State["actions"][number]) {
    state.actions.push(action);
    client.saveState(state);
    client.reportGuess(Math.min(maxTries, pawsSpent(state, puzzle)));
    render();
    const status = statusOf(state, puzzle, maxTries);
    if (status !== "playing") {
      reveal.scrollIntoView({ block: "nearest" });
      // The answers land one by one: right calls sealed, misses thud.
      const said = review(state, puzzle).tiles;
      void landInTurn(verdictButtons.map(({ cell }, i) => ({ el: cell, kind: said[i]!.said === said[i]!.truth ? "hit" : "miss" } as const)), 180).then(() =>
        setTimeout(() => client.complete(resultOf(state, puzzle, maxTries)), 400),
      );
    } else if (action.kind === "test") {
      // The tested tile drops into its box (follows first, breaks second), last in line.
      const box = board.children[matches(puzzle.rule, action.tile) ? 0 : 1];
      const tiles = box?.querySelectorAll<HTMLElement>(".tile");
      const added = tiles?.[tiles.length - 1];
      if (added) land(added, "near", { seal: false });
    }
  }

  function doTest() {
    const verdict = isTestable(puzzle, state, draft, maxTries);
    if (verdict !== "ok") {
      message.textContent = REFUSALS[verdict];
      return;
    }
    act({ kind: "test", tile: { ...draft } });
  }

  function doSort() {
    if (verdicts.some((v) => v === null)) {
      message.textContent = "Decide every mystery tile first.";
      return;
    }
    if (!armed) {
      armed = true;
      return render();
    }
    armed = false;
    act({ kind: "sort", verdicts: [...verdicts] as boolean[] });
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const tested = state.actions.flatMap((a) => (a.kind === "test" ? [a.tile] : []));
    board.replaceChildren(
      evidenceBox("follows", puzzle.follows, tested.filter((t) => matches(puzzle.rule, t))),
      evidenceBox("breaks", puzzle.breaks, tested.filter((t) => !matches(puzzle.rule, t))),
    );

    preview.innerHTML = tileSvg(draft);
    preview.setAttribute("aria-label", `Your tile: ${tileName(draft)}`);
    for (const { button, key, value } of optionButtons) {
      const on = draft[key] === value;
      button.classList.toggle("chosen", on);
      button.setAttribute("aria-pressed", String(on));
    }
    const testable = isTestable(puzzle, state, draft, maxTries);
    const left = testsAllowed(maxTries) - testsUsed(state);
    testButton.textContent =
      testable === "ok" ? `Test this tile (${left} left)` : testable === "tested" ? "Already tested" : testable === "paws" ? "No tests left" : "Can't test this one";
    testButton.disabled = over || testable !== "ok";

    const result = review(state, puzzle);
    verdictButtons.forEach(({ yes, no, cell, mark }, i) => {
      const { truth, said } = result.tiles[i]!;
      const v = over ? truth : verdicts[i];
      const missed = over && said !== null && said !== truth;
      yes.classList.toggle("chosen", v === true);
      no.classList.toggle("chosen", v === false);
      yes.classList.toggle("missed", missed && said === true);
      no.classList.toggle("missed", missed && said === false);
      yes.setAttribute("aria-pressed", String(v === true));
      no.setAttribute("aria-pressed", String(v === false));
      yes.disabled = no.disabled = over;
      cell.classList.toggle("revealed", over);
      cell.classList.toggle("right", over && said === truth);
      cell.classList.toggle("wrong", missed);
      mark.hidden = !over;
      if (said === null) mark.replaceChildren("Not sorted");
      else if (said === truth) mark.replaceChildren(icon(PAW_SVG), "Right");
      else mark.replaceChildren("Missed", el("span", "sr-only", ` (you said ${said ? "follows" : "breaks"})`));
    });
    mysteryTitle.hidden = !over;
    sortButton.disabled = over || verdicts.some((v) => v === null);
    sortButton.textContent = armed ? "Submit: final answer" : "Submit sort";
    sortButton.classList.toggle("armed", armed);

    testTab.classList.toggle("active", mode === "test");
    sortTab.classList.toggle("active", mode === "sort");
    testTab.setAttribute("aria-selected", String(mode === "test"));
    sortTab.setAttribute("aria-selected", String(mode === "sort"));
    tabs.hidden = over;
    testPanel.hidden = over || mode !== "test";
    // When it's over, the mystery tiles stay visible, showing the true answers.
    sortPanel.hidden = !over && mode !== "sort";
    sortButton.hidden = over;

    lives.update(Math.max(0, maxTries - pawsSpent(state, puzzle)));

    const last = state.actions.at(-1);
    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = pickLine("lost", puzzleNumber);
    else if (last?.kind === "test") {
      message.textContent = `${tileName(last.tile)}: ${matches(puzzle.rule, last.tile) ? "follows the rule" : "breaks the rule"}`;
    } else if (armed) {
      message.textContent = "You only sort once. Tap Submit again to lock it in.";
    } else message.textContent = `What's the rule? You have ${testsAllowed(maxTries)} tests, then one sort.`;
    reveal.hidden = !over;
    revealRule.textContent = over ? puzzle.explanation : "";
    revealNote.textContent = over ? reviewNote(result) : "";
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
