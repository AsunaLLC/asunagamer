/** Drawing helpers shared by the game and its how-to-play demo. */
import { el, onTap } from "@purrhaps/game-kit";
import { DRAWING_COUNT, type Drawing, letterOf } from "./logic";

export function drawingImage(src: string, alt: string, className = "drawing-img"): HTMLImageElement {
  const img = el("img", className);
  img.src = src;
  img.alt = alt;
  img.draggable = false;
  img.decoding = "async";
  return img;
}

/** Show one drawing as large as the frame allows. Tap, Escape or Close shuts it. */
export function showZoom(src: string, caption: string): void {
  const previous = document.activeElement as HTMLElement | null;
  const overlay = el("section", "zoom");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", caption);
  const bar = overlay.appendChild(el("div", "zoom-bar"));
  bar.appendChild(el("p", "zoom-caption", caption));
  const close = bar.appendChild(onTap("Close", "kit-btn zoom-close", done));
  const sheet = overlay.appendChild(el("div", "zoom-sheet"));
  sheet.appendChild(drawingImage(src, caption, "zoom-img"));
  sheet.addEventListener("click", done);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") done();
    e.stopPropagation();
  };
  document.addEventListener("keydown", onKey, true);
  document.body.appendChild(overlay);
  close.focus();

  function done() {
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    previous?.focus();
  }
}

export interface Viewer {
  node: HTMLElement;
  /** The big sheet, which is also a drop target for the drawing on show. */
  sheet: HTMLElement;
  set(drawing: number, src: string, pick: string | null, earlier: string[]): void;
}

/** The big drawing card, with the current pick and what was filed before. */
export function createViewer(onZoom?: () => void): Viewer {
  const node = el("figure", "viewer");
  const sheet = node.appendChild(el("button", "viewer-sheet"));
  sheet.type = "button";
  const letter = sheet.appendChild(el("span", "viewer-letter"));
  const zoomHint = sheet.appendChild(el("span", "viewer-zoom"));
  zoomHint.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 10.5 14 14M5 7h4M7 5v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  let img: HTMLImageElement | null = null;
  if (onZoom) sheet.addEventListener("click", onZoom);
  else sheet.tabIndex = -1;
  const history = sheet.appendChild(el("span", "viewer-history"));
  const caption = node.appendChild(el("figcaption", "viewer-pick"));
  return {
    node,
    sheet,
    set(drawing, src, pick, earlier) {
      const l = letterOf(drawing);
      letter.textContent = l;
      sheet.dataset.placeTarget = `d${drawing}`;
      if (img?.getAttribute("src") !== src) {
        img?.remove();
        img = sheet.insertBefore(drawingImage(src, `Patent drawing ${l}`), letter);
      }
      const before = earlier.length ? ` Filed for it before: ${earlier.join(", ")}.` : "";
      sheet.setAttribute("aria-label", `Patent drawing ${l}.${before} Zoom in`);
      caption.replaceChildren();
      if (pick) {
        caption.appendChild(el("span", "viewer-pick-label", `Your pick for ${l}:`));
        caption.appendChild(el("b", "", pick));
      } else caption.appendChild(el("span", "viewer-pick-label", `Drag an invention onto ${l}`));
      history.textContent = earlier.length ? `Before: ${earlier.join(", ")}` : "";
    },
  };
}

export type ThumbState = "empty" | "picked";

/** A small tab for one drawing: its letter, a peek of the sheet, and whether it has a pick. */
export function thumb(drawing: number, src: string): HTMLButtonElement {
  const b = el("button", "thumb");
  b.type = "button";
  b.dataset.placeTarget = `d${drawing}`;
  b.appendChild(drawingImage(src, "", "thumb-img"));
  b.appendChild(el("span", "thumb-letter", letterOf(drawing)));
  b.appendChild(el("span", "thumb-dot"));
  return b;
}

export function setThumb(b: HTMLElement, drawing: number, current: boolean, pick: string | null) {
  b.classList.toggle("picked", pick !== null);
  b.classList.toggle("current", current);
  b.setAttribute("aria-pressed", String(current));
  b.setAttribute("aria-label", `Drawing ${letterOf(drawing)}, ${pick ? `matched to ${pick}` : "no match yet"}`);
}

export type CardState = "free" | "here" | "elsewhere";

export function card(label: string): HTMLButtonElement {
  const b = el("button", "card");
  b.type = "button";
  b.dataset.placeItem = label;
  b.appendChild(el("span", "card-label", label));
  b.appendChild(el("span", "card-badge"));
  return b;
}

