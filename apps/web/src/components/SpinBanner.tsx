"use client";

import { useState } from "react";
import { SpinDialog } from "./SpinDialog";

/** The landing page's way into the random spin: a game and level outside today's three. */
export function SpinBanner() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="browse-banner spin-banner" onClick={() => setOpen(true)} data-testid="random-game">
        <span className="browse-banner-copy">
          <span className="browse-banner-title">Random game</span>
          <span className="browse-banner-sub">A random game and level, any time. Doesn&apos;t touch your streak.</span>
        </span>
        <span className="browse-banner-cta spin-banner-cta" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M13.5 8A5.5 5.5 0 1 1 11.9 4.1" />
            <path d="M13.5 2.5v3h-3" />
          </svg>
          Spin
        </span>
      </button>
      <SpinDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
