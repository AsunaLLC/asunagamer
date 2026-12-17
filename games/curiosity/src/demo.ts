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
  title: "Purrsona",
  tagline: "A famous person's fact file, with every fact hidden.",
  rules: [
    "The file is about one famous person. You can read the labels, not the facts.",
    "Tap Reveal on a row to see its fact. Each reveal costs one of your six lives.",
    "Type a name, pick it from the list and press Guess. A wrong guess costs a life too.",
    "Your last life can only be used to guess, so you can reveal at most five rows.",
    "Pick the rows that narrow it down fastest. Guess right after one reveal or none for a Purrfect score.",
  ],
  demo: [
    {
      caption: "Today's fact file is about one famous person. You see the labels, not the facts.",
      render: scene([], { lives: 6 }),
    },
    {
      caption: "Tap Reveal to see a row's fact. Each reveal costs one of your six lives.",
      render: scene([0], { lives: 5, tap: 0, flip: 0 }),
    },
    {
      caption: "Choose rows that narrow it down fast. Born in 1867, in Warsaw…",
      duration: 3400,
      render: scene([0, 1], { lives: 4, tap: 1, flip: 1 }),
    },
    {
      caption: "Know who it is? Type a name, pick it from the list and press Guess.",
      duration: 3400,
      render(stage) {
        const wrap = stage.appendChild(el("div", "demo-col"));
        const row = wrap.appendChild(el("div", "guess-row demo-guess"));
        row.appendChild(el("span", "guess-input fake", "Marie Cu"));
        row.appendChild(el("span", "kit-btn primary guess-button", "Guess"));
        const list = wrap.appendChild(el("ul", "suggest demo-suggest"));
        list.appendChild(el("li", "option active kit-tap", "Marie Curie"));
        list.appendChild(el("li", "option", "Pierre Curie"));
      },
    },
    {
      caption: "Solved after two reveals. Wrong guesses cost a life too, so guess when you're fairly sure.",
      duration: 3600,
      render: scene([0, 1], { name: "Marie Curie", lives: 4 }),
    },
  ],
};
