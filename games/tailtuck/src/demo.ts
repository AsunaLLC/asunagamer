/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { LIVES } from "./logic";
import { lettersOf, type Span } from "./text";
import { storyView, themeView } from "./view";

// Demo story, not a real puzzle: three birds tucked across gaps, and SATIN as a wrong check.
const STORY = "She took items off his wand, then sat in my good overcoat.";
const { chars } = lettersOf(STORY);
const at = (w: string): Span => [chars.indexOf(w), chars.indexOf(w) + w.length];
const KITE = at("kite");
const SWAN = at("swan");
const DOVE = at("dove");
const SATIN = at("satin");

interface Scene {
  found: Span[];
  words: string[];
  selection?: Span | null;
  flash?: { span: Span; hit: boolean } | null;
  missed?: Span[];
  lives?: number;
  theme?: boolean;
  picked?: string;
  tap?: number;
}

function scene(s: Scene) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo"));
    wrap.appendChild(themeView(s.theme ? "Birds" : null, 3 - s.words.length));
    const story = storyView(STORY);
    const box = wrap.appendChild(el("div", "story-box"));
    box.appendChild(story.node);
    story.paint({ found: s.found, missed: s.missed, selection: s.selection, flash: s.flash });
    if (s.tap !== undefined) story.letters[s.tap]!.classList.add("kit-tap");
    // One compact row under the story: the run being picked, or the finds and lives.
    const row = wrap.appendChild(el("div", "demo-row"));
    if (s.picked) {
      row.appendChild(el("p", "picked", s.picked));
      return;
    }
    const finds = row.appendChild(el("ul", "demo-finds"));
    s.words.forEach((w, i) => finds.appendChild(el("li", `slot filled${s.flash?.hit && i === s.words.length - 1 ? " kit-pop" : ""}`, w.toUpperCase())));
    const lives = createLives(LIVES);
    lives.update(s.lives ?? LIVES);
    row.appendChild(lives.node);
  };
}

export const INTRO: IntroOptions = {
  title: "Tailtuck",
  tagline: "Mewtex tucked six words of a secret theme into a short story, each one stretched across a gap between words.",
  rules: [
    "Six hidden words share a secret theme. Each is 4 to 8 letters and runs across at least one gap between words: spaces and punctuation don't count.",
    "Drag across the letters (or tap the first letter, then the last) and press Check.",
    "A find stays marked. A wrong check uses one of your 4 lives. Runs inside one word are refused for free.",
    "The theme's name shows once you find three.",
    "Find any of the six to clear it (random runs rarely do), 4 for a good score, all 6 for a perfect one.",
  ],
  demo: [
    { caption: "A short story. Six words of a secret theme hide across its gaps.", render: scene({ found: [], words: [] }) },
    {
      caption: "Drag across letters to pick a run. \"took items\" spells KITE.",
      duration: 3400,
      render: scene({ found: [], words: [], selection: KITE, picked: "KITE", tap: KITE[1] - 1 }),
    },
    { caption: "Check it: a find stays marked.", render: scene({ found: [KITE], words: ["kite"], flash: { span: KITE, hit: true } }) },
    {
      caption: "\"sat in\" spells SATIN, but that's no theme word: it costs a life.",
      duration: 3600,
      render: scene({ found: [KITE], words: ["kite"], missed: [SATIN], flash: { span: SATIN, hit: false }, lives: LIVES - 1 }),
    },
    {
      caption: "Find three and the theme shows: birds. Use it to hunt the rest.",
      duration: 3600,
      render: scene({ found: [KITE, SWAN, DOVE], words: ["kite", "swan", "dove"], missed: [SATIN], lives: LIVES - 1, theme: true }),
    },
    {
      caption: "Every find before your lives run out counts: 4 of the 6 is a good score, all 6 is perfect.",
      duration: 3400,
      render: scene({ found: [KITE, SWAN, DOVE], words: ["kite", "swan", "dove"], missed: [SATIN], lives: LIVES - 1, theme: true }),
    },
  ],
};
