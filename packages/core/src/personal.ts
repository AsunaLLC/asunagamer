import { mewtexStreaks } from "./meter";
import { PUZZLES_PER_DAY } from "./queue";
import { computeStats, type PuzzleResult, slotOf, type Stats } from "./results";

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
  /** Finished days whose Purr Meter beat Mewtex's line: the current run, the best run and how many. */
  mewtex: { current: number; best: number; days: number };
  /** Completed puzzles through today, newest first. */
  history: PuzzleResult[];
  games: PersonalGameStats[];
  /** Yesterday's finished puzzles in slot order, each with its game's earlier wins at the same try limit. */
  yesterday: YesterdayResult[];
}

export interface YesterdayResult {
  result: PuzzleResult;
  /** Average tries of earlier wins with this game and try limit. */
  previousWinAverage: number | null;
}

function averageTries(wins: PuzzleResult[]): number | null {
  if (!wins.length) return null;
  return wins.reduce((sum, result) => sum + result.tries, 0) / wins.length;
}

export function computePersonalStats(results: PuzzleResult[], today: number): PersonalStats {
  const history = results
    .filter((r) => r.puzzleNumber <= today && (r.outcome === "won" || r.outcome === "lost"))
    .sort((a, b) => b.puzzleNumber - a.puzzleNumber || slotOf(a) - slotOf(b));
  const byGame = new Map<string, PuzzleResult[]>();
  for (const result of history) {
    const group = byGame.get(result.gameId);
    if (group) group.push(result);
    else byGame.set(result.gameId, [result]);
  }

  const games: PersonalGameStats[] = [];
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
  }

  const yesterday = history
    .filter((r) => r.puzzleNumber === today - 1)
    .map((result) => ({
      result,
      previousWinAverage: averageTries(
        (byGame.get(result.gameId) ?? []).filter(
          (r) => r.outcome === "won" && r.puzzleNumber < result.puzzleNumber && r.maxTries === result.maxTries,
        ),
      ),
    }));

  return { stats: computeStats(history, today), mewtex: mewtexStreaks(history, today, PUZZLES_PER_DAY), history, games, yesterday };
}
