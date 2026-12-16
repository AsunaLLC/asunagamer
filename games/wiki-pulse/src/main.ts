import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { formatViews } from "./chart";
import { formatDate } from "./dates";
import { INTRO } from "./demo";
import {
  applyPounce,
  canPounce,
  decoyOf,
  isValidPuzzle,
  LIVES,
  type Progress,
  progressOf,
  type Puzzle,
  restoreState,
  resultOf,
  type State,
  windowEnd,
} from "./logic";
import "./style.css";
import { createChart, graphTab, letter, markIcon, notesList, subjectButton } from "./view";

const app = document.getElementById("app")!;
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

function flashClass(node: HTMLElement, name: string) {
  if (reducedMotion()) return;
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
}

function start(puzzle: Puzzle, puzzleNumber: number, initial: State, client: GameClient<State>) {
  const { graphs, subjects, source } = puzzle;
  let state = initial;
  let progress = progressOf(state, puzzle);
  let graph = Math.max(0, progress.matched.indexOf(null));
  let pick: number | null = null;
  let zoom = false;
  let note = "";

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const lives = createLives(LIVES);
  top.appendChild(lives.node);
  const message = el("p", "kit-message");
  message.setAttribute("aria-live", "polite");

  // Play screen
  const play = el("section", "play");
  play.setAttribute("aria-label", "Match the graphs");
  const tabs = play.appendChild(el("div", "tabs"));
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Graphs");
  const tabButtons = graphs.map((g, i) => {
    const b = tabs.appendChild(graphTab(i, g));
    b.addEventListener("click", () => select(i));
    return b;
  });

  const card = play.appendChild(el("div", "card"));
  card.setAttribute("role", "tabpanel");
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

  const subjectsBox = play.appendChild(el("div", "subjects"));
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
  const pounceButton = play.appendChild(onTap("Pounce", "kit-btn primary pounce", pounce));

  const review = el("section", "review");
  review.setAttribute("aria-label", "Results review");

  app.replaceChildren(top, message, play, review);

  function select(i: number) {
    graph = i;
    if (pick !== null && !canPounce(progress, { graph, subject: pick })) pick = null;
    note = "";
    render();
  }

  function pounce() {
    if (pick === null) return;
    const subject = pick;
    const next = applyPounce(state, puzzle, { graph, subject });
    if (!next) return;
    const before = progress;
    state = next;
    progress = progressOf(state, puzzle);
    client.saveState(state);
    pick = null;
    const name = subjects[subject]?.name ?? "";
    if (progress.misses > before.misses) {
      client.reportGuess(progress.misses);
      note = `Graph ${letter(graph)} isn't ${name}. That's a paw.`;
      flashClass(card, "shake");
    } else {
      note = `Fine. Graph ${letter(graph)} is ${name}.`;
      if (progress.autoMatched !== null) {
        const last = progress.autoMatched;
        note += ` That leaves graph ${letter(last)} as ${subjects[progress.matched[last] ?? 0]?.name}.`;
      }
      flashClass(card, "pop");
    }
    render();
    if (progress.status !== "playing") setTimeout(finish, reducedMotion() ? 0 : 1100);
  }

  function finish() {
    const result = resultOf(progress);
    if (!result) return;
    renderReview(progress);
    client.complete(result);
  }

  function renderSubjects(p: Progress) {
    const matched = p.matched[graph] !== null;
    subjectsBox.hidden = matched || p.status !== "playing";
    pounceButton.hidden = subjectsBox.hidden;
    subjectsBox.setAttribute("aria-label", `Who is graph ${letter(graph)}?`);
    subjectButtons.forEach((b, s) => {
      const name = subjects[s]?.name ?? "";
      const owner = p.matched.indexOf(s);
      const ruled = (p.ruledOut[graph] ?? []).includes(s);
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
        b.setAttribute("aria-label", `${name}: matched to graph ${letter(owner)}`);
      } else if (ruled) {
        tag.appendChild(markIcon("miss"));
        b.setAttribute("aria-label", `${name}: not graph ${letter(graph)}`);
      } else b.setAttribute("aria-label", name);
    });
    const chosen = pick === null ? null : subjects[pick]?.name;
    pounceButton.disabled = chosen === null;
    pounceButton.textContent = chosen ? `Pounce: ${letter(graph)} is ${chosen}` : "Pounce";
  }

  function renderReveal(p: Progress) {
    const matched = p.matched[graph] ?? null;
    reveal.replaceChildren();
    reveal.hidden = matched === null;
    const g = graphs[graph];
    if (matched === null || !g) return;
    const s = subjects[matched];
    const name = reveal.appendChild(el("p", "reveal-name"));
    name.appendChild(markIcon("hit"));
    name.appendChild(el("b", "", s?.name ?? ""));
    name.appendChild(el("span", "", s?.kind ?? ""));
    reveal.appendChild(el("p", "story", g.story));
    reveal.appendChild(notesList(g));
  }

  function render() {
    const p = progress;
    lives.update(LIVES - p.misses);
    tabButtons.forEach((b, i) => {
      const matched = p.matched[i] !== null;
      const crosses = (p.ruledOut[i] ?? []).length;
      b.classList.toggle("active", i === graph);
      b.classList.toggle("matched", matched);
      b.setAttribute("aria-selected", String(i === graph));
      b.tabIndex = i === graph ? 0 : -1;
      const marks = b.querySelector(".tab-crosses")!;
      marks.replaceChildren();
      if (matched) marks.appendChild(markIcon("hit"));
      else for (let k = 0; k < crosses; k++) marks.appendChild(markIcon("miss"));
      const status = matched ? `matched to ${subjects[p.matched[i] ?? 0]?.name}` : crosses ? `${crosses} ruled out` : "unmatched";
      b.setAttribute("aria-label", `Graph ${letter(i)}, ${status}`);
    });

    const g = graphs[graph]!;
    const matched = p.matched[graph] !== null;
    title.textContent = `Graph ${letter(graph)}`;
    peak.textContent = `Busiest day: ${formatViews(g.peak.views)} views`;
    zoomButton.textContent = zoom ? "Zoom out" : "Zoom in";
    zoomButton.setAttribute("aria-pressed", String(zoom));
    zoomButton.setAttribute("aria-label", zoom ? "Zoom out to show the spikes" : "Zoom in on the quiet weeks");
    chart.show(graph, g, source, { tone: matched ? "hit" : "open", zoom, markers: matched });
    renderReveal(p);
    renderSubjects(p);

    if (note) message.textContent = note;
    else if (matched) message.textContent = `Graph ${letter(graph)} is solved. Pick another graph.`;
    else if (pick !== null) message.textContent = `Sure about that? Pounce when ready.`;
    else message.textContent = `Whose traffic is graph ${letter(graph)}? Pick a subject.`;
  }

  // Arrow keys move between tabs, as in any tab list.
  tabs.addEventListener("keydown", (e) => {
    const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    select((graph + delta + graphs.length) % graphs.length);
    tabButtons[graph]?.focus();
  });

  function renderReview(p: Progress) {
    const result = resultOf(p);
    play.hidden = true;
    review.hidden = false;
    lives.update(LIVES - p.misses);
    message.textContent = pickLine(p.status === "won" ? "won" : "lost", puzzleNumber);
    review.replaceChildren();
    const head = review.appendChild(el("div", "review-head"));
    head.appendChild(el("h2", "", "The case files"));
    if (result) head.appendChild(el("p", "review-score", result.scoreLabel));

    graphs.forEach((g, i) => {
      const item = review.appendChild(el("article", "review-card"));
      const subject = subjects[g.subject];
      const attempts = p.attempts[i] ?? [];
      const caught = p.matched[i] !== null;
      const verdict =
        p.autoMatched === i
          ? "Fell into place"
          : !caught
            ? "Got away"
            : attempts.length === 1
              ? "First pounce"
              : `Caught on pounce ${attempts.length}`;
      const row = item.appendChild(el("div", "review-row"));
      row.appendChild(el("b", `review-letter ${caught ? "hit" : "miss"}`, letter(i)));
      const who = row.appendChild(el("div", "review-who"));
      who.appendChild(el("b", "", subject?.name ?? ""));
      who.appendChild(el("span", "", subject?.kind ?? ""));
      who.appendChild(el("span", `verdict ${caught ? (attempts.length > 1 ? "near" : "hit") : "miss"}`, verdict));

      const c = createChart("Review graph");
      c.show(i, g, source, { tone: caught ? "hit" : "miss", markers: true });
      item.appendChild(c.node);
      item.appendChild(el("p", "peakline", `Busiest day: ${formatDate(g.peak.date)}, ${formatViews(g.peak.views)} views`));
      item.appendChild(el("p", "story", g.story));
      item.appendChild(notesList(g));
      const wrong = (p.ruledOut[i] ?? []).map((s) => subjects[s]?.name ?? "");
      if (wrong.length) {
        const tried = wrong.join(", then ");
        item.appendChild(el("p", "tried", caught ? `Before that you tried ${tried}.` : `You tried ${tried}.`));
      }
    });

    const decoy = decoyOf(puzzle);
    const fake = review.appendChild(el("article", "review-card decoy"));
    const fakeRow = fake.appendChild(el("div", "review-row"));
    fakeRow.appendChild(el("b", "review-letter none", "?"));
    const fakeWho = fakeRow.appendChild(el("div", "review-who"));
    fakeWho.appendChild(el("b", "", subjects[decoy]?.name ?? ""));
    fakeWho.appendChild(el("span", "", subjects[decoy]?.kind ?? ""));
    fakeWho.appendChild(el("span", "verdict none", "The decoy: no graph"));
    fake.appendChild(el("p", "story", puzzle.decoy));
    const fooled = p.ruledOut.flatMap((r, g) => (r.includes(decoy) ? [letter(g)] : []));
    if (fooled.length) {
      const list = fooled.length === 1 ? fooled[0] : `${fooled.slice(0, -1).join(", ")} and ${fooled[fooled.length - 1]}`;
      fake.appendChild(el("p", "tried", `You pounced on it for graph${fooled.length === 1 ? "" : "s"} ${list}.`));
    }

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
    if (init.maxTries !== LIVES) {
      client.reportError("Wiki Pulse expects three paws.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle);
    if (state.pounces.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
