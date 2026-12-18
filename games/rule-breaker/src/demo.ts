/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions, verdictTag } from "@purrhaps/game-kit";
import type { Tile } from "./logic";
import { evidenceBox, iconLabel, SIDE_SVG, tileNode } from "./view";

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

/** Two sort bins with tiles in them, as in the game's step 2. */
function bins(follows: Tile[], breaks: Tile[]) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-bins"));
    for (const [title, svg, tiles] of [["Follows", SIDE_SVG.follows, follows], ["Breaks", SIDE_SVG.breaks, breaks]] as const) {
      const bin = wrap.appendChild(el("div", "bin"));
      bin.appendChild(iconLabel("span", "bin-title", svg, title));
      const row = bin.appendChild(el("div", "bin-tiles"));
      for (const tile of tiles) row.appendChild(tileNode(tile, "tile kit-pop"));
    }
  };
}

const MYSTERY_FOLLOWS = [t(3, "purple", "solid", "circle"), t(2, "pink", "hollow", "circle")];
const MYSTERY_BREAKS = [t(1, "tangerine", "hollow", "square")];

export const INTRO: IntroOptions = {
  title: "Rule Breaker",
  tagline: "A secret rule sorts the tiles. Crack it.",
  rules: [
    "A secret rule decides which tiles follow it. It can use shape, colour, number of shapes and fill.",
    "Test a tile: build any tile and see whether it follows the rule. Each test costs 1 try.",
    "Sort: put the six mystery tiles into Follows or Breaks and check. A right sort wins. A wrong sort costs 3 tries and only tells you it's wrong.",
    "You have 8 tries. Par is 3: two tests and a right sort.",
  ],
  demo: [
    { caption: "A secret rule sorts tiles. These follow it…", render: board(FOLLOWS, []) },
    { caption: "…and these break it. Here the rule is \"circles\". Yours will be trickier.", duration: 3400, render: board(FOLLOWS, BREAKS) },
    {
      caption: "Step 1, test: build any tile and press Test this tile. It costs 1 try.",
      render(stage) {
        const wrap = stage.appendChild(el("div", "demo-test"));
        wrap.appendChild(tileNode(TEST, "tile big kit-pop"));
        wrap.appendChild(el("span", "kit-btn primary kit-tap", "Test this tile"));
      },
    },
    { caption: "The tile lands on its side. Two triangles: breaks the rule.", duration: 3200, render: board(FOLLOWS, BREAKS, [TEST]) },
    {
      caption: "Step 2, sort: drag the six mystery tiles into Follows or Breaks, then press Check sort.",
      duration: 3800,
      render(stage) {
        bins(MYSTERY_FOLLOWS, MYSTERY_BREAKS)(stage);
        stage.appendChild(el("span", "kit-btn primary kit-tap", "Check sort"));
      },
    },
    {
      caption: "A right sort wins. A wrong sort costs 3 tries and doesn't say which tiles are wrong, so test first.",
      duration: 3800,
      render(stage) {
        bins(MYSTERY_FOLLOWS, MYSTERY_BREAKS)(stage);
        stage.appendChild(el("p", "demo-note")).appendChild(verdictTag("wrong", "Wrong sort: 3 tries gone"));
      },
    },
    {
      caption: "You have 8 tries. Par is 3: two tests and a right sort.",
      render(stage) {
        const lives = createLives(8);
        lives.update(5);
        stage.appendChild(lives.node).classList.add("demo-lives");
        stage.appendChild(el("p", "demo-note", "5 tries left"));
      },
    },
  ],
};
