import { createLives, el, introButton, onTap, showIntro, type Verdict, verdictMark } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient, onPageChange, pageView } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  isValidPuzzle,
  isWasted,
  knowledgeOf,
  partOf,
  pawsOf,
  type Puzzle,
  reach,
  restoreState,
  resultOf,
  startingDraft,
  type State,
  statusOf,
  togglePart,
} from "./logic";
import "./style.css";
import { chainRow, createBoard, partChips, reviewList, runRow, showZoom, triesLeft } from "./view";

const app = document.getElementById("app")!;
/** How long each part takes to turn in the run animation. */
const STEP_MS = 260;

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, state: State, client: GameClient<State>) {
  const paws = pawsOf(puzzle, maxTries);
  const count = puzzle.machines.length;
  const drafts: string[][] = puzzle.machines.map((_, i) => [...(state.drafts?.[i] ?? startingDraft(state, puzzle, i))]);
  const firstOpen = () => puzzle.machines.findIndex((_, i) => !knowledgeOf(state, puzzle, i).solved);
  let current = Math.max(0, firstOpen());
  /** A one-off line (after a run) shown until the next change. */
  let note: { verdict: Verdict; text: string } | null = null;
  /** The last run, while it animates. */
  let animating: { machine: number; links: string[]; reached: number } | null = null;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const tabs = el("div", "tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Machines");
  const tabButtons = puzzle.machines.map((m, i) => {
    const b = tabs.appendChild(onTap("", "tab", () => go(i)));
    b.setAttribute("role", "tab");
    b.appendChild(el("span", "tab-n", `${i + 1}`));
    b.appendChild(el("span", "tab-name", m.title.replace(/\.$/, "")));
    b.appendChild(el("span", "tab-mark"));
    return b;
  });

  const panel = el("section", "panel");
  panel.setAttribute("role", "tabpanel");
  const brief = panel.appendChild(el("p", "brief"));
  const board = createBoard({ onPart: (id) => tapPart(id), onZoom: () => zoom() });
  panel.appendChild(board.node);
  const chainSlot = panel.appendChild(el("div", "chain-slot"));
  const chipsSlot = panel.appendChild(el("div", "chips-slot"));

  const footer = el("div", "footer");
  const lives = createLives(paws);
  // The text is the counter; the paws are decoration.
  lives.node.setAttribute("aria-hidden", "true");
  const left = el("p", "tries-left");
  const counter = footer.appendChild(el("div", "counter"));
  counter.append(lives.node, left);
  const runButton = footer.appendChild(onTap("Run", "kit-btn primary", run));

  const log = el("ol", "log");
  log.setAttribute("aria-label", "Runs of this machine");
  const reviewSlot = el("div", "review-slot");

  app.replaceChildren(top, tabs, panel, footer, log, reviewSlot);
  // Short screens get a tighter layout. The frame is as tall as the game, so ask the host, not a media query.
  const fitScreen = () => app.classList.toggle("short", pageView().screen < 600);
  fitScreen();
  onPageChange(fitScreen);

  let chips = partChips(puzzle.machines[0]!, (id) => tapPart(id));
  let shownMachine = -1;

  // Trace: drag from the hand across the parts, in the order the motion goes.
  let tracing: number | null = null;
  let traced = false;
  const partAt = (x: number, y: number) =>
    document.elementFromPoint(x, y)?.closest<HTMLElement>(".badge")?.dataset.part ?? null;
  board.frame.addEventListener("pointerdown", (e) => {
    const m = puzzle.machines[current]!;
    if (!playing() || animating || knowledgeOf(state, puzzle, current).solved) return;
    if (partAt(e.clientX, e.clientY) !== m.start) return;
    tracing = e.pointerId;
    traced = false;
    board.frame.setPointerCapture?.(e.pointerId);
    drafts[current] = startingDraft(state, puzzle, current);
    note = null;
    board.node.classList.add("tracing");
    render();
  });
  board.frame.addEventListener("pointermove", (e) => {
    if (tracing !== e.pointerId) return;
    const m = puzzle.machines[current]!;
    const id = partAt(e.clientX, e.clientY);
    const draft = drafts[current]!;
    if (!id) return;
    // Back onto the part before the last one: undo the last step (never a confirmed link).
    const previous = draft.length >= 2 ? draft[draft.length - 2] : m.start;
    if (id === previous && draft.length > knowledgeOf(state, puzzle, current).known) {
      drafts[current] = draft.slice(0, -1);
      traced = true;
      return render();
    }
    if (id === m.start || draft.includes(id) || draft.length >= m.chain.length) return;
    drafts[current] = [...draft, id];
    traced = true;
    render();
  });
  const endTrace = (e: PointerEvent) => {
    if (tracing !== e.pointerId) return;
    tracing = null;
    board.node.classList.remove("tracing");
    save();
    render();
  };
  board.frame.addEventListener("pointerup", endTrace);
  board.frame.addEventListener("pointercancel", endTrace);
  // A finished trace ends with a click on a badge; it must not also toggle that part.
  board.frame.addEventListener(
    "click",
    (e) => {
      if (!traced) return;
      traced = false;
      e.stopImmediatePropagation();
      e.preventDefault();
    },
    true,
  );

  const playing = () => statusOf(state, puzzle, maxTries) === "playing";

  function go(i: number) {
    if (animating) return;
    current = i;
    note = null;
    render();
  }

  function save() {
    const runs = state.runs.map((r) => ({ machine: r.machine, links: [...r.links] }));
    if (playing()) {
      state.drafts = drafts.map((d) => [...d]);
      client.saveState({ runs, drafts: state.drafts.map((d) => [...d]) });
    } else {
      state.drafts = undefined;
      client.saveState({ runs });
    }
  }

  function tapPart(id: string) {
    if (!playing() || animating) return;
    const m = puzzle.machines[current]!;
    const k = knowledgeOf(state, puzzle, current);
    if (k.solved || id === m.start) return;
    drafts[current] = togglePart(drafts[current]!, id, m, k.known);
    note = null;
    save();
    render();
  }

  function zoom() {
    const m = puzzle.machines[current]!;
    showZoom(m, `${m.title}: ${m.action}`, (b) => paintBadges(b, current));
  }

  function run() {
    const m = puzzle.machines[current]!;
    const links = [...drafts[current]!];
    const attempt = { machine: current, links };
    if (!playing() || animating || links.length !== m.chain.length || isWasted(attempt, state, puzzle)) return;
    state.runs.push(attempt);
    drafts[current] = startingDraft(state, puzzle, current);
    save();
    client.reportGuess(state.runs.length);
    const reached = reach(m, links);
    const works = reached === m.chain.length;
    note = {
      verdict: works ? "right" : "wrong",
      text: works
        ? `It works! ${m.action}, and it will ${m.job}.`
        : reached === 0
          ? `Jammed at part 1: the ${partOf(m, m.start)?.name.toLowerCase() ?? "start"} doesn't move the ${partOf(m, links[0]!)?.name.toLowerCase() ?? "next part"}.`
          : `${reached} ${reached === 1 ? "part" : "parts"} turned, then it jammed at part ${reached + 1}.`,
    };
    const finish = () => {
      animating = null;
      const result = resultOf(state, puzzle, maxTries);
      if (works && !result) {
        const next = firstOpen();
        if (next >= 0) current = next;
      }
      render();
      if (result) setTimeout(() => client.complete(result), 600);
    };
    if (reducedMotion()) return finish();
    animating = { machine: current, links, reached };
    render();
    setTimeout(finish, STEP_MS * (reached + 2) + (works ? 500 : 300));
  }

  /** Badge states for a machine: the layout, confirmed links and, while a run animates, the motion. */
  function paintBadges(b: { badge: ReturnType<typeof createBoard>["badge"] }, machine: number) {
    const m = puzzle.machines[machine]!;
    const k = knowledgeOf(state, puzzle, machine);
    const over = !playing();
    const draft = k.solved || over ? m.chain.slice(0, k.solved ? m.chain.length : k.known) : drafts[machine]!;
    for (const p of m.parts) {
      if (p.id === m.start) b.badge(p.id, "start");
      else {
        const at = draft.indexOf(p.id);
        b.badge(p.id, at >= 0 ? (at < k.known || k.solved ? "confirmed" : "placed") : "idle", at >= 0 ? at + 1 : undefined);
      }
    }
    if (animating?.machine === machine) {
      const { links, reached } = animating;
      b.badge(m.start, "turning");
      links.forEach((id, i) => {
        if (i < reached) b.badge(id, "turning", i + 1);
        else if (i === reached) b.badge(id, "jammed", i + 1);
      });
    }
  }

  function render() {
    const status = statusOf(state, puzzle, maxTries);
    const over = status !== "playing";
    const m = puzzle.machines[current]!;
    const k = knowledgeOf(state, puzzle, current);

    tabButtons.forEach((b, i) => {
      const ki = knowledgeOf(state, puzzle, i);
      b.classList.toggle("active", i === current);
      b.classList.toggle("solved", ki.solved);
      b.setAttribute("aria-selected", String(i === current));
      b.querySelector(".tab-mark")!.textContent = ki.solved ? "Solved" : ki.runs ? `${ki.runs} ${ki.runs === 1 ? "run" : "runs"}` : "";
      // A solved machine's number turns into a check (the word can be hidden on short screens).
      const n = b.querySelector<HTMLElement>(".tab-n")!;
      if (ki.solved && !n.firstElementChild) n.replaceChildren(verdictMark("right"));
      b.setAttribute("aria-label", `Machine ${i + 1}, ${puzzle.machines[i]!.title}${ki.solved ? ", solved" : ""}`);
    });
    tabs.hidden = count === 1;

    brief.replaceChildren();
    brief.appendChild(el("b", "", `${m.action}`));
    brief.appendChild(document.createTextNode(` to ${m.job}. The motion passes through ${m.chain.length} parts.`));

    if (shownMachine !== current) {
      board.set(m, `Patent drawing: ${m.title}`);
      chips = partChips(m, (id) => tapPart(id));
      chipsSlot.replaceChildren(chips.node);
      shownMachine = current;
    }
    paintBadges(board, current);
    board.node.classList.toggle("animating", animating?.machine === current);
    board.node.style.setProperty("--step", `${STEP_MS}ms`);
    if (animating?.machine === current) {
      const order = [m.start, ...animating.links.slice(0, animating.reached + 1)];
      order.forEach((id, i) => board.node.querySelector<HTMLElement>(`[data-part="${id}"]`)?.style.setProperty("--i", String(i)));
    }

    const draft = k.solved ? m.chain : drafts[current]!;
    chainSlot.replaceChildren(chainRow(m, draft, k.solved ? m.chain.length : k.known, over || k.solved ? undefined : (id) => tapPart(id)));
    const next = draft.length;
    for (const id of m.parts.map((p) => p.id).filter((id) => id !== m.start)) {
      const at = draft.indexOf(id);
      const confirmed = at >= 0 && (at < k.known || k.solved);
      chips.set(id, confirmed ? "confirmed" : at >= 0 ? "used" : !k.solved && k.jammed[next]?.includes(id) ? "jammed" : "free", at >= 0 ? at + 1 : undefined);
    }
    chipsSlot.hidden = k.solved || over;
    chainSlot.classList.toggle("solved", k.solved);

    const full = draft.length === m.chain.length;
    const wasted = full && isWasted({ machine: current, links: [...draft] }, state, puzzle);
    runButton.disabled = over || k.solved || !full || wasted || animating !== null;
    footer.hidden = over;
    lives.update(paws - state.runs.length);
    left.textContent = triesLeft(paws - state.runs.length);

    const mine = state.runs.filter((r) => r.machine === current);
    log.replaceChildren(...mine.map((r, n) => runRow(m, r.links, n + 1)).reverse());
    log.hidden = mine.length === 0;

    app.classList.toggle("over", over);
    message.hidden = over;
    if (over) {
      // The host's results sheet has the score and Mewtex's reaction; the game shows only the review.
      message.textContent = "";
      panel.hidden = true;
      tabs.hidden = true;
      log.hidden = true;
      if (!reviewSlot.firstChild) {
        const entries = puzzle.machines.map((machine, i) => {
          const ki = knowledgeOf(state, puzzle, i);
          return { machine, runs: ki.runs, solved: ki.solved, last: state.runs.filter((r) => r.machine === i).at(-1)?.links };
        });
        reviewSlot.appendChild(reviewList(entries, puzzle.source));
      }
    } else if (note) message.replaceChildren(verdictMark(note.verdict), " ", note.text);
    else if (k.solved) message.textContent = "This machine works. Pick another one.";
    else if (wasted) message.textContent = "You already ran this order. Change a part first.";
    else if (full) message.textContent = "All parts placed. Tap Run to test it.";
    else if (draft.length === 0) message.textContent = "Drag from the hand through the parts in order, or tap them in order.";
    else message.textContent = `Which part does the ${partOf(m, draft.at(-1)!)?.name.toLowerCase() ?? "last part"} move?`;
  }

  render();

  const restored = resultOf(state, puzzle, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Purrtent Pending received an invalid puzzle.");
      return;
    }
    const state = restoreState(init.savedState, init.puzzle, init.maxTries);
    if (init.savedState === null) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
