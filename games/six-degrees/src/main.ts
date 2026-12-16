import "@purrhaps/play/style.css";
import "./style.css";
import { element, lives, start } from "@purrhaps/play";
import { seededShuffle } from "@purrhaps/play/shuffle";
import { pickLine } from "@purrhaps/theme";
import { first, goal, limit, link, options, restore } from "./logic";

start(limit, (seed, saved, client) => {
  const path = restore(saved);
  const main = document.querySelector("main")!;
  function render() {
    const title = element("h2", `${first} → ${goal}`);
    const progress = element("div", "", "row");
    progress.append(element("strong", `${path.length} of ${limit} links`), lives(limit, path.length));
    const chain = element("ol", "");
    let last = first;
    chain.append(element("li", first));
    for (const movie of path) {
      const step = element("li", "");
      step.append(element("span", `↓ ${link(last, movie)}`), element("strong", movie));
      chain.append(step);
      last = movie;
    }
    main.replaceChildren(title, progress, chain);
    const choices = seededShuffle(options(path), seed + path.length);
    if (choices.length === 0) {
      const outcome = last === goal ? "won" : "lost";
      main.append(element("strong", pickLine(outcome, seed)));
      if (outcome === "lost") main.append(element("p", "The trail went cold. No more links."));
      const result = outcome === "won" ? `${path.length} links` : "No connection";
      client.complete({ outcome, tries: path.length, shareBody: result });
      return;
    }
    main.append(element("p", "Pick a shared cast member’s film. No take-backs. Shortest chain wins."));
    for (const movie of choices) {
      const button = element("button", "", "row");
      button.append(element("strong", movie), element("span", link(last, movie)!));
      button.onclick = () => {
        path.push(movie);
        client.saveState(path);
        client.reportGuess(path.length);
        render();
      };
      main.append(button);
    }
  }
  render();
});
