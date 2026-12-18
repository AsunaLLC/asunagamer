/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import { type Machine, reach } from "./logic";
import { type BadgeState, chainRow, createBoard, partChips, runRow, triesLeft } from "./view";

// A demo machine (not a real puzzle): a crank turns a gear, which turns a pinion on a fan.
const ink = PALETTE.ink;
const SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><g fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">` +
  `<rect x="14" y="128" width="212" height="14" rx="2"/><path d="M40 128V60M40 60h64"/>` +
  `<circle cx="104" cy="72" r="30"/><circle cx="104" cy="72" r="5"/>` +
  Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    const x1 = 104 + Math.cos(a) * 30;
    const y1 = 72 + Math.sin(a) * 30;
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${(104 + Math.cos(a) * 36).toFixed(1)} ${(72 + Math.sin(a) * 36).toFixed(1)}"/>`;
  }).join("") +
  `<path d="M104 72L136 40h18"/><circle cx="160" cy="40" r="6"/>` +
  `<circle cx="150" cy="96" r="12"/><path d="M150 96L190 96M190 70v52M190 70l26 -18M190 122l26 18M190 96h30"/>` +
  `<path d="M150 108v20M180 60v68"/></g></svg>`;

const DEMO: Machine = {
  image: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SVG)}`,
  title: "Fan",
  patent: "1,000",
  year: 1900,
  inventors: "Mewtex",
  figure: "Fig. 1",
  action: "Turn the crank",
  job: "spin the fan",
  parts: [
    { id: "A", name: "Crank", x: 66, y: 25 },
    { id: "B", name: "Big gear", x: 43, y: 30 },
    { id: "C", name: "Post", x: 17, y: 58 },
    { id: "D", name: "Pinion", x: 62, y: 60 },
    { id: "E", name: "Fan blades", x: 88, y: 38 },
    { id: "F", name: "Base", x: 50, y: 88 },
  ],
  start: "A",
  chain: ["B", "D", "E"],
  note: "Demo.",
};

interface Scene {
  draft: string[];
  locked?: number;
  /** Part being tapped. */
  tap?: string;
  /** Badge states to show, e.g. a run in motion. */
  badges?: Record<string, BadgeState>;
  runs?: string[][];
}

function scene(s: Scene) {
  return (stage: HTMLElement) => {
    const wrap = stage.appendChild(el("div", "demo"));
    wrap.inert = true;
    const board = createBoard();
    board.set(DEMO, "Demo drawing");
    for (const p of DEMO.parts) {
      const at = s.draft.indexOf(p.id);
      board.badge(p.id, s.badges?.[p.id] ?? (p.id === DEMO.start ? "start" : at >= 0 ? (at < (s.locked ?? 0) ? "confirmed" : "placed") : "idle"), at >= 0 ? at + 1 : undefined);
    }
    wrap.appendChild(board.node);
    const side = wrap.appendChild(el("div", "demo-side"));
    side.appendChild(chainRow(DEMO, s.draft, s.locked ?? 0));
    if (s.runs) {
      const log = side.appendChild(el("ol", "log"));
      s.runs.forEach((links, n) => log.appendChild(runRow(DEMO, links, n + 1)).classList.add("kit-pop"));
    } else {
      const chips = partChips(DEMO);
      for (const id of ["B", "C", "D", "E", "F"]) {
        const at = s.draft.indexOf(id);
        chips.set(id, at >= 0 ? "used" : "free", at >= 0 ? at + 1 : undefined);
      }
      if (s.tap) chips.node.querySelector(`.chip:nth-child(${["B", "C", "D", "E", "F"].indexOf(s.tap) + 1})`)?.classList.add("kit-tap");
      side.appendChild(chips.node);
    }
  };
}

const FIRST = ["B", "C", "E"];
const SECOND = ["B", "D", "E"];
const jammedAt = reach(DEMO, FIRST);

export const INTRO: IntroOptions = {
  title: "Purrtent Pending",
  tagline: "Old patent machines. Trace how the motion gets from the handle to the job.",
  rules: [
    "Each machine is a real patent drawing. You work the part with the hand.",
    "Drag from the hand through the parts in the order the motion goes, or tap them in order. Some parts never move.",
    "Tap Run: the motion turns every right part, then jams at the first wrong one.",
    "Each run uses a try. You get three tries per machine, shared across the puzzle. Get more than half the machines working to clear it; solve each on its first run for a perfect score.",
  ],
  demo: [
    {
      caption: "Every machine is drawn from an old patent. You turn the part with the hand.",
      render: scene({ draft: [] }),
    },
    {
      caption: "Drag from the hand through the parts in the order the motion goes, or tap them one by one.",
      duration: 3400,
      render: scene({ draft: ["B"], tap: "B" }),
    },
    {
      caption: "Fill every spot, then tap Run. The post looks close, but does it move?",
      duration: 3400,
      render: scene({ draft: FIRST, tap: "E" }),
    },
    {
      caption: `Run: the big gear turns, then it jams at part ${jammedAt + 1}. The post never moves.`,
      duration: 3800,
      render: scene({ draft: FIRST, badges: { A: "turning", B: "turning", C: "jammed" }, runs: [FIRST] }),
    },
    {
      caption: "The gear's teeth meet the pinion on the fan. Swap it in and run again.",
      duration: 3800,
      render: scene({ draft: SECOND, locked: 1, badges: { A: "turning", B: "turning", D: "turning", E: "turning" }, runs: [FIRST, SECOND] }),
    },
    {
      caption: "Each run uses a try: three per machine. Solve each machine on its first run for a perfect score.",
      render(stage) {
        const lives = createLives(9);
        lives.update(7);
        lives.node.setAttribute("aria-hidden", "true");
        const box = stage.appendChild(el("div", "demo-lives"));
        box.append(lives.node, el("p", "tries-left", triesLeft(7)));
      },
    },
  ],
};
