"use client";

import { computeStats } from "@purrhaps/core";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { BASE_PATH } from "@/lib/config";
import { currentPuzzleNumber } from "@/lib/day";
import { installEvents, pageOf, referrerHost, track } from "@/lib/events";
import { getResultStore } from "@/lib/storage";

/**
 * Anonymous usage events (lib/events.ts): reports uncaught errors, and a
 * visit for every page the player opens, with what this device already
 * knows about itself (been here before, streak) instead of an id.
 */
export function EventsRoot() {
  const pathname = usePathname();

  useEffect(() => installEvents(), []);

  useEffect(() => {
    // The admin dashboard never counts itself.
    if (/^\/admin(\/|$)/.test(window.location.pathname.slice(BASE_PATH.replace(/\/$/, "").length))) return;
    let returning = false;
    let streak = 0;
    let days = 0;
    try {
      const results = getResultStore().all();
      const stats = computeStats(results, currentPuzzleNumber());
      returning = results.length > 0;
      streak = stats.currentStreak;
      days = stats.daysCompleted;
    } catch {
      // Storage unavailable: a visit with no history.
    }
    track({
      name: "visit",
      page: pageOf(window.location.pathname, BASE_PATH),
      props: {
        returning,
        streak,
        days,
        standalone: window.matchMedia?.("(display-mode: standalone)").matches ?? false,
        referrer: referrerHost(document.referrer, window.location.hostname),
      },
    });
  }, [pathname]);

  return null;
}
