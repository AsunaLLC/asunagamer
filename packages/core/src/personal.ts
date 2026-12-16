import { computeStats, type PuzzleResult, type Stats } from "./results";

export interface PersonalGameStats {
  gameId: string;
  played: number;
  won: number;
  /** 0–100, rounded. */
  winRate: number;
  averageWinTries: number | null;
  bestWinTries: number | null;
}

export interface PersonalStats {
  stats: Stats;
  /** Completed puzzles through today, newest first. */
  history: PuzzleResult[];
  games: PersonalGameStats[];
  yesterday: PuzzleResult | null;
  /** Earlier wins with yesterday's game and try limit. */
  previousWinAverage: number | null;
}

function averageTries(wins: PuzzleResult[]): number | null {
  if (!wins.length) return null;
  return wins.reduce((sum, result) => sum + result.tries, 0) / wins.length;
}

export function computePersonalStats(results: PuzzleResult[], today: number): PersonalStats {
  const history = results
    .filter((r) => r.puzzleNumber <= today && (r.outcome === "won" || r.outcome === "lost"))
    .sort((a, b) => b.puzzleNumber - a.puzzleNumber);
  const yesterday = history.find((r) => r.puzzleNumber === today - 1) ?? null;
  const byGame = new Map<string, PuzzleResult[]>();
  for (const result of history) {
    const group = byGame.get(result.gameId);
    if (group) group.push(result);
    else byGame.set(result.gameId, [result]);
  }

  const games: PersonalGameStats[] = [];
  let previousWinAverage: number | null = null;
  for (const [gameId, group] of byGame) {
    const wins = group.filter((r) => r.outcome === "won");
    games.push({
      gameId,
      played: group.length,
      won: wins.length,
      winRate: Math.round((wins.length / group.length) * 100),
      averageWinTries: averageTries(wins),
      bestWinTries: wins.length ? Math.min(...wins.map((r) => r.tries)) : null,
    });
    if (yesterday && gameId === yesterday.gameId) {
      previousWinAverage = averageTries(
        wins.filter((r) => r.puzzleNumber < yesterday.puzzleNumber && r.maxTries === yesterday.maxTries),
      );
    }
  }

  return { stats: computeStats(history, today), history, games, yesterday, previousWinAverage };
}
