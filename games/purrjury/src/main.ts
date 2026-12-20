import { createLives, el, introButton, landInTurn, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  accuse,
  answerOf,
  isValidPuzzle,
  knownClues,
  type Notes,
  pawsFor,
  type Puzzle,
  restoreState,
  resultOf,
  sniff,
  sniffProblem,
  type State,
  statusOf,
} from "./logic";
import "./style.css";
import { createCase } from "./view";

const app = document.getElementById("app")!;

function start(p: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let notes: Notes = state.notes ?? { lying: p.cats.map(() => null), culprit: null };
  let armed = false;
  const paws = pawsFor(p, maxTries);

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");
  /** Screen readers hear a line again only when it changes; the lives left ride along unseen. */
  const say = (text: string, unseen = "") => {
    if (message.textContent === text + unseen) return;
    message.replaceChildren(text);
    if (unseen) message.appendChild(el("span", "purrjury-sr", unseen));
  };
  const scene = el("p", "scene", p.scene);

  const board = createCase(p, {
    mark(cat, lying) {
      if (over()) return;
      notes = { ...notes, lying: notes.lying.map((x, i) => (i === cat ? (x === lying ? null : lying) : x)) };
      changed();
    },
    culprit(cat) {
      if (over()) return;
      notes = { ...notes, culprit: notes.culprit === cat ? null : cat };
      changed();
    },
    sniff(clue) {
      if (over()) return;
      const problem = sniffProblem(state, p, maxTries, clue);
      if (problem === "paws") return flash("No sniffs left: Mewtex keeps your last paw for the verdict.");
      if (problem) return;
      state = { ...sniff(state, p, maxTries, clue), notes };
      armed = false;
      playSound("reveal");
      client.saveState(state);
      client.reportGuess(state.sniffs.length);
      const there = p.clues[clue]!.there;
      const left = paws - state.sniffs.length;
      const lost = document.activeElement === document.body || document.activeElement === board.sniffs[clue];
      render(`${there ? "There's" : "No"} ${p.clues[clue]!.text}${there ? "!" : ". Not a whisker of it."}`, ` ${left} ${left === 1 ? "life" : "lives"} left.`);
      // The Sniff button gives way to the finding: keep keyboard and screen reader focus on that clue.
      if (lost) board.clueNode.children[clue]?.querySelector<HTMLElement>(".found")?.focus({ preventScroll: true });
    },
  });
  const clueArea = el("div", "clue-area");
  clueArea.append(el("h2", "section", "Clues to sniff"), board.clueNode);
  const accuseButton = onTap("Accuse", "kit-btn primary accuse", tryAccuse);
  const lives = createLives(paws);
  app.replaceChildren(top, scene, board.node, clueArea, accuseButton, lives.node);

  const over = () => statusOf(state, p) !== "playing";
  const ready = () => notes.culprit !== null && notes.lying.every((x) => x !== null);

  function changed() {
    armed = false;
    state = { ...state, notes };
    client.saveState(state);
    render();
  }

  function tryAccuse() {
    if (over()) return;
    if (!ready()) return flash("Mark every cat truthful or lying, and pick who did it.");
    if (!armed) {
      armed = true;
      render();
      return flash("Tap Accuse again to close the case. You only get one verdict.");
    }
    const liars = notes.lying.reduce((m, x, i) => m | (x ? 1 << i : 0), 0);
    state = { ...accuse(state, p, { culprit: notes.culprit!, liars }), notes };
    client.saveState(state);
    client.reportGuess(Math.min(maxTries, state.sniffs.length + 1));
    render();
    const result = resultOf(state, p, maxTries);
    if (!result) return;
    // The verdict: each cat's card lands in turn, right calls sealed, the culprit last.
    const a = answerOf(p);
    const order = p.cats.map((_, i) => i).filter((i) => i !== a.culprit).concat(a.culprit);
    void landInTurn(
      order.map((i) => {
        const lying = ((a.liars >> i) & 1) === 1;
        const ok = notes.lying[i] === lying && (notes.culprit === i) === (a.culprit === i);
        return { el: board.cats[i]!, kind: ok ? "hit" : "miss" } as const;
      }),
      220,
    ).then(() => setTimeout(() => client.complete(result), 300));
  }

  let flashTimer = 0;
  function flash(text: string) {
    say(text);
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => render(), 2400);
  }

  function render(note?: string, unseen?: string) {
    const status = statusOf(state, p);
    const done = status !== "playing";
    const a = answerOf(p);
    board.set({
      notes,
      known: done ? knownClues(p, p.clues.map((_, i) => i)) : knownClues(p, state.sniffs),
      truth: done ? { culprit: a.culprit, lying: p.cats.map((_, i) => ((a.liars >> i) & 1) === 1) } : undefined,
      locked: done,
    });
    accuseButton.hidden = done;
    accuseButton.disabled = !ready();
    accuseButton.textContent = armed ? "Accuse: final answer" : "Accuse";
    accuseButton.classList.toggle("armed", armed);
    lives.update(paws - state.sniffs.length - (done ? 1 : 0));
    // The results sheet carries Mewtex's reaction; the review shows only the puzzle.
    message.hidden = status !== "playing";
    if (status !== "playing") return;
    if (note) say(note, unseen);
    else if (!armed) say("Truthful cats say only true things; liars only false ones. Exactly one cat did it.");
  }

  render();
  const restored = resultOf(state, p, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Purrjury received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (state.sniffs.length === 0 && !state.notes && !state.accusation) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
