/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { tokenize } from "./logic";
import { guessRow, paragraph } from "./view";

// Demo text written for the intro (not from Wikipedia, and not today's puzzle).
const DEMO = tokenize("{{Catnip}} is a {herb} in the {mint} family. Many {cats} roll, rub and {purr} after one sniff of its {leaves}.")!;
const MINT = 1;
const CATS = 2;

function scene(scratched: number[], opts: { selected?: number; fresh?: number; lives?: number; guess?: string } = {}) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-col"));
    const sheet = wrap.appendChild(el("div", "sheet demo-sheet"));
    sheet.appendChild(
      paragraph(DEMO, { mode: "play", scratched: new Set(scratched), selected: opts.selected ?? null, fresh: opts.fresh ?? null }),
    );
    if (opts.selected !== undefined) sheet.querySelector(".sticker.selected")?.classList.add("kit-tap");
    if (opts.lives !== undefined) {
      const lives = createLives(5);
      lives.update(opts.lives);
      wrap.appendChild(lives.node).classList.add("demo-lives");
    }
    if (opts.guess !== undefined) {
      const row = guessRow();
      row.input.value = opts.guess;
      row.input.readOnly = true;
      row.input.tabIndex = -1;
      row.button.tabIndex = -1;
      row.button.classList.add("kit-tap");
      wrap.appendChild(row.node).classList.add("demo-guess");
    }
  };
}

export const INTRO: IntroOptions = {
  title: "Scratch Off",
  tagline: "A real Wikipedia intro under paw stickers. Name the article.",
  rules: [
    "Mewtex hid the key words of a real Wikipedia intro under paw stickers. Purple stickers hide the article's name.",
    "Tap a sticker to choose it, then scratch it off to reveal the word.",
    "Know it? Type the article's name and pounce. Case, accents and small typos don't matter.",
    "Every scratch and every pounce costs a paw. Pounce before any scratch for a purrfect score.",
  ],
  demo: [
    {
      caption: "Mewtex stuck paw stickers over the key words of a real Wikipedia intro.",
      render(stage) {
        scene([])(stage);
        stage.querySelectorAll<HTMLElement>(".sticker, .lock").forEach((b, i) => {
          b.classList.add("kit-pop");
          b.style.animationDelay = `${i * 90}ms`;
        });
      },
    },
    {
      caption: "Purple stickers hide the article's name. They stay stuck until the end.",
      render(stage) {
        scene([])(stage);
        stage.querySelectorAll(".lock").forEach((l) => l.classList.add("glow"));
      },
    },
    {
      caption: "Read around the stickers: the grammar and each sticker's size are clues. Tap one to choose it.",
      duration: 3600,
      render: scene([], { selected: MINT }),
    },
    {
      caption: "Scratch it off to peel it away. Each scratch costs a paw.",
      duration: 3400,
      render: scene([MINT], { fresh: MINT, lives: 4 }),
    },
    {
      caption: "A herb in the mint family that cats love? Type the name and pounce.",
      duration: 3600,
      render: scene([MINT, CATS], { guess: "catnip" }),
    },
    {
      caption: "Got it with three paws spent. Spend fewer to score higher. No scratches at all is purrfect.",
      duration: 3800,
      render(stage) {
        const wrap = stage.appendChild(el("div", "demo-col"));
        const sheet = wrap.appendChild(el("div", "sheet demo-sheet"));
        sheet.appendChild(paragraph(DEMO, { mode: "review", scratched: new Set([MINT, CATS]) }));
        const lives = createLives(5);
        lives.update(2);
        wrap.appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
