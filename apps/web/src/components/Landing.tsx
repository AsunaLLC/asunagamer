"use client";

import {
  computeStats,
  type DailyManifest,
  type PuzzleResult,
  type PuzzleStatus,
  puzzleNumberForLocalDate,
  recentPuzzleNumbers,
  type Stats,
} from "@dg/core";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchManifest } from "@/lib/cdn";
import { BASE_PATH, SITE_NAME } from "@/lib/config";
import { formatPuzzleDate, formatToday } from "@/lib/format";
import { shareResult } from "@/lib/share";
import { getResultStore } from "@/lib/storage";
import { Countdown } from "./Countdown";

const RECENT_COUNT = 5;

type Today =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; manifest: DailyManifest; progress: PuzzleStatus; result: PuzzleResult | null };

interface RecentRow {
  puzzleNumber: number;
  date: string;
  title?: string;
  progress: PuzzleStatus;
  result: PuzzleResult | null;
}

function score(result: PuzzleResult): string {
  return `${result.outcome === "won" ? result.tries : "X"}/${result.maxTries}`;
}

export function Landing() {
  const [puzzleNumber, setPuzzleNumber] = useState<number | null>(null);
  const [dateLabel, setDateLabel] = useState("");
  const [today, setToday] = useState<Today>({ status: "loading" });
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<RecentRow[]>([]);
  const [shareLabel, setShareLabel] = useState("Share");

  // Everything here depends on the clock or localStorage, so it runs after
  // hydration (the page itself is prerendered at build time).
  useEffect(() => {
    // Before the landing page existed, /?n=12 opened puzzle #12. Keep those links working.
    const legacy = new URLSearchParams(window.location.search).get("n");
    if (legacy) {
      window.location.replace(`${BASE_PATH}/play/?n=${encodeURIComponent(legacy)}`);
      return;
    }

    const n = puzzleNumberForLocalDate();
    const store = getResultStore();
    setPuzzleNumber(n);
    setDateLabel(formatToday());
    setStats(computeStats(store.all(), n));

    const rows: RecentRow[] = recentPuzzleNumbers(n, RECENT_COUNT).map((p) => ({
      puzzleNumber: p,
      date: formatPuzzleDate(p),
      progress: store.status(p),
      result: store.get(p),
    }));
    setRecent(rows);

    let cancelled = false;
    fetchManifest(n)
      .then((manifest) => {
        if (!cancelled) setToday({ status: "ready", manifest, progress: store.status(n), result: store.get(n) });
      })
      .catch((err: Error) => {
        if (!cancelled) setToday({ status: "error", message: err.message });
      });
    // Titles for the archive rows; a row without one falls back to its date.
    Promise.all(rows.map((r) => fetchManifest(r.puzzleNumber).then((m) => m.title, () => undefined))).then(
      (titles) => {
        if (!cancelled) setRecent(rows.map((r, i) => ({ ...r, title: titles[i] })));
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const streak = stats?.currentStreak ?? 0;

  async function share(manifest: DailyManifest, result: PuzzleResult) {
    const outcome = await shareResult(manifest.title, result);
    if (outcome === "copied") {
      setShareLabel("Copied!");
      setTimeout(() => setShareLabel("Share"), 2000);
    }
  }

  return (
    <div className="page">
      <header className="site-header">
        <span className="wordmark">{SITE_NAME}</span>
        <span className="muted">{dateLabel}</span>
      </header>

      <main className="landing" data-puzzle-number={puzzleNumber ?? undefined}>
        <section className="today" aria-labelledby="today-title">
          <p className="eyebrow">Today&apos;s daily game{puzzleNumber !== null && ` · #${puzzleNumber}`}</p>

          {today.status === "loading" && (
            <h2 id="today-title" className="today-title" aria-busy="true">
              &nbsp;
            </h2>
          )}

          {today.status === "error" && (
            <>
              <h2 id="today-title" className="today-title">
                Back soon
              </h2>
              <p className="today-sub">{today.message}</p>
            </>
          )}

          {today.status === "ready" && today.result && (
            <>
              <h2 id="today-title" className="today-title">
                {today.manifest.title}
              </h2>
              <p className="today-sub">
                {today.result.outcome === "won" ? "You found it in " : "Not this time · "}
                <b>{score(today.result)}</b>
              </p>
              {today.result.shareBody && (
                <pre className="share-grid" aria-label="Your result">
                  {today.result.shareBody}
                </pre>
              )}
              <div className="button-row">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => today.result && share(today.manifest, today.result)}
                >
                  {shareLabel}
                </button>
                <Link className="ghost-button" href="/play/">
                  View board
                </Link>
              </div>
              <p className="today-meta">
                {streak > 0 && <>🔥 {streak}-day streak · </>}
                Next puzzle in <Countdown />
              </p>
            </>
          )}

          {today.status === "ready" && !today.result && (
            <>
              <h2 id="today-title" className="today-title">
                {today.manifest.title}
              </h2>
              {today.manifest.tagline && <p className="today-sub">{today.manifest.tagline}</p>}
              <div className="button-row">
                <Link className="primary-button" href="/play/">
                  {today.progress === "in-progress" ? "Continue" : "Play"}
                </Link>
              </div>
              {streak > 0 && <p className="today-meta">🔥 {streak}-day streak</p>}
            </>
          )}
        </section>

        {recent.length > 0 && (
          <section className="recent" aria-labelledby="recent-title">
            <h3 id="recent-title" className="eyebrow">
              Recent puzzles
            </h3>
            <ul>
              {recent.map((row) => (
                <li key={row.puzzleNumber}>
                  <Link className="recent-row" href={`/play/?n=${row.puzzleNumber}`}>
                    <span>
                      #{row.puzzleNumber}
                      {row.title && ` · ${row.title}`} <span className="muted">· {row.date}</span>
                    </span>
                    <span className={row.result ? "recent-score" : "muted"}>
                      {row.result ? score(row.result) : row.progress === "in-progress" ? "Continue →" : "Play →"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
