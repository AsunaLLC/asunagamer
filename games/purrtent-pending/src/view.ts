/** Drawing helpers shared by the game and its how-to-play demo. */
import { el, onTap, type Verdict, verdictList, verdictMark, verdictRow, verdictTag } from "@purrhaps/game-kit";
import { pageView, revealInPage } from "@purrhaps/sdk/game";
import { choicesOf, decoysOf, type Machine, partOf, reach } from "./logic";

/** A small hand: marks the part the player works. */
const HAND_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6 1.5a1 1 0 0 1 2 0V7h.5V2.5a1 1 0 0 1 2 0V7h.5V3.5a1 1 0 0 1 2 0V10a5 5 0 0 1-5 5H7.4a4 4 0 0 1-3-1.4L1.6 10.4a1.1 1.1 0 0 1 1.6-1.5L5 10.6V3a1 1 0 0 1 1 0z"/></svg>`;

export function drawingImage(src: string, alt: string, className = "drawing-img"): HTMLImageElement {
  const img = el("img", className);
  img.src = src;
  img.alt = alt;
  img.draggable = false;
  img.decoding = "async";
  return img;
}

export type BadgeState = "idle" | "start" | "placed" | "confirmed" | "turning" | "jammed" | "decoy";

/** Which badge states are a verdict on a part: it turned (right) or jammed (wrong). */
const BADGE_VERDICT: Partial<Record<BadgeState, Verdict>> = { confirmed: "right", turning: "right", jammed: "wrong" };

/** A small check or X on a part's corner (badge, part button, layout slot, run box), so a verdict is never colour alone. */
function cornerMark(node: HTMLElement, verdict: Verdict | undefined): void {
  node.querySelector(":scope > .corner")?.remove();
  if (verdict) node.appendChild(verdictMark(verdict)).classList.add("corner");
}

/**
 * The drawing with a lettered badge on every part. With `onPart`, a tap picks
 * the nearest badge within TAP_RADIUS (a 48px target, and close parts never
 * fight over a tap); the part buttons under the drawing are the same choices
 * for keyboards and screen readers, so the badges themselves stay decoration.
 */
export interface Board {
  node: HTMLElement;
  /** The drawing's box: badges live here, and a trace starts here. */
  frame: HTMLElement;
  set(machine: Machine, label: string): void;
  badge(id: string, state: BadgeState, order?: number): void;
}

/** How far from a badge's centre a tap still picks it, in px. */
const TAP_RADIUS = 24;

