/** The how-to-play walkthrough, drawn with the game's own case board. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { DEMO, knownClues, type Notes } from "./logic";
import { createCase } from "./view";

const blank: Notes = { lying: DEMO.cats.map(() => null), culprit: null };
const solved: Notes = { lying: [false, true, true, true], culprit: 2 };

/** Show only some cats (and optionally the clues) so it fits the demo stage. */
function scene(notes: Notes, sniffs: number[], cats: number[], clues = false) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-purrjury"));
    const board = createCase(DEMO);
    board.set({ notes, known: knownClues(DEMO, sniffs), locked: true });
    board.cats.forEach((li, i) => {
      if (!cats.includes(i)) li.remove();
    });
    wrap.appendChild(board.node);
    if (clues) wrap.appendChild(board.clueNode);
  };
}

export const INTRO: IntroOptions = {
  title: "Purrjury",
  tagline: "One cat knocked it off the counter. Every cat has an alibi, and some of them are lying. Sniff out the truth.",
  rules: [
    "Exactly one cat did it. Each cat says two things.",
    "A truthful cat's two statements are both true. A liar's are both false.",
    "Sniff a clue to learn whether it's really there. Each sniff costs a paw, and you get just one more than the fewest the case needs.",
    "Mark every cat Truthful or Lying, pick who did it, and accuse. You get one verdict: the right culprit with one cat misjudged just clears it.",
  ],
  demo: [
    { caption: "Someone knocked the plant pot off the shelf. Four suspects, two statements each.", render: scene(blank, [], [0, 1]) },
    { caption: "Tofu says Rascal did it and there's soil on the sofa. Rascal says Tofu is lying.", render: scene(blank, [], [0, 2]) },
    { caption: "Sniff to check what they saw. Soil on the sofa: there!", render: scene(blank, [0], [0], true) },
    { caption: "So Tofu tells the truth: Rascal did it, and Rascal is lying.", render: scene({ lying: [false, null, true, null], culprit: 2 }, [0], [0, 2]) },
    { caption: "Work through the rest, then accuse: the culprit and every liar.", render: scene(solved, [0], [1, 3]) },
    {
      caption: "Crack it in the fewest sniffs for a Purrfect.",
      render(stage) {
        const lives = createLives(6);
        lives.update(5);
        stage.appendChild(el("div", "demo-lives")).appendChild(lives.node);
      },
    },
  ],
};
