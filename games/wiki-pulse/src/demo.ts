/** The how-to-play walkthrough, drawn with the game's own pieces and real (non-puzzle) data. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import { daysBetween } from "./dates";
import demoData from "./demo-data.json";
import type { Puzzle } from "./logic";
import { createChart, graphTab, markIcon, notesList, subjectButton } from "./view";

// Christmas, FIFA World Cup, Super Bowl, Summer Olympics and Wordle, with Halloween as the decoy: not today's subjects.
const DEMO = demoData as Puzzle;
const CHRISTMAS = 1;
const SUPER_BOWL = 0;

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

function tabsRow(stage: HTMLElement, active: number, matched: number[] = []) {
  const row = stage.appendChild(el("div", "tabs demo-tabs"));
  DEMO.graphs.forEach((g, i) => {
    const tab = row.appendChild(graphTab(i, g));
    tab.tabIndex = -1;
    tab.classList.toggle("active", i === active);
    tab.classList.toggle("matched", matched.includes(i));
    if (matched.includes(i)) tab.querySelector(".tab-crosses")!.appendChild(markIcon("hit"));
  });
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
    "Each graph is a few years of Wikipedia views for one of six subjects. One subject is a decoy with no graph.",
    "Drag across a graph to read the dates. Spikes are when the world got curious.",
    "Pick a subject and pounce. A right pounce reveals the story behind the spikes.",
    "A wrong pounce costs one of your three paws and crosses that name off for that graph.",
  ],
  demo: [
    {
      caption: "Five graphs, lettered A to E: weekly Wikipedia views for five of these six pages.",
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        tabsRow(col, -1)
          .querySelectorAll(".tab")
          .forEach((t, i) => {
            t.classList.add("kit-pop");
            (t as HTMLElement).style.animationDelay = `${i * 120}ms`;
          });
        const s = col.appendChild(el("div", "demo-chips"));
        for (const subject of DEMO.subjects) s.appendChild(el("span", "demo-chip", subject.name));
      },
    },
    {
      caption: "Drag across a graph to read the dates. This one jumps every December.",
      duration: 3800,
      render(stage) {
        chartScene(stage, CHRISTMAS, { scrubFrom: weekOf("2023-06-05"), scrubTo: weekOf("2023-12-25") });
      },
    },
    {
      caption: "Pick the subject you think it is, then pounce.",
      duration: 3400,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        subjectsScene(col, 0);
        const b = col.appendChild(el("span", "kit-btn primary demo-pounce", "Pounce: B is Christmas"));
        b.classList.add("kit-pop");
        b.style.animationDelay = "700ms";
      },
    },
    {
      caption: "A right pounce locks the match and explains the spikes.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        chartScene(col, CHRISTMAS, { matched: true });
        col.appendChild(notesList(DEMO.graphs[CHRISTMAS]!)).classList.add("kit-pop");
      },
    },
    {
      caption: "A wrong pounce costs a paw and crosses that name off for that graph.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        tabsRow(col, SUPER_BOWL, [CHRISTMAS]);
        subjectsScene(col, null, [5], { 0: "B" });
        const lives = createLives(3);
        lives.update(2);
        col.appendChild(lives.node).classList.add("demo-lives");
      },
    },
    {
      caption: "One name is a decoy with no graph. Match all five without losing a paw for a Purrfect.",
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        tabsRow(col, -1, [0, 1, 2, 3, 4]);
        const lives = createLives(3);
        lives.update(3);
        col.appendChild(lives.node).classList.add("demo-lives", "kit-pop");
      },
    },
  ],
};
