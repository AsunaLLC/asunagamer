"use client";

import { msUntilNextLocalPuzzle } from "@dg/core";
import { useEffect, useState } from "react";

function format(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export function Countdown() {
  // Starts empty: the page is prerendered at build time, so the real value
  // can only be computed in the browser (otherwise hydration mismatches).
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setMs(msUntilNextLocalPuzzle());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="countdown">{ms === null ? "--:--:--" : format(ms)}</span>;
}
