import "@purrhaps/play/style.css";
import "./style.css";
import { element, start } from "@purrhaps/play";
import { seededShuffle } from "@purrhaps/play/shuffle";
import { pickLine } from "@purrhaps/theme";
import { parsePuzzle } from "./content";
import { INTRO } from "./demo";
import { limit, link, options, restore, scoreOf, shareBody, status, trail } from "./logic";
import { review } from "./review";
import { choice, progress, title, trailList } from "./view";

start(limit, parsePuzzle, (puzzle, saved, client, { introButton, seed }) => {
  const path = restore(puzzle, saved);
  const main = document.querySelector("main")!;

  function header() {
    const bar = element("div", "", "play-bar");
    if (introButton) bar.append(introButton);
    return [bar, title(puzzle.start, puzzle.goal), progress(path.length, limit)];
  }

  function finish(fresh: boolean) {
    const outcome = status(puzzle, path) === "won" ? "won" : "lost";
    main.replaceChildren(...header(), element("strong", pickLine(outcome, seed), "verdict"), review(puzzle, path));
    const { scoreLabel, score, perfect } = scoreOf(puzzle, path);
    const complete = () =>
      client.complete({ outcome, tries: path.length, shareBody: shareBody(puzzle, path), scoreLabel, score, perfect });
    // Let the last link land before the host's results dialog covers it.
    if (fresh) setTimeout(complete, 700);
    else complete();
  }

  function render(fresh: boolean) {
    if (status(puzzle, path) !== "playing") return finish(fresh);
    const last = path.at(-1) ?? puzzle.start;
    main.replaceChildren(...header(), trailList(puzzle.start, trail(puzzle, path)));
    main.append(element("p", "Pick a film that shares a cast member. No take-backs. Shortest trail wins."));
    for (const movie of seededShuffle(options(puzzle, path), seed + path.length)) {
      const button = choice("button", { actor: link(puzzle, last, movie)!, movie });
      button.onclick = () => {
        path.push(movie);
        client.saveState(path);
        client.reportGuess(path.length);
        render(true);
      };
      main.append(button);
    }
  }
  render(false);
}, { intro: INTRO });
