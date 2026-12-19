import type { Reaction } from "@purrhaps/theme";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Mascot } from "./Mascot";

/** Widest the bubble gets, and the gap it keeps from the screen's edge (px); keep in step with .watcher-bubble. */
const BUBBLE_MAX = 240;
const EDGE = 8;

/**
 * Where the cat sits in the top bar, for the bubble's CSS: its offsets from
 * the bar's edges, and the side with room for the bubble to open toward.
 * Written straight to the element so it lands before the next paint.
 */
function place(bubble: HTMLElement, cat: HTMLElement) {
  const bar = bubble.offsetParent;
  if (!bar) return;
  const b = bar.getBoundingClientRect();
  const c = cat.getBoundingClientRect();
  const left = c.left - b.left;
  const right = b.right - c.right;
  // The bubble hangs 4px past the cat's edge (see .watcher-bubble).
  const roomLeft = c.right + 4 - b.left - EDGE;
  const roomRight = b.right - (c.left - 4) - EDGE;
  bubble.style.setProperty("--watch-left", `${left}px`);
  bubble.style.setProperty("--watch-right", `${right}px`);
  bubble.dataset.side = roomLeft >= BUBBLE_MAX || roomLeft >= roomRight ? "left" : "right";
}

/**
 * Mewtex in the game page's top bar, watching you play. After a guess it
 * changes mood and briefly says something (DailyGame decides what and when).
 * The bubble opens from the cat toward the side with room. It is placed in
 * the top bar and its CSS keeps it inside the bar whatever these
 * measurements say, so a layout change it hasn't caught up with yet (a
 * resize, a button coming or going, fonts) can only nudge it, never put it
 * off the screen.
 */
export function Watcher({ reaction }: { reaction: Reaction | null }) {
  const cat = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const measure = () => bubble.current && cat.current && place(bubble.current, cat.current);
    measure();
    const bar = bubble.current?.offsetParent;
    const observer = new ResizeObserver(measure);
    if (bar) observer.observe(bar);
    // The bar's buttons: one coming or going moves the cat without resizing the bar.
    if (cat.current?.parentElement) observer.observe(cat.current.parentElement);
    let live = true;
    void document.fonts?.ready.then(() => live && measure());
    return () => {
      live = false;
      observer.disconnect();
    };
  }, []);

  // Before a line shows.
  useLayoutEffect(() => {
    if (reaction && bubble.current && cat.current) place(bubble.current, cat.current);
  }, [reaction]);

  return (
    <div className="watcher" ref={cat}>
      <Mascot mood={reaction?.mood ?? "smug"} className="watcher-cat" />
      <p ref={bubble} className={`bubble watcher-bubble${reaction ? " visible" : ""}`} role="status" aria-live="polite">
        {reaction?.line ?? ""}
      </p>
    </div>
  );
}