/**
 * `drawing` is the drawing the card sits on, if any; `current` is the one on
 * show. `aria-pressed` belongs to placeable() (picked up or not).
 */
export function setCard(b: HTMLButtonElement, label: string, drawing: number | null, current: number) {
  const state: CardState = drawing === null ? "free" : drawing === current ? "here" : "elsewhere";
  b.classList.remove("free", "here", "elsewhere");
  b.classList.add(state);
  b.querySelector(".card-badge")!.textContent = drawing === null ? "" : letterOf(drawing);
  const note: Record<CardState, string> = {
    free: "not on a drawing",
    here: `on drawing ${letterOf(current)}, the one on show`,
    elsewhere: `on drawing ${drawing === null ? "" : letterOf(drawing)}`,
  };
  b.setAttribute("aria-label", `${label}: ${note[state]}`);
}

/**
 * Case notes: one column per filing with its count, one row per drawing.
 * Picks that changed since the previous filing are underlined. Pass
 * `answers` once the game is over to mark what was right.
 */
export function caseNotes(filings: string[][], counts: number[], answers?: string[]): HTMLElement {
  const rows = filings[0]?.length ?? DRAWING_COUNT;
  const table = el("table", "notes");
  table.appendChild(el("caption", "notes-title", "Case notes"));
  const head = table.appendChild(el("thead")).appendChild(el("tr"));
  head.appendChild(el("th", "notes-corner")).appendChild(el("span", "sr-only", "Drawing"));
  filings.forEach((_, n) => {
    const th = head.appendChild(el("th", "notes-filing"));
    th.scope = "col";
    th.appendChild(el("span", "notes-n", `Filing ${n + 1}`));
    th.appendChild(el("b", "notes-count", `${counts[n] ?? 0}/${rows}`));
  });
  const body = table.appendChild(el("tbody"));
  for (let i = 0; i < rows; i++) {
    const row = body.appendChild(el("tr"));
    const th = row.appendChild(el("th", "notes-letter", letterOf(i)));
    th.scope = "row";
    filings.forEach((f, n) => {
      const label = f[i] ?? "";
      const changed = n > 0 && filings[n - 1]?.[i] !== label;
      const right = answers ? (answers[i] === label ? " right" : " wrong") : "";
      row.appendChild(el("td", `notes-cell${changed ? " changed" : ""}${right}`, label));
    });
  }
  return table;
}

export interface ReviewEntry extends Drawing {
  drawing: number;
  src: string;
  /** The filing that first got it right, or null. */
  matchedOn: number | null;
  /** What the player last filed for it. */
  lastPick: string;
}

/** Results review: every drawing, what it became, and where it came from. */
export function reviewList(entries: ReviewEntry[], decoys: string[], source: string): HTMLElement {
  const root = el("section", "review");
  root.setAttribute("aria-label", "Results review");
  root.appendChild(el("h2", "review-title", "The patent files"));
  const list = root.appendChild(el("ol", "review-list"));
  for (const e of entries) {
    const l = letterOf(e.drawing);
    const item = list.appendChild(el("li", "review-item"));
    const caption = `Drawing ${l}: ${e.answer}. US patent ${e.patent}, ${e.figure}`;
    const peek = item.appendChild(onTap("", "review-peek", () => showZoom(e.src, caption)));
    peek.setAttribute("aria-label", `Zoom in on drawing ${l}`);
    peek.appendChild(drawingImage(e.src, `Patent drawing ${l}`, "review-img"));
    peek.appendChild(el("span", "thumb-letter", l));
    const text = item.appendChild(el("div", "review-text"));
    text.appendChild(el("h3", "review-answer", e.answer));
    text.appendChild(el("p", "review-meta", `US ${e.patent} · ${e.year} · ${e.figure}`));
    text.appendChild(el("p", "review-filed", `Filed as \u201c${e.title}\u201d by ${e.inventors}`));
    text.appendChild(el("p", "review-note", e.note));
    text.appendChild(
      e.matchedOn !== null
        ? el("p", "review-you hit", `First right on filing ${e.matchedOn}`)
        : el("p", "review-you miss", `You filed: ${e.lastPick}`),
    );
  }
  root.appendChild(el("p", "review-decoys", `Decoys: ${decoys.join(", ")}`));
  root.appendChild(el("p", "review-credit", source));
  return root;
}
