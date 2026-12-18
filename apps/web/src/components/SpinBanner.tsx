"use client";

import { useState } from "react";
import { SpinDialog } from "./SpinDialog";

function SpinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13.5 8A5.5 5.5 0 1 1 11.9 4.1" />
      <path d="M13.5 2.5v3h-3" />
    </svg>
  );
}

/**
 * The landing page's way into the random spin: a game and level outside
 * today's three. A quiet card while today's puzzles are the next step
 * (`banner`); once they're all done, the obvious next action (`next`).
 */
export function SpinBanner({ variant = "banner" }: { variant?: "banner" | "next" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {variant === "next" ? (
        <div className="spin-next">
          <p className="spin-next-line">Played today&apos;s 3? Try a random game.</p>
          <button type="button" className="primary-button spin-next-button" onClick={() => setOpen(true)} data-testid="random-game">
            <SpinIcon />
            Spin a random game
          </button>
        </div>
      ) : (
        <button type="button" className="browse-banner spin-banner" onClick={() => setOpen(true)} data-testid="random-game">
          <span className="browse-banner-copy">
            <span className="browse-banner-title">Random game</span>
            <span className="browse-banner-sub">A random game and level, any time. Doesn&apos;t touch your streak.</span>
          </span>
          <span className="browse-banner-cta spin-banner-cta" aria-hidden="true">
            <SpinIcon />
            Spin
          </span>
        </button>
      )}
      <SpinDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
