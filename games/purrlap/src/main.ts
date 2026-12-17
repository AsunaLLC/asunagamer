import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { errors, isValidPuzzle, ITEMS, pounce, pounceProblem, type Puzzle, restoreState, resultOf, type State, statusOf, truthOf } from "./logic";
import "./style.css";
import { createDiagram, createRows, LOOP_NAMES } from "./view";

const app = document.getElementById("app")!;

function start(p: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let draft: number[] = state.draft ? [...state.draft] : Array<number>(ITEMS).fill(-1);

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const diagram = createDiagram();
  const rows = createRows(p, toggle);
  const pounceButton = onTap("Pounce", "kit-btn primary pounce", submit);
  const lives = createLives(maxTries);
  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your pounces");
  const source = el("p", "source");
  app.replaceChildren(top, diagram.node, rows.node, pounceButton, lives.node, log, source);

  const over = () => statusOf(state, p, maxTries) !== "playing";

  function toggle(item: number, loop: number | "none") {
    if (over()) return;
    const m = draft[item]!;
    draft[item] = loop === "none" ? 0 : (m < 0 ? 0 : m) ^ (1 << loop);
    state = { ...state, draft: [...draft] };
    client.saveState(state);
    render();
  }

  function submit() {
    const problem = pounceProblem(state, p, maxTries, draft);
    if (problem === "unplaced") return flash("Sort every thing first: tap its loops, or None.");
    if (problem === "again") return flash("You pounced with exactly this before. Move something.");
    if (problem) return;
    state = pounce(state, p, maxTries, draft);
    client.saveState(state);
    client.reportGuess(state.pounces.length);
    render(true);
    const result = resultOf(state, p, maxTries);
    if (result) setTimeout(() => client.complete(result), 900);
  }

  let flashTimer = 0;
  function flash(text: string) {
    message.textContent = text;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => render(), 2200);
  }

  function render(justPounced = false) {
    const status = statusOf(state, p, maxTries);
    const done = status !== "playing";
    const truth = p.items.map(truthOf);
    const shown = done ? truth : draft;
    const last = state.pounces.at(-1);
    diagram.set(p, shown, done ? [0, 0, 0] : last && last.every((m, i) => m === draft[i]) ? errors(last, p) : undefined);
    rows.set(p, shown, done);
    if (done) {
      // In the review, mark things the last pounce had wrong.
      rows.buttons.forEach((bs, i) => bs[0]!.parentElement!.classList.toggle("missed", status === "lost" && last![i] !== truth[i]));
    }
    pounceButton.hidden = done;
    pounceButton.disabled = draft.some((m) => m < 0);
    lives.update(maxTries - state.pounces.length);
    log.replaceChildren(
      ...state.pounces
        .map((x, i) => {
          const e = errors(x, p);
          const li = el("li", `pounce${e.every((n) => n === 0) ? " right" : ""}`);
          li.append(el("b", "", `#${i + 1}`), ` ${e.map((n, r) => `${LOOP_NAMES[r]} ${n}`).join(" · ")} wrong side`);
          return li;
        })
        .reverse(),
    );
    source.hidden = !done;
    source.textContent = `Source: ${p.source}`;

    if (status === "won") message.textContent = pickLine("won", puzzleNumber);
    else if (status === "lost") message.textContent = pickLine("lost", puzzleNumber);
    else if (justPounced) {
      const e = errors(last!, p);
      message.textContent = `${e.map((n, r) => `${p.rings[r]}: ${n === 0 ? "all right" : `${n} wrong side`}`).join(". ")}.`;
    } else if (draft.some((m) => m < 0)) message.textContent = `Sort all eight: ${draft.filter((m) => m < 0).length} to go.`;
    else message.textContent = "All sorted. Pounce when you're ready.";
  }

  render();
  const restored = resultOf(state, p, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Purrlap received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (state.pounces.length === 0 && !state.draft) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
