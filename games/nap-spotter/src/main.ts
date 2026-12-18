import { createLives, el, introButton, land, landInTurn, onTap, placeable, showIntro, verdictMark, verdictOf } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import "@purrhaps/game-kit/place.css";
import "@purrhaps/game-kit/verdict.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import {
  apply,
  type Board,
  boardOf,
  CATS,
  checkProblem,
  isRight,
  isValidPuzzle,
  lookProblem,
  looks,
  type Move,
  type Puzzle,
  restoreState,
  resultOf,
  seenFrom,
  type State,
  statusOf,
  triesFor,
  triesUsed,
} from "./logic";
import "./style.css";
import { CAT_SVG, catItem, createRoom, layoutOf, LOOKOUT, LOOKOUT_SVG, tileName, trayItem } from "./view";

const app = document.getElementById("app")!;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function start(puzzle: Puzzle, board: Board, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  let lookout: number | null = state.lookout ?? null;
  const placed: (number | null)[] = state.placed ? [...state.placed] : [null, null];
  const marks = new Set(state.marks ?? []);
  let shown: number | null = looks(state).length ? looks(state).length - 1 : null;
  const tries = triesFor(board, maxTries);

  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");

  const counter = el("div", "counter");
  const lives = createLives(tries);
  const left = el("p", "left");
  counter.append(lives.node, left);

  const room = createRoom(layoutOf(puzzle.furniture, puzzle.cushions), true);
  const tray = el("div", "tray");
  tray.dataset.placeTarget = "tray";
  tray.dataset.placePool = "";
  tray.setAttribute("aria-label", "Lookout and cats not in the room");

  const lookButton = onTap("Look", "kit-btn primary", look);
  const checkButton = onTap("Check", "kit-btn primary", check);
  const actions = el("div", "actions");
  actions.append(lookButton, checkButton);

  const log = el("ol", "log");
  log.setAttribute("aria-label", "Your looks");

  const play = el("div", "play");
  play.append(room.node, tray);
  app.replaceChildren(top, counter, play, actions, log);

  const over = () => statusOf(state, board, maxTries) !== "playing";
  const occupant = (tile: number): string | null => {
    const cat = placed.indexOf(tile);
    if (cat >= 0) return catItem(cat);
    return lookout === tile ? LOOKOUT : null;
  };

  function save() {
    state = { ...state, lookout, placed: [...placed], marks: [...marks] };
    if (!state.marks?.length) delete state.marks;
    client.saveState(state);
  }

  // Tap a cushion with nothing in hand to mark it "no cat" (tap again to clear).
  // Registered before placeable() so it sees what was held before the tap.
  play.addEventListener("click", (e) => {
    const tile = (e.target as Element).closest<HTMLElement>("[data-cell]");
    if (!tile || over() || placer.held !== null || tile.dataset.placeItem) return;
    const c = Number(tile.dataset.cell);
    if (!board.cushions.includes(c)) return;
    if (marks.has(c)) marks.delete(c);
    else marks.add(c);
    save();
    render();
  });

  const placer = placeable({
    root: play,
    enabled: () => !over(),
    accepts(item, target) {
      if (target === "tray") return true;
      const c = Number(target);
      const there = occupant(c);
      if (there && there !== item) return false;
      return item === LOOKOUT ? !board.blocked[c] : board.cushions.includes(c);
    },
    label: (item) => (item === LOOKOUT ? "the lookout" : `cat ${Number(item.slice(3)) + 1}`),
    onHold(item) {
      if (item === LOOKOUT) message.textContent = "Tap a floor tile to put the lookout there.";
      else if (item) message.textContent = "Tap a cushion to put the cat there.";
      else render();
    },
    onPlace(item, target) {
      const c = target === "tray" ? null : Number(target);
      if (item === LOOKOUT) lookout = c;
      else {
        placed[Number(item.slice(3))] = c;
        if (c !== null) marks.delete(c);
      }
      save();
      render();
    },
  });

  function look() {
    if (lookout === null) return flash("Drag the lookout onto a floor tile first.");
    const problem = lookProblem(state, board, maxTries, lookout);
    if (problem === "again") return flash("You already looked from there. Try another tile.");
    if (problem === "last") return flash("Your last try is for the check. Put both cats on cushions.");
    if (problem) return;
    commit({ look: lookout });
  }

  function check() {
    if (placed.some((t) => t === null)) return flash("Put both cats on cushions first.");
    const pair = placed as number[];
    if (checkProblem(state, board, maxTries, pair)) return;
    commit({ check: pair });
  }

  function commit(move: Move) {
    const next = apply(state, board, maxTries, move);
    if (next === state) return;
    state = { ...next, lookout, placed: [...placed], marks: [...marks] };
    if (!state.marks?.length) delete state.marks;
    client.saveState(state);
    client.reportGuess(triesUsed(state), { livesLeft: Math.max(0, tries - triesUsed(state)) });
    if ("look" in move) shown = looks(state).length - 1;
    render(move);
    const result = resultOf(state, board, maxTries);
    if ("look" in move) {
      const seen = seenFrom(board, move.look);
      void landInTurn(
        [...board.floor].filter((t) => board.sight[move.look]![t]).map((t) => ({ el: room.tiles[t]!, kind: seen ? ("near" as const) : ("miss" as const), seal: false })),
        25,
      );
    } else if (result?.outcome === "won") {
      void landInTurn(board.cats.map((t) => ({ el: room.tiles[t]!, kind: "hit" as const, seal: true })), 200).then(() => setTimeout(() => client.complete(result), 300));
      return;
    } else land(room.node, "miss");
    if (result) setTimeout(() => client.complete(result), 900);
  }

  let flashTimer = 0;
  function flash(text: string) {
    message.textContent = text;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => render(), 2600);
  }

  function lookLine(i: number, at: number, done: boolean): HTMLLIElement {
    const n = seenFrom(board, at);
    const li = el("li", "move");
    const b = onTap("", "look-entry", () => {
      shown = shown === i ? null : i;
      render();
    });
    b.setAttribute("aria-pressed", String(shown === i));
    b.append(el("b", "", `Look ${i + 1}`), ` from ${tileName(at)}: `, el("strong", `seen seen-${n}`, plural(n, "cat", "cats")));
    b.appendChild(el("span", "show", shown === i ? "Shown" : "Show"));
    li.appendChild(b);
    if (done) li.classList.add("done");
    return li;
  }

  function render(last?: Move) {
    const status = statusOf(state, board, maxTries);
    const done = status !== "playing";
    const ls = looks(state);
    const shownAt = shown !== null ? ls[shown]?.look : undefined;
    const shade = new Set(shownAt === undefined ? [] : board.floor.filter((t) => board.sight[shownAt]![t]));
    const checked = state.moves.find((m): m is { check: number[] } => "check" in m)?.check ?? null;
    room.set({
      shade,
      looks: ls.map((m) => ({ at: m.look, seen: seenFrom(board, m.look) })),
      shown,
      lookout: done ? null : lookout,
      placed: done ? (checked ?? [null, null]) : placed,
      marks,
      cats: done ? board.cats : null,
      live: !done,
    });
    room.node.classList.toggle("done", done);

    const items = [
      lookout === null && !done ? trayItem(LOOKOUT, "Lookout", LOOKOUT_SVG, true) : null,
      ...Array.from({ length: CATS }, (_, i) => (placed[i] === null && !done ? trayItem(catItem(i), `Cat ${i + 1}`, CAT_SVG, true) : null)),
    ].filter((x): x is HTMLButtonElement => x !== null);
    tray.replaceChildren(...items);
    tray.hidden = done;
    tray.classList.toggle("empty", items.length === 0);
    if (!items.length && !done) tray.appendChild(el("p", "tray-note", "Drag the lookout or a cat back here to take it off the floor."));

    const used = triesUsed(state);
    lives.update(Math.max(0, tries - used));
    const looksLeft = Math.max(0, tries - used - 1);
    left.textContent = done ? `${plural(used, "try", "tries")} used of ${tries}` : `${plural(looksLeft, "look", "looks")} left, then 1 check`;
    actions.hidden = done;
    lookButton.disabled = lookout === null || looksLeft === 0;
    checkButton.disabled = placed.some((t) => t === null);

    log.replaceChildren(
      ...ls.map((m, i) => lookLine(i, m.look, done)),
      ...(checked
        ? [
            (() => {
              const right = isRight(board, checked);
              const li = el("li", `move check ${right ? "right" : "wrong"}`);
              li.append(verdictMark(verdictOf(right)), " ", right ? "Check: both cats found" : "Check: wrong cushions");
              return li;
            })(),
          ]
        : []),
    );
    log.hidden = log.childElementCount === 0;

    // The results sheet carries Mewtex's reaction; the review shows only the puzzle.
    if (done) {
      message.hidden = false;
      message.textContent = "The sleeping cats are on the purple cushions. Tap a look to see what it saw.";
      return;
    }
    if (last && "look" in last) {
      const n = seenFrom(board, last.look);
      message.textContent = `The lookout sees ${plural(n, "cat", "cats")}. ${n ? "They're somewhere in the shaded tiles." : "No cat on any shaded cushion."}`;
    } else if (lookout === null && !ls.length) message.textContent = "Drag the lookout onto a floor tile, then press Look.";
    else if (looksLeft === 0) message.textContent = "No looks left. Put both cats on cushions and check.";
    else message.textContent = "Look again, or put both cats on cushions and check. Tap a cushion to mark it no cat.";
  }

  render();
  const restored = resultOf(state, board, maxTries);
  if (restored) client.complete(restored);
}

connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) {
      client.reportError("Nap Spotter received an invalid puzzle.");
      return;
    }
    const board = boardOf(init.puzzle);
    const state = restoreState(init.savedState, board, init.maxTries);
    const fresh = state.moves.length === 0 && state.lookout == null && !state.placed?.some((t) => t !== null) && !state.marks?.length;
    if (fresh) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, board, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => {
    app.replaceChildren(el("p", "kit-message", err.message));
  });
