/** Drawing the bed and the pieces. Shared by the game and the how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { type Board, type Cell, coverAt, type Spot, type State, turned } from "./logic";

/** Piece fills, all from the theme's palette. */
const FILLS = [
  "var(--pp-tangerine)",
  "var(--pp-pink)",
  "var(--pp-tier-great)",
  "var(--pp-purple)",
  "var(--pp-lilac)",
  "color-mix(in srgb, var(--pp-tangerine) 50%, var(--pp-pink))",
  "var(--pp-lilac-ink)",
  "color-mix(in srgb, var(--pp-tier-great) 55%, var(--pp-purple))",
  "var(--pp-purple-dark)",
];
export const fillOf = (piece: number) => FILLS[piece % FILLS.length]!;
const dark = (piece: number) => [3, 6, 8].includes(piece % FILLS.length);

/** One piece, drawn square by square with an outline round its edge, at `--cell` size. */
export function pieceNode(cells: readonly Cell[], piece: number): HTMLElement {
  const node = el("div", "piece");
  const rows = Math.max(...cells.map(([r]) => r)) + 1;
  const cols = Math.max(...cells.map(([, c]) => c)) + 1;
  node.style.setProperty("--rows", String(rows));
  node.style.setProperty("--cols", String(cols));
  node.style.setProperty("--fill", fillOf(piece));
  node.classList.toggle("dark", dark(piece));
  const has = new Set(cells.map(([r, c]) => `${r},${c}`));
  for (const [r, c] of cells) {
    const sq = node.appendChild(el("span", "pc"));
    sq.style.setProperty("--r", String(r));
    sq.style.setProperty("--c", String(c));
    if (!has.has(`${r - 1},${c}`)) sq.classList.add("et");
    if (!has.has(`${r + 1},${c}`)) sq.classList.add("eb");
    if (!has.has(`${r},${c - 1}`)) sq.classList.add("el");
    if (!has.has(`${r},${c + 1}`)) sq.classList.add("er");
  }
  return node;
}

export interface BedView {
  node: HTMLElement;
  /** Draw the pieces on the bed. `held` rings the piece picked up by a tap. */
  set(state: State, opts?: { preview?: { squares: number[]; ok: boolean } | null; hide?: number; held?: number | null }): void;
  /**
   * While a piece is picked up, the empty squares become buttons for screen
   * readers (a double-tap clicks one); `null` makes the bed one picture again.
   */
  setTargets(empty: ReadonlySet<number> | null): void;
}

/** The cat bed: its squares, with the placed pieces on top. Size it with `--cell` on an ancestor. */
export function bedView(board: Board, label: string): BedView {
  const node = el("div", "bed");
  node.setAttribute("role", "img");
  node.setAttribute("aria-label", label);
  node.style.setProperty("--rows", String(board.rows));
  node.style.setProperty("--cols", String(board.cols));
  const squares = new Map<number, HTMLElement>();
  const has = (r: number, c: number) => r >= 0 && c >= 0 && r < board.rows && c < board.cols && board.bed.has(r * board.cols + c);
  for (const i of [...board.bed].sort((a, b) => a - b)) {
    const r = Math.floor(i / board.cols);
    const c = i % board.cols;
    const sq = node.appendChild(el("span", "sq"));
    sq.dataset.sq = String(i);
    sq.style.setProperty("--r", String(r));
    sq.style.setProperty("--c", String(c));
    // The bed's rim: a thick edge wherever the bed ends.
    if (!has(r - 1, c)) sq.classList.add("et");
    if (!has(r + 1, c)) sq.classList.add("eb");
    if (!has(r, c - 1)) sq.classList.add("el");
    if (!has(r, c + 1)) sq.classList.add("er");
    squares.set(i, sq);
  }
  const layer = node.appendChild(el("div", "layer"));

  return {
    node,
    set(state, opts = {}) {
      layer.replaceChildren();
      state.spots.forEach((spot, i) => {
        if (!spot || i === opts.hide) return;
        const p = pieceNode(turned(board.pieces[i]!, state.turns[i] ?? 0), i);
        p.classList.add("placed");
        p.classList.toggle("held", i === opts.held);
        p.dataset.piece = String(i);
        p.style.setProperty("--top", String(spot.r));
        p.style.setProperty("--left", String(spot.c));
        layer.appendChild(p);
      });
      for (const [i, sq] of squares) {
        const inPreview = opts.preview?.squares.includes(i) ?? false;
        sq.classList.toggle("ok", inPreview && opts.preview!.ok);
        sq.classList.toggle("bad", inPreview && !opts.preview!.ok);
      }
    },
    setTargets(empty) {
      node.setAttribute("role", empty ? "group" : "img");
      layer.toggleAttribute("aria-hidden", empty !== null);
      for (const [i, sq] of squares) {
        const target = empty?.has(i) ?? false;
        if (target) {
          sq.setAttribute("role", "button");
          sq.tabIndex = -1;
          sq.setAttribute("aria-label", `Row ${Math.floor(i / board.cols) + 1}, column ${(i % board.cols) + 1}`);
          sq.removeAttribute("aria-hidden");
        } else {
          sq.removeAttribute("role");
          sq.removeAttribute("tabindex");
          sq.removeAttribute("aria-label");
          if (empty) sq.setAttribute("aria-hidden", "true");
          else sq.removeAttribute("aria-hidden");
        }
      }
    },
  };
}

/** Columns as words: "column 2", "columns 1 to 3", "columns 1 and 3". */
function columnsText(cols: number[]): string {
  const runs: string[] = [];
  for (let i = 0; i < cols.length; ) {
    let j = i;
    while (j + 1 < cols.length && cols[j + 1] === cols[j]! + 1) j++;
    runs.push(j === i ? String(cols[i]! + 1) : j === i + 1 ? `${cols[i]! + 1}, ${cols[j]! + 1}` : `${cols[i]! + 1} to ${cols[j]! + 1}`);
    i = j + 1;
  }
  return `${cols.length === 1 ? "column" : "columns"} ${runs.join(", ")}`;
}

/** Squares row by row for screen readers: "Row 1: columns 1 to 3. Row 2: column 2." Rows with none are skipped. */
export function describeRows(cells: readonly Cell[]): string {
  const rows = [...new Set(cells.map(([r]) => r))].sort((a, b) => a - b);
  return rows
    .map((r) => `Row ${r + 1}: ${columnsText(cells.filter(([rr]) => rr === r).map(([, c]) => c).sort((a, b) => a - b))}.`)
    .join(" ");
}

/** A piece read for screen readers: "3 wide, 2 tall. Row 1: columns 1 to 3. Row 2: column 2." */
export function describeShape(cells: readonly Cell[]): string {
  const rows = Math.max(...cells.map(([r]) => r)) + 1;
  const cols = Math.max(...cells.map(([, c]) => c)) + 1;
  return `${cols} wide, ${rows} tall. ${describeRows(cells)}`;
}

/** Squares a piece would cover at a spot, clipped to the bed (for the drop preview). */
export function previewSquares(board: Board, piece: number, turn: number, spot: Spot): number[] {
  const exact = coverAt(board, piece, turn, spot);
  if (exact) return exact;
  return turned(board.pieces[piece]!, turn)
    .map(([r, c]) => [r + spot.r, c + spot.c] as const)
    .filter(([r, c]) => r >= 0 && c >= 0 && r < board.rows && c < board.cols && board.bed.has(r * board.cols + c))
    .map(([r, c]) => r * board.cols + c);
}
