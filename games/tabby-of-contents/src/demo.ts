/** The how-to-play walkthrough, drawn with the game's own pieces. */
import { createLives, el, type IntroOptions } from "@purrhaps/game-kit";
import type { Article } from "./logic";
import { cardHead, emptySlot, pounceChip, titleTag, tocFlow, triedList } from "./view";

// Demo article (not today's puzzle). Real headings, credited in SOURCES.md.
const MEAT: Article = {
  title: "Kentucky meat shower",
  sections: [
    { number: "1", text: "Incident" },
    { number: "2", text: "Meat sample" },
    { number: "3", text: "Scientific analysis" },
    { number: "4", text: "Relation to animal rain phenomenon" },
  ],
  revision: 1391218156,
  date: "2026-12-13",
};

/** A demo tag: looks like the real one but isn't wired to anything. */
function tag(title: string, className = ""): HTMLElement {
  const t = titleTag(title, 0);
  delete t.dataset.placeItem;
  t.tabIndex = -1;
  if (className) t.classList.add(...className.split(" "));
  return t;
}

function card(slot: HTMLElement, opts: { drop?: boolean; tried?: string[]; short?: boolean } = {}): HTMLElement {
  const node = el("div", `card demo-card${opts.drop ? " demo-drop" : ""}`);
  node.appendChild(cardHead(0, slot));
  node.appendChild(tocFlow(opts.short ? { ...MEAT, sections: MEAT.sections.slice(0, 2) } : MEAT));
  if (opts.tried) node.appendChild(triedList(opts.tried));
  return node;
}

function lives(left: number): HTMLElement {
  const l = createLives(4);
  l.update(left);
  l.node.classList.add("demo-lives");
  return l.node;
}

function emptyDemoSlot(): HTMLElement {
  const s = emptySlot(0);
  s.tabIndex = -1;
  return s;
}

export const INTRO: IntroOptions = {
  title: "Tabby of Contents",
  tagline: "Six real Wikipedia contents lists. Six article titles. Which is which?",
  rules: [
    "Each card is the real table of contents of a Wikipedia article.",
    "Drag each title onto the card it belongs to, or tap a title and then a card. Moving titles is free.",
    "When every card has a title, press Check. You learn how many cards are right, but not which ones.",
    "Each check uses one of your 4 tries. All six right on the first check is Purrfect.",
  ],
  demo: [
    {
      caption: "Every card is a real Wikipedia table of contents. Which article could it be?",
      duration: 3600,
      render(stage) {
        stage.appendChild(card(emptyDemoSlot())).classList.add("kit-pop");
      },
    },
    {
      caption: "Drag a title onto the card it belongs to. Or tap the title, then the card.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(card(emptyDemoSlot(), { drop: true, short: true }));
        col.appendChild(tag("Kentucky meat shower", "demo-dragging"));
      },
    },
    {
      caption: "Moving titles is free. Drop one on a card that already has a title and they swap.",
      render(stage) {
        stage.appendChild(card(tag("Kentucky meat shower"))).classList.add("kit-pop");
      },
    },
    {
      caption: "Every card has a title? Press Check. You only learn how many are right, not which.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        const log = col.appendChild(el("ol", "pounce-log"));
        log.appendChild(pounceChip(1, 2, 6)).classList.add("kit-pop");
        const row = col.appendChild(el("div", "demo-row"));
        row.appendChild(lives(3));
        const b = row.appendChild(el("span", "kit-btn primary check kit-tap", "Check"));
        b.setAttribute("aria-hidden", "true");
      },
    },
    {
      caption: "Each card lists the titles it had at every check. Swap titles, think, check again.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(card(tag("Kentucky meat shower"), { short: true, tried: ["Boaty McBoatface", "Mike the Headless Chicken"] }));
        const log = col.appendChild(el("ol", "pounce-log"));
        log.appendChild(pounceChip(1, 2, 6));
        log.appendChild(pounceChip(2, 4, 6));
      },
    },
    {
      caption: "Get all six right within 4 tries. All six on the first check is Purrfect.",
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        const shelf = col.appendChild(el("div", "demo-shelf"));
        for (let i = 0; i < 6; i++) {
          const done = shelf.appendChild(el("span", "card-letter kit-pop", String.fromCharCode(65 + i)));
          done.style.animationDelay = `${i * 120}ms`;
        }
        col.appendChild(lives(4));
      },
    },
  ],
};
