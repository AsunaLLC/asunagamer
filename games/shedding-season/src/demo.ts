/** The how-to-play walkthrough, drawn with the game's own ladder. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { DEMO } from "./logic";
import { createFurBall, createLadder, type LadderView } from "./view";

const none = DEMO.rungs.map(() => false);
const noSlips = DEMO.rungs.map(() => [] as string[]);

function ladder(view: Partial<LadderView>, typing?: string) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo-ladder"));
    wrap.appendChild(createFurBall(DEMO));
    const l = createLadder(DEMO);
    wrap.appendChild(l.node);
    const base: LadderView = { solved: none, slips: noSlips, selected: -1, draft: "", reveal: false, ...view };
    l.set(base);
    if (!typing) return;
    let n = 0;
    const timer = setInterval(() => {
      if (!l.node.isConnected || n >= typing.length) return clearInterval(timer);
      n++;
      l.set({ ...base, draft: typing.slice(0, n) });
    }, 320);
  };
}

export const INTRO: IntroOptions = {
  title: "Shedding Season",
  tagline: "A word sheds one letter per rung, all the way down to three. Every rung has a clue. Climb down without slipping.",
  rules: [
    "The fur ball holds the top word's letters, jumbled.",
    "Each rung down sheds one letter and rearranges the rest. Every rung has a clue.",
    "Pick a rung, type its word and submit. Go in any order: solved rungs narrow their neighbours.",
    "A wrong word is a slip and costs a paw. Four paws; no slips is Purrfect, and any rung solved clears it.",
  ],
  demo: [
    { caption: "Six jumbled letters, four rungs, one clue each. The bottom rung has three letters.", render: ladder({}) },
    { caption: "Start anywhere. 'It grows in a pot', five letters from the fur ball...", duration: 3400, render: ladder({ selected: 1 }, "PLANT") },
    { caption: "PLANT! Now the rung below is PLANT minus one letter, rearranged.", render: ladder({ solved: [false, true, false, false], selected: 2 }) },
    {
      caption: "'Mars, for one': PLATEN fits the letters, but it's wrong. A slip costs a paw.",
      render: ladder({ solved: [false, true, false, false], slips: [["PLATEN"], [], [], []], selected: 0 }),
    },
    { caption: "Every rung solved: each one shed a single letter. No slips is Purrfect.", render: ladder({ solved: [true, true, true, true] }) },
    {
      caption: "You have four paws for slips. Words that can't fit are refused for free.",
      render(stage) {
        const lives = createLives(4);
        lives.update(3);
        stage.appendChild(el("div", "demo-lives")).appendChild(lives.node);
      },
    },
  ],
};
