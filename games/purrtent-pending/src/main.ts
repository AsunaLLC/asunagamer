import { createLives, el, introButton, onTap, showIntro } from "@purrhaps/game-kit";
import "@purrhaps/game-kit/kit.css";
import { connectToHost, type GameClient } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import "@purrhaps/theme/tokens.css";
import { INTRO } from "./demo";
import { DRAWINGS } from "./drawings";
import { fileClaim, isRevealing, isValidPuzzle, progressOf, type Puzzle, restoreState, resultOf, type State } from "./logic";
import { drawingImage, reviewList, showZoom } from "./view";
import "./style.css";

const app = document.getElementById("app")!;

function start(puzzle: Puzzle, puzzleNumber: number, maxTries: number, initial: State, client: GameClient<State>) {
  let state = initial;
  const top = el("div", "top");
  top.appendChild(introButton({ ...INTRO, puzzleNumber }));
  const message = top.appendChild(el("p", "kit-message"));
  message.setAttribute("aria-live", "polite");
  const body = el("section", "case");
  const lives = createLives(maxTries);
  app.replaceChildren(top, lives.node, body);

  function save() {
    client.saveState(state);
  }

  function render(focus = false) {
    const p = progressOf(state, puzzle, maxTries);
    lives.update(p.left);
    body.replaceChildren();
    if (p.status !== "playing") {
      message.textContent = pickLine(p.status, puzzleNumber);
      body.appendChild(reviewList(puzzle, p.rounds));
      return;
    }
    const revealing = isRevealing(state, puzzle, maxTries);
    const index = revealing ? p.found - 1 : p.current;
    const drawing = puzzle.drawings[index]!;
    const tried = p.rounds[index]!;
    message.textContent = revealing ? "Claim approved. Hmph. You read the evidence." :
      tried.length ? "That claim contradicts the evidence. Try another." : "Names are easy. Prove you understand the invention.";
    const heading = body.appendChild(el("h2", "case-title", `Case ${index + 1}/5 · ${drawing.answer}`));
    heading.tabIndex = -1;
    const image = body.appendChild(onTap("", "viewer-sheet", () => showZoom(DRAWINGS[drawing.image], drawing.answer)));
    image.setAttribute("aria-label", `Zoom in on ${drawing.answer}`);
    image.appendChild(drawingImage(DRAWINGS[drawing.image], `${drawing.answer}: ${drawing.figure}`));
    image.appendChild(el("span", "zoom-hint", "Tap to inspect"));

    if (revealing) {
      body.appendChild(el("p", "approved", drawing.claims[drawing.correct]!));
      body.appendChild(el("p", "explanation", drawing.note));
      body.appendChild(onTap("Next case", "kit-btn primary", () => {
        state = { ...state, advanced: p.found, selected: null };
        save();
        render(true);
      }));
    } else {
      const evidence = body.appendChild(el("section", "evidence"));
      evidence.setAttribute("aria-label", "Patent evidence");
      evidence.appendChild(el("h3", "", "Evidence"));
      for (const line of drawing.evidence) evidence.appendChild(el("p", "", line));
      body.appendChild(el("h3", "question", drawing.question));
      const claims = body.appendChild(el("div", "claims"));
      claims.setAttribute("role", "group");
      claims.setAttribute("aria-label", "Competing claims");
      const buttons = drawing.claims.map((claim, i) => {
        const button = claims.appendChild(onTap(claim, "claim", () => {
          state = { ...state, selected: i };
          save();
          buttons.forEach((b, n) => b.setAttribute("aria-pressed", String(n === i)));
          file.disabled = false;
        }));
        button.disabled = tried.includes(i);
        button.setAttribute("aria-pressed", String(state.selected === i));
        if (button.disabled) button.appendChild(el("span", "rejected", "Rejected"));
        return button;
      });
      const file = body.appendChild(onTap("File claim", "kit-btn primary", () => {
        if (state.selected === null) return;
        const next = fileClaim(state, puzzle, maxTries, state.selected);
        if (next === state) return;
        state = next;
        save();
        client.reportGuess(state.picks.length);
        render(true);
        const result = resultOf(state, puzzle, maxTries);
        if (result) client.complete(result);
      }));
      file.disabled = state.selected === null;
    }
    if (focus) heading.focus();
  }

  render();
  const result = resultOf(state, puzzle, maxTries);
  if (result) client.complete(result);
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