export function createBoard(opts: { onPart?: (id: string) => void; onZoom?: () => void } = {}): Board {
  const node = el("figure", `board${opts.onPart ? " tappable" : ""}`);
  const sheet = node.appendChild(el("div", "board-sheet"));
  const frame = sheet.appendChild(el("div", "board-frame"));
  const zoom = opts.onZoom ? sheet.appendChild(onTap("", "board-zoom", opts.onZoom)) : null;
  if (zoom) {
    zoom.setAttribute("aria-label", "Zoom in on the drawing");
    zoom.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 10.5 14 14M5 7h4M7 5v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  let img: HTMLImageElement | null = null;
  let start = "";
  const badges = new Map<string, HTMLElement>();
  if (opts.onPart) {
    frame.addEventListener("click", (e) => {
      let best: string | null = null;
      let bestDistance = TAP_RADIUS;
      for (const [id, b] of badges) {
        const r = b.getBoundingClientRect();
        const distance = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
        if (distance <= bestDistance) [best, bestDistance] = [id, distance];
      }
      if (best && best !== start) opts.onPart?.(best);
    });
  }
  // Fit the frame to the drawing, so badge percentages land on the parts.
  const fit = () => {
    if (!img?.naturalWidth) return;
    const style = getComputedStyle(sheet);
    const w = sheet.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const h = sheet.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const ratio = img.naturalWidth / img.naturalHeight;
    const width = Math.max(0, Math.min(w, h * ratio));
    frame.style.width = `${width}px`;
    frame.style.height = `${width / ratio}px`;
  };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(fit).observe(sheet);
  return {
    node,
    frame,
    set(machine, label) {
      if (img?.getAttribute("src") !== machine.image) {
        img?.remove();
        img = frame.insertBefore(drawingImage(machine.image, label), frame.firstChild);
        if (img.complete) requestAnimationFrame(fit);
        else img.addEventListener("load", fit, { once: true });
      }
      for (const b of badges.values()) b.remove();
      badges.clear();
      start = machine.start;
      for (const part of machine.parts) {
        const isStart = part.id === machine.start;
        const b = frame.appendChild(el("span", "badge"));
        b.setAttribute("aria-hidden", "true");
        b.style.left = `${part.x}%`;
        b.style.top = `${part.y}%`;
        b.dataset.part = part.id;
        b.appendChild(el("span", "badge-id", part.id));
        if (isStart) b.insertAdjacentHTML("beforeend", `<span class="badge-hand">${HAND_SVG}</span>`);
        badges.set(part.id, b);
      }
    },
    badge(id, state, order) {
      const b = badges.get(id);
      if (!b) return;
      b.className = `badge ${state}`;
      b.dataset.order = order ? String(order) : "";
      cornerMark(b, BADGE_VERDICT[state]);
    },
  };
}

/** Show a drawing as large as the screen allows, badges and all. Tap, Escape or Close shuts it. */
export function showZoom(machine: Machine, caption: string, paint?: (board: Board) => void): void {
  const previous = document.activeElement as HTMLElement | null;
  const overlay = el("section", "zoom");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", caption);
  const bar = overlay.appendChild(el("div", "zoom-bar"));
  bar.appendChild(el("p", "zoom-caption", caption));
  const close = bar.appendChild(onTap("Close", "kit-btn zoom-close", done));
  const board = createBoard();
  board.set(machine, caption);
  paint?.(board);
  board.node.classList.add("zoom-board");
  overlay.appendChild(board.node).addEventListener("click", done);
  const legend = overlay.appendChild(el("ul", "zoom-legend"));
  for (const p of machine.parts) legend.appendChild(el("li", "", `${p.id} ${p.name}`));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") done();
    e.stopPropagation();
  };
  document.addEventListener("keydown", onKey, true);
  // Over the part of the game on screen (above any host bar pinned to the bottom); the page scrolls, not the overlay.
  // Kept inside the game's current height, so opening it never makes the page taller (and closing never refits it).
  const view = pageView();
  const height = Math.max(view.height, Math.min(view.screen, 360));
  const body = document.body.getBoundingClientRect();
  const bottom = body.top + window.scrollY + Math.max(document.body.scrollHeight, body.height);
  overlay.style.top = `${Math.max(0, Math.min(view.top + window.scrollY, bottom - height))}px`;
  overlay.style.height = `${height}px`;
  // The game behind is covered, so keep focus and screen readers out of it.
  const behind = document.getElementById("app");
  behind?.setAttribute("inert", "");
  document.body.appendChild(overlay);
  close.focus({ preventScroll: true });
  const box = overlay.getBoundingClientRect();
  revealInPage(box.top, box.bottom, window, 0);

  function done() {
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    behind?.removeAttribute("inert");
    if (previous) {
      previous.focus({ preventScroll: true });
      const at = previous.getBoundingClientRect();
      revealInPage(at.top, at.bottom);
    }
  }
}

/** The layout being built: the start part, then one slot per link. */
export function chainRow(machine: Machine, draft: readonly string[], locked: number, onSlot?: (id: string) => void): HTMLElement {
  const row = el("ol", "chain");
  row.setAttribute("aria-label", `Your layout: ${machine.chain.length} parts after the start`);
  const start = partOf(machine, machine.start)!;
  const first = row.appendChild(el("li", "slot start"));
  first.appendChild(el("b", "", start.id));
  first.appendChild(el("span", "slot-name", start.name));
  machine.chain.forEach((_, i) => {
    const id = draft[i];
    const part = id ? partOf(machine, id) : undefined;
    const li = row.appendChild(el("li", `slot${part ? " filled" : ""}${i < locked ? " confirmed" : ""}`));
    const body = onSlot && part && i >= locked ? li.appendChild(onTap("", "slot-btn", () => onSlot(part.id))) : li;
    body.appendChild(el("b", "", part ? part.id : String(i + 1)));
    body.appendChild(el("span", "slot-name", part ? part.name : "?"));
    if (part && i < locked) cornerMark(li, "right");
    li.setAttribute("aria-label", part ? `Part ${i + 1}: ${part.id}, ${part.name}${i < locked ? ", right" : ""}` : `Part ${i + 1}: empty`);
    if (body !== li) body.setAttribute("aria-label", `Take ${part!.name} out of the layout`);
  });
  return row;
}

export type ChipState = "free" | "used" | "jammed" | "confirmed";

