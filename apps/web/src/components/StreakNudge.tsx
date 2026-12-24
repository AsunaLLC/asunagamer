"use client";

import { useEffect, useState } from "react";
import { useAccount } from "@/lib/account";
import { ACCOUNT_PROMPTS } from "@/lib/config";
import { NUDGE_MIN_STREAK, nudgeSnoozed, snoozeNudge } from "@/lib/nudge";
import { getStorage } from "@/lib/storage";
import { usePrefetchProviders } from "./AccountButton";
import { AccountDialog, preloadAccount, preloadOn } from "./OnDemand";
import { Mascot, PawIcon } from "./Mascot";

/**
 * For guests with a streak worth losing: Mewtex points out that it only lives
 * in this browser. "Not now" hides it on this device for a week.
 */
export function StreakNudge({ streak }: { streak: number }) {
  const account = useAccount();
  const [snoozed, setSnoozed] = useState(true);
  const [open, setOpen] = useState(false);

  // localStorage: read after hydration, never during render.
  useEffect(() => setSnoozed(nudgeSnoozed(getStorage(), Date.now())), []);
  usePrefetchProviders(ACCOUNT_PROMPTS && account.status === "guest" && streak >= NUDGE_MIN_STREAK);

  if (!ACCOUNT_PROMPTS || account.status !== "guest" || streak < NUDGE_MIN_STREAK || snoozed) return null;

  return (
    <section className="streak-nudge" aria-labelledby="streak-nudge-title" data-testid="streak-nudge">
      <Mascot mood="smug" className="streak-nudge-cat" />
      <div className="streak-nudge-copy">
        <h2 id="streak-nudge-title">
          <PawIcon /> Your {streak}-day streak lives only in this browser
        </h2>
        <p>Clear your browser or switch devices and it&apos;s gone. I&apos;d enjoy that. Sign in and keep it everywhere.</p>
        <div className="streak-nudge-actions">
          <button type="button" className="primary-button" {...preloadOn(preloadAccount)} onClick={() => setOpen(true)}>
            Save my streak
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              snoozeNudge(getStorage(), Date.now());
              setSnoozed(true);
            }}
          >
            Not now
          </button>
        </div>
      </div>
      {open && <AccountDialog open onClose={() => setOpen(false)} />}
    </section>
  );
}
