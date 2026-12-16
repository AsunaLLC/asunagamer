/** The how-to-play walkthrough, drawn with Pounce's own tiles. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { scoreGuess } from "./logic";

// Demo answer, not today's.
const ANSWER = "slate";

function rows(guesses: string[], typing = "") {
  return (stage: HTMLElement) => {
    const board = stage.appendChild(el("div", "board demo-board"));
    const all = typing ? [...guesses, typing] : guesses;
    all.forEach((word, r) => {
      const row = board.appendChild(el("div", "row"));
      const marks = r < guesses.length ? scoreGuess(word, ANSWER) : null;
      const fresh = r === guesses.length - 1;
      [...word.padEnd(5)].forEach((ch, i) => {
        const tile = row.appendChild(el("div", `tile${marks ? ` ${marks[i]}` : ch.trim() ? " filled" : ""}`, ch.trim()));
        if (marks) tile.style.animationDelay = fresh ? `${i * 120}ms` : "0ms";
        if (marks && !fresh) tile.style.animation = "none";
      });
    });
  };
}

export const INTRO: IntroOptions = {
  title: "Pounce",
  tagline: "Pounce on the hidden five-letter word.",
  rules: [
    "Type any five-letter word and press Enter.",
    "Purple letters are in the right spot. Orange letters are in the word, in a different spot.",
    "Grey letters aren't in the word at all.",
    "Every guess costs a paw. You have six.",
  ],
  demo: [
    { caption: "Type a five-letter word and press Enter.", render: rows([], "crane") },
    { caption: "Purple: right letter, right spot. Here A and E are perfect.", duration: 3400, render: rows(["crane"]) },
    { caption: "Orange: in the word, wrong spot. Grey: not in the word.", duration: 3600, render: rows(["crane", "steal"]) },
    { caption: "Use every clue. SLATE!", render: rows(["crane", "steal", "slate"]) },
    {
      caption: "Every guess costs a paw. Fewer guesses, better rank.",
      render(stage) {
        const lives = createLives(6);
        lives.update(3);
        stage.appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
