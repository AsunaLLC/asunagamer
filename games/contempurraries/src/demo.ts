/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { dotPairs, type Dot, overlapMatrix, pairsRight } from "./logic";
import { checkChip, fixedTag, lifespans, type WebLine, webView } from "./view";

// Made-up cats, so the demo can never spoil a real day. Tabby lived long enough to meet everyone.
const CATS = [
  { name: "Lord Whiskers", born: 1702, died: 1761 },
  { name: "Lady Mittens", born: 1745, died: 1801 },
  { name: "Dr Biscuit", born: 1790, died: 1838 },
  { name: "Saint Tabby", born: 1730, died: 1812 },
];
const DOTS: Dot[] = [
  { x: 14, y: 22 },
  { x: 86, y: 22 },
  { x: 86, y: 80 },
  { x: 30, y: 82 },
];
/** The answer: cat index on each dot. */
const ANSWER = [0, 1, 2, 3];
const OVERLAP = overlapMatrix(CATS);
const LINES: WebLine[] = dotPairs(4)
  .filter(([a, b]) => OVERLAP[ANSWER[a]!]![ANSWER[b]!])
  .map(([a, b]) => ({ a, b, kind: "line" }));
const lineMatrix = DOTS.map((_, a) => DOTS.map((_, b) => LINES.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))));
/** First try: Whiskers and Mittens swapped. The count comes from the real rules. */
const FIRST = [1, 0, 2, 3];
const right = (board: number[]) => pairsRight(lineMatrix, OVERLAP, board);

function web(board: (number | null)[], opts: { drop?: number; className?: string } = {}): HTMLElement {
  const w = webView(DOTS, LINES, (dot) => {
    const who = board[dot];
    return who === null || who === undefined ? null : fixedTag(CATS[who]!.name);
  }, { targets: false, label: "Demo web" });
  w.classList.add("demo-web");
  if (opts.drop !== undefined) w.querySelectorAll(".spot")[opts.drop]?.classList.add("demo-drop");
  return w;
}

function lives(left: number): HTMLElement {
  const l = createLives(4);
  l.update(left);
  l.node.classList.add("demo-lives");
  return l.node;
}

function log(...chips: [number, number][]): HTMLElement {
  const list = el("ol", "check-log");
  for (const [n, r] of chips) list.appendChild(checkChip(n, r, 6)).classList.add("kit-pop");
  return list;
}

export const INTRO: IntroOptions = {
  title: "Contempurraries",
  tagline: "Mewtex drew lines between famous people who were alive at the same time. Put every name on the right dot.",
  rules: [
    "A line joins two people whose lifetimes overlapped. No line: one died before the other was born.",
    "Drag each name onto a dot, or tap a name and then a dot. Moving names is free.",
    "Check tells you how many pairs are right, never which. You have 4 checks.",
    "Get the whole web on the first check for a Purrfect.",
  ],
  demo: [
    {
      caption: "Each line joins two people who were alive at the same time. No line: they never were.",
      duration: 3800,
      render(stage) {
        stage.appendChild(web([null, null, null, null])).classList.add("kit-pop");
      },
    },
    {
      caption: "Drag a name onto a dot. Or tap the name, then the dot.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(web([null, null, null, null], { drop: 3 }));
        col.appendChild(fixedTag("Saint Tabby", "demo-dragging"));
      },
    },
    {
      caption: "Read the web: the dot joined to everyone lived through all their lives.",
      duration: 3800,
      render(stage) {
        stage.appendChild(web([null, null, null, 3])).classList.add("kit-pop");
      },
    },
    {
      caption: `Every dot filled? Press Check. ${right(FIRST)} of 6 pairs right, but it won't say which.`,
      duration: 4200,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(web(FIRST));
        const row = col.appendChild(el("div", "demo-row"));
        row.appendChild(log([1, right(FIRST)]));
        row.appendChild(lives(3));
      },
    },
    {
      caption: "Swap two names and check again. Every pair right wins.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(web(ANSWER)).classList.add("kit-pop");
        col.appendChild(log([1, right(FIRST)], [2, right(ANSWER)]));
      },
    },
    {
      caption: "Afterwards, see everyone's lifetime. Solve it on the first check for a Purrfect.",
      duration: 4000,
      render(stage) {
        stage.appendChild(lifespans(CATS)).classList.add("kit-pop");
      },
    },
  ],
};
