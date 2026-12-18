"use client";

import { setSoundSettings, toggleAllSound } from "@/lib/soundSettings";
import { useSoundSettings } from "@/lib/useSound";

/** The header's mute switch: one tap turns all sound off, or back on. */
export function SoundButton() {
  const settings = useSoundSettings();
  // Until the setting is read, show it as on (the default) so nothing shifts.
  const on = settings ? settings.effects || settings.music : true;
  return (
    <button
      type="button"
      className="icon-button sound-button"
      aria-label={on ? "Mute sound" : "Turn sound on"}
      title={on ? "Mute sound" : "Turn sound on"}
      aria-pressed={!on}
      data-testid="sound-button"
      onClick={() => settings && setSoundSettings(toggleAllSound(settings))}
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 7h2.8L9 3.8v10.4L5.3 11H2.5z" fill="currentColor" />
        {on ? (
          <>
            <path d="M11.6 6.4a3.6 3.6 0 0 1 0 5.2" />
            <path d="M13.8 4.3a6.6 6.6 0 0 1 0 9.4" />
          </>
        ) : (
          <path d="M11.5 6.5l4.5 5M16 6.5l-4.5 5" />
        )}
      </svg>
    </button>
  );
}