/** One button per part you can lay out. */
export function partChips(machine: Machine, onPart?: (id: string) => void): { node: HTMLElement; set(id: string, state: ChipState, order?: number): void } {
  const node = el("div", "chips");
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", "Parts");
  const chips = new Map<string, HTMLButtonElement>();
  for (const id of choicesOf(machine)) {
    const part = partOf(machine, id)!;
    const b = node.appendChild(el("button", "chip"));
    b.type = "button";
    b.appendChild(el("b", "chip-id", part.id));
    b.appendChild(el("span", "chip-name", part.name));
    b.appendChild(el("span", "chip-order"));
    if (onPart) b.addEventListener("click", () => onPart(id));
    chips.set(id, b);
  }
  return {
    node,
    set(id, state, order) {
      const b = chips.get(id);
      if (!b) return;
      const part = partOf(machine, id)!;
      b.className = `chip ${state}`;
      b.querySelector(".chip-order")!.textContent = order ? String(order) : "";
      b.setAttribute("aria-pressed", String(state === "used" || state === "confirmed"));
      b.disabled = state === "confirmed";
      cornerMark(b, state === "confirmed" ? "right" : state === "jammed" ? "wrong" : undefined);
      const notes: Record<ChipState, string> = {
        free: "",
        used: `, part ${order} of your layout`,
        jammed: ", wrong: it already jammed in the next spot",
        confirmed: `, right: part ${order}`,
      };
      b.setAttribute("aria-label", `${part.id}, ${part.name}${notes[state]}`);
    },
  };
}

/** "3 tries left": the plain counter beside the paw icons. */
export function triesLeft(left: number): string {
  return `${left} ${left === 1 ? "try" : "tries"} left`;
}

/** One line of a machine's run log: the layout, marked up to where it jammed. */
export function runRow(machine: Machine, links: readonly string[], n: number): HTMLElement {
  const r = reach(machine, links);
  const ok = r === machine.chain.length;
  const row = el("li", `run${ok ? " works" : ""}`);
  row.appendChild(el("span", "run-n", `${n}`));
  const seq = row.appendChild(el("span", "run-seq"));
  seq.appendChild(el("span", "run-part start", machine.start));
  links.forEach((id, i) => {
    const state = i < r ? "hit" : i === r ? "miss" : "unknown";
    const box = seq.appendChild(el("span", `run-part ${state}`, id));
    cornerMark(box, i < r ? "right" : i === r ? "wrong" : undefined);
  });
  row.appendChild(verdictTag(ok ? "right" : "wrong", ok ? "Works" : `Jammed at ${r + 1}`)).classList.add("run-verdict");
  const names = links.map((id) => partOf(machine, id)?.name ?? id);
  row.setAttribute(
    "aria-label",
    `Run ${n}: ${names.join(", ")}. ${ok ? "It works." : `${r} ${r === 1 ? "part" : "parts"} turned, then it jammed at ${names[r]}.`}`,
  );
  return row;
}

export interface ReviewEntry {
  machine: Machine;
  runs: number;
  solved: boolean;
  /** The player's last layout for this machine (its furthest run), if they ran it. */
  last?: readonly string[];
}

/** Results review: every machine, the player's last layout against how it really works, and where it came from. */
export function reviewList(entries: ReviewEntry[], source: string): HTMLElement {
  const root = el("section", "review");
  root.setAttribute("aria-label", "Results review");
  root.appendChild(el("h2", "review-title", "How each machine works"));
  const list = root.appendChild(verdictList("Machines"));
  for (const { machine: m, runs, solved, last } of entries) {
    const chain = (links: readonly string[]) => [m.start, ...links].map((id) => partOf(m, id)?.name ?? id).join(" → ");
    const plural = `${runs} ${runs === 1 ? "run" : "runs"}`;
    const body = el("div", "review-body");
    const caption = `${m.title}, US patent ${m.patent}, ${m.figure}`;
    const peek = body.appendChild(
      onTap("", "review-peek", () =>
        showZoom(m, caption, (b) => {
          b.badge(m.start, "start");
          m.chain.forEach((id, i) => b.badge(id, "confirmed", i + 1));
          for (const id of decoysOf(m)) b.badge(id, "decoy");
        }),
      ),
    );
    peek.setAttribute("aria-label", `Zoom in on the ${m.title.toLowerCase()} drawing`);
    peek.appendChild(drawingImage(m.image, `Patent drawing: ${m.title}`, "review-img"));
    const text = body.appendChild(el("div", "review-text"));
    text.appendChild(el("p", "review-meta", `US ${m.patent} · ${m.year} · ${m.inventors}`));
    text.appendChild(el("p", "review-job", `${m.action} to ${m.job}.`));
    text.appendChild(el("p", "review-decoys", `Never moves: ${decoysOf(m).map((id) => partOf(m, id)?.name ?? id).join(", ")}`));
    list.appendChild(
      verdictRow({
        verdict: solved ? "right" : runs ? "wrong" : "skipped",
        title: m.title,
        word: solved ? `Solved in ${plural}` : runs ? `Not solved after ${plural}` : "Not run",
        pick: last ? chain(last) : undefined,
        answer: chain(m.chain),
        extra: body,
        note: m.note,
      }),
    ).classList.add("review-item");
  }
  root.appendChild(el("p", "review-credit", source));
  return root;
}
