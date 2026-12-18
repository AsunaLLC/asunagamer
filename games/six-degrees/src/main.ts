import "@purrhaps/play/style.css";
import "./style.css";
import { element, start } from "@purrhaps/play";
import { seededShuffle } from "@purrhaps/play/shuffle";
import { playSound } from "@purrhaps/sdk/game";
import { parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { apply, canUndo, distance, limit, link, type Move, options, type Play, restore, scoreOf, shareBody, status, steps } from "./logic";
import { review } from "./review";
import { choice, distanceLine, linksAway, progress, title, trailList, undoControl } from "./view";

start(limit, parsePuzzle, (puzzle, saved, client, { introButton, seed }) => {
  let play: Play = restore(puzzle, saved);
  const main = document.querySelector("main")!;
  const { goal } = puzzle;

  function header(finished = false) {
    const bar = element("div", "", "play-bar");
    if (introButton) bar.append(introButton);
    return [bar, title(puzzle.start, goal), progress(play.picks, limit, finished)];
  }

  /** What the last move did to the distance to the goal. */
  function feedback() {
    const now = distance(puzzle, play.trail);
    const last = play.moves.at(-1);
    if (now === null) return distanceLine(`Dead end: nothing from here reaches ${goal}. Undo and try another movie.`, "worse");
    if (last === undefined) return distanceLine(linksAway(goal, now));
    if (last === null) return distanceLine(`Undone. ${linksAway(goal, now)}`);
    const before = distance(puzzle, play.trail.slice(0, -1));
    if (before !== null && now < before) return distanceLine(`Closer! ${linksAway(goal, now)}`, "closer");
    return distanceLine(`Not closer: ${linksAway(goal, now)} Undo to try another movie.`, "worse");
  }

  function finish(fresh: boolean) {
    const outcome = status(puzzle, play) === "won" ? "won" : "lost";
    main.replaceChildren(...header(true), review(puzzle, play));
    const { scoreLabel, score, perfect } = scoreOf(puzzle, play);
    const complete = () =>
      client.complete({ outcome, tries: play.picks, shareBody: shareBody(puzzle, play), scoreLabel, score, perfect });
    // Let the last link land before the host's results sheet covers it.
    if (fresh) setTimeout(complete, 700);
    else complete();
  }

  function move(m: Move) {
    const before = distance(puzzle, play.trail);
    play = apply(puzzle, play, m);
    const now = distance(puzzle, play.trail);
    if (m === null) playSound("deselect");
    else if (status(puzzle, play) === "won" || (now !== null && before !== null && now < before)) playSound("correct");
    else playSound("wrong");
    client.saveState(play.moves);
    if (m !== null) client.reportGuess(play.picks);
    render(true);
  }

  function render(fresh: boolean) {
    if (status(puzzle, play) !== "playing") return finish(fresh);
    const last = play.trail.at(-1) ?? puzzle.start;
    const next = options(puzzle, play.trail);
    main.replaceChildren(...header(), trailList(puzzle.start, steps(puzzle, play.trail)), feedback());
    main.append(
      element(
        "p",
        next.length
          ? `Tap a movie that shares an actor with ${last}.`
          : `No unused movie shares an actor with ${last}. Undo to go back.`,
        "prompt",
      ),
    );
    for (const movie of seededShuffle(next, seed + play.moves.length)) {
      const button = choice("button", { actor: link(puzzle, last, movie)!, movie });
      button.onclick = () => move(movie);
      main.append(button);
    }
    if (canUndo(puzzle, play)) {
      const undo = undoControl("button");
      undo.onclick = () => move(null);
      const row = element("div", "", "undo-row");
      row.append(undo, element("span", "The undone pick still counts.", "hint"));
      main.append(row);
    }
  }
  render(false);
}, { intro: INTRO });
