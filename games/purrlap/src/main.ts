import { createLives, el, introButton, landInTurn, onTap, showIntro, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { errors, isValidPuzzle, ITEMS, PLACEMENTS, pounce, pounceProblem, type Puzzle, restoreState, resultOf, rightCount, type State, statusOf, truthOf, wrongLoops } from "./logic";
import "./style.css";
import { createDiagram, createReview, createRows, LOOP_NAMES } from "./view";

const app = document.getElementById("app")!;

function start(p: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let draft: number[] = state.draft ? [...state.draft] : Array<number>(ITEMS).fill(-1);
  /** The one check asks twice, so a stray tap can't spend it. */
  let armed = false;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const diagram = createDiagram();
  const rows = createRows(p, toggle);
  const pounceButton = onTap("Check", "kit-btn primary pounce", submit);
  const lives = createLives(maxTries);
  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your checks");
  const review = el("div", "review-slot");
  let marked: HTMLElement[] = [];
  const source = el("p", "source");
  app.replaceChildren(top, diagram.node, rows.node, review, pounceButton, lives.node, log, source);

  const over = () => statusOf(state, p, maxTries) !== "playing";

  function toggle(item: number, loop: number | "none") {
    if (over()) return;
    const m = draft[item]!;
    draft[item] = loop === "none" ? 0 : (m < 0 ? 0 : m) ^ (1 << loop);
    armed = false;
    state = { ...state, draft: [...draft] };
    client.saveState(state);
    render();
  }

  function submit() {
    const problem = pounceProblem(state, p, maxTries, draft);
    if (problem === "unplaced") return flash("Sort every thing first: tap its loops, or None.");
    if (problem === "again") return flash("You checked exactly this before. Move something.");
    if (problem) return;
    if (maxTries - state.pounces.length === 1 && !armed) {
      armed = true;
      return render();
    }
    armed = false;
    state = pounce(state, p, maxTries, draft);
    client.saveState(state);
    client.reportGuess(state.pounces.length);
    render(true);
    const result = resultOf(state, p, maxTries);
    if (!result) return;
    // The marking: each thing's review line lands in turn, sealed when all three loops were right.
    const last = state.pounces.at(-1)!;
    const truth = p.items.map(truthOf);
    void landInTurn(
      marked.map((li, i) => {
        const off = wrongLoops(last[i]!, truth[i]!);
        return { el: li, kind: off === 0 ? "hit" : off === 1 ? "near" : "miss" } as const;
      }),
      160,
    ).then(() => setTimeout(() => client.complete(result), 300));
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
    // While playing the diagram is the player's sort, with each loop's count once it has been checked.
    // Finished, it is the answer, with no counts: the review lists the check against it, thing by thing.
    diagram.set(p, shown, !done && last && last.every((m, i) => m === draft[i]) ? errors(last, p) : undefined, done ? "The answer" : "Your sort");
    rows.set(p, shown, done);
    rows.node.hidden = done;
    if (done && !review.firstChild) {
      const allRight = last!.every((m, i) => m === truth[i]);
      const title = allRight ? "Your check: every pick right" : state.pounces.length > 1 ? "Your last check against the answer" : "Your check against the answer";
      const r = createReview(p, last!, truth, title);
      review.appendChild(r.node);
      marked = r.rows;
    }
    pounceButton.hidden = done;
    pounceButton.disabled = draft.some((m) => m < 0);
    pounceButton.textContent = armed ? "Check: final answer" : "Check";
    pounceButton.classList.toggle("armed", armed);
    lives.update(maxTries - state.pounces.length);
    log.replaceChildren(
      ...state.pounces
        .map((x) => {
          const e = errors(x, p);
          const li = el("li", `pounce${e.every((n) => n === 0) ? " right" : ""}`);
          if (e.every((n) => n === 0)) li.append(verdictMark("right"), " ");
          li.append(el("b", "", `${rightCount(x, p)}/${PLACEMENTS} right`), ` · ${e.map((n, r) => `${LOOP_NAMES[r]} ${n}`).join(" · ")} on the wrong side`);
          return li;
        })
        .reverse(),
    );
    source.hidden = !done;
    source.textContent = `Source: ${p.source}`;

    // The results sheet carries Mewtex's reaction; the review shows only the puzzle.
    message.hidden = status !== "playing";
    if (status !== "playing") return;
    if (justPounced) {
      const e = errors(last!, p);
      message.textContent = `Not yet. On the wrong side: ${e.map((n, r) => `${LOOP_NAMES[r]} ${n}`).join(", ")}. Move things and check again.`;
    } else if (draft.some((m) => m < 0)) message.textContent = `Sort all eight: ${draft.filter((m) => m < 0).length} to go.`;
    else if (armed) message.textContent = "You only check once. Tap Check again to lock it in.";
    else message.textContent = "All eight placed. Look over each one, then check: you only get one.";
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
