"use client";

import { useEffect, useState } from "react";
import { BASE_PATH } from "@/lib/config";
import { getSimulatedDays, setSimulatedDays } from "@/lib/day";

/** TEMPORARY: shows while the "Next day" simulator is active. */
export function SimulationBanner() {
  const [days, setDays] = useState(0);
  useEffect(() => setDays(getSimulatedDays()), []);
  if (days === 0) return null;
  return (
    <div className="sim-banner" role="status">
      <span>
        Testing: simulating {days} day{days === 1 ? "" : "s"} ahead
      </span>
      <button
        type="button"
        className="text-button"
        onClick={() => {
          setSimulatedDays(0);
          window.location.assign(`${BASE_PATH}/`);
        }}
      >
        Back to real today
      </button>
    </div>
  );
}
