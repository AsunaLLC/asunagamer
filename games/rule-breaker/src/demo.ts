/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import type { Tile } from "./logic";
import { evidenceBox, icon, MARK_SVG, tileNode } from "./view";

// Demo rule, not today's: "it's a circle".
const t = (count: 1 | 2 | 3, color: Tile["color"], fill: Tile["fill"], shape: Tile["shape"]): Tile => ({ count, color, fill, shape });
const FOLLOWS = [t(1, "purple", "solid", "circle"), t(3, "pink", "hollow", "circle"), t(2, "tangerine", "solid", "circle")];
const BREAKS = [t(2, "purple", "solid", "square"), t(1, "pink", "hollow", "triangle"), t(3, "tangerine", "solid", "square")];
const TEST = t(2, "pink", "solid", "triangle");

function board(follows: Tile[], breaks: Tile[], tested: Tile[] = []) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-board"));
    if (follows.length) wrap.appendChild(evidenceBox("follows", follows, []));
    if (breaks.length) wrap.appendChild(evidenceBox("breaks", breaks, tested));
  };
}

export const INTRO: IntroOptions = {
  title: "Rule Breaker",
  tagline: "A secret rule sorts the tiles. Crack it.",
  rules: [
    "A secret rule decides which tiles follow it, based on shape, colour, count and fill.",
    "Study the examples, then build your own tiles to test your theory. Each test costs a paw.",
    "When you're sure, sort the six mystery tiles and submit. You only learn how many you got right.",
    "A test costs a paw, a wrong sort costs three. You have eight.",
    "Crack it within three paws, say two tests and a sort, for a Purrfect.",
  ],
  demo: [
    { caption: "A secret rule sorts tiles. These tiles follow it…", render: board(FOLLOWS, []) },
    { caption: "…and these break it. What's the rule? (Here: it's a circle.)", duration: 3400, render: board(FOLLOWS, BREAKS) },
    {
      caption: "Build any tile and test it to check your theory.",
      render(stage) {
        const wrap = stage.appendChild(el("div", "demo-test"));
        wrap.appendChild(tileNode(TEST, "tile big kit-pop"));
        wrap.appendChild(el("span", "kit-btn primary kit-tap", "Test this tile"));
      },
    },
    { caption: "The answer joins the evidence. Two triangles: breaks.", duration: 3200, render: board(FOLLOWS, BREAKS, [TEST]) },
    {
      caption: "Then sort six mystery tiles. You're only told how many are right.",
      duration: 3600,
      render(stage) {
        const wrap = stage.appendChild(el("div", "demo-sort"));
        const tiles = [t(3, "purple", "solid", "circle"), t(1, "tangerine", "hollow", "square"), t(2, "pink", "solid", "circle")];
        const verdicts = [true, false, true];
        tiles.forEach((tile, i) => {
          const cell = wrap.appendChild(el("div", "demo-sort-cell"));
          cell.appendChild(tileNode(tile));
          const verdict = cell.appendChild(el("b", `demo-verdict ${verdicts[i] ? "yes" : "no"} kit-pop`));
          verdict.appendChild(icon(verdicts[i] ? MARK_SVG.yes : MARK_SVG.no));
        });
        stage.appendChild(el("p", "demo-note", "3 of 3 right!"));
      },
    },
    {
      caption: "A test costs a paw, a wrong sort three. Crack it with paws to spare.",
      render(stage) {
        const lives = createLives(8);
        lives.update(5);
        stage.appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
