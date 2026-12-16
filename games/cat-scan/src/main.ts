import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  answer,
  bit,
  Board,
  indexes,
  isValidPuzzle,
  popcount,
  position,
  type Puzzle,
  restoreState,
  resultOf,
  type State,
  statusOf,
  steps,
} from "./logic";
import "./style.css";
import { cardView, type ChipView, GRADE_HELP, groupRow, reviewRow } from "./view";

const app = document.getElementById("app")!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const board = new Board(puzzle);
  const { cards, questions } = puzzle;
  const hidden = cards[board.target]!;
  let selected: number | null = null;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const lives = createLives(maxTries);
  top.appendChild(lives.node);

  const grid = el("ul", "board");
  grid.setAttribute("aria-label", "The board");
  const cardViews = cards.map((c) => {
    const v = cardView(c);
    grid.appendChild(v.node);
    return v;
  });

  const bar = el("div", "status-bar");
  const message = bar.appendChild(el("p", "kit-message readout"));
  message.setAttribute("aria-live", "polite");
  const runButton = bar.appendChild(onTap("Run scan", "kit-btn primary run", run));

  const scans = el("div", "scans");
  const chipViews: ChipView[] = [];
  for (const group of board.groups) {
    const members = questions.flatMap((q, i) => (q.group === group ? [i] : []));
    const row = groupRow(group, members.map((i) => questions[i]!), (q) => pick(questions.indexOf(q)));
    members.forEach((i, k) => (chipViews[i] = row.chips[k]!));
    scans.appendChild(row.node);
  }

  const review = el("section", "review");
  review.setAttribute("aria-label", "Your result");

  app.replaceChildren(top, grid, bar, scans, review);

  function pick(q: number) {
    if (statusOf(board, state, maxTries) !== "playing") return;
    selected = selected === q ? null : q;
    render();
  }

  function finish() {
    const r = resultOf(board, state, maxTries);
    client.complete({
      outcome: r.outcome,
      tries: r.tries,
      shareBody: r.shareBody,
      scoreLabel: r.scoreLabel,
      score: r.score,
      perfect: r.perfect,
    });
  }

  function run() {
    if (selected === null) return;
    const { mask, locked } = position(board, state);
    if (!board.allowed(mask, locked, selected) || statusOf(board, state, maxTries) !== "playing") return;
    state.asked = [...state.asked, questions[selected]!.id];
    selected = null;
    client.saveState({ asked: [...state.asked] });
    client.reportGuess(state.asked.length);
    render();
    if (statusOf(board, state, maxTries) !== "playing") setTimeout(finish, 900);
  }

  const names = (mask: number) => indexes(mask).map((i) => cards[i]!.name);

  function renderReview() {
    const r = resultOf(board, state, maxTries);
    const title = el("h2", "review-title", r.scoreLabel);
    const sub = el("p", "review-sub", `Par ${board.par}: the fewest scans that always corner the hidden film, whichever it is.`);
    const mine = el("ol", "review-list");
    mine.setAttribute("aria-label", "Your scans");
    steps(board, state.asked).forEach((s, n) => {
      mine.appendChild(reviewRow(n + 1, questions[s.question]!, s.said, names(s.before & ~s.after), popcount(s.after), s.grade));
    });
    const route = el("ol", "review-list");
    route.setAttribute("aria-label", "Mewtex's route");
    let mask = (1 << cards.length) - 1;
    board.route().forEach((q, n) => {
      const after = board.after(mask, q);
      route.appendChild(reviewRow(n + 1, questions[q]!, board.targetSays(q), names(mask & ~after), popcount(after), null));
      mask = after;
    });
    const film = `${hidden.name} (${hidden.facts.year}), ${hidden.facts.minutes} min, directed by ${hidden.facts.director}.`;
    review.replaceChildren(
      title,
      sub,
      el("h3", "review-h", "Your scans"),
      mine,
      el("p", "review-help", GRADE_HELP),
      el("h3", "review-h", `Mewtex's route in ${board.par}`),
      route,
      el("p", "review-film", `The hidden film: ${film}`),
      el("p", "review-source", `Facts from Wikidata (${hidden.id}), CC0.`),
    );
  }

  function render() {
    const { mask, locked } = position(board, state);
    const status = statusOf(board, state, maxTries);
    const over = status !== "playing";
    const asked = new Map(state.asked.map((id) => {
      const q = board.questionIndex(id);
      return [q, board.targetSays(q)] as const;
    }));
    const q = selected;

    cardViews.forEach((v, i) => {
      const standing = (mask & bit(i)) !== 0;
      const isTarget = i === board.target;
      const cardState = over && isTarget ? (status === "won" ? "found" : "revealed") : standing ? "standing" : "out";
      const preview = !over && standing && q !== null ? answer(cards[i]!, questions[q]!.test) : null;
      v.set(cardState, preview);
    });

    chipViews.forEach((chip, i) => {
      const said = asked.get(i);
      if (said !== undefined) chip.set(said ? "yes" : "no");
      else if (locked & (board.groupBit[i] ?? 0)) chip.set("locked");
      else if (!board.useful(mask, i)) chip.set("useless");
      else chip.set(i === q ? "selected" : "ready");
    });

    runButton.disabled = over || q === null;
    lives.update(maxTries - state.asked.length);
    scans.hidden = over;
    runButton.hidden = over;
    review.hidden = !over;
    if (over) renderReview();

    const last = state.asked.length ? board.questionIndex(state.asked[state.asked.length - 1]!) : -1;
    const left = popcount(mask);
    if (status === "won") message.textContent = `${pickLine("won", puzzleNumber)} You cornered ${hidden.name}.`;
    else if (status === "lost") {
      const why = state.asked.length < maxTries ? ` No scan left could split the last ${left}.` : "";
      message.textContent = `${pickLine("lost", puzzleNumber)}${why} It was ${hidden.name}.`;
    } else if (q !== null) {
      const yes = popcount(mask & (board.yes[q] ?? 0));
      message.textContent = `${questions[q]!.text} Yes ${yes}, no ${left - yes}.`;
    } else if (last >= 0) {
      const said = board.targetSays(last);
      message.textContent = `Mewtex says ${said ? "yes" : "no"}. ${left} left. Pick the next scan.`;
    } else message.textContent = "Tap a scan to preview how it splits the board.";
  }

  render();

  if (statusOf(board, state, maxTries) !== "playing") finish();
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Cat Scan received an invalid puzzle.");
      return;
    }
    const board = new Board(init.puzzle);
    const state = restoreState(init.savedState, board, init.maxTries);
    if (state.asked.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
