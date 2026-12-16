/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { element, type IntroOptions } from "@purrhaps/play";
import type { Round } from "./logic";
import { choiceGrid, markRow, reviewList } from "./view";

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
  why: "Snooze, doze and nap all mean sleep. Zoomies are the opposite.",
};

function scene(round: Round, opts: { pick?: string; reveal?: boolean; pop?: boolean; pounce?: boolean } = {}) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(element("div", "", "demo"));
    wrap.append(element("strong", opts.reveal ? (opts.pick === round.odd ? "You caught it!" : `It was ${round.odd}.`) : "Which one doesn’t belong?"));
    const grid = wrap.appendChild(opts.reveal
      ? choiceGrid(round.choices, { pick: opts.pick, odd: round.odd })
      : choiceGrid(round.choices, { selected: opts.pick }));
    [...grid.children].forEach((button, i) => {
      if (opts.pop) {
        button.classList.add("kit-pop");
        (button as HTMLElement).style.animationDelay = `${i * 120}ms`;
      }
      if (!opts.reveal && !opts.pounce && button.textContent === opts.pick) button.classList.add("kit-tap");
    });
    if (opts.reveal) wrap.append(element("p", round.why, "kit-pop"));
    else if (opts.pick) wrap.append(element("span", "Pounce!", `demo-pounce${opts.pounce ? " kit-tap" : ""}`));
  };
}

export const INTRO: IntroOptions = {
  title: "Odd One Out",
  tagline: "Three belong together. Pounce on the misfit.",
  rules: [
    "Each round shows four items. Three share a hidden connection.",
    "Tap the one that doesn’t belong, then pounce to lock it in. One pounce per round, then the connection is revealed.",
    "Six rounds. Catch four misfits to win, all six for a Purrfect.",
    "When you finish, review every round: your pounce, the misfit and the connection.",
  ],
  demo: [
    { caption: "Four items. Three of them share a hidden connection.", render: scene(SOUNDS, { pop: true }) },
    { caption: "Tap the one that doesn’t belong to pick it.", render: scene(SOUNDS, { pick: "Bark" }) },
    { caption: "Then pounce to lock it in. One pounce per round.", duration: 2400, render: scene(SOUNDS, { pick: "Bark", pounce: true }) },
    { caption: "Caught it! Purple marks the misfit, then the connection is revealed.", duration: 3600, render: scene(SOUNDS, { pick: "Bark", reveal: true }) },
    { caption: "Miss, and you still see the misfit before the next round.", duration: 3600, render: scene(NAPS, { pick: "Doze", reveal: true }) },
    {
      caption: "Six rounds. Catch four misfits to win, all six for a Purrfect.",
      render(stage) {
        const wrap = stage.appendChild(element("div", "", "demo"));
        const label = "5/6 misfits caught";
        wrap.append(element("strong", label, "kit-pop"), markRow([true, true, false, true, true, true], label));
        wrap.lastElementChild!.classList.add("kit-pop");
      },
    },
    {
      caption: "Afterwards, review every round: your pounce, the misfit and the connection.",
      duration: 3600,
      render(stage) {
        const rows = [{ ...NAPS, pick: "Doze", caught: false }];
        stage.appendChild(element("div", "", "demo")).append(reviewList(rows));
      },
    },
  ],
};
