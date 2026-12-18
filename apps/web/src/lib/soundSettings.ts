import { getStorage } from "./storage";

/** The player's sound switches, saved on this device (not synced to accounts). */
export const SOUND_KEY = "dg:sound";
const CHANGE_EVENT = "purrhaps:sound";

export interface SoundSettings {
  /** Taps, answers, stingers and Mewtex's chirps. */
  effects: boolean;
  /** The theme song. */
  music: boolean;
}

export const DEFAULT_SOUND: SoundSettings = { effects: true, music: true };

/** Read a saved value; anything unreadable means the defaults. */
export function parseSoundSettings(raw: string | null): SoundSettings {
  if (!raw) return DEFAULT_SOUND;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return DEFAULT_SOUND;
    const { effects, music } = value as Record<string, unknown>;
    return {
      effects: typeof effects === "boolean" ? effects : DEFAULT_SOUND.effects,
      music: typeof music === "boolean" ? music : DEFAULT_SOUND.music,
    };
  } catch {
    return DEFAULT_SOUND;
  }
}

/** Call in effects, never during render. */
export function getSoundSettings(): SoundSettings {
  try {
    return parseSoundSettings(getStorage().getItem(SOUND_KEY));
  } catch {
    return DEFAULT_SOUND;
  }
}

export function setSoundSettings(next: SoundSettings): void {
  try {
    getStorage().setItem(SOUND_KEY, JSON.stringify(next));
  } catch {
    // Storage is full or blocked: the switch still applies to this page.
  }
  window.dispatchEvent(new CustomEvent<SoundSettings>(CHANGE_EVENT, { detail: next }));
}

/** The header button: everything off, or (when all is off) everything back on. */
export function toggleAllSound(current: SoundSettings): SoundSettings {
  const anyOn = current.effects || current.music;
  return { effects: !anyOn, music: !anyOn };
}

/** Call `listener` when the switches change, in this tab or another. Returns an unsubscribe. */
export function onSoundSettingsChange(listener: (settings: SoundSettings) => void): () => void {
  const local = (event: Event) => listener((event as CustomEvent<SoundSettings>).detail ?? getSoundSettings());
  const fromStorage = (event: StorageEvent) => {
    if (event.key === SOUND_KEY || event.key === null) listener(getSoundSettings());
  };
  window.addEventListener(CHANGE_EVENT, local);
  window.addEventListener("storage", fromStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, local);
    window.removeEventListener("storage", fromStorage);
  };
}
