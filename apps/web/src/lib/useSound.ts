import type { SongVersion } from "@purrhaps/theme/sound";
import { useEffect, useState } from "react";
import { setMusicScene } from "./audio";
import { getSoundSettings, onSoundSettingsChange, type SoundSettings } from "./soundSettings";

/** The player's sound switches; null until read on the client (never during render). */
export function useSoundSettings(): SoundSettings | null {
  const [settings, setSettings] = useState<SoundSettings | null>(null);
  useEffect(() => {
    setSettings(getSoundSettings());
    return onSoundSettingsChange(setSettings);
  }, []);
  return settings;
}

/** Which version of the theme this page plays while it is shown (null: none). */
export function useMusicScene(version: SongVersion | null): void {
  useEffect(() => {
    setMusicScene(version);
    return () => setMusicScene(null);
  }, [version]);
}
