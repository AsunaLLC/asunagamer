import { createLives, el, introButton, land, landInTurn, onTap, showIntro, verdictMark, verdictOf } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  apply,
  type Board,
  boardOf,
  type BuildProblem,
  buildProblem,
  CELLS,
  colOf,
  isValidPuzzle,
  litLines,
  MAX_HEIGHT,
  lineCells,
  pawsFor,
  pawsSpent,
  peekProblem,
  restoreState,
  resultOf,
  rowOf,
  seenCells,
  SIZE,
  type State,
  statusOf,
  views,
} from "./logic";
import "./style.css";
import { createFort, lineName, totalNote } from "./view";

const app = document.getElementById("app")!;

function refusal(problem: BuildProblem): string {
  switch (problem) {
    case "size":
      return "Give every stack a height first.";
    case "front":
      return "That fort's front shadow doesn't match. Check the bars underneath.";
    case "side":
      return "That fort's side shadow doesn't match. Check the bars on the right.";
    case "total":
      return "Count again: that's not the right number of boxes.";
    case "peek":
      return "A lamp already showed one of those stacks. Keep it.";
    case "again":
      return "You already built that fort. It was wrong then too.";
    default:
      return "";
  }
}

function start(board: Board, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let draft: number[] = state.draft ? [...state.draft] : board.heights.map(() => 0);
  let selected: number | null = board.footprint.indexOf(true);
  let armed: number | null = null;

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const fort = createFort(true);
  const total = el("div", "total-wrap");
  const picker = el("div", "picker");
  picker.setAttribute("role", "group");
  picker.setAttribute("aria-label", "Height of the selected stack");
  const heightButtons = Array.from({ length: MAX_HEIGHT }, (_, i) => {
    const b = picker.appendChild(onTap(String(i + 1), "kit-btn height", () => setHeight(i + 1)));
    b.setAttribute("aria-label", `${i + 1} box${i ? "es" : ""}`);
    return b;
  });
  const buildButton = onTap("Build it", "kit-btn primary build", build);
  const paws = pawsFor(board, maxTries);
  const lives = createLives(paws);
  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your lamps and builds");
  const actions = el("div", "actions");
  actions.append(picker, buildButton);
  app.replaceChildren(top, fort.node, total, actions, lives.node, log);

  const over = () => statusOf(state, board, maxTries) !== "playing";
  const seen = () => seenCells(state);

  function save() {
    state = { ...state, draft: [...draft] };
    client.saveState(state);
  }

  function select(c: number) {
    if (!board.footprint[c] || over()) return;
    selected = c;
    armed = null;
    render();
  }

  function setHeight(h: number) {
    if (selected === null || over()) return;
    if (seen().has(selected)) return flash("A lamp showed that stack. It stays.");
    draft[selected] = Math.max(1, Math.min(MAX_HEIGHT, h));
    armed = null;
    save();
    render();
  }

  // Tap a square to select it; drag up or down on it to change its height.
  let drag: { cell: number; y: number; start: number; id: number } | null = null;
  fort.node.addEventListener("pointerdown", (e) => {
    const sq = (e.target as Element).closest<HTMLElement>("[data-cell]");
    if (!sq || over()) return;
    const c = Number(sq.dataset.cell);
    if (!board.footprint[c]) return;
    select(c);
    drag = { cell: c, y: e.clientY, start: draft[c]!, id: e.pointerId };
    sq.setPointerCapture?.(e.pointerId);
  });
  fort.node.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id || seen().has(drag.cell)) return;
    const steps = Math.round((drag.y - e.clientY) / 18);
    if (!steps) return;
    const h = Math.max(1, Math.min(MAX_HEIGHT, (drag.start || 1) + steps - (drag.start ? 0 : 1)));
    if (h !== draft[drag.cell]) {
      draft[drag.cell] = h;
      save();
      render();
    }
  });
  const endDrag = () => {
    drag = null;
  };
  fort.node.addEventListener("pointerup", endDrag);
  fort.node.addEventListener("pointercancel", endDrag);

  fort.lamps.forEach((b, line) =>
    b.addEventListener("click", () => {
      if (over()) return;
      const problem = peekProblem(state, board, maxTries, line);
      if (problem === "lit") return flash(`The lamp already lit ${lineName(line)}.`);
      if (problem === "known") return flash(`You already know every stack on ${lineName(line)}.`);
      if (problem) return;
      if (armed !== line) {
        armed = line;
        render();
        return flash(`Tap the lamp again to light ${lineName(line)}. It costs a paw.`);
      }
      armed = null;
      commit({ peek: line });
    }),
  );

  fort.node.addEventListener("keydown", (e) => {
    if (over() || selected === null) return;
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      let r = rowOf(selected);
      let c = colOf(selected);
      for (let i = 0; i < SIZE; i++) {
        r = (r + m[0] + SIZE) % SIZE;
        c = (c + m[1] + SIZE) % SIZE;
        if (board.footprint[r * SIZE + c]) break;
      }
      select(r * SIZE + c);
      fort.cells[selected!]!.focus();
    } else if (/^[1-4]$/.test(e.key)) {
      e.preventDefault();
      setHeight(Number(e.key));
    }
  });

  function build() {
    if (over()) return;
    const known = seen();
    const fort = draft.map((h, i) => (known.has(i) ? board.heights[i]! : h));
    if (fort.some((h, i) => board.footprint[i] && !h)) return flash(refusal("size"));
    const problem = buildProblem(state, board, maxTries, fort);
    if (problem) return flash(refusal(problem));
    commit({ build: fort });
  }

  function commit(move: { peek: number } | { build: number[] }) {
    const before = pawsSpent(state, board);
    const next = apply(state, board, maxTries, move);
    if (next === state) return;
    state = { ...next, draft: [...draft] };
    // Lit stacks drop into place on the rug.
    for (const c of seen()) draft[c] = board.heights[c]!;
    state.draft = [...draft];
    client.saveState(state);
    if (pawsSpent(state, board) > before) client.reportGuess(pawsSpent(state, board));
    render(move);
    const result = resultOf(state, board, maxTries);
    if ("peek" in move) {
      // The lamp's stacks drop in, one by one.
      void landInTurn(lineCells(move.peek).filter((c) => board.footprint[c]).map((c) => ({ el: fort.cells[c]!, kind: "near" as const, seal: false })), 90);
    } else if (result?.outcome === "won") {
      // Mewtex's fort: every stack bounces into place, back row first.
      void landInTurn(
        board.heights.flatMap((h, c) => (h > 0 ? [{ el: fort.cells[c]!, kind: "hit" as const, seal: false }] : [])),
        70,
      ).then(() => setTimeout(() => client.complete(result), 300));
      return;
    } else {
      land(fort.node, "miss");
    }
    if (result) setTimeout(() => client.complete(result), 900);
  }

  let flashTimer = 0;
  function flash(text: string) {
    message.textContent = text;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => render(), 2400);
  }

  function render(last?: { peek: number } | { build: number[] }) {
    const status = statusOf(state, board, maxTries);
    const done = status !== "playing";
    const known = seen();
    const shown = done ? board.heights : draft.map((h, i) => (known.has(i) ? board.heights[i]! : h));
    fort.set({
      ...board,
      heights: shown,
      seen: done ? new Set(Array.from({ length: CELLS }, (_, i) => i)) : known,
      lit: litLines(state),
      selected: done ? null : selected,
      armed,
      compare: !done,
    });
    for (const b of fort.lamps) b.disabled = done;
    fort.node.classList.toggle("done", done);
    total.replaceChildren(totalNote(views(shown).total, board.total, shown.every((h, i) => !board.footprint[i] || h > 0)));
    actions.hidden = done;
    const locked = selected !== null && known.has(selected);
    heightButtons.forEach((b, i) => {
      b.disabled = done || selected === null || locked;
      b.setAttribute("aria-pressed", String(selected !== null && shown[selected] === i + 1));
    });
    buildButton.disabled = done || shown.some((h, i) => board.footprint[i] && !h);
    lives.update(paws - pawsSpent(state, board));
    log.replaceChildren(
      ...state.moves
        .map((m, i) => {
          const li = el("li", "move");
          li.appendChild(el("b", "", `${i + 1}.`));
          if ("peek" in m) li.append(` Lamp along ${lineName(m.peek)}`);
          else {
            const right = m.build.every((h, k) => h === board.heights[k]);
            li.append(" ", verdictMark(verdictOf(right)), " ", right ? "Built it: that's the fort!" : "Built a fort: wrong");
            li.classList.add(right ? "right" : "wrong");
          }
          return li;
        })
        .reverse(),
    );

    // The results sheet carries Mewtex's reaction; the review shows only the puzzle.
    message.hidden = status !== "playing";
    if (status !== "playing") return;
    if (last && "peek" in last) message.textContent = `The lamp shows every stack on ${lineName(last.peek)}.`;
    else if (last) message.textContent = "Wrong fort. It fit the shadows, but it isn't Mewtex's.";
    else if (armed === null)
      message.textContent = locked ? "A lamp showed this stack." : "Set every stack so the shadows match, then build. Drag a stack up or down, or pick a height.";
  }

  render();
  const restored = resultOf(state, board, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Purrojection received an invalid puzzle.");
      return;
    }
    const board = boardOf(init.puzzle);
    const state = restoreState(init.savedState, board, init.maxTries);
    if (state.moves.length === 0 && !state.draft) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(board, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
