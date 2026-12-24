"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { usePremiumLocked } from "@/lib/premium-lock";
import { LockIcon } from "./LockIcon";
import { PremiumDialog, preloadOn, preloadPremium } from "./OnDemand";

/**
 * The landing page's way into All days (`/games/`). All days is Premium:
 * without it the banner is greyed out with a lock and opens the Premium sheet.
 */
export function BrowseBanner({ sub, count }: { sub: ReactNode; count: number | null }) {
  const locked = usePremiumLocked();
  const [open, setOpen] = useState(false);
  const copy = (
    <span className="browse-banner-copy">
      <span className="browse-banner-title">
        Browse all days
        {locked && <span className="visually-hidden"> (Premium)</span>}
      </span>
      <span className="browse-banner-sub">{sub}</span>
    </span>
  );
  if (!locked) {
    return (
      <Link href="/games/" className="browse-banner">
        {copy}
        <span className="browse-banner-cta" aria-hidden="true">
          {count !== null ? `${count} →` : "→"}
        </span>
      </Link>
    );
  }
  return (
    <>
      <button type="button" className="browse-banner" data-locked {...preloadOn(preloadPremium)} onClick={() => setOpen(true)}>
        {copy}
        <span className="browse-banner-cta browse-banner-cta-locked" aria-hidden="true">
          <LockIcon />
          {count ?? ""}
        </span>
      </button>
      <PremiumDialog open={open} onClose={() => setOpen(false)} feature={{ kind: "browse" }} title="All days" />
    </>
  );
}
