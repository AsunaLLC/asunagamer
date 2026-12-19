/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { el, type IntroOptions, onDarkFill, verdictMark } from "@purrhaps/game-kit";
import { firstDiff, trueGap } from "./logic";
import { clueChip, letters, pageRow, wordCard } from "./view";

// Demo page (not a real puzzle): the alphabet T O S E A C R. The rules check it in logic.test.ts.
export const DEMO_LETTERS = "tosearc";
export const DEMO_PAGE = ["toe", "tea", "tar", "sat", "ace"];
export const DEMO_WORD = "sea";

/** The demo page, with optional highlights, a dragged card over a gap or a filed card. */
function demoPage(opts: { compare?: [number, number]; drop?: number; filed?: number; mark?: "hit" } = {}): HTMLElement {
  const page = el("ol", "page demo-page");
  const at = opts.compare ? firstDiff(DEMO_PAGE[opts.compare[0]]!, DEMO_PAGE[opts.compare[1]]!) : -1;
  for (let g = 0; g <= DEMO_PAGE.length; g++) {
    const gap = page.appendChild(el("li", `gap${opts.drop === g ? " demo-drop" : ""}${opts.filed === g ? " full" : ""}`));
    if (opts.filed === g) {
      const c = gap.appendChild(el("span", `card filed${opts.mark ? ` ${opts.mark}` : ""}`));
      if (opts.mark) onDarkFill(c).appendChild(verdictMark("right"));
      c.appendChild(letters(DEMO_WORD));
      c.classList.add("kit-pop");
    }
    if (g < DEMO_PAGE.length) {
      const item = page.appendChild(el("li", "row-item"));
      const row = item.appendChild(pageRow(DEMO_PAGE[g]!, { mark: opts.compare?.includes(g) ? at : -1 }));
      row.tabIndex = -1;
      if (opts.compare?.includes(g)) row.classList.add("kit-tap");
    }
  }
  return page;
}

function chips(clues: string[]): HTMLElement {
  const list = el("ul", "clues demo-clues");
  for (const c of clues) list.appendChild(clueChip(c)).classList.add("kit-pop");
  return list;
}

function demoCard(className = ""): HTMLElement {
  const c = wordCard(DEMO_WORD, 0);
  delete c.dataset.placeItem;
  c.tabIndex = -1;
  if (className) c.classList.add(...className.split(" "));
  return c;
}

// Sanity: the demo's word really belongs in gap 3 (between TAR and SAT).
const DEMO_GAP = trueGap(DEMO_LETTERS, DEMO_PAGE, DEMO_WORD);

export const INTRO: IntroOptions = {
  title: "Mewphabet",
  tagline: "Mewtex's dictionary uses its own alphabet. Crack the letter order, then file five new words.",
  rules: [
    "The page lists real words in Mewtex's secret alphabet order.",
    "Where two words first differ, the upper word's letter comes first. Tap two words to compare them.",
    "Drag each new word into the gap where it belongs, or tap it and then a gap. Moving words is free.",
    "Submit once: two of five right clears it (random gaps rarely do), all five is Purrfect.",
  ],
  demo: [
    {
      caption: "Mewtex's dictionary: real words, sorted in a secret alphabet.",
      duration: 3200,
      render(stage) {
        stage.appendChild(demoPage()).classList.add("kit-pop");
      },
    },
    {
      caption: "Tap two words. Where they first differ, the upper one's letter comes first: O before E.",
      duration: 4200,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(chips(["oe"]));
        col.appendChild(demoPage({ compare: [0, 1] }));
      },
    },
    {
      caption: "Chain your clues: T before S, and S before A, so T comes before A too.",
      duration: 4200,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(chips(["oe", "ea", "ts", "sa"]));
        col.appendChild(demoPage({ compare: [2, 3] }));
      },
    },
    {
      caption: "Drag each new word into its gap. SEA comes after TAR (T before S) and before SAT (E before A).",
      duration: 5000,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(demoCard("demo-dragging"));
        col.appendChild(demoPage({ drop: DEMO_GAP }));
      },
    },
    {
      caption: "Moving words is free. When all five are filed, Submit. You only get one.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(demoPage({ filed: DEMO_GAP }));
        const b = col.appendChild(el("span", "kit-btn primary submit kit-tap", "Submit"));
        b.setAttribute("aria-hidden", "true");
      },
    },
    {
      caption: "Two of five in the right gap clears it, and every extra word scores more. All five is Purrfect.",
      duration: 3600,
      render(stage) {
        stage.appendChild(demoPage({ filed: DEMO_GAP, mark: "hit" }));
      },
    },
  ],
};
