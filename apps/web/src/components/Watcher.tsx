import type { Reaction } from "@purrhaps/theme";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Mascot } from "./Mascot";

/** Widest the bubble gets, and the gap it keeps from the screen's edge (px). */
const BUBBLE_MAX = 240;
const EDGE = 8;

/** Which way the bubble opens from the cat, and how wide it may be to stay on screen. */
interface Fit {
  side: "left" | "right";
  max: number;
}

/**
 * Mewtex in the game page's top bar, watching you play. After a guess it
 * changes mood and briefly says something (DailyGame decides what and when).
 * The bubble opens from the cat toward the side with room, never past the
 * screen's edge: on a phone the cat sits left of the bar's buttons, with
 * less room to its left than a line needs.
 */
export function Watcher({ reaction }: { reaction: Reaction | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit | null>(null);

  const measure = useCallback(() => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    // The bubble hangs 4px past the cat's edge (see .watcher-bubble).
    const left = r.right + 4 - EDGE;
    const right = window.innerWidth - (r.left - 4) - EDGE;
    const side = left >= BUBBLE_MAX || left >= right ? "left" : "right";
    const max = Math.floor(Math.min(BUBBLE_MAX, side === "left" ? left : right));
    setFit((f) => (f?.side === side && f.max === max ? f : { side, max }));
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  // Before a line shows, in case the bar's buttons moved the cat since.
  useLayoutEffect(() => {
    if (reaction) measure();
  }, [reaction, measure]);

  return (
    <div className="watcher" ref={box}>
      <Mascot mood={reaction?.mood ?? "smug"} className="watcher-cat" />
      <p
        className={`bubble watcher-bubble${reaction ? " visible" : ""}`}
        data-side={fit?.side}
        style={fit ? { maxWidth: fit.max } : undefined}
        role="status"
        aria-live="polite"
      >
        {reaction?.line ?? ""}
      </p>
    </div>
  );
}
