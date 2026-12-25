import { type KeyValueStore, MemoryStore, PROGRESS_RESET_AT, ResultStore } from "@purrhaps/core";

/** Which pre-launch reset this browser's progress has been cleared for. */
export const PROGRESS_RESET_KEY = "dg:progress-reset";

/** Progress keyed by day number or puzzle (results, boards, spins, playtest answers); never the profile or settings. */
const PROGRESS_KEY = /^(dg:v3:|dg:v2:results$|dg:v2:state:|dg:v2:game:|dg:spin:|dg:v2:playtest$)/;

/**
 * Once per PROGRESS_RESET_AT (packages/core/src/day.ts): drop pre-launch
 * results, boards, spins and playtest answers, so Day 1 starts fresh. The
 * profile (name, cat), sound, units and sign-in stay.
 */
export function resetPreLaunchProgress(store: KeyValueStore): void {
  if (store.getItem(PROGRESS_RESET_KEY) === PROGRESS_RESET_AT) return;
  const keys: string[] = [];
  for (let i = 0; i < (store.length ?? 0); i++) {
    const key = store.key?.(i);
    if (key && PROGRESS_KEY.test(key)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
  try {
    // Manifests cached for this tab under the old day numbers (lib/cdn.ts).
    for (const key of Object.keys(window.sessionStorage)) if (key.startsWith("purrhaps:cdn:")) window.sessionStorage.removeItem(key);
  } catch {
    // No sessionStorage: nothing cached.
  }
  store.setItem(PROGRESS_RESET_KEY, PROGRESS_RESET_AT);
}

/** localStorage when usable (it throws in some private modes), memory otherwise. */
export function browserStore(): KeyValueStore {
  try {
    const probe = "dg:probe";
    window.localStorage.setItem(probe, probe);
    window.localStorage.removeItem(probe);
    resetPreLaunchProgress(window.localStorage);
    return window.localStorage;
  } catch {
    return new MemoryStore();
  }
}

let storage: KeyValueStore | undefined;
let instance: ResultStore | undefined;

export function getStorage(): KeyValueStore {
  return (storage ??= browserStore());
}

export function getResultStore(): ResultStore {
  instance ??= new ResultStore(getStorage());
  return instance;
}
