import { systemOf, type UnitPrefs, type UnitSystem } from "@purrhaps/sdk/units";
import { useEffect, useState } from "react";
import { getUnitChoice, onUnitPrefsChange, regionUnitPrefs, setUnitChoice } from "@/lib/units";

/** Metric / Imperial for measurements in games. Saved in this browser; no account needed. */
export function UnitsSetting() {
  const [choice, setChoice] = useState<UnitSystem | null>(null);
  const [region, setRegion] = useState<UnitPrefs | null>(null);

  useEffect(() => {
    const read = () => {
      setChoice(getUnitChoice());
      setRegion(regionUnitPrefs());
    };
    read();
    return onUnitPrefsChange(read);
  }, []);

  if (!region) return null;
  const shown = choice ?? systemOf(region);
  const pick = (system: UnitSystem | null) => {
    try {
      setUnitChoice(system);
    } catch {
      // Storage is full or blocked: the toggle just stays as it was.
    }
  };

  return (
    <section className="units-setting" aria-labelledby="units-heading">
      <h3 id="units-heading">Units</h3>
      <div className="filter-bar" role="group" aria-labelledby="units-heading">
        {(["metric", "imperial"] as const).map((system) => (
          <button key={system} type="button" className="filter-pill" aria-pressed={shown === system} onClick={() => pick(system)}>
            {system === "metric" ? "Metric" : "Imperial"}
          </button>
        ))}
      </div>
      {choice && (
        <button type="button" className="text-button" onClick={() => pick(null)}>Match my region</button>
      )}
    </section>
  );
}
