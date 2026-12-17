"use client";

import { msUntilNextPuzzle } from "@purrhaps/core";
import { useEffect, useState } from "react";

function format(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** "Next puzzles in HH:MM:SS", counting down to midnight in Seattle. */
export function Countdown() {
  // Starts empty: the page is prerendered at build time, so the real value
  // can only be computed in the browser (otherwise hydration mismatches).
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setMs(msUntilNextPuzzle());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // msUntilNextPuzzle() rolls over to the following day at midnight, so a
  // big jump upwards means the new puzzles are out.
  const [startedWith, setStartedWith] = useState<number | null>(null);
  useEffect(() => {
    if (ms !== null && startedWith === null) setStartedWith(ms);
  }, [ms, startedWith]);
  if (ms !== null && startedWith !== null && ms > startedWith + 1000) {
    return (
      <button type="button" className="text-button" onClick={() => window.location.reload()}>
        New puzzles are out. Refresh
      </button>
    );
  }

  return (
    <>
      Next puzzles in <span className="countdown">{ms === null ? "--:--:--" : format(ms)}</span>
    </>
  );
}
