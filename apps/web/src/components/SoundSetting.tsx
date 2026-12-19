import { type SoundSettings, setSoundSettings } from "@/lib/soundSettings";
import { useSoundSettings } from "@/lib/useSound";

const ROWS: { key: keyof SoundSettings; label: string }[] = [
  { key: "effects", label: "Sound effects" },
  { key: "music", label: "Music" },
];

/** Sound effects and music, each on or off. Saved in this browser; no account needed. */
export function SoundSetting() {
  const settings = useSoundSettings();
  if (!settings) return null;
  return (
    <section className="sound-setting" aria-labelledby="sound-heading">
      <h3 id="sound-heading">Sound</h3>
      {ROWS.map(({ key, label }) => (
        <div key={key} className="sound-row">
          <span id={`sound-${key}`}>{label}</span>
          <div className="filter-bar" role="group" aria-labelledby={`sound-${key}`}>
            {([true, false] as const).map((value) => (
              <button
                key={String(value)}
                type="button"
                className="filter-pill"
                aria-pressed={settings[key] === value}
                onClick={() => setSoundSettings({ ...settings, [key]: value })}
              >
                {value ? "On" : "Off"}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="muted">Sounds always match something on screen, so you never miss anything with them off.</p>
    </section>
  );
}
