import { el, introButton, onTap, showIntro, verdictList } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  analyse,
  CHAPTERS,
  dollars,
  finalMoney,
  headlineMonths,
  isFinished,
  isValidPuzzle,
  MAX_MOVES,
  moneySeries,
  monthName,
  movesLeft,
  planOf,
  playChapter,
  type Puzzle,
  restoreState,
  resultOf,
  revealedThrough,
  reviewMoves,
  type State,
} from "./logic";
import "./style.css";
import { drawChart, headlineCard, moneyLine, moveRow, movesPips, type MoveKind, playedRow } from "./view";

const app = document.getElementById("app")!;
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** "Apple's" style article titles from Wikipedia links, for the credits. */
function articleTitle(url: string): string {
  const path = url.replace(/^https:\/\/en\.wikipedia\.org\/wiki\//, "").split("#")[0] ?? url;
  try {
    return decodeURIComponent(path).replace(/_/g, " ");
  } catch {
    return path;
  }
}

function start(puzzle: Puzzle, puzzleNumber: number, initial: State, client: GameClient<State>) {
  const months = headlineMonths(puzzle);
  const span = puzzle.months.length / CHAPTERS;
  let state = initial;
  let picks: number[] = [];
  let animateFrom: number | undefined;
  let recap = "";
  let completed = false;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const story = top.appendChild(el("div", "story"));
  story.appendChild(el("h1", "company", puzzle.company));
  story.appendChild(el("p", "window", `${monthName(puzzle.months[0]!)} to ${monthName(puzzle.months.at(-1)!)}`));

  const play = el("section", "play");
  play.setAttribute("aria-label", "Plan your moves");
  const review = el("section", "review");
  review.setAttribute("aria-label", "Results review");
  review.hidden = true;
  app.replaceChildren(top, play, review);
  // One polite region for plans and chapter outcomes; the visible status line is redrawn with the board.
  const live = document.body.appendChild(el("div", "stm-sr"));
  live.setAttribute("role", "status");
  const movesWord = (n: number) => `${n} ${n === 1 ? "move" : "moves"} left`;

  /** The chart's spoken summary: the months shown so far, with where the price started, ended and peaked. */
  function chartLabel(lead: string, through: number): string {
    const shown = puzzle.close.slice(0, through + 1);
    const prices = through > 0 ? `, ${dollars(shown[0]!)} at the start, ${dollars(shown[through]!)} now; high ${dollars(Math.max(...shown))}, low ${dollars(Math.min(...shown))}` : `, ${dollars(shown[0]!)} at the start`;
    return `${lead}${prices}.`;
  }

  const kindAt = (i: number): MoveKind => ((MAX_MOVES - movesLeft(state) + i) % 2 === 0 ? "sell" : "buy");

  function toggle(i: number) {
    if (picks.includes(i)) {
      picks = picks.filter((x) => x !== i);
      playSound("deselect");
    } else {
      if (picks.length >= movesLeft(state)) return;
      picks = [...picks, i].sort((a, b) => a - b);
      playSound("select");
    }
    render(i);
    live.textContent = `${play.querySelector(".status")?.textContent ?? ""} ${movesWord(movesLeft(state) - picks.length)}.`;
  }

  function playIt() {
    const next = playChapter(state, puzzle, picks);
    if (!next) return;
    const hadFocus = play.contains(document.activeElement);
    const before = revealedThrough(state, puzzle);
    const holdBefore = finalMoneyAt(state, before, true);
    const youBefore = finalMoneyAt(state, before, false);
    state = next;
    picks = [];
    client.saveState(state);
    client.reportGuess(state.chapters.length, { livesLeft: null });
    const through = revealedThrough(state, puzzle);
    const you = finalMoneyAt(state, through, false);
    const hold = finalMoneyAt(state, through, true);
    const c = state.chapters.length;
    recap = `Chapter ${c}: you went from ${dollars(youBefore)} to ${dollars(you)}; holding went from ${dollars(holdBefore)} to ${dollars(hold)}.`;
    playSound(you / youBefore >= hold / holdBefore - 1e-9 ? "correct" : "wrong");
    animateFrom = reducedMotion() ? undefined : before;
    if (isFinished(state)) {
      live.textContent = `${recap} The story is over.`;
      finish();
      if (hadFocus) review.querySelector<HTMLElement>(".review-title")?.focus({ preventScroll: true });
      return;
    }
    render();
    const nc = state.chapters.length;
    live.textContent = `${recap} Chapter ${nc + 1} of ${CHAPTERS}. ${movesWord(movesLeft(state))}.`;
    // Keyboard and screen reader players land on the new chapter; its heading takes focus without a ring.
    if (hadFocus) play.querySelector<HTMLElement>(".chapter-title")?.focus({ preventScroll: true });
    revealInPage(play.getBoundingClientRect().top, (play.querySelector(".chart") ?? play).getBoundingClientRect().bottom);
  }

  /** Money at month m: the player's (plan so far) or holding all along. */
  function finalMoneyAt(s: State, m: number, hold: boolean): number {
    return moneySeries(puzzle, hold ? [] : planOf(s, puzzle))[m]!;
  }

  function render(focus?: number) {
    const c = state.chapters.length;
    const through = revealedThrough(state, puzzle);
    const plan = planOf(state, puzzle);
    const left = movesLeft(state);
    play.replaceChildren();

    const head = play.appendChild(el("div", "chapter-head"));
    const from = puzzle.months[c * span]!;
    const to = puzzle.months[(c + 1) * span - 1]!;
    const title = head.appendChild(el("h2", "chapter-title"));
    title.tabIndex = -1;
    title.append(el("span", "", `Chapter ${c + 1} of ${CHAPTERS}`), el("span", "chapter-dates", `${monthName(from)} to ${monthName(to)}`));
    head.appendChild(movesPips(left - picks.length, MAX_MOVES));

    play.appendChild(
      drawChart(
        puzzle,
        { through, plan, upcoming: { months: months[c]!, picked: picks }, animateFrom, until: (c + 1) * span - 1 },
        chartLabel(`${puzzle.company} share price so far, through ${monthName(puzzle.months[through]!)}`, through),
      ),
    );
    animateFrom = undefined;
    play.appendChild(moneyLine(finalMoneyAt(state, through, false), finalMoneyAt(state, through, true)));
    if (recap) play.appendChild(el("p", "recap", recap));

    const status = play.appendChild(el("p", "kit-message status"));
    const holding = (MAX_MOVES - left) % 2 === 0;
    if (picks.length) {
      const words = picks.map((i, n) => `${kindAt(n) === "sell" ? "sell" : "buy back"} in ${monthName(puzzle.chapters[c]![i]!.month)}`);
      status.textContent = `Your plan: ${words.join(", then ")}. Tap Play chapter when ready.`;
    } else if (left === 0) status.textContent = "No moves left. Tap Play chapter to watch it play out.";
    else if (holding) status.textContent = "You own the stock. Tap a headline to sell on it, or play the chapter without moving.";
    else status.textContent = "You're in cash. Tap a headline to buy back on it, or play the chapter without moving.";

    const list = play.appendChild(el("div", "headlines"));
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", `Chapter ${c + 1} headlines`);
    puzzle.chapters[c]!.forEach((h, i) => {
      const at = picks.indexOf(i);
      const card = list.appendChild(headlineCard(h, i + 1, at >= 0 ? kindAt(at) : null));
      card.dataset.index = String(i);
      card.disabled = at < 0 && picks.length >= left;
      card.addEventListener("click", () => toggle(i));
    });
    play.appendChild(onTap(c === CHAPTERS - 1 ? "Play the last chapter" : "Play chapter", "kit-btn primary wide play-button", playIt));

    if (c > 0) {
      play.appendChild(el("h3", "so-far", "The story so far"));
      const past = play.appendChild(el("ol", "played-list"));
      for (let pc = 0; pc < c; pc++) {
        puzzle.chapters[pc]!.forEach((h, i) => {
          const m = months[pc]![i]!;
          const n = plan.indexOf(m);
          past.appendChild(playedRow(h, puzzle.close[m]!, n < 0 ? null : n % 2 === 0 ? "sell" : "buy"));
        });
      }
    }
    if (focus !== undefined) (list.querySelector(`[data-index="${focus}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
  }

  function report() {
    const result = resultOf(state, puzzle);
    if (!result || completed) return;
    completed = true;
    client.complete(result);
  }

  function finish() {
    play.hidden = true;
    renderReview();
    review.hidden = false;
    if (animateFrom !== undefined) setTimeout(report, 900);
    else report();
  }

  /** The story against the truth. The host's results sheet owns the score, tier and Mewtex's reaction. */
  function renderReview() {
    const a = analyse(puzzle);
    const plan = planOf(state, puzzle);
    review.replaceChildren();
    review.appendChild(el("h2", "review-title", "How the story went")).tabIndex = -1;
    review.appendChild(
      drawChart(puzzle, { through: puzzle.months.length - 1, plan, best: a.bestPlan, animateFrom }, chartLabel(`${puzzle.company} share price, ${monthName(puzzle.months[0]!)} to ${monthName(puzzle.months.at(-1)!)}`, puzzle.months.length - 1)),
    );
    animateFrom = undefined;
    const legend = review.appendChild(el("p", "legend"));
    legend.append(el("span", "key held", "Shaded: you held the stock"), el("span", "key ghost", "Rings: the best run's moves"));

    const totals = review.appendChild(el("p", "money totals"));
    totals.append(
      el("span", "", "You: "),
      el("b", "", dollars(finalMoney(puzzle, plan))),
      el("span", "sep", " · "),
      el("span", "", "Holding: "),
      el("b", "", dollars(a.hold)),
      el("span", "sep", " · "),
      el("span", "", "Best run: "),
      el("b", "", dollars(a.best)),
    );
    const bestWords = a.bestPlan.map((m, i) => `${i % 2 === 0 ? "sell" : "buy back"} ${monthName(puzzle.months[m]!)}`).join(", ");
    review.appendChild(el("p", "best-line", `The best run: ${bestWords}.`));
    review.appendChild(el("p", "chance-line", `Random moves on this story end with up to ${a.chancePercent}% of the best run's money. Beat that to clear it; ${a.goodPercent}% is Good.`));

    review.appendChild(el("h3", "review-sub", "Your moves"));
    const flat = puzzle.chapters.flat();
    const all = months.flat();
    if (plan.length === 0) review.appendChild(el("p", "none", "You held the stock the whole way."));
    else {
      const list = review.appendChild(verdictList("Your moves"));
      list.classList.add("moves-review");
      for (const r of reviewMoves(puzzle, plan)) list.appendChild(moveRow(puzzle, flat[all.indexOf(r.month)]!, r));
    }

    review.appendChild(el("h3", "review-sub", "Every headline"));
    const past = review.appendChild(el("ol", "played-list"));
    flat.forEach((h, i) => {
      const n = plan.indexOf(all[i]!);
      past.appendChild(playedRow(h, puzzle.close[all[i]!]!, n < 0 ? null : n % 2 === 0 ? "sell" : "buy"));
    });

    const credits = review.appendChild(el("div", "source"));
    credits.appendChild(el("p", "", `Prices: ${puzzle.priceSource}. Dividends left out.`));
    const titles = [...new Set(flat.map((h) => articleTitle(h.source)))];
    credits.appendChild(el("p", "", `Headlines are our summaries of these Wikipedia articles (CC BY-SA 4.0): ${titles.join("; ")}.`));
    credits.appendChild(el("p", "", "A history puzzle, not investment advice."));
  }

  if (isFinished(state)) finish();
  else render();
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Sell the Mews received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle);
    if (state.chapters.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
