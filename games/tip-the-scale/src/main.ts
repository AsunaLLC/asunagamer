import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  isCorrect,
  isValidAnswer,
  isValidPuzzle,
  isValidWeighing,
  lastAnswer,
  MAX_WEIGHT,
  progress,
  type Puzzle,
  restoreState,
  resultOf,
  scoreFor,
  SHAPE_COUNT,
  type State,
  type Tilt,
  weigh,
  WRONG_ANSWER_COST,
} from "./logic";
import "./style.css";
import { answerRow, createScale, revealCard, shapeIcon, shapeName, tabIcon, tiltText, weighingRow } from "./view";

type Place = "off" | "left" | "right";

const app = document.getElementById("app")!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const { weights } = puzzle;
  let places: Place[] = Array(SHAPE_COUNT).fill("off");
  let picks: (number | null)[] = Array(SHAPE_COUNT).fill(null);
  let mode: "weigh" | "answer" = "weigh";

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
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
  weighRow.appendChild(onTap("Clear", "kit-btn", () => {
    places = places.map(() => "off");
    render();
  }));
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

  const lives = createLives(maxTries);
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
    client.reportGuess(progress(state, puzzle, maxTries).used);
    render();
    const result = resultOf(state, puzzle, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  function doWeigh() {
    const left = onPan("left");
    const right = onPan("right");
    if (!isValidWeighing(left, right)) return flash("Put at least one shape on each pan.");
    // Empty the pans so the scale keeps showing this result until the next setup.
    places = places.map(() => "off");
    act({ kind: "weigh", left, right });
  }

  function doAnswer() {
    if (!isValidAnswer(picks)) return flash("Give every shape a different weight.");
    act({ kind: "answer", weights: [...picks] as number[] });
  }

  function flash(text: string) {
    message.textContent = text;
    setTimeout(() => {
      if (message.textContent === text) render();
    }, 1600);
  }

  function lastWeighing(): { left: number[]; right: number[]; tilt: Tilt } | null {
    for (let i = state.actions.length - 1; i >= 0; i--) {
      const a = state.actions[i];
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
    const last = state.actions[state.actions.length - 1];

    // The scale shows what you're setting up, or else the last result.
    if (building && !over) scale.set(onLeft, onRight, "level");
    else {
      const lw = lastWeighing();
      scale.set(lw?.left ?? [], lw?.right ?? [], lw?.tilt ?? "level");
    }

    trayButtons.forEach((b, i) => {
      const p = places[i] ?? "off";
      b.className = `tray-shape ${p}`;
      b.querySelector(".badge")!.textContent = p === "left" ? "L" : p === "right" ? "R" : "";
      b.setAttribute("aria-label", `${shapeName(i)}: ${p === "off" ? "off the scale" : `on the ${p} pan`}`);
      b.disabled = over;
    });
    weighButton.disabled = over || onLeft.length === 0 || onRight.length === 0;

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

    lives.update(maxTries - used);
    const remaining = maxTries - used;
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
    );

    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = pickLine("lost", puzzleNumber);
    else if (building) message.textContent = "Tap shapes to move them between pans.";
    else if (mode === "answer" && maxTries - used <= WRONG_ANSWER_COST) {
      message.textContent = "Careful: a wrong answer now uses up your last tries.";
    } else if (last?.kind === "weigh") message.textContent = `Weighed: ${tiltText(weigh(weights, last.left, last.right))}.`;
    else if (last?.kind === "answer") {
      message.textContent = `Wrong: at least one weight is off. That cost ${WRONG_ANSWER_COST} tries.`;
    } else message.textContent = "Tap a shape to put it on a pan.";

    reveal.hidden = !over;
    if (over) {
      const perfect = status === "won" && scoreFor(used, maxTries) === 100;
      const title = perfect ? "Purrfect balance!" : status === "won" ? "You found every weight" : "Mewtex's secret weights";
      reveal.replaceChildren(revealCard({ title, weights, guess: lastAnswer(state), note: revealNote() }));
    }
  }

  function revealNote(): string {
    const { weighings, wrongAnswers, used } = progress(state, puzzle, maxTries);
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    const parts = [plural(weighings, "weighing", "weighings"), plural(wrongAnswers, "wrong answer", "wrong answers")];
    return `${parts.join(", ")}: ${plural(used, "try", "tries")} used.`;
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
    if (state.actions.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
