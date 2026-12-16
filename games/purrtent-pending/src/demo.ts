/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import { matchCount } from "./logic";
import { card, caseNotes, createViewer, setCard, setThumb, thumb } from "./view";

// Demo "patents" (not today's): simple sketches in the style of a patent sheet.
function sheet(lines: string, labels: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160">` +
    `<g fill="none" stroke="${PALETTE.ink}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${lines}</g>` +
    `<g fill="${PALETTE.ink}" font-family="Georgia, serif" font-style="italic" font-size="14">${labels}</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const YARN = sheet(
  `<circle cx="88" cy="78" r="48"/><path d="M44 60c30 10 62 40 78 66M50 102c18-30 50-58 84-64M62 40c4 30 34 70 70 76M40 82c32-4 72 8 94 30M88 30c-10 34-6 76 14 96"/><path d="M128 104c18 8 26 24 18 36s-26 6-20-6 30-6 44 4"/><path d="M98 16l6 12M160 136l10 4"/>`,
  `<text x="92" y="14">1</text><text x="172" y="146">2</text>`,
);
const UMBRELLA = sheet(
  `<path d="M24 74Q100-6 176 74"/><path d="M24 74q19-12 38 0q19-12 38 0q19-12 38 0q19-12 38 0"/><path d="M100 34L62 74M100 34L138 74M100 34v104q0 14-12 14t-10-12"/><path d="M100 22v12"/><path d="M150 40l14-10M112 110h16"/>`,
  `<text x="166" y="30">3</text><text x="132" y="114">4</text>`,
);
const CAT_FLAP = sheet(
  `<rect x="44" y="12" width="112" height="140" rx="3"/><rect x="72" y="84" width="56" height="54" rx="10"/><path d="M76 92h48" stroke-dasharray="4 4"/><path d="M128 84q26 16 18 50" stroke-dasharray="5 5"/><circle cx="140" cy="76" r="4"/><path d="M58 30h14M164 120l14 4"/>`,
  `<text x="76" y="34">5</text><text x="180" y="128">6</text>`,
);

const DEMO_SRC = [YARN, UMBRELLA, CAT_FLAP];
const DEMO_ANSWERS = ["Ball of yarn", "Umbrella", "Cat flap"];
const DEMO_CARDS = ["Ball of yarn", "Cat flap", "Kite", "Umbrella"];
const FIRST = ["Ball of yarn", "Kite", "Cat flap"];
const SECOND = ["Ball of yarn", "Umbrella", "Cat flap"];

interface Scene {
  current: number;
  picks: (string | null)[];
  /** Card picked up by a tap (placeable's held state), with a tap ring on this drawing's tab. */
  held?: { card: string; tab: number };
  /** Card shown mid-drag over the drawing on show. */
  dragging?: string;
}

/** One frame of the demo. Returns the scene's root and the column beside the drawing. */
function scene(stage: HTMLElement, s: Scene): { root: HTMLElement; side: HTMLElement } {
  const root = stage.appendChild(el("div", "demo"));
  root.inert = true;
  root.classList.toggle("kit-place-active", !!(s.held || s.dragging));
  const viewer = createViewer();
  viewer.set(s.current, DEMO_SRC[s.current]!, s.picks[s.current] ?? null, []);
  if (s.dragging) viewer.sheet.classList.add("kit-place-over");
  root.appendChild(viewer.node);
  const side = root.appendChild(el("div", "demo-side"));
  const strip = side.appendChild(el("div", "strip"));
  DEMO_SRC.forEach((src, i) => {
    const tab = strip.appendChild(thumb(i, src));
    setThumb(tab, i, i === s.current, s.picks[i] ?? null);
    if (s.held?.tab === i) tab.classList.add("kit-tap");
  });
  const deck = side.appendChild(el("div", "deck"));
  for (const label of DEMO_CARDS) {
    const b = deck.appendChild(card(label));
    const at = s.picks.indexOf(label);
    setCard(b, label, at >= 0 ? at : null, s.current);
    if (label === s.held?.card) b.classList.add("kit-place-held");
    if (label === s.dragging) b.classList.add("kit-place-source");
  }
  if (s.dragging) root.appendChild(card(s.dragging)).classList.add("demo-ghost");
  return { root, side };
}

/** Draw `first`, then swap to `then` after a beat, like a short clip. */
function clip(first: Scene, then: Scene, ms = 1500) {
  return (stage: HTMLElement) => {
    // The intro reuses one stage for every step: only swap if this step is still on show.
    const { root } = scene(stage, first);
    setTimeout(() => {
      if (!root.isConnected) return;
      stage.replaceChildren();
      scene(stage, then);
    }, ms);
  };
}

function notes(filings: string[][]) {
  return (stage: HTMLElement) => {
    const box = stage.appendChild(el("div", "demo-notes kit-pop"));
    box.appendChild(caseNotes(filings, filings.map((f) => matchCount(f, DEMO_ANSWERS))));
  };
}

export const INTRO: IntroOptions = {
  title: "Purrtent Pending",
  tagline: "Five drawings from old US patents. What did each one become?",
  rules: [
    "Drag each invention onto the drawing you think it became, or tap an invention and then the drawing. Tap a drawing to zoom in.",
    "Three inventions are decoys. When every drawing has a match, file your claim. It costs a paw.",
    "Mewtex only says how many of the five are right, never which. Change what you doubt and file again.",
    "You have five paws. Fewer filings score higher, and all five on the first filing is a Purrfect.",
  ],
  demo: [
    {
      caption: "Mewtex dug old drawings out of the patent office. Each became something you know.",
      render(stage) {
        scene(stage, { current: 0, picks: [null, null, null] });
      },
    },
    {
      caption: "Drag an invention onto the drawing you think it became.",
      duration: 3400,
      render: clip(
        { current: 0, picks: [null, null, null], dragging: "Ball of yarn" },
        { current: 1, picks: ["Ball of yarn", null, null] },
      ),
    },
    {
      caption: "Or tap an invention to pick it up, then tap the drawing it goes on.",
      duration: 3400,
      render: clip(
        { current: 1, picks: ["Ball of yarn", null, null], held: { card: "Kite", tab: 1 } },
        { current: 2, picks: ["Ball of yarn", "Kite", null] },
      ),
    },
    {
      caption: "Some inventions are decoys. Match every drawing, then file your claim for a paw.",
      duration: 3400,
      render(stage) {
        const { side } = scene(stage, { current: 2, picks: FIRST });
        side.appendChild(el("span", "kit-btn primary demo-file kit-tap", "File claim"));
      },
    },
    {
      caption: "Mewtex only says how many are right. Two of three here, but which two?",
      duration: 3800,
      render: notes([FIRST]),
    },
    {
      caption: "Change what you doubt and file again. Kite to umbrella made it three: solved.",
      duration: 4000,
      render: notes([FIRST, SECOND]),
    },
    {
      caption: "You have five paws. Fewer filings score higher. All five at once is a Purrfect.",
      render(stage) {
        const lives = createLives(5);
        lives.update(3);
        stage.appendChild(el("div", "demo-lives")).appendChild(lives.node);
      },
    },
  ],
};
