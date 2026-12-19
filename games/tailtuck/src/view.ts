/** Drawing helpers shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import type { Span } from "./text";

/** How each run of letters is drawn. Later kinds win where runs meet. */
export interface Paint {
  /** Words found, in letter indices. */
  found: Span[];
  /** Words the player never found, shown once the hunt is over. */
  revealed?: Span[];
  /** Runs checked and missed. */
  missed?: Span[];
  /** The run being picked. */
  selection?: Span | null;
  /** A run that was just checked, to animate. */
  flash?: { span: Span; hit: boolean } | null;
}

export interface StoryView {
  node: HTMLElement;
  /** One element per letter, in letter order. */
  letters: HTMLElement[];
  paint(p: Paint): void;
  /** The letter nearest a point on screen, or null when the point is nowhere near the story. */
  letterAt(x: number, y: number): number | null;
}

const LETTER = /[A-Za-z]/;

/** The story as one paragraph: every letter is its own span so runs can be highlighted across the gaps. */
export function storyView(story: string): StoryView {
  const node = el("p", "story");
  const letters: HTMLElement[] = [];
  /** Non-letter characters with the letters either side of them, so a run that crosses a gap colours the gap too. */
  const gaps: { el: HTMLElement; prev: number; next: number }[] = [];
  for (const ch of story) {
    if (LETTER.test(ch)) {
      const l = node.appendChild(el("span", "l", ch));
      l.dataset.i = String(letters.length);
      letters.push(l);
    } else {
      // Spaces stay breakable text so the paragraph wraps between words.
      const g = node.appendChild(el("span", ch === " " ? "g sp" : "g", ch));
      gaps.push({ el: g, prev: letters.length - 1, next: letters.length });
    }
  }

  function paint(p: Paint) {
    const kind = new Array<string>(letters.length).fill("");
    /** Which run each letter belongs to, so a gap is painted only inside one run. */
    const run = new Array<number>(letters.length).fill(-1);
    let id = 0;
    const mark = (spans: readonly Span[] | undefined, cls: string) => {
      for (const [s, e] of spans ?? []) {
        id++;
        for (let i = s; i < e && i < letters.length; i++) {
          kind[i] = cls;
          run[i] = id;
        }
      }
    };
    mark(p.missed, "missed");
    mark(p.revealed, "revealed");
    mark(p.found, "found");
    if (p.selection) mark([p.selection], "sel");
    const flash = p.flash?.span;
    const edge = (i: number) => (run[i] === -1 ? "" : `${run[i - 1] !== run[i] ? " start" : ""}${run[i + 1] !== run[i] ? " end" : ""}`);
    letters.forEach((l, i) => {
      const f = flash && i >= flash[0] && i < flash[1] ? (p.flash!.hit ? " pop" : " shake") : "";
      l.className = `l${kind[i] ? ` ${kind[i]}${edge(i)}` : ""}${f}`;
    });
    for (const g of gaps) {
      const inside = g.prev >= 0 && g.next < letters.length && run[g.prev] !== -1 && run[g.prev] === run[g.next];
      g.el.className = `${g.el.classList.contains("sp") ? "g sp" : "g"}${inside ? ` ${kind[g.prev]}` : ""}`;
    }
  }

  function letterAt(x: number, y: number): number | null {
    let best: number | null = null;
    let bestScore = Infinity;
    letters.forEach((l, i) => {
      const r = l.getBoundingClientRect();
      if (!r.width) return;
      // Generous rows: anywhere within a line's height picks a letter on that line.
      const dy = y < r.top - 12 ? r.top - 12 - y : y > r.bottom + 12 ? y - r.bottom - 12 : 0;
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const score = dy * 10 + dx;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return bestScore <= 40 ? best : null;
  }

  return { node, letters, paint, letterAt };
}

/** The six slots for the words found so far, in the order they were found. */
export function slotsView(found: string[], total: number, fresh = -1): HTMLElement {
  const list = el("ol", "slots");
  list.setAttribute("aria-label", `${found.length} of ${total} words found`);
  for (let i = 0; i < total; i++) {
    const w = found[i];
    const slot = list.appendChild(el("li", `slot${w ? " filled" : ""}${i === fresh ? " kit-pop" : ""}`, w ? w.toUpperCase() : ""));
    if (!w) slot.setAttribute("aria-hidden", "true");
  }
  return list;
}

/** "Theme: Rivers", or a locked line until it shows. */
export function themeView(theme: string | null, toGo: number): HTMLElement {
  const p = el("p", `theme${theme ? " shown" : ""}`);
  p.append(el("span", "theme-label", "Theme"));
  p.append(el("span", "theme-name", theme ?? `shows after ${toGo} more ${toGo === 1 ? "find" : "finds"}`));
  return p;
}
