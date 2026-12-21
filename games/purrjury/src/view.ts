/** Drawing the cats and the clues. Used by the game and by the how-to-play demo. */
import { el, verdictMark } from "@purrhaps/game-kit";
import { PALETTE } from "@purrhaps/theme";
import { type Notes, type Puzzle, sentence } from "./logic";

const CAT_FACE = (fill: string) =>
  `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 16 5 4l7 6h8l7-6-1 12c0 6-4 10-10 10S6 22 6 16z" fill="${fill}" stroke="${PALETTE.ink}" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="16" r="1.7" fill="${PALETTE.ink}"/><circle cx="20" cy="16" r="1.7" fill="${PALETTE.ink}"/><path d="M14.5 20 16 21.5l1.5-1.5" fill="none" stroke="${PALETTE.ink}" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const COATS = [PALETTE.tangerine, PALETTE.lilac, PALETTE.pink, PALETTE.paper, PALETTE.purple];
export const NOSE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17c-3 0-6-2-6-5 0-2 2-3 6-3s6 1 6 3c0 3-3 5-6 5z" fill="${PALETTE.pink}" stroke="${PALETTE.ink}" stroke-width="2"/><path d="M12 17v3" stroke="${PALETTE.ink}" stroke-width="2" stroke-linecap="round"/></svg>`;

export interface CaseView {
  notes: Notes;
  /** Clue → there? for the clues sniffed. */
  known: ReadonlyMap<number, boolean>;
  /** The real verdict, shown once the case is closed. */
  truth?: { culprit: number; lying: boolean[] };
  locked: boolean;
}

export interface CaseBoard {
  node: HTMLElement;
  cats: HTMLElement[];
  marks: { truthful: HTMLButtonElement; lying: HTMLButtonElement; culprit: HTMLButtonElement }[];
  sniffs: HTMLButtonElement[];
  clueNode: HTMLElement;
  set(v: CaseView): void;
}

export interface Handlers {
  mark(cat: number, lying: boolean): void;
  culprit(cat: number): void;
  sniff(clue: number): void;
}

export function createCase(p: Puzzle, on?: Handlers): CaseBoard {
  const node = el("ol", "cats");
  node.setAttribute("aria-label", "The suspects");
  const btn = (text: string, cls: string, action?: () => void) => {
    const b = el("button", cls, text);
    b.type = "button";
    if (action) b.addEventListener("click", action);
    else b.tabIndex = -1;
    return b;
  };
  const marks: CaseBoard["marks"] = [];
  const cats = p.cats.map((name, i) => {
    const li = node.appendChild(el("li", "cat"));
    const head = li.appendChild(el("div", "cat-head"));
    const face = head.appendChild(el("span", "face"));
    face.innerHTML = CAT_FACE(COATS[i % COATS.length]!);
    head.appendChild(el("b", "name", name));
    const said = li.appendChild(el("ul", "said"));
    for (const k of [0, 1]) said.appendChild(el("li", "quote", sentence(p, i, p.statements[2 * i + k]!)));
    const row = li.appendChild(el("div", "marks"));
    const truthful = row.appendChild(btn("Truthful", "mark truthful", on && (() => on.mark(i, false))));
    const lying = row.appendChild(btn("Lying", "mark lying", on && (() => on.mark(i, true))));
    const culprit = row.appendChild(btn("Did it", "mark culprit", on && (() => on.culprit(i))));
    truthful.setAttribute("aria-label", `${name} is truthful`);
    lying.setAttribute("aria-label", `${name} is lying`);
    culprit.setAttribute("aria-label", `${name} did it`);
    marks.push({ truthful, lying, culprit });
    return li;
  });
  const clueNode = el("ol", "clues");
  clueNode.setAttribute("aria-label", "Clues you can sniff");
  const sniffs = p.clues.map((c, i) => {
    const li = clueNode.appendChild(el("li", "clue"));
    li.appendChild(el("span", "clue-text", c.text[0]!.toUpperCase() + c.text.slice(1)));
    const b = li.appendChild(btn("Sniff", "kit-btn sniff", on && (() => on.sniff(i))));
    b.innerHTML = `${NOSE_SVG}<span>Sniff</span>`;
    b.setAttribute("aria-label", `Sniff for ${c.text}, costs 1 life`);
    return b;
  });

  function set(v: CaseView) {
    cats.forEach((li, i) => {
      const m = marks[i]!;
      const lying = v.notes.lying[i];
      m.truthful.setAttribute("aria-pressed", String(lying === false));
      m.lying.setAttribute("aria-pressed", String(lying === true));
      m.culprit.setAttribute("aria-pressed", String(v.notes.culprit === i));
      for (const b of [m.truthful, m.lying, m.culprit]) b.disabled = v.locked;
      li.classList.toggle("is-culprit", v.notes.culprit === i);
      li.querySelector(".verdict")?.remove();
      if (v.truth) {
        const real = v.truth.lying[i]!;
        const did = v.truth.culprit === i;
        const ok = lying === real && (v.notes.culprit === i) === did;
        const verdict = el("p", `verdict${ok ? " ok" : " wrong"}`);
        verdict.append(verdictMark(ok ? "right" : "wrong"), `${did ? "Did it. " : ""}${real ? "Was lying." : "Told the truth."}${ok ? "" : " You had it wrong."}`);
        li.appendChild(verdict);
      }
    });
    sniffs.forEach((b, i) => {
      const li = b.parentElement!;
      const known = v.known.get(i);
      li.classList.toggle("there", known === true);
      li.classList.toggle("gone", known === false);
      // Updated in place, so focus on a finding survives a re-render.
      const found = li.querySelector<HTMLElement>(".found");
      if (known !== undefined) {
        b.hidden = true;
        const text = known ? "There!" : "Not there";
        if (found) found.textContent = text;
        else li.appendChild(el("b", "found", text)).tabIndex = -1;
      } else {
        found?.remove();
        b.hidden = false;
        b.disabled = v.locked;
      }
    });
  }
  return { node, cats, marks, sniffs, clueNode, set };
}
