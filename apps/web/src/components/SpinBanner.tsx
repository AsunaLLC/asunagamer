"use client";

import { useEffect, useRef, useState } from "react";
import { useSpinOffer } from "@/lib/spin";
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

/** The words for each kind of player, the same wherever the random game is offered. */
const WORDS = {
  unlimited: { action: "Spin a random game", sub: "A random game and level, any time. Doesn't touch your streak.", cta: "Spin" },
  free: { action: "Play today's free random game", sub: "One free a day, the same for everyone. Doesn't touch your streak.", cta: "Play" },
  played: { action: "Get unlimited random games", sub: "You've played today's free one. Premium has unlimited random games.", cta: "More" },
  none: { action: "Get unlimited random games", sub: "One free a day. Premium has unlimited random games.", cta: "More" },
};
const longest = (key: "action" | "sub") => Object.values(WORDS).map((w) => w[key]).reduce((a, b) => (b.length > a.length ? b : a));
const ROOM = { action: longest("action"), sub: longest("sub") };

/**
 * The way into the random game: a game and level outside today's three. A
 * quiet card on the landing page while today's puzzles are the next step
 * (`banner`); once they're all done, the obvious next action (`next`); under
 * Share on Mewtex's Verdict (`finale`). Premium players spin freely, everyone
 * else gets the day's free one, then the offer of more (SpinDialog).
 * `onReturn` runs when its dialog closes without another taking over.
 */
export function SpinBanner({ variant = "banner", onReturn }: { variant?: "banner" | "next" | "finale"; onReturn?: () => void }) {
  const [open, setOpen] = useState(false);
  const offer = useSpinOffer();
  const { action, sub, cta } = WORDS[offer.kind === "checking" ? "unlimited" : offer.kind === "free" && offer.played ? "played" : offer.kind];
  // Who is playing takes a moment to find out. Until then the words are hidden, so the wrong ones never show, and
  // every version gets the room of the longest (`data-room`), so nothing moves when they arrive.
  const checking = offer.kind === "checking" || undefined;

  const wasOpen = useRef(false);
  useEffect(() => {
    // Signing in from the Premium sheet opens its own dialog in place of this one: that isn't a return.
    if (wasOpen.current && !open && !document.querySelector("dialog[open]")) onReturn?.();
    wasOpen.current = open;
  }, [open, onReturn]);

  const opener = { ...preloadOn(preloadSpin), onClick: () => setOpen(true), "data-testid": "random-game", "data-offer": offer.kind };
  const button = (
    <button type="button" className={variant === "finale" ? "ghost-button spin-finale-button" : "primary-button spin-next-button"} {...opener}>
      <span className="spin-words spin-label" data-room={ROOM.action}>
        <span data-checking={checking}>
          <SpinIcon />
          <span>{action}</span>
        </span>
      </span>
    </button>
  );
  return (
    <>
      {variant === "finale" ? (
        button
      ) : variant === "next" ? (
        <div className="spin-next">
          <p className="spin-next-line">Want more?</p>
          {button}
        </div>
      ) : (
        <button type="button" className="browse-banner spin-banner" {...opener}>
          <span className="browse-banner-copy">
            <span className="browse-banner-title">Random game</span>
            <span className="browse-banner-sub spin-words" data-room={ROOM.sub}>
              <span data-checking={checking}>{sub}</span>
            </span>
          </span>
          <span className="browse-banner-cta spin-banner-cta" aria-hidden="true">
            <SpinIcon />
            <span className="spin-cta-word" data-checking={checking}>
              {cta}
            </span>
          </span>
        </button>
      )}
      <SpinDialog open={open} offer={offer} onClose={() => setOpen(false)} />
    </>
  );
}
