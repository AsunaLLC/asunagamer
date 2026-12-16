import type { KeyValueStore } from "@purrhaps/core";

/** When a guest taps "Not now" on the streak nudge, it stays away this long on that device. */
export const NUDGE_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
/** The nudge appears once a guest has a streak at least this long. */
export const NUDGE_MIN_STREAK = 2;

const KEY = "dg:account:nudge-snoozed-until";

export function nudgeSnoozed(store: KeyValueStore, now: number): boolean {
  const until = Number(store.getItem(KEY));
  return Number.isFinite(until) && until > now;
}

export function snoozeNudge(store: KeyValueStore, now: number): void {
  store.setItem(KEY, String(now + NUDGE_SNOOZE_MS));
}
