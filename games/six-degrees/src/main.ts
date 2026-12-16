import "@purrhaps/play/style.css";
import "./style.css";
import { element, start } from "@purrhaps/play";
import { seededShuffle } from "@purrhaps/play/shuffle";
import { pickLine } from "@purrhaps/theme";
import { INTRO } from "./demo";
import { first, goal, limit, link, options, restore, scoreOf, shareBody, status, trail } from "./logic";
import { review } from "./review";
import { choice, progress, title, trailList } from "./view";

start(limit, (seed, saved, client, { introButton }) => {
  const path = restore(saved);
  const main = document.querySelector("main")!;

  function header() {
    const bar = element("div", "", "play-bar");
    if (introButton) bar.append(introButton);
    return [bar, title(first, goal), progress(path.length, limit)];
  }

  function finish(fresh: boolean) {
    const outcome = status(path) === "won" ? "won" : "lost";
    main.replaceChildren(...header(), element("strong", pickLine(outcome, seed), "verdict"), review(path));
    const { scoreLabel, score, perfect } = scoreOf(path);
    const complete = () => client.complete({ outcome, tries: path.length, shareBody: shareBody(path), scoreLabel, score, perfect });
    // Let the last link land before the host's results dialog covers it.
    if (fresh) setTimeout(complete, 700);
    else complete();
  }

  function render(fresh: boolean) {
    if (status(path) !== "playing") return finish(fresh);
    const last = path.at(-1) ?? first;
    main.replaceChildren(...header(), trailList(first, trail(path)));
    main.append(element("p", "Pick a film that shares a cast member. No take-backs. Shortest trail wins."));
    for (const movie of seededShuffle(options(path), seed + path.length)) {
      const button = choice("button", { actor: link(last, movie)!, movie });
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
