import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { introFor } from "./demo";
import {
  isCorrect,
  isValidAnswer,
  isValidPuzzle,
  isValidWeighing,
  lastAnswer,
  triesFor,
  MAX_WEIGHT,
  progress,
  type Puzzle,
  restoreState,
  resultOf,
  SHAPE_COUNT,
  type State,
  type Tilt,
  weigh,
  WRONG_ANSWER_COST,
} from "./logic";
import "./style.css";
import { answerRow, createScale, revealCard, shapeIcon, shapeName, tabIcon, weighingRow, weighingText } from "./view";

type Place = "off" | "left" | "right";

const app = document.getElementById("app")!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const { weights } = puzzle;
  const clues = puzzle.clues ?? [];
  // Easier levels show free clue weighings; harder ones give fewer tries.
  const limit = triesFor(puzzle, maxTries);
  let places: Place[] = Array(SHAPE_COUNT).fill("off");
  /** What the scale showed for the shapes now on the pans; null once they move. */
  let weighed: Tilt | null = null;
  /** A wrong answer stays on the status line until the pans change. */
  let wrongAnswer = false;
  // Coming back mid-game: put the last weighing back on the pans.
  const lastAction = state.actions[state.actions.length - 1];
  if (lastAction?.kind === "weigh") {
    places = places.map((_, i) => (lastAction.left.includes(i) ? "left" : lastAction.right.includes(i) ? "right" : "off"));
    weighed = weigh(weights, lastAction.left, lastAction.right);
  } else if (lastAction?.kind === "answer") wrongAnswer = true;
  let picks: (number | null)[] = Array(SHAPE_COUNT).fill(null);
  let mode: "weigh" | "answer" = "weigh";

  const top = el("div", "top");
  top.appendChild(introButton({ ...introFor(limit), puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const scale = createScale();
  // Filled in once the game is over: the secret weights next to the last answer.
  const reveal = el("div", "reveal-slot");

  const tabs = el("div", "tabs");
  tabs.setAttribute("role", "tablist");
  const weighTab = tabs.appendChild(onTap("Weigh", "tab", () => setMode("weigh")));
  const answerTab = tabs.appendChild(onTap("Answer", "tab", () => setMode("answer")));
  weighTab.prepend(tabIcon("weigh"));
  answerTab.prepend(tabIcon("answer"));
  for (const t of [weighTab, answerTab]) t.setAttribute("role", "tab");

  // Weigh panel: tap a shape to cycle it off → left pan → right pan.
  const weighPanel = el("div", "panel");
  const tray = weighPanel.appendChild(el("div", "tray"));
  const trayButtons = Array.from({ length: SHAPE_COUNT }, (_, i) => {
    const b = tray.appendChild(onTap("", "tray-shape", () => cycle(i)));
    b.appendChild(shapeIcon(i));
    b.appendChild(el("span", "badge"));
    return b;
  });
  const weighRow = weighPanel.appendChild(el("div", "buttons"));
  const clearButton = weighRow.appendChild(onTap("Clear pans", "kit-btn", clearPans));
  const weighButton = weighRow.appendChild(onTap("Weigh", "kit-btn primary", doWeigh));

  // Answer panel: pick a weight per shape.
  const answerPanel = el("div", "panel");
  const grid = answerPanel.appendChild(el("div", "answer-grid"));
  const pickButtons = Array.from({ length: SHAPE_COUNT }, (_, i) => {
    const row = grid.appendChild(el("div", "answer-line"));
    row.appendChild(shapeIcon(i));
    return Array.from({ length: MAX_WEIGHT }, (_, k) => {
      const w = k + 1;
      const b = row.appendChild(onTap(String(w), "pick", () => pick(i, w)));
      b.setAttribute("aria-label", `${shapeName(i)} weighs ${w}`);
      return b;
    });
  });
  const answerButton = answerPanel.appendChild(el("div", "buttons")).appendChild(
    onTap("Submit answer", "kit-btn primary", doAnswer),
  );

  const lives = createLives(limit);
  // The text is the counter; the paws are decoration.
  lives.node.setAttribute("aria-hidden", "true");
  const left = el("p", "tries-left");
  const counter = el("div", "counter");
  counter.append(lives.node, left);
  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your weighings and answers");

  app.replaceChildren(top, scale.node, reveal, tabs, weighPanel, answerPanel, counter, log);

  function cycle(i: number) {
    const next: Record<Place, Place> = { off: "left", left: "right", right: "off" };
    places[i] = next[places[i] ?? "off"];
    weighed = null;
    wrongAnswer = false;
    render();
  }

  /** One tap empties both pans and levels the scale. */
  function clearPans() {
    places = places.map(() => "off");
    weighed = null;
    wrongAnswer = false;
    render();
  }

  function pick(i: number, w: number) {
    picks = picks.map((p, j) => (j === i ? (p === w ? null : w) : p === w ? null : p));
    render();
  }

  function setMode(m: typeof mode) {
    mode = m;
    render();
  }

  const onPan = (side: Place) => places.flatMap((p, i) => (p === side ? [i] : []));

  function act(action: State["actions"][number]) {
    state.actions.push(action);
    client.saveState(state);
    const { used } = progress(state, puzzle, maxTries);
    client.reportGuess(used, { livesLeft: limit - used });
    render();
    const result = resultOf(state, puzzle, maxTries);
    playSound(action.kind === "weigh" ? "reveal" : result?.outcome === "won" ? "correct" : "wrong");
    if (result) setTimeout(() => client.complete(result), 900);
  }

  function doWeigh() {
    const left = onPan("left");
    const right = onPan("right");
    if (!isValidWeighing(left, right)) return flash("Put at least one shape on each pan.");
    // The shapes stay on the pans and the scale shows the result until they move.
    weighed = weigh(weights, left, right);
    wrongAnswer = false;
    act({ kind: "weigh", left, right });
  }

  function doAnswer() {
    if (!isValidAnswer(picks)) return flash("Give every shape a different weight.");
    wrongAnswer = !isCorrect(picks as number[], weights);
    act({ kind: "answer", weights: [...picks] as number[] });
  }

  function flash(text: string) {
    message.textContent = text;
    setTimeout(() => {
      if (message.textContent === text) render();
    }, 1600);
  }

  function lastWeighing(): { left: number[]; right: number[]; tilt: Tilt } | null {
    const seen = [...clues.map((c) => ({ kind: "weigh" as const, ...c })), ...state.actions];
    for (let i = seen.length - 1; i >= 0; i--) {
      const a = seen[i];
      if (a?.kind === "weigh") return { left: a.left, right: a.right, tilt: weigh(weights, a.left, a.right) };
    }
    return null;
  }

  function render() {
    const { status, used } = progress(state, puzzle, maxTries);
    const over = status !== "playing";
    const onLeft = onPan("left");
    const onRight = onPan("right");
    const building = onLeft.length + onRight.length > 0;

    // The scale shows what's on the pans, tilted once weighed; at the end, the last weighing.
    if (over) {
      const lw = lastWeighing();
      scale.set(lw?.left ?? [], lw?.right ?? [], lw?.tilt ?? "level", lw !== null);
    } else scale.set(onLeft, onRight, weighed ?? "level", weighed !== null);

    trayButtons.forEach((b, i) => {
      const p = places[i] ?? "off";
      b.className = `tray-shape ${p}`;
      b.querySelector(".badge")!.textContent = p === "left" ? "L" : p === "right" ? "R" : "";
      b.setAttribute("aria-label", `${shapeName(i)}: ${p === "off" ? "off the scale" : `on the ${p} pan`}`);
      b.disabled = over;
    });
    // Weighing the same setup again would only waste a try.
    weighButton.disabled = over || onLeft.length === 0 || onRight.length === 0 || weighed !== null;
    clearButton.disabled = over || !building;

    pickButtons.forEach((row, i) =>
      row.forEach((b, k) => {
        const chosen = picks[i] === k + 1;
        b.classList.toggle("chosen", chosen);
        b.setAttribute("aria-pressed", String(chosen));
        b.disabled = over;
      }),
    );
    answerButton.disabled = over || picks.some((p) => p === null);

    weighTab.classList.toggle("active", mode === "weigh");
    answerTab.classList.toggle("active", mode === "answer");
    weighTab.setAttribute("aria-selected", String(mode === "weigh"));
    answerTab.setAttribute("aria-selected", String(mode === "answer"));
    weighPanel.hidden = mode !== "weigh" || over;
    answerPanel.hidden = mode !== "answer" || over;
    tabs.hidden = over;

    lives.update(limit - used);
    const remaining = limit - used;
    left.textContent = `${remaining} ${remaining === 1 ? "try" : "tries"} left`;
    left.hidden = over;

    log.replaceChildren(
      ...state.actions
        .map((a, n) =>
          a.kind === "weigh"
            ? weighingRow(a.left, a.right, weigh(weights, a.left, a.right), n + 1)
            : answerRow(a.weights, isCorrect(a.weights, weights), n + 1),
        )
        .reverse(),
      ...clues.map((c) => weighingRow(c.left, c.right, weigh(weights, c.left, c.right), "Clue")).reverse(),
    );

    // Once it's over, the host's results sheet speaks for Mewtex.
    message.hidden = over;
    if (over) message.textContent = "";
    else if (mode === "answer" && remaining <= WRONG_ANSWER_COST) {
      message.textContent = "Careful: a wrong answer now uses up your last tries.";
    } else if (wrongAnswer) {
      message.textContent = `Wrong: at least one weight is off. That cost ${WRONG_ANSWER_COST} tries.`;
    } else if (weighed !== null) {
      const said = weighingText(onLeft, onRight, weighed);
      message.textContent = `${said[0]!.toUpperCase()}${said.slice(1)}. Change the pans to weigh again.`;
    } else if (building) message.textContent = "Tap shapes to move them between pans, then Weigh.";
    else if (state.actions.length > 0) message.textContent = "Tap a shape to put it on a pan.";
    else {
      const opening: string[] = [];
      if (clues.length > 0) {
        const what = clues.map((c) => weighingText(c.left, c.right, weigh(weights, c.left, c.right))).join("; ");
        opening.push(`Free clue: ${what}.`);
      }
      if (limit < maxTries) opening.push(`You have ${limit} tries.`);
      if (opening.length < 2) opening.push("Tap a shape to put it on a pan.");
      message.textContent = opening.join(" ");
    }

    reveal.hidden = !over;
    if (over) {
      reveal.replaceChildren(revealCard({ title: "The secret weights", weights, guess: lastAnswer(state), note: revealNote() }));
    }
  }

  function revealNote(): string {
    const { weighings, wrongAnswers } = progress(state, puzzle, maxTries);
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    return `You made ${plural(weighings, "weighing", "weighings")} and ${plural(wrongAnswers, "wrong answer", "wrong answers")}.`;
  }

  render();

  const restored = resultOf(state, puzzle, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Tip the Scale received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.maxTries);
    // Anything saved after the game ended doesn't count.
    state.actions = state.actions.slice(0, progress(state, init.puzzle, init.maxTries).played);
    if (state.actions.length === 0) {
      await showIntro({ ...introFor(triesFor(init.puzzle, init.maxTries)), puzzleNumber: init.puzzleNumber });
    }
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
