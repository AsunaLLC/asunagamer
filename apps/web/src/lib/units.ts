import { detectUnitPrefs, prefsFor, type UnitPrefs, type UnitSystem } from "@purrhaps/sdk/units";
import { getStorage } from "./storage";

/** The player's own choice of units, beside the guest profile. Absent: match their region. */
export const UNITS_KEY = "dg:v2:units";
const CHANGE_EVENT = "purrhaps:units";

/** The system the player picked, or null to follow their browser's region. */
export function getUnitChoice(): UnitSystem | null {
  const saved = getStorage().getItem(UNITS_KEY);
  return saved === "metric" || saved === "imperial" ? saved : null;
}

export function setUnitChoice(choice: UnitSystem | null): void {
  if (choice) getStorage().setItem(UNITS_KEY, choice);
  else getStorage().removeItem(UNITS_KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** The units the browser's languages suggest. */
export function regionUnitPrefs(): UnitPrefs {
  return detectUnitPrefs(typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]));
}

/** The units games show: the player's choice, or their region's. Call it in effects, never during render. */
export function currentUnitPrefs(): UnitPrefs {
  const choice = getUnitChoice();
  return choice ? prefsFor(choice) : regionUnitPrefs();
}

/** Call `listener` when the choice changes, in this tab or another. Returns an unsubscribe. */
export function onUnitPrefsChange(listener: (prefs: UnitPrefs) => void): () => void {
  const changed = () => listener(currentUnitPrefs());
  const fromStorage = (event: StorageEvent) => {
    if (event.key === UNITS_KEY || event.key === null) changed();
  };
  window.addEventListener(CHANGE_EVENT, changed);
  window.addEventListener("storage", fromStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, changed);
    window.removeEventListener("storage", fromStorage);
  };
}
