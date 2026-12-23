import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, playSound, revealInPage } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { formatViews } from "./chart";
import { formatDate } from "./dates";
import { INTRO } from "./demo";
import {
  applyAnswer,
  currentGraph,
  decoyOf,
  GRAPHS,
  graphPoints,
  isRight,
  isValidPuzzle,
  MAX_ANSWERS,
  type Progress,
  progressOf,
  type Puzzle,
  restoreState,
  resultOf,
  type State,
  TRIES_PER_GRAPH,
  triesLeft,
  windowEnd,
} from "./logic";
import "./style.css";
import { createChart, letter, markIcon, notesList, progressSteps, subjectButton } from "./view";

const app = document.getElementById("app")!;
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const triesText = (left: number) => `${left} ${left === 1 ? "try" : "tries"} left`;
const pointsText = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;

function flashClass(node: HTMLElement, name: string) {
  if (reducedMotion()) return;
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
}

function andList(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function start(puzzle: Puzzle, puzzleNumber: number, initial: State, client: GameClient<State>) {
  const { graphs, subjects, source } = puzzle;
  let state = initial;
  let progress = progressOf(state, puzzle);
  // The graph on screen: the one being answered, or a settled one whose story is showing until Next.
  let viewing = currentGraph(progress) ?? GRAPHS - 1;
  let pick: number | null = null;
  let zoom = false;
  let note = "";
  let completed = false;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  // Each graph has its own tries, shown with its question. Paw icons for the look; the text says it plainly.
  const tries = el("div", "tries");
  const lives = createLives(TRIES_PER_GRAPH);
  lives.node.setAttribute("aria-hidden", "true");
  tries.appendChild(lives.node);
  const triesLine = tries.appendChild(el("p", "tries-left"));
  const message = el("p", "kit-message");
  message.setAttribute("aria-live", "polite");

  const play = el("section", "play");
  play.setAttribute("aria-label", "Match the graphs");
  const steps = progressSteps(GRAPHS);
  play.appendChild(steps.node);

  const card = play.appendChild(el("div", "card"));
  const head = card.appendChild(el("div", "card-head"));
  const titles = head.appendChild(el("div", "card-titles"));
  const title = titles.appendChild(el("h2", "card-title"));
  const peak = titles.appendChild(el("span", "card-peak"));
  const zoomButton = head.appendChild(
    onTap("Zoom in", "zoom", () => {
      zoom = !zoom;
      render();
    }),
  );
  const chart = createChart();
  card.appendChild(chart.node);
  const reveal = card.appendChild(el("div", "reveal"));

  const question = play.appendChild(el("div", "question"));
  const ask = question.appendChild(el("div", "ask"));
  const prompt = ask.appendChild(el("h3", "prompt"));
  ask.appendChild(tries);
  const subjectsBox = question.appendChild(el("div", "subjects"));
  subjectsBox.setAttribute("role", "group");
  const subjectButtons = subjects.map((s, i) => {
    const b = subjectsBox.appendChild(subjectButton(s.name, s.kind));
    b.addEventListener("click", () => {
      pick = pick === i ? null : i;
      note = "";
      render();
    });
    return b;
  });
  const submitButton = question.appendChild(onTap("Submit", "kit-btn primary wide", submit));
  const nextButton = play.appendChild(onTap("Next graph", "kit-btn primary wide next", next));

  const review = el("section", "review");
  review.setAttribute("aria-label", "Results review");

  app.replaceChildren(top, message, play, review);

  function submit() {
    if (pick === null) return;
    // Submit disables itself after a wrong answer; a keyboard player goes back to the names.
    const keyed = document.activeElement === submitButton && submitButton.matches(":focus-visible");
    const subject = pick;
    const g = viewing;
    const after = applyAnswer(state, puzzle, { graph: g, subject });
    if (!after) return;
    const before = progress;
    state = after;
    progress = progressOf(state, puzzle);
    client.saveState(state);
    pick = null;
    const name = subjects[subject]?.name ?? "";
    const truth = subjects[graphs[g]?.subject ?? 0]?.name ?? "";
    playSound(progress.misses > before.misses ? "wrong" : "correct");
    if (progress.misses > before.misses) {
      // No shared lives: Mewtex reacts without counting any down.
      client.reportGuess(progress.misses, { livesLeft: null });
      flashClass(card, "shake");
      if (progress.verdicts[g] === "revealed") note = `Not ${name}. Graph ${letter(g)} was ${truth}. No points.`;
      else note = `Not ${name}. ${triesText(triesLeft(progress, g))} for graph ${letter(g)}.`;
    } else {
      flashClass(card, "pop");
      note = `Correct! Graph ${letter(g)} is ${name}. +${pointsText(graphPoints(progress.verdicts[g] ?? null))}.`;
    }
    render();
    if (progress.matched[g] !== null) nextButton.focus({ preventScroll: true });
    else if (keyed) subjectButtons.find((b) => !b.disabled)?.focus({ preventScroll: true });
  }

  function next() {
    if (progress.status !== "playing") {
      const keyed = document.activeElement === nextButton && nextButton.matches(":focus-visible");
      finish();
      // See results hides itself; a keyboard player lands on the review's heading instead of the page top.
      if (keyed) review.querySelector<HTMLElement>(".review-title")?.focus({ preventScroll: true });
      return;
    }
    const keyed = document.activeElement === nextButton && nextButton.matches(":focus-visible");
    viewing = Math.min(GRAPHS - 1, viewing + 1);
    pick = null;
    zoom = false;
    note = "";
    render();
    // Next graph hides itself; a keyboard player moves on to the new graph.
    if (keyed) chart.node.querySelector<HTMLElement>(".chart-frame")?.focus({ preventScroll: true });
    // Bring the new graph (its progress row through the chart) on screen; the host scrolls the page.
    revealInPage(steps.node.getBoundingClientRect().top, card.getBoundingClientRect().bottom);
  }

  /** Send the result once. Reopening a finished game calls `finish` again, which re-reports it. */
  function report() {
    const result = resultOf(progress);
    if (!result || completed) return;
    completed = true;
    client.complete(result);
  }

  function finish() {
    // The host scrolls its results sheet into view once the result arrives; the review sits just above it.
    renderReview(progress);
    report();
  }

  function renderSubjects(p: Progress) {
    const g = viewing;
    subjectsBox.setAttribute("aria-label", `Which name matches graph ${letter(g)}?`);
    prompt.textContent = `Which name matches graph ${letter(g)}?`;
    subjectButtons.forEach((b, s) => {
      // The label holds the visible name, kind and tag letter in order (WCAG 2.5.3), then the state.
      const name = `${subjects[s]?.name ?? ""}, ${subjects[s]?.kind ?? ""}`;
      const owner = p.matched.indexOf(s);
      const ruled = (p.ruledOut[g] ?? []).includes(s);
      const tag = b.querySelector(".subject-tag")!;
      tag.replaceChildren();
      b.classList.toggle("selected", pick === s);
      b.classList.toggle("taken", owner >= 0);
      b.classList.toggle("ruled", ruled);
      b.setAttribute("aria-pressed", String(pick === s));
      b.disabled = owner >= 0 || ruled || p.status !== "playing";
      if (owner >= 0) {
        tag.appendChild(markIcon("hit"));
        tag.appendChild(document.createTextNode(letter(owner)));
        b.setAttribute("aria-label", `${name}, ${letter(owner)}: already matched to graph ${letter(owner)}`);
      } else if (ruled) {
        tag.appendChild(markIcon("miss"));
        b.setAttribute("aria-label", `${name}: not graph ${letter(g)}`);
      } else b.setAttribute("aria-label", name);
    });
    const chosen = pick === null ? null : subjects[pick]?.name;
    submitButton.disabled = !chosen;
    submitButton.textContent = chosen ? `Submit: ${chosen}` : "Submit";
  }

  function renderReveal(p: Progress) {
    const matched = p.matched[viewing] ?? null;
    reveal.replaceChildren();
    reveal.hidden = matched === null;
    const g = graphs[viewing];
    if (matched === null || !g) return;
    const s = subjects[matched];
    const shown = p.verdicts[viewing] === "revealed";
    const answer = reveal.appendChild(el("div", "reveal-head"));
    if (shown) answer.appendChild(el("p", "reveal-label", "The answer was"));
    const name = answer.appendChild(el("p", "reveal-name"));
    name.appendChild(markIcon(shown ? "miss" : "hit"));
    name.appendChild(el("b", "", s?.name ?? ""));
    name.appendChild(el("span", "", s?.kind ?? ""));
    reveal.appendChild(el("p", "story", g.story));
    reveal.appendChild(notesList(g));
  }

  function render() {
    const p = progress;
    const left = triesLeft(p, viewing);
    lives.update(left);
    triesLine.textContent = triesText(left);
    steps.update(viewing, p.verdicts.map((v) => (v === null ? null : v === "revealed" ? "shown" : "right")));

    const g = graphs[viewing]!;
    const solved = p.matched[viewing] !== null;
    const shown = p.verdicts[viewing] === "revealed";
    title.textContent = `Graph ${letter(viewing)}`;
    peak.textContent = `Busiest day: ${formatViews(g.peak.views)} views`;
    zoomButton.textContent = zoom ? "Zoom out" : "Zoom in";
    zoomButton.setAttribute("aria-pressed", String(zoom));
    zoomButton.setAttribute("aria-label", zoom ? "Zoom out to show the spikes" : "Zoom in on the quiet weeks");
    chart.show(viewing, g, source, { tone: !solved ? "open" : shown ? "miss" : "hit", zoom, markers: solved });
    renderReveal(p);
    renderSubjects(p);

    const answering = !solved && p.status === "playing";
    question.hidden = !answering;
    nextButton.hidden = !solved;
    nextButton.textContent = p.status === "playing" ? "Next graph" : "See results";

    if (note) message.textContent = note;
    else if (solved) message.textContent = `Graph ${letter(viewing)} ${shown ? "was" : "is"} ${subjects[p.matched[viewing] ?? 0]?.name}.`;
    else if (pick !== null) message.textContent = `${subjects[pick]?.name} picked. Tap Submit.`;
    else message.textContent = "Read the graph, pick a name, then tap Submit.";
  }

  /** The puzzle's answers and the player's picks. The host's results sheet owns the score, tier and Mewtex's reaction. */
  function renderReview(p: Progress) {
    play.hidden = true;
    review.hidden = false;
    message.hidden = true;
    review.replaceChildren();
    review.appendChild(el("h2", "review-title", "Answers and stories")).tabIndex = -1;

    graphs.forEach((g, i) => {
      const item = review.appendChild(el("article", "review-card"));
      const subject = subjects[g.subject];
      item.setAttribute("aria-label", `Graph ${letter(i)}: ${subject?.name ?? ""}`);
      const v = p.verdicts[i] ?? null;
      const right = isRight(v);
      const label = v === "first" ? "Right first try" : v === "second" ? "Right on try 2" : v === "third" ? "Right on try 3" : "Answer shown";
      const verdict = `${label} · ${pointsText(graphPoints(v))}`;
      const row = item.appendChild(el("div", "review-row"));
      row.appendChild(el("b", `review-letter ${right ? "hit" : "miss"}`, letter(i)));
      const who = row.appendChild(el("div", "review-who"));
      const id = who.appendChild(el("div", "review-id"));
      id.appendChild(el("b", "", subject?.name ?? ""));
      id.appendChild(el("span", "", subject?.kind ?? ""));
      const pill = who.appendChild(el("span", `verdict ${v === "first" ? "hit" : right ? "near" : "miss"}`));
      pill.append(markIcon(right ? "hit" : "miss"), el("span", "", verdict));

      const c = createChart("Review graph");
      c.show(i, g, source, { tone: right ? "hit" : "miss", markers: true });
      item.appendChild(c.node);
      item.appendChild(el("p", "peakline", `Busiest day: ${formatDate(g.peak.date)}, ${formatViews(g.peak.views)} views`));
      item.appendChild(el("p", "story", g.story));
      item.appendChild(notesList(g));
      const wrong = (p.ruledOut[i] ?? []).map((s) => subjects[s]?.name ?? "");
      if (wrong.length) item.appendChild(el("p", "tried", `Your wrong answer${wrong.length === 1 ? "" : "s"}: ${wrong.join(", ")}.`));
    });

    const decoy = decoyOf(puzzle);
    const fake = review.appendChild(el("article", "review-card decoy"));
    fake.setAttribute("aria-label", `Decoy: ${subjects[decoy]?.name ?? ""}`);
    const fakeRow = fake.appendChild(el("div", "review-row"));
    fakeRow.appendChild(el("b", "review-letter none", "?"));
    const fakeWho = fakeRow.appendChild(el("div", "review-who"));
    const fakeId = fakeWho.appendChild(el("div", "review-id"));
    fakeId.appendChild(el("b", "", subjects[decoy]?.name ?? ""));
    fakeId.appendChild(el("span", "", subjects[decoy]?.kind ?? ""));
    fakeWho.appendChild(el("span", "verdict none", "Decoy: no graph"));
    fake.appendChild(el("p", "story", puzzle.decoy));
    const fooled = p.ruledOut.flatMap((r, g) => (r.includes(decoy) ? [letter(g)] : []));
    if (fooled.length) fake.appendChild(el("p", "tried", `You picked it for graph${fooled.length === 1 ? "" : "s"} ${andList(fooled)}.`));

    review.appendChild(
      el(
        "p",
        "source",
        `Average daily views per week by people (not bots) on English Wikipedia, ${formatDate(source.start)} to ${formatDate(
          windowEnd(source),
        )}. Data: Wikimedia pageviews API, fetched ${formatDate(source.fetched)}.`,
      ),
    );
  }

  review.hidden = true;
  render();
  if (progress.status !== "playing") finish();
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Wiki Pulse received an invalid puzzle.");
      return;
    }
    if (init.maxTries !== MAX_ANSWERS) {
      client.reportError("Wiki Pulse expects up to ten answers.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle);
    if (state.pounces.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
