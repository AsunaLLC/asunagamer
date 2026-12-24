"use client";

import { useState } from "react";
import { usePremiumLocked } from "@/lib/premium-lock";
import { LockIcon } from "./LockIcon";
import { preloadOn, preloadSpin, SpinDialog } from "./OnDemand";

/** A pair of tumbling dice, drawn in the site's chunky outlined style. */
function SpinIcon() {
  return (
    <svg className="spin-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <g transform="rotate(-14 7.5 8)">
        <rect x="1.75" y="2.25" width="11.5" height="11.5" rx="3" fill="var(--pp-paper)" stroke="var(--pp-ink)" strokeWidth="2" />
        <circle cx="5" cy="5.5" r="1.25" fill="var(--pp-ink)" />
        <circle cx="7.5" cy="8" r="1.25" fill="var(--pp-ink)" />
      </g>
      <g transform="rotate(10 16 16)">
        <rect x="10" y="10" width="12" height="12" rx="3" fill="#fff" stroke="var(--pp-ink)" strokeWidth="2" />
        <circle cx="13.3" cy="13.3" r="1.25" fill="var(--pp-ink)" />
        <circle cx="18.7" cy="13.3" r="1.25" fill="var(--pp-ink)" />
        <circle cx="16" cy="16" r="1.25" fill="var(--pp-ink)" />
        <circle cx="13.3" cy="18.7" r="1.25" fill="var(--pp-ink)" />
        <circle cx="18.7" cy="18.7" r="1.25" fill="var(--pp-ink)" />
      </g>
    </svg>
  );
}

/**
 * The landing page's way into the random spin: a game and level outside
 * today's three. A quiet card while today's puzzles are the next step
 * (`banner`); once they're all done, the obvious next action (`next`).
 * Without Premium it is greyed out with a lock in place of the dice, and
 * opens the Premium sheet.
 */
export function SpinBanner({ variant = "banner" }: { variant?: "banner" | "next" }) {
  const [open, setOpen] = useState(false);
  const locked = usePremiumLocked();
  const icon = locked ? <LockIcon /> : <SpinIcon />;
  const premiumNote = locked ? <span className="visually-hidden"> (Premium)</span> : null;
  return (
    <>
      {variant === "next" ? (
        <div className="spin-next">
          <p className="spin-next-line">Want more?</p>
          <button
            type="button"
            className="primary-button spin-next-button"
            {...preloadOn(preloadSpin)}
            onClick={() => setOpen(true)}
            data-testid="random-game"
            data-locked={locked || undefined}
          >
            {icon}
            Spin a random game
            {premiumNote}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="browse-banner spin-banner"
          {...preloadOn(preloadSpin)}
          onClick={() => setOpen(true)}
          data-testid="random-game"
          data-locked={locked || undefined}
        >
          <span className="browse-banner-copy">
            <span className="browse-banner-title">
              Random game
              {premiumNote}
            </span>
            <span className="browse-banner-sub">A random game and level, any time. Doesn&apos;t touch your streak.</span>
          </span>
          <span className="browse-banner-cta spin-banner-cta" aria-hidden="true">
            {icon}
            Spin
          </span>
        </button>
      )}
      <SpinDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
