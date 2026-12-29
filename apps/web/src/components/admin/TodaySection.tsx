import { type CatalogDay, msUntilNextPuzzle } from "@purrhaps/core";
import { useEffect, useState } from "react";
import { fetchDayActivity, NotAdminError } from "@/lib/admin";
import { compact, type DayActivity, type Deployment } from "@/lib/admin-data";
import { comparisonText, dayTitle, previousLabel, previousPuzzleText, puzzleLines, startedAtLeast, winText } from "@/lib/admin-day";
import { fetchCatalog } from "@/lib/cdn";
import { currentPuzzleNumber } from "@/lib/day";
import { type Load, Section, Tile, Unavailable } from "./parts";

const WAITING = "…";

function Puzzles({ day, before, activity }: { day: CatalogDay; before: CatalogDay | undefined; activity: DayActivity | null }) {
  const previous = before && activity?.previous ? puzzleLines(before, activity.previous) : [];
  return (
    <ol className="admin-puzzles">
      {puzzleLines(day, activity?.current ?? null).map((p) => {
        const c = activity ? p.counts : null;
        const then = previous.find((q) => q.slot === p.slot);
        const facts: [string, string][] = [
          ["Opens", c ? compact(c.loads) : WAITING],
          ["Started", c ? compact(startedAtLeast(c)) : WAITING],
          ["Finished", c ? compact(c.finishes) : WAITING],
          ["Average score", c ? (c.avgScore === null ? "–" : String(c.avgScore)) : WAITING],
          ["Won", c ? winText(c) : WAITING],
        ];
        return (
          <li key={p.slot} className="admin-tile admin-puzzle">
            <h3>
              <span className="admin-tile-label">Puzzle {p.slot}</span>
              {p.title}
            </h3>
            <dl>
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {c && c.loads + c.starts + c.finishes === 0 && <p className="admin-puzzle-quiet">{activity?.today ? "No plays yet" : "No plays"}</p>}
            {activity && then && <p className="admin-tile-sub">{previousPuzzleText(activity, then)}</p>}
          </li>
        );
      })}
    </ol>
  );
}

function DayTotals({ activity }: { activity: DayActivity | null }) {
  const now = activity?.current;
  const then = activity?.previous;
  const sub = (text: (c: NonNullable<typeof then>) => string) => (activity && then ? `${previousLabel(activity)}: ${text(then)}` : undefined);
  return (
    <div className="admin-tiles admin-day-totals">
      <Tile label="Visits" value={now ? compact(now.visits) : WAITING} sub={sub((c) => compact(c.visits))} />
      <Tile label="Finished all three" value={now ? compact(now.dayCompletes) : WAITING} sub={sub((c) => compact(c.dayCompletes))} />
      <Tile label="Shared the day" value={now ? compact(now.shares) : WAITING} sub={sub((c) => compact(c.shares))} />
      <Tile
        label="Random games"
        value={now ? `${compact(now.randomLoads)} opened` : WAITING}
        detail={now ? `${compact(now.randomFinishes)} finished` : undefined}
        sub={sub((c) => `${compact(c.randomLoads)} opened, ${compact(c.randomFinishes)} finished`)}
      />
    </div>
  );
}

/**
 * One puzzle day: its three puzzles in order and the day's totals, against
 * the day before. Opens on today; the arrows go back to Day 1 and never past
 * today, so upcoming days and their games are never named.
 */
export function TodaySection({ env, rev, onDenied }: { env: Deployment; rev: number; onDenied: () => void }) {
  const [today, setToday] = useState<number | null>(null);
  /** An earlier day, or null to stay on today as the day changes. */
  const [earlier, setEarlier] = useState<number | null>(null);
  const [days, setDays] = useState<Load<Map<number, CatalogDay>>>({ status: "loading" });
  const [loaded, setLoaded] = useState<Load<DayActivity>>({ status: "loading" });
  const number = earlier ?? today;

  useEffect(() => {
    setToday(currentPuzzleNumber());
    const midnight = setTimeout(() => setToday(currentPuzzleNumber()), msUntilNextPuzzle() + 1000);
    return () => clearTimeout(midnight);
  }, [rev, today]);

  useEffect(() => {
    let live = true;
    fetchCatalog().then(
      (c) => live && setDays({ status: "ready", data: new Map(c.days.map((d) => [d.puzzleNumber, d])) }),
      (err: unknown) => live && setDays({ status: "error", message: err instanceof Error ? err.message : "Could not load the day's puzzles." }),
    );
    return () => {
      live = false;
    };
  }, [rev]);

  useEffect(() => {
    if (number === null) return;
    let live = true;
    setLoaded({ status: "loading" });
    fetchDayActivity(number, env).then(
      (data) => live && setLoaded({ status: "ready", data }),
      (err: unknown) => {
        if (!live) return;
        if (err instanceof NotAdminError) onDenied();
        setLoaded({ status: "error", message: err instanceof Error ? err.message : "Could not load this day." });
      },
    );
    return () => {
      live = false;
    };
  }, [number, env, rev, onDenied]);

  if (number === null || today === null) return null;
  // Between a tap and its new numbers, one day's must not show under another's name.
  const activity = loaded.status === "ready" && loaded.data.number === number && loaded.data.env === env ? loaded.data : null;
  const day = days.status === "ready" ? days.data.get(number) : undefined;
  const go = (to: number) => {
    if (to >= 1 && to <= today) setEarlier(to === today ? null : to);
  };

  return (
    <Section
      id="admin-today"
      title={dayTitle(number, today)}
      note={loaded.status === "error" ? undefined : activity ? comparisonText(activity) : "Loading this day…"}
    >
      <div className="admin-day-nav" role="group" aria-label="Day">
        {/* aria-disabled, so focus stays on the button when it reaches the end. */}
        <button type="button" className="admin-step" aria-disabled={number <= 1} onClick={() => go(number - 1)}>
          ← Earlier day
        </button>
        <button type="button" className="admin-step" aria-disabled={number >= today} onClick={() => go(number + 1)}>
          Later day →
        </button>
      </div>
      {loaded.status === "error" && <Unavailable message={loaded.message} />}
      {days.status === "error" && <Unavailable message={days.message} />}
      {days.status === "ready" && !day && <Unavailable message="This build has no puzzles for this day." />}
      {loaded.status !== "error" && (!activity || activity.current) && (
        <>
          {day && <Puzzles day={day} before={days.status === "ready" ? days.data.get(number - 1) : undefined} activity={activity} />}
          <DayTotals activity={activity} />
          <p className="admin-section-note">
            Counts are page loads and devices, never people. Visits are page opens anywhere on the site. Opens include reloads. Started is a minimum: some games report a first guess late
            or never. Random games include Premium spins.
          </p>
        </>
      )}
    </Section>
  );
}
