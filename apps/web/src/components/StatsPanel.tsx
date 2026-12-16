import { SCORE_TIERS, type ScoreTier, type Stats } from "@purrhaps/core";

const TIER_META: Record<ScoreTier, { label: string; range: string }> = {
  purrfect: { label: "Purrfect", range: "100" },
  great: { label: "Great", range: "80–99" },
  good: { label: "Good", range: "60–79" },
  cleared: { label: "Cleared", range: "<60" },
  missed: { label: "Knocked off", range: "missed" },
};

export function StatsPanel({ stats, highlightTier }: { stats: Stats; highlightTier?: ScoreTier }) {
  const best = Math.max(1, ...SCORE_TIERS.map((tier) => stats.tiers[tier]));
  const tiles: [string, number, string][] = [
    ["Played", stats.played, "stat-played"],
    ["Win %", stats.winRate, "stat-winrate"],
    ["Streak", stats.currentStreak, "stat-streak"],
    ["Purrfects", stats.purrfects, "stat-purrfects"],
  ];
  return (
    <section className="stats" aria-label="Statistics">
      <div className="stat-row">
        {tiles.map(([label, value, id]) => (
          <div key={label} className="stat">
            <span className="stat-value" data-testid={id}>
              {value}
            </span>
            <span className="stat-label">{label}</span>
          </div>
        ))}
      </div>
      <h3>Score tiers</h3>
      <ol className="distribution score-tiers">
        {SCORE_TIERS.map((tier) => {
          const count = stats.tiers[tier];
          const meta = TIER_META[tier];
          const isCurrent = tier === highlightTier;
          const pct = count === 0 ? 0 : Math.round((count / best) * 100);
          return (
            <li key={tier} data-tier={tier} aria-label={`${meta.label} (${meta.range}): ${count}`}>
              <span className="dist-label">{meta.label}</span>
              <span className="dist-track">
                <span
                  className={`dist-bar dist-bar-${tier}${isCurrent ? " current" : ""}`}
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
    </section>
  );
}
