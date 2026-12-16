/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import type { Mark } from "./logic";
import { drawCard, edgeLabel } from "./view";

function list(labels: string[], marks: (Mark | undefined)[] = [], selected: number[] = [], tap: number[] = []) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-list"));
    wrap.appendChild(edgeLabel("Shortest", "▲"));
    labels.forEach((label, i) => {
      const card = drawCard(el("div"), { position: i + 1, label, mark: marks[i], selected: selected.includes(i) });
      if (tap.includes(i)) card.classList.add("kit-tap");
      if (marks[i]) {
        card.classList.add("kit-pop");
        card.style.animationDelay = `${i * 110}ms`;
      }
      wrap.appendChild(card);
    });
    wrap.appendChild(edgeLabel("Tallest", "▼"));
  };
}

export const INTRO: IntroOptions = {
  title: "Pecking Order",
  tagline: "Six things, one hidden order.",
  rules: [
    "Sort the items by the measure at the top, from the top of the list to the bottom.",
    "Tap one item, then another, to swap them. Submit when you're happy.",
    "Purple is in the right place, orange is one place away, grey is further off.",
    "Each submission costs a paw. You have five.",
  ],
  demo: [
    {
      caption: "Today's measure is at the top. Here: sort by height, shortest first.",
      render: list(["Giraffe", "House cat", "Horse", "Human"]),
    },
    {
      caption: "Tap one item, then another, to swap them.",
      render: list(["Giraffe", "House cat", "Horse", "Human"], [], [0], [0, 1]),
    },
    {
      caption: "Submit. Purple: right place. Orange: one place off. Grey: further.",
      duration: 3600,
      render: list(["House cat", "Giraffe", "Horse", "Human"], ["hit", "miss", "near", "near"]),
    },
    {
      caption: "Use the colours to fix it and submit again.",
      render: list(["House cat", "Human", "Horse", "Giraffe"], ["hit", "hit", "hit", "hit"]),
    },
    {
      caption: "Each submission costs a paw. Fewer paws used, better rank.",
      render(stage) {
        const lives = createLives(5);
        lives.update(3);
        stage.appendChild(lives.node).classList.add("demo-lives");
      },
    },
  ],
};
