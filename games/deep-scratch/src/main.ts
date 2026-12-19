import { grade } from "@purrhaps/play/grade";
import { createLives, el, introButton, showIntro, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  buildLookup,
  formatViews,
  hitsOf,
  isDeep,
  isValidPuzzle,
  judge,
  missedDeepCuts,
  pointsTable,
  pounceFor,
  type Puzzle,
  restoreState,
  scoreLabel,
  shareBody,
  type State,
  statusOf,
  summarize,
  type Verdict,
} from "./logic";
import { keyOf } from "./match";
import "./style.css";
import { answerBox, depthOf, pointsBadge, promptCard, slotRow, wrongRow } from "./view";

const app = document.getElementById("app")!;

/** Mewtex reacts to each answer by how deep it was. Picked by number, never at random. */
const QUIPS = {
  deep: ["That was not in my test cases.", "Who reads that page? You, apparently.", "Recalculating my smugness."],
  mid: ["Not bad. Not deep, either.", "Respectable. I remain unimpressed.", "Getting warmer. Still shallow."],
  surface: ["Everyone knows that one.", "Barely a scratch.", "The obvious pick. Playing it safe?"],
} as const;

const choose = (lines: readonly string[], seed: number) => lines[Math.abs(seed) % lines.length] ?? lines[0]!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const table = buildLookup(puzzle);
  const points = pointsTable(puzzle);

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));

  const card = promptCard(puzzle.prompt, puzzle.detail, puzzle.answers.length);
  // The list's prompt, and under the box how the last answer went: kept on screen with it while the phone keyboard is up.
  card.dataset.keyboardContext = "";

  // Paw icons are decoration; the text line under them says it in words.
  const bar = el("div", "status");
  const lives = createLives(maxTries);
  lives.node.setAttribute("aria-hidden", "true");
  bar.appendChild(lives.node);
  const running = bar.appendChild(el("p", "running"));
  running.setAttribute("aria-live", "polite");

  const box = answerBox(submit);
  const message = el("p", "kit-message feedback");
  message.setAttribute("aria-live", "polite");
  const quip = el("p", "quip");
  // The feedback line and Mewtex's aside on it belong together: one block, an inline apart.
  const said = el("div", "said");
  said.append(message, quip);
  said.dataset.keyboardContext = "";

  const slots = el("ol", "slots");
  slots.setAttribute("aria-label", "Your answers");
  const wrongs = el("ul", "wrongs");
  wrongs.setAttribute("aria-label", "Wrong answers");
  const tally = el("p", "review-tally");
  const review = el("section", "review");
  review.setAttribute("aria-label", "Deep cuts you missed");

  app.replaceChildren(top, card, bar, box.node, said, tally, slots, wrongs, review);

  /** The feedback line; a judged answer leads with its mark (paw right, X wrong). */
  function say(text: string, aside = "", mark?: "right" | "wrong") {
    message.replaceChildren(...(mark ? [verdictMark(mark)] : []), text);
    quip.textContent = aside ? `Mewtex: ${aside}` : "";
  }

  function feedback(v: Verdict, typed: string) {
    const seed = puzzleNumber + state.pounces.length;
    const left = maxTries - state.pounces.length;
    switch (v.kind) {
      case "hit": {
        const a = puzzle.answers[v.answer]!;
        const p = points[v.answer]!;
        const named = keyOf(typed) === keyOf(a.name) ? a.name : `Counted as ${a.name}`;
        say(`${named}: ${formatViews(a.views)} reads, +${p} points.${isDeep(p) ? " Deep cut!" : ""}`, choose(QUIPS[depthOf(p)], seed), "right");
        return;
      }
      case "wrong": {
        const o = puzzle.others[v.other]!;
        const aside = left === 1 ? pickLine("lastLife", seed) : left === 2 ? pickLine("lowLives", seed) : pickLine("watch", seed);
        say(`Wrong: ${v.fuzzy ? `read that as ${o.name}, which` : o.name} ${o.note}. That used a try.`, left > 0 ? aside : "", "wrong");
        return;
      }
      case "repeat":
        say(`You already have ${puzzle.answers[v.answer]!.name}. No try used.`);
        return;
      case "excluded": {
        const o = puzzle.others[v.other]!;
        say(`${o.name} ${o.note}. No try used.`);
        return;
      }
      case "ambiguous":
        say(`${v.names.join(" or ")}? Be more specific. No try used.`);
        return;
      case "unknown":
        say(typed.trim() ? "Mewtex doesn't recognize that name. Check the spelling? No try used." : "Type an answer first.");
    }
  }

  function submit(text: string) {
    if (statusOf(state, puzzle, maxTries) !== "playing") return;
    const verdict = judge(state, puzzle, table, text);
    const pounce = pounceFor(verdict);
    if (pounce) {
      playSound(pounce.kind === "hit" ? "correct" : "wrong");
      state.pounces.push(pounce);
      client.saveState({ pounces: state.pounces.map((p) => ({ ...p })) });
      client.reportGuess(state.pounces.length);
    }
    feedback(verdict, text);
    if (verdict.kind === "unknown" || verdict.kind === "ambiguous") box.input.select();
    else box.input.value = "";
    render(pounce?.kind === "hit");

    if (statusOf(state, puzzle, maxTries) === "playing") box.input.focus();
    else {
      box.input.blur();
      setTimeout(finish, 900);
    }
  }

  function finish() {
    const summary = summarize(state, puzzle, maxTries);
    if (summary.status === "playing") return;
    client.complete({
      ...grade({ score: summary.score, perfect: summary.perfect }),
      tries: state.pounces.length,
      shareBody: shareBody(state, puzzle, maxTries),
      scoreLabel: scoreLabel(summary),
    });
  }

  function answerLine(i: number, mine: boolean): HTMLLIElement {
    const a = puzzle.answers[i]!;
    const li = el("li", `answer-line ${depthOf(points[i]!)}${mine ? " mine" : ""}`);
    const text = li.appendChild(el("span", "answer-line-text"));
    const name = text.appendChild(el("span", "answer-line-name"));
    name.append(...(mine ? [verdictMark("right")] : []), a.name);
    text.appendChild(el("span", "answer-line-views", `${formatViews(a.views)} reads${mine ? " · yours" : ""}`));
    li.appendChild(pointsBadge(points[i]!));
    return li;
  }

  function drawReview() {
    const summary = summarize(state, puzzle, maxTries);
    const hits = hitsOf(state);
    const deep = hits.filter((i) => isDeep(points[i]!)).length;

    // The results sheet shows the score; the review only says what you did.
    const used = state.pounces.length;
    tally.textContent = `${summary.found} of ${puzzle.picks} found · ${deep} deep ${deep === 1 ? "cut" : "cuts"} · ${used} ${used === 1 ? "try" : "tries"} used`;

    const missedTitle = el("h3", "review-title", "Deep cuts you missed");
    const missed = el("ol", "answer-list");
    for (const i of missedDeepCuts(state, puzzle, 5)) missed.appendChild(answerLine(i, false));

    const all = el("details", "review-all");
    all.appendChild(el("summary", "", `All ${puzzle.answers.length} answers, least-read first`));
    const list = all.appendChild(el("ol", "answer-list"));
    const order = puzzle.answers.map((_, i) => i).sort((x, y) => puzzle.answers[x]!.views - puzzle.answers[y]!.views);
    for (const i of order) list.appendChild(answerLine(i, hits.includes(i)));

    const source = el(
      "p",
      "review-source",
      `Reads are English Wikipedia pageviews, ${puzzle.period}. ${puzzle.source ?? "List from Wikidata."}`,
    );
    review.replaceChildren(missedTitle, missed, all, source);
  }

  function render(popLast = false) {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const summary = summarize(state, puzzle, maxTries);
    const hits = hitsOf(state);

    const left = maxTries - state.pounces.length;
    lives.update(left);
    running.textContent = `${left} ${left === 1 ? "try" : "tries"} left · ${summary.earned}/${summary.maxPoints} points`;

    slots.replaceChildren(
      ...Array.from({ length: puzzle.picks }, (_, n) => {
        const i = hits[n];
        const found = i === undefined ? null : { name: puzzle.answers[i]!.name, views: puzzle.answers[i]!.views, points: points[i]! };
        const row = slotRow(n + 1, found, !over && n === hits.length);
        if (popLast && n === hits.length - 1) row.classList.add("kit-pop");
        return row;
      }),
    );
    wrongs.replaceChildren(
      ...state.pounces.flatMap((p) => {
        if (p.kind !== "wrong") return [];
        const o = puzzle.others[p.other]!;
        return [wrongRow(o.name, o.note)];
      }),
    );

    running.hidden = over;
    box.node.hidden = over;
    box.button.disabled = over;
    review.hidden = !over;
    tally.hidden = !over;
    // Mewtex's verdict lives in the results sheet; a finished game shows only its review.
    said.hidden = over;
    if (over) drawReview();
  }

  render();
  if (statusOf(state, puzzle, maxTries) === "playing") {
    if (state.pounces.length === 0) say(`Name ${puzzle.picks} answers. The less-read ones score more points.`);
    else say(`Welcome back. ${puzzle.picks - hitsOf(state).length} more to name.`);
  } else {
    finish();
  }
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Deep Scratch received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (state.pounces.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
