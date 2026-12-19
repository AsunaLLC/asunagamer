/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { element, type IntroOptions } from "@purrhaps/play";
import { countLabel } from "@purrhaps/play/labels";
import type { Round } from "./logic";
import { choiceGrid, reviewList, roundTracker } from "./view";

// Demo rounds, not today's.
const SOUNDS: Round = {
  choices: ["Purr", "Bark", "Hiss", "Meow"],
  odd: "Bark",
  connection: "Cat sounds",
  why: "Purr, hiss and meow are cat sounds. A bark is not.",
};
const NAPS: Round = {
  choices: ["Snooze", "Doze", "Zoomies", "Nap"],
  odd: "Zoomies",
  connection: "Ways to sleep",
  why: "Snooze, doze and nap all mean sleep.",
};

function scene(round: Round, opts: { pick?: string; reveal?: boolean; pop?: boolean; lock?: boolean } = {}) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(element("div", "", "demo"));
    wrap.append(element("strong", opts.reveal ? (opts.pick === round.odd ? "Correct!" : `Wrong: the odd one out was ${round.odd}.`) : "Which one doesn’t belong?"));
    const grid = wrap.appendChild(opts.reveal
      ? choiceGrid(round.choices, { pick: opts.pick, odd: round.odd })
      : choiceGrid(round.choices, { selected: opts.pick }));
    [...grid.children].forEach((button, i) => {
      if (opts.pop) {
        button.classList.add("kit-pop");
        (button as HTMLElement).style.animationDelay = `${i * 120}ms`;
      }
      if (!opts.reveal && !opts.lock && button.textContent === opts.pick) button.classList.add("kit-tap");
    });
    if (opts.reveal) wrap.append(element("p", round.why, "kit-pop"));
    else if (opts.pick) wrap.append(element("span", "Lock in", `demo-lock${opts.lock ? " kit-tap" : ""}`));
  };
}

export const INTRO: IntroOptions = {
  title: "Odd One Out",
  tagline: "Three belong together. Find the one that doesn’t.",
  rules: [
    "Each round shows four items. Three of them share a hidden connection.",
    "Tap the one that doesn’t belong, then press Lock in. You get one pick per round.",
    "After each pick you see the answer and the connection.",
    "There are 6 rounds. Get 4 right to clear it, all 6 for a perfect score. Then review every round.",
  ],
  demo: [
    { caption: "Four items. Three of them share a hidden connection.", render: scene(SOUNDS, { pop: true }) },
    { caption: "Tap the one you think doesn’t belong.", render: scene(SOUNDS, { pick: "Bark" }) },
    { caption: "Press Lock in to submit it. One pick per round.", duration: 2400, render: scene(SOUNDS, { pick: "Bark", lock: true }) },
    { caption: "Correct! Purple marks the odd one out, and the connection is explained.", duration: 3600, render: scene(SOUNDS, { pick: "Bark", reveal: true }) },
    { caption: "Wrong? You still see the answer before the next round.", duration: 3600, render: scene(NAPS, { pick: "Doze", reveal: true }) },
    {
      caption: "Six rounds. Get 4 right to clear it, all 6 for a perfect score.",
      render(stage) {
        const wrap = stage.appendChild(element("div", "", "demo"));
        const results = [true, true, false, true, true, true];
        wrap.append(element("strong", countLabel(5, 6, "misfits"), "kit-pop"), roundTracker(results, 6));
        wrap.lastElementChild!.classList.add("kit-pop");
      },
    },
    {
      caption: "At the end, review every round: your pick, the answer and the connection.",
      duration: 3600,
      render(stage) {
        const rows = [{ ...NAPS, pick: "Doze", caught: false }];
        stage.appendChild(element("div", "", "demo")).append(reviewList(rows));
      },
    },
  ],
};
