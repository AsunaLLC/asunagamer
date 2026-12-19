import { normalizedScore, type PersonalStats, type PuzzleResult, puzzleIdOf, SCORE_TIERS, scoreTier, type ScoreTier, type Stats, TIER_LABELS } from "@purrhaps/core";
import { useRef, useState } from "react";
import { displayScore, tierLine, withoutEmoji } from "@/lib/format";
import { CountUp, MeterTrend, PersonalBests, useSeen } from "./StatsHighlights";

function gameName(gameId: string) {
  return gameId.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

/** The game's own line, unless it is only the score the tier pill already shows. */
function resultLabel(r: PuzzleResult): string | null {
  const line = displayScore(r);
  return /^Score \d+$/.test(line) ? null : line;
}

export function Yesterday({ personal }: { personal: PersonalStats }) {
  const { yesterday } = personal;
  if (!yesterday.length) return null;
  const day = yesterday[0]!.result.puzzleNumber;
  return (
    <section className="yesterday" aria-label="Yesterday">
      <h2>Yesterday · #{day}</h2>
      <ol className="yesterday-list">
        {yesterday.map(({ result, previousWinAverage }) => {
          const tier = scoreTier(result);
          return (
            <li key={puzzleIdOf(result)}>
              <div className="record-row">
                <strong>{withoutEmoji(result.gameTitle ?? "").trim() || gameName(result.gameId)}</strong>
                <span className="tier-pill" data-tier={tier}>
                  {tierLine(result)}
                </span>
              </div>
              {previousWinAverage !== null && (
                <p>Your earlier wins in this game with the same limit averaged {previousWinAverage.toFixed(1)} tries.</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export const TIER_META: Record<ScoreTier, { label: string; range: string }> = {
  purrfect: { label: TIER_LABELS.purrfect, range: "100" },
  great: { label: TIER_LABELS.great, range: "80–99" },
  good: { label: TIER_LABELS.good, range: "60–79" },
  cleared: { label: TIER_LABELS.cleared, range: "<60" },
  missed: { label: TIER_LABELS.missed, range: "missed" },
};

/** What the landing's Stats & history shows instead of the score tiers. */
export interface StatsHighlightsInput {
  /** Finished results placed on the current queue (`personal.history`). */
  results: PuzzleResult[];
  today: number;
  /** The whole schedule has loaded, so `results` covers every day. */
  ready: boolean;
}

/**
 * Totals and score tiers. `scope="game"` is one game's record (the results
 * sheet): no day streak, since days are all three games together. With
 * `highlights` (the landing), the totals count up as they come into view and
 * the Purr Meter trend and personal bests replace the score tiers.
 * `tierStats` counts the Score tiers from another record: the results sheet
 * passes every result, so the day's tiers add up from one game to the next.
 */
export function StatsPanel({
  stats,
  tierStats = stats,
  highlightTier,
  scope = "all",
  streak = true,
  highlights,
}: {
  stats: Stats;
  tierStats?: Stats;
  highlightTier?: ScoreTier;
  scope?: "all" | "game";
  /** Off where the page already shows the day streak (the landing's today card). */
  streak?: boolean;
  highlights?: StatsHighlightsInput;
}) {
  const ref = useRef<HTMLElement>(null);
  const seen = useSeen(ref, Boolean(highlights && stats.played));
  if (!stats.played) return <p className="muted">Finish a puzzle to start your history in this browser.</p>;
  const best = Math.max(1, ...SCORE_TIERS.map((tier) => tierStats.tiers[tier]));
  const tiles: [string, number, string][] = [
    ["Played", stats.played, "stat-played"],
    ["Win %", stats.winRate, "stat-winrate"],
    ...(scope === "all" && streak ? [["Streak", stats.currentStreak, "stat-streak"] as [string, number, string]] : []),
    ["Purrfects", stats.purrfects, "stat-purrfects"],
  ];
  return (
    <section className="stats" aria-label="Statistics" ref={ref}>
      <div className="stats-block">
      {scope === "game" && <h3>This game</h3>}
      <div className="stat-row">
        {tiles.map(([label, value, id]) => (
          <div key={label} className="stat">
            {highlights ? (
              <span className="stat-value">
                <CountUp value={value} run={seen} testId={id} />
              </span>
            ) : (
              <span className="stat-value" data-testid={id}>
                {value}
              </span>
            )}
            <span className="stat-label">{label}</span>
          </div>
        ))}
      </div>
      </div>
      {highlights ? (
        <>
          <MeterTrend results={highlights.results} today={highlights.today} ready={highlights.ready} seen={seen} />
          <PersonalBests results={highlights.results} ready={highlights.ready} seen={seen} />
        </>
      ) : (
      <div className="stats-block">
      <h3>{scope === "game" && tierStats !== stats ? "Score tiers, all games" : "Score tiers"}</h3>
      <ol className="distribution score-tiers">
        {SCORE_TIERS.map((tier) => {
          const count = tierStats.tiers[tier];
          const meta = TIER_META[tier];
          const isCurrent = tier === highlightTier;
          const pct = count === 0 ? 0 : Math.round((count / best) * 100);
          return (
            <li
              key={tier}
              data-tier={tier}
              data-current={isCurrent ? "true" : undefined}
              aria-label={`${meta.label} (${meta.range}): ${count}${isCurrent ? ", this result" : ""}`}
            >
              <span className="dist-label">{meta.label}</span>
              <span className="dist-track">
                <span
                  className={`dist-bar dist-bar-${tier}${isCurrent ? " current" : ""}`}
                  data-tier={tier}
                  data-testid={`tier-${tier}`}
                  style={{ width: `${pct}%` }}
                >
                  {count}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      </div>
      )}
    </section>
  );
}

/** Totals and every result; `shownAbove` (puzzle ids) are on the page already, so the list leaves them out. */
export function PersonalHistory({ history, stats, shownAbove }: { history: PuzzleResult[]; stats: Stats; shownAbove?: ReadonlySet<string> }) {
  const [shown, setShown] = useState(7);
  if (!history.length) return null;
  const earlier = shownAbove ? history.filter((r) => !shownAbove.has(puzzleIdOf(r))) : history;
  return (
    <section className="stats">
      <p className="record-totals">
        {stats.won} won · {stats.played - stats.won} lost · {stats.averageScore}/100 average
        <br />Best daily streak: <strong data-testid="stat-best">{stats.maxStreak}</strong>
      </p>
      {earlier.length > 0 && (
      <div className="stats-block">
      <h3>{shownAbove ? "Earlier games" : "Game history"}</h3>
      <ol className="history">
        {earlier.slice(0, shown).map((r) => {
          const tier = scoreTier(r);
          return (
            <li key={puzzleIdOf(r)}>
              <div className="record-row">
                <strong>{withoutEmoji(r.gameTitle ?? "").trim() || gameName(r.gameId)}</strong>
                <span className="tier-pill" data-tier={tier}>
                  {TIER_META[tier].label} · {normalizedScore(r)}/100
                </span>
              </div>
              <small>
                {new Date(r.completedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                {resultLabel(r) && ` · ${resultLabel(r)}`}
              </small>
            </li>
          );
        })}
      </ol>
      {shown < earlier.length && (
        <button type="button" className="text-button" onClick={() => setShown(shown + 7)}>Show older results</button>
      )}
      </div>
      )}
    </section>
  );
}
