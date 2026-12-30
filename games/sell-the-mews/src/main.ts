import { el, introButton, onTap, showIntro, verdictList } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO, LEGACY_INTRO } from "./demo";
import {
  analyse,
  CHAPTERS,
  dollars,
  finalMoney,
  headlineMonths,
  isFinished,
  isValidPuzzle,
  moneySeries,
  monthName,
  isLegacy,
  LEGACY_MAX_MOVES,
  movesLeft,
  movesUsed,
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
import { drawChart, headlineCard, moneyLine, moveRow, movesPips, type MoveKind, playedRow, positionBadge } from "./view";

const app = document.getElementById("app")!;
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Where a headline came from, for the credits: a Wikipedia article's title, or a news site's name. */
function sourceName(url: string): string {
  const wiki = /^https:\/\/en\.wikipedia\.org\/wiki\/([^#?]+)/.exec(url);
  if (wiki) {
    try {
      return `Wikipedia: ${decodeURIComponent(wiki[1]!).replace(/_/g, " ")}`;
    } catch {
      return `Wikipedia: ${wiki[1]}`;
    }
  }
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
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
  top.appendChild(introButton({ ...(isLegacy(puzzle) ? LEGACY_INTRO : INTRO), puzzleNumber }));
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
  const positionWord = (holding: boolean) => (holding ? "You own the stock" : "You're in cash");

  /** The chart's spoken summary: the months shown so far, with where the price started, ended and peaked. */
  function chartLabel(lead: string, through: number): string {
    const shown = puzzle.close.slice(0, through + 1);
    const prices = through > 0 ? `, ${dollars(shown[0]!)} at the start, ${dollars(shown[through]!)} now; high ${dollars(Math.max(...shown))}, low ${dollars(Math.min(...shown))}` : `, ${dollars(shown[0]!)} at the start`;
    return `${lead}${prices}.`;
  }

  const kindAt = (i: number): MoveKind => ((movesUsed(state) + i) % 2 === 0 ? "sell" : "buy");

  function toggle(i: number) {
    if (picks.includes(i)) {
      picks = picks.filter((x) => x !== i);
      playSound("deselect");
    } else {
      if (picks.length >= movesLeft(state, puzzle)) return;
      picks = [...picks, i].sort((a, b) => a - b);
      playSound("select");
    }
    render(i);
    live.textContent = play.querySelector(".status")?.textContent ?? "";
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
    live.textContent = `${recap} Chapter ${nc + 1} of ${CHAPTERS}. ${positionWord(movesUsed(state) % 2 === 0)}.`;
    // Keyboard and screen reader players land on the new chapter; its heading takes focus without a ring.
    if (hadFocus) play.querySelector<HTMLElement>(".chapter-title")?.focus({ preventScroll: true });
    revealInPage(play.getBoundingClientRect().top, (play.querySelector(".chart") ?? play).getBoundingClientRect().bottom);
  }

  /** The close two months after a headline, once the player has seen it. */
  function afterOf(m: number, through: number): number | undefined {
    const later = Math.min(m + 2, puzzle.close.length - 1);
    return later <= through ? puzzle.close[later] : undefined;
  }

  /** Money at month m: the player's (plan so far) or holding all along. */
  function finalMoneyAt(s: State, m: number, hold: boolean): number {
    return moneySeries(puzzle, hold ? [] : planOf(s, puzzle))[m]!;
  }

  function render(focus?: number) {
    const c = state.chapters.length;
    const through = revealedThrough(state, puzzle);
    const plan = planOf(state, puzzle);
    play.replaceChildren();

    const head = play.appendChild(el("div", "chapter-head"));
    const from = puzzle.months[c * span]!;
    const to = puzzle.months[(c + 1) * span - 1]!;
    const title = head.appendChild(el("h2", "chapter-title"));
    title.tabIndex = -1;
    title.append(el("span", "", `Chapter ${c + 1} of ${CHAPTERS}`), el("span", "chapter-dates", `${monthName(from)} to ${monthName(to)}`));
    const left = movesLeft(state, puzzle);
    head.appendChild(isLegacy(puzzle) ? movesPips(left - picks.length, LEGACY_MAX_MOVES) : positionBadge(movesUsed(state) % 2 === 0));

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
    const holding = movesUsed(state) % 2 === 0;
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
          past.appendChild(playedRow(h, puzzle.close[m]!, n < 0 ? null : n % 2 === 0 ? "sell" : "buy", afterOf(m, through)));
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
    const names = [...new Set(flat.map((h) => sourceName(h.source)))];
    const wiki = names.some((n) => n.startsWith("Wikipedia: ")) ? " Wikipedia text is CC BY-SA 4.0." : "";
    credits.appendChild(el("p", "", `Headlines are our own summaries of dated reports from: ${names.join("; ")}.${wiki}`));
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
    if (state.chapters.length === 0) await showIntro({ ...(isLegacy(init.puzzle) ? LEGACY_INTRO : INTRO), puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
