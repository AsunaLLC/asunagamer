import { el, onTap } from "@purrhaps/game-kit";
import { DRAWINGS } from "./drawings";
import type { Puzzle } from "./logic";

export function drawingImage(src: string, alt: string, className = "drawing-img"): HTMLImageElement {
  const img = el("img", className);
  img.src = src;
  img.alt = alt;
  img.draggable = false;
  return img;
}

/** Tap, Escape or Close shuts the full-screen drawing. */
export function showZoom(src: string, caption: string): void {
  const previous = document.activeElement as HTMLElement | null;
  const overlay = el("section", "zoom");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", caption);
  const bar = overlay.appendChild(el("div", "zoom-bar"));
  bar.appendChild(el("p", "", caption));
  const close = bar.appendChild(onTap("Close", "kit-btn", done));
  const sheet = overlay.appendChild(el("div", "zoom-sheet"));
  sheet.appendChild(drawingImage(src, caption, "zoom-img"));
  sheet.addEventListener("click", done);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") done();
    // Close is the dialog's only focusable control.
    if (e.key === "Tab") { e.preventDefault(); close.focus(); }
    e.stopPropagation();
  };
  const background = document.getElementById("app")!;
  background.inert = true;
  document.addEventListener("keydown", onKey, true);
  document.body.appendChild(overlay);
  close.focus();

  function done() {
    document.removeEventListener("keydown", onKey, true);
    background.inert = false;
    overlay.remove();
    previous?.focus();
  }
}

export function reviewList(puzzle: Puzzle, rounds: number[][]): HTMLElement {
  const root = el("section", "review");
  root.setAttribute("aria-label", "Results review");
  root.appendChild(el("h2", "", "The patent files"));
  puzzle.drawings.forEach((d, i) => {
    const item = root.appendChild(el("article", "review-item"));
    item.appendChild(el("h3", "", d.answer));
    const peek = item.appendChild(onTap("", "review-peek", () => showZoom(DRAWINGS[d.image], d.answer)));
    peek.setAttribute("aria-label", `Zoom in on ${d.answer}`);
    peek.appendChild(drawingImage(DRAWINGS[d.image], d.answer, "review-img"));
    item.appendChild(el("p", "approved", d.claims[d.correct]!));
    item.appendChild(el("p", "", d.note));
    const picks = rounds[i]!;
    item.appendChild(el("p", "review-you", picks.length
      ? `Your claims: ${picks.map((n) => d.claims[n]).join(" / ")}`
      : "You did not reach this case."));
    item.appendChild(el("p", "review-meta", `US ${d.patent} · ${d.year} · ${d.figure}`));
    item.appendChild(el("p", "review-meta", `Filed as “${d.title}” by ${d.inventors}`));
    item.appendChild(el("p", "review-meta", `Source: patents.google.com/patent/US${d.patent.replaceAll(",", "")}A/en`));
  });
  root.appendChild(el("p", "review-credit", puzzle.source));
  return root;
}
