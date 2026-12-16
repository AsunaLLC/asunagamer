import type { Stats } from "@purrhaps/core";

export function StatsPanel({ stats, maxTries, highlight }: { stats: Stats; maxTries: number; highlight?: number }) {
  const best = Math.max(1, ...Object.values(stats.distribution));
  const tiles: [string, number, string][] = [
    ["Played", stats.played, "stat-played"],
    ["Win %", stats.winRate, "stat-winrate"],
    ["Streak", stats.currentStreak, "stat-streak"],
    ["Best", stats.maxStreak, "stat-best"],
  ];
  return (
    <section className="stats">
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
      <h3>Guess distribution</h3>
      <ol className="distribution">
        {Array.from({ length: maxTries }, (_, i) => i + 1).map((tries) => {
          const count = stats.distribution[tries] ?? 0;
          return (
            <li key={tries}>
              <span className="dist-label">{tries}</span>
              <span
                className={`dist-bar${tries === highlight ? " current" : ""}`}
                style={{ width: `${Math.max(8, (count / best) * 100)}%` }}
              >
                {count}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
