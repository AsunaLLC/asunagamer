/** Drawing the room, the lookout and the cats. Used by the game and by the how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { CELLS, colOf, type Kind, rowOf, SIZE } from "./logic";

export const LOOKOUT_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 16c3.5-6 8-9 13-9s9.5 3 13 9c-3.5 6-8 9-13 9S6.5 22 3 16z" fill="#fffaf0" stroke="#2a1b3d" stroke-width="2.4" stroke-linejoin="round"/><circle cx="16" cy="16" r="5.5" fill="currentColor" stroke="#2a1b3d" stroke-width="2.4"/><circle cx="17.6" cy="14.4" r="1.6" fill="#fffaf0"/></svg>`;

export const CAT_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 27V11l5 4h10l5-4v16z" fill="currentColor" stroke="#2a1b3d" stroke-width="2.4" stroke-linejoin="round"/><path d="M11 20.5q1.5-1.5 3 0M18 20.5q1.5-1.5 3 0" fill="none" stroke="#2a1b3d" stroke-width="2" stroke-linecap="round"/><path d="M15 23.5h2" stroke="#2a1b3d" stroke-width="2" stroke-linecap="round"/></svg>`;

const KIND_NAME: Record<Kind, string> = { sofa: "sofa", bed: "bed", shelf: "bookshelf", table: "table", plant: "plant", box: "box" };

export const tileName = (c: number) => `row ${rowOf(c) + 1}, column ${colOf(c) + 1}`;

export interface RoomLayout {
  /** Furniture kind per tile, or null for floor. */
  kinds: (Kind | null)[];
  /** Furniture piece index per tile, or -1. */
  pieceAt: readonly number[];
  cushions: ReadonlySet<number>;
}

export interface LookMark {
  at: number;
  seen: number;
}

export interface RoomView {
  /** Tiles the shown look saw. */
  shade: ReadonlySet<number>;
  /** Earlier looks, with what each saw. */
  looks: readonly LookMark[];
  /** The look whose sight is shaded, if any. */
  shown: number | null;
  /** Where the lookout stands now (null: in the tray or hidden). */
  lookout: number | null;
  /** Where the two cat markers sit. */
  placed: readonly (number | null)[];
  /** Cushions marked "no cat". */
  marks: ReadonlySet<number>;
  /** After the game: where the cats really were. */
  cats: readonly number[] | null;
  /** Whether items on the board can be picked up. */
  live: boolean;
}

export interface Room {
  node: HTMLElement;
  tiles: HTMLButtonElement[];
  set(v: RoomView): void;
}

export function layoutOf(furniture: readonly { kind: Kind; cells: [number, number][] }[], cushions: readonly [number, number][]): RoomLayout {
  const kinds: (Kind | null)[] = Array(CELLS).fill(null);
  const pieceAt = Array<number>(CELLS).fill(-1);
  furniture.forEach((p, i) =>
    p.cells.forEach(([r, c]) => {
      kinds[r * SIZE + c] = p.kind;
      pieceAt[r * SIZE + c] = i;
    }),
  );
  return { kinds, pieceAt, cushions: new Set(cushions.map(([r, c]) => r * SIZE + c)) };
}

/** Item ids for drag-to-place. */
export const LOOKOUT = "lookout";
export const catItem = (i: number) => `cat${i}`;

export function createRoom(layout: RoomLayout, interactive: boolean): Room {
  const node = el("div", "room");
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", "The room, 6 by 6 tiles");
  const tiles: HTMLButtonElement[] = [];
  for (let c = 0; c < CELLS; c++) {
    const kind = layout.kinds[c];
    const b = el("button", "tile");
    b.type = "button";
    b.dataset.cell = String(c);
    if (!interactive) b.tabIndex = -1;
    if (kind) {
      b.classList.add("furn", `kind-${kind}`);
      b.disabled = true;
      const same = (n: number) => n >= 0 && n < CELLS && layout.pieceAt[n] === layout.pieceAt[c];
      if (colOf(c) < SIZE - 1 && same(c + 1)) b.classList.add("join-r");
      if (colOf(c) > 0 && same(c - 1)) b.classList.add("join-l");
      if (same(c + SIZE)) b.classList.add("join-b");
      if (same(c - SIZE)) b.classList.add("join-t");
    } else if (interactive) b.dataset.placeTarget = String(c);
    tiles.push(b);
    node.appendChild(b);
  }

  function set(v: RoomView) {
    const lookAt = new Map(v.looks.map((l, i) => [l.at, { ...l, i }] as const));
    tiles.forEach((b, c) => {
      const kind = layout.kinds[c];
      if (kind) {
        b.setAttribute("aria-label", `${tileName(c)}: ${KIND_NAME[kind]}`);
        return;
      }
      const cushion = layout.cushions.has(c);
      const cat = v.placed.indexOf(c);
      const look = lookAt.get(c);
      const real = v.cats?.includes(c) ?? false;
      b.className = "tile floor";
      b.classList.toggle("cushion", cushion);
      b.classList.toggle("shade", v.shade.has(c));
      b.classList.toggle("marked", v.marks.has(c) && cat < 0 && !real);
      b.classList.toggle("from", v.shown !== null && v.looks[v.shown]?.at === c);
      b.replaceChildren();
      if (cushion) b.appendChild(el("span", "pad"));
      delete b.dataset.placeItem;
      const parts: string[] = [tileName(c), cushion ? "cushion" : "floor"];
      if (v.cats) {
        if (real) {
          b.appendChild(icon("cat napper", CAT_SVG));
          b.classList.add(cat >= 0 ? "found" : "missed");
          parts.push(cat >= 0 ? "a cat was here, and you found it" : "a cat was here");
        } else if (cat >= 0) {
          b.appendChild(icon("cat wrong", CAT_SVG));
          parts.push("you put a cat here: wrong");
        }
      } else if (cat >= 0) {
        b.appendChild(icon("cat", CAT_SVG));
        if (v.live) b.dataset.placeItem = catItem(cat);
        parts.push(`cat ${cat + 1} is here`);
      }
      if (v.lookout === c && !v.cats) {
        b.appendChild(icon("eye", LOOKOUT_SVG));
        if (v.live && cat < 0) b.dataset.placeItem = LOOKOUT;
        parts.push("the lookout is here");
      }
      if (look) {
        b.appendChild(el("span", "badge", String(look.seen)));
        parts.push(`look ${look.i + 1} from here saw ${look.seen} ${look.seen === 1 ? "cat" : "cats"}`);
      }
      if (v.shade.has(c)) parts.push("seen");
      if (b.classList.contains("marked")) parts.push("marked no cat");
      b.setAttribute("aria-label", parts.join(", "));
    });
  }
  return { node, tiles, set };
}

function icon(cls: string, svg: string): HTMLElement {
  const s = el("span", `icon ${cls}`);
  s.innerHTML = svg; // static constants above
  return s;
}

/** A tray item (the lookout or a cat) as a button. */
export function trayItem(id: string, label: string, svg: string, live: boolean): HTMLButtonElement {
  const b = el("button", `token ${id === LOOKOUT ? "eye" : "cat"}`);
  b.type = "button";
  if (live) b.dataset.placeItem = id;
  else b.tabIndex = -1;
  b.setAttribute("aria-label", label);
  b.innerHTML = svg; // static constants above
  b.appendChild(el("span", "token-label", label));
  return b;
}
