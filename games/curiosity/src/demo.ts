/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { fileCard, fileHead, type RowView } from "./view";

// A demo file about someone else (not today's person). Facts from Wikidata Q7186.
const DEMO = [
  { label: "Born", value: "7 November 1867" },
  { label: "Birthplace", value: "Warsaw" },
  { label: "Award", value: "Nobel Prize in Physics" },
  { label: "Field", value: "physics, chemistry" },
];

function scene(open: number[], opts: { name?: string; lives?: number; tap?: number; flip?: number } = {}) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-col"));
    const rows: RowView[] = DEMO.map((f, i) => {
      const n = open.indexOf(i);
      if (n >= 0) return { kind: "open", label: f.label, value: f.value, order: n + 1, flip: i === opts.flip };
      if (opts.name) return { kind: "unseen", label: f.label, value: f.value };
      return { kind: "closed", label: f.label, onPeek: () => {} };
    });
    const card = wrap.appendChild(fileCard(opts.name ? fileHead(opts.name) : fileHead(null), rows, "mini kit-pop"));
    if (opts.tap !== undefined) card.querySelectorAll(".file-row")[opts.tap]?.classList.add("kit-tap");
    if (opts.lives !== undefined) {
      const lives = createLives(6);
      lives.update(opts.lives);
      wrap.appendChild(lives.node).classList.add("demo-lives");
    }
  };
}

export const INTRO: IntroOptions = {
  title: "Curiosity",
  tagline: "A famous person's fact file, with every fact hidden.",
  rules: [
    "The file is about one famous person. You can read the labels, not the facts.",
    "Tap a row to peek at its fact. Each peek costs one of your six lives.",
    "Type a name and pounce. A wrong pounce costs a life too, and your last life is for pouncing.",
    "You can't see every row, so pick the ones that narrow it down fastest. One peek or none is Purrfect.",
  ],
  demo: [
    {
      caption: "Today's fact file is about one famous person. You see the labels, not the facts.",
      render: scene([], { lives: 6 }),
    },
    {
      caption: "Tap a row to peek. Each peek costs one of your six lives.",
      render: scene([0], { lives: 5, tap: 0, flip: 0 }),
    },
    {
      caption: "Choose clues that narrow it down fast. Born in 1867, in Warsaw…",
      duration: 3400,
      render: scene([0, 1], { lives: 4, tap: 1, flip: 1 }),
    },
    {
      caption: "Know who it is? Type a name, pick it from the list and pounce.",
      duration: 3400,
      render(stage) {
        const wrap = stage.appendChild(el("div", "demo-col"));
        const row = wrap.appendChild(el("div", "guess-row demo-guess"));
        row.appendChild(el("span", "guess-input fake", "Marie Cu"));
        row.appendChild(el("span", "kit-btn primary pounce", "Pounce"));
        const list = wrap.appendChild(el("ul", "suggest demo-suggest"));
        list.appendChild(el("li", "option active kit-tap", "Marie Curie"));
        list.appendChild(el("li", "option", "Pierre Curie"));
      },
    },
    {
      caption: "Got it in two peeks! Every life you keep counts. Wrong pounces cost one too.",
      duration: 3600,
      render: scene([0, 1], { name: "Marie Curie", lives: 4 }),
    },
  ],
};
