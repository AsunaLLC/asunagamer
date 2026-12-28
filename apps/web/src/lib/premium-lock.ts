import { premiumOnlyAccess } from "./access";
import { PREMIUM_ENABLED } from "./config";
import { usePremium } from "./premium";

/**
 * Whether a Premium-only feature (All days) should look
 * locked: only once we know the player has no Premium, so a subscriber never
 * sees a lock flash while it's checked. Locked controls stay clickable and
 * open the Premium sheet.
 */
export function usePremiumLocked(): boolean {
  return premiumOnlyAccess({ enabled: PREMIUM_ENABLED, premium: usePremium() }) === "premium";
}
