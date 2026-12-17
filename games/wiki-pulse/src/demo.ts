/** The how-to-play walkthrough, drawn with the game's own pieces and real (non-puzzle) data. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { daysBetween } from "./dates";
import demoData from "./demo-data.json";
import type { Puzzle } from "./logic";
import { createChart, markIcon, progressSteps, subjectButton } from "./view";

// Super Bowl, Christmas, Wordle, FIFA World Cup and Summer Olympics, with Halloween as the decoy: not today's subjects.
const DEMO = demoData as Puzzle;
/** Graph A is the Super Bowl (subject 3); Halloween (subject 2) is the decoy. */
const SUPER_BOWL_GRAPH = 0;
const SUPER_BOWL = 3;
const HALLOWEEN = 2;

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

function stepsRow(stage: HTMLElement, current: number, done: number) {
  const steps = progressSteps(DEMO.graphs.length);
  steps.update(current, DEMO.graphs.map((_, g) => g < done));
  return stage.appendChild(steps.node);
}

function triesRow(stage: HTMLElement, left: number) {
  const row = stage.appendChild(el("div", "tries demo-tries"));
  const lives = createLives(3);
  lives.update(left);
  row.appendChild(lives.node);
  row.appendChild(el("p", "tries-left", `${left} ${left === 1 ? "try" : "tries"} left`));
  return row;
}

function chartScene(stage: HTMLElement, graph: number, opts: { matched?: boolean; scrubFrom?: number; scrubTo?: number }) {
  const wrap = stage.appendChild(el("div", "demo-col"));
  const chart = createChart("Demo graph");
  chart.node.querySelector(".chart-frame")!.removeAttribute("tabindex");
  wrap.appendChild(chart.node);
  chart.show(graph, DEMO.graphs[graph]!, DEMO.source, { tone: opts.matched ? "hit" : "open", markers: opts.matched });
  const { scrubFrom, scrubTo } = opts;
  if (scrubFrom !== undefined && scrubTo !== undefined) {
    if (reducedMotion()) chart.scrubTo(scrubTo);
    else {
      let week = scrubFrom;
      chart.scrubTo(week);
      const timer = setInterval(() => {
        if (!wrap.isConnected || week >= scrubTo) return clearInterval(timer);
        week = Math.min(scrubTo, week + 2);
        chart.scrubTo(week);
      }, 45);
    }
  }
  return wrap;
}

const weekOf = (iso: string) => Math.floor(daysBetween(DEMO.source.start, iso) / 7);

function subjectsScene(stage: HTMLElement, chosen: number | null, ruled: number[] = [], taken: Record<number, string> = {}) {
  const grid = stage.appendChild(el("div", "subjects demo-subjects"));
  DEMO.subjects.forEach((s, i) => {
    const b = grid.appendChild(subjectButton(s.name, s.kind));
    b.tabIndex = -1;
    const tag = b.querySelector(".subject-tag")!;
    if (i === chosen) b.classList.add("selected", "kit-tap");
    if (ruled.includes(i)) {
      b.classList.add("ruled", "kit-pop");
      tag.appendChild(markIcon("miss"));
    }
    const owner = taken[i];
    if (owner) {
      b.classList.add("taken");
      tag.appendChild(markIcon("hit"));
      tag.appendChild(document.createTextNode(owner));
    }
  });
  return grid;
}

export const INTRO: IntroOptions = {
  title: "Wiki Pulse",
  tagline: "Five mystery Wikipedia traffic graphs, six names. Who's who?",
  rules: [
    "Five graphs, one at a time. Each shows a few years of Wikipedia views for one of six names. One name is a decoy with no graph.",
    "Drag across a graph to read the dates. Spikes are when the world got curious.",
    "Pick a name and tap Submit. A right answer shows the story behind the spikes; tap Next for the next graph.",
    "A wrong answer costs one of your three tries and crosses that name off for that graph.",
  ],
  demo: [
    {
      caption: "Five graphs, one at a time. Each is Wikipedia views for one of these six names.",
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        stepsRow(col, 0, 0).classList.add("kit-pop");
        const chips = col.appendChild(el("div", "demo-chips"));
        DEMO.subjects.forEach((subject, i) => {
          const chip = chips.appendChild(el("span", "demo-chip kit-pop", subject.name));
          chip.style.animationDelay = `${i * 100}ms`;
        });
      },
    },
    {
      caption: "Drag across the graph to read the dates. Graph A jumps every February.",
      duration: 3800,
      render(stage) {
        chartScene(stage, SUPER_BOWL_GRAPH, { scrubFrom: weekOf("2023-09-04"), scrubTo: weekOf("2024-02-12") });
      },
    },
    {
      caption: "Pick the name you think it is, then tap Submit.",
      duration: 3400,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        subjectsScene(col, SUPER_BOWL);
        const b = col.appendChild(el("span", "kit-btn primary demo-button", "Submit: Super Bowl"));
        b.classList.add("kit-pop");
        b.style.animationDelay = "700ms";
      },
    },
    {
      caption: "Right! The story behind the spikes appears. Tap Next for the next graph.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col demo-compact"));
        chartScene(col, SUPER_BOWL_GRAPH, { matched: true });
        const name = col.appendChild(el("p", "reveal-name kit-pop"));
        name.appendChild(markIcon("hit"));
        name.appendChild(el("b", "", DEMO.subjects[SUPER_BOWL]!.name));
        name.appendChild(el("span", "", DEMO.graphs[SUPER_BOWL_GRAPH]!.story));
        const next = col.appendChild(el("span", "kit-btn primary demo-button kit-pop", "Next graph"));
        next.style.animationDelay = "600ms";
      },
    },
    {
      caption: "A wrong answer costs one of three tries and crosses that name off for this graph.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        stepsRow(col, 1, 1);
        subjectsScene(col, null, [HALLOWEEN], { [SUPER_BOWL]: "A" });
        triesRow(col, 2);
      },
    },
    {
      caption: "One name is a decoy with no graph. Answer all five with no wrong answers to score 100.",
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        stepsRow(col, 4, 5);
        triesRow(col, 3).classList.add("kit-pop");
      },
    },
  ],
};
