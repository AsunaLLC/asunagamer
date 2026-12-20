import { spinAccess } from "./access";
import { PREMIUM_ENABLED } from "./config";
import { usePremium } from "./premium";

/**
 * Whether the random spin should look locked: only once we know the player
 * has no Premium, so a subscriber never sees a lock flash while it's checked.
 * Locked buttons still open the spin dialog, which shows the Premium sheet.
 */
export function useSpinLocked(): boolean {
  return spinAccess({ enabled: PREMIUM_ENABLED, premium: usePremium() }) === "premium";
}
