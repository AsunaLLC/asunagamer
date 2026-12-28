/**
 * The random spin: a random game and one of its levels (`levels.ts`), played
 * outside the daily puzzles. Spin results live apart from daily results, so
 * they never touch streaks, stats, score tier history or the day list.
 * DOM-free; storage goes through `KeyValueStore`.
 */
import type { LevelCatalog, LevelGame } from "./levels";
import { levelKey } from "./levels";
import type { KeyValueStore, Outcome } from "./results";

export interface SpinPick {
  game: LevelGame;
  /** The level's id within its game, e.g. "l2". */
  level: string;
  /** 1-based position of the level in its game's library. */
  levelNumber: number;
}

export interface SpinOptions {
  /** Games in today's daily puzzles: skipped while any other game has a level. */
  todayGames?: Iterable<string>;
  /** Full level ids (`levelKey`) the player has finished: skipped while any level is unplayed. */
  played?: Iterable<string>;
  /** The previous spin's game: skipped when another game is available. */
  lastGame?: string | null;
  /** Uniform in [0, 1). Injected so tests are deterministic. */
  rng?: () => number;
}

interface Candidate {
  game: LevelGame;
  level: string;
  levelNumber: number;
}

function pickOne<T>(items: readonly T[], rng: () => number): T {
  const i = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[Math.max(0, i)]!;
}

/** Keep `preferred` when it leaves anything, otherwise everything. */
function prefer<T>(items: T[], keep: (item: T) => boolean): T[] {
  const kept = items.filter(keep);
  return kept.length ? kept : items;
}

/**
 * Pick a spin: a random game, then a random level of it. Never one of today's
 * daily games while another game has levels, an unplayed level before a
 * played one (repeats once every level is played), and a different game from
 * the last spin when there is one. Each game is equally likely, whatever its
 * level count. Null when the catalog has no levels at all.
 */
export function pickSpin(catalog: LevelCatalog, opts: SpinOptions = {}): SpinPick | null {
  const rng = opts.rng ?? Math.random;
  const today = new Set(opts.todayGames ?? []);
  const played = new Set(opts.played ?? []);
  let candidates: Candidate[] = catalog.games.flatMap((game) =>
    game.levels.map((l, i) => ({ game, level: l.id, levelNumber: i + 1 })),
  );
  if (!candidates.length) return null;
  candidates = prefer(candidates, (c) => !today.has(c.game.game.id));
  candidates = prefer(candidates, (c) => !played.has(levelKey(c.game.game.id, c.level)));
  if (opts.lastGame) candidates = prefer(candidates, (c) => c.game.game.id !== opts.lastGame);
  const games = [...new Set(candidates.map((c) => c.game.game.id))];
  const gameId = pickOne(games, rng);
  const pick = pickOne(
    candidates.filter((c) => c.game.game.id === gameId),
    rng,
  );
  return { game: pick.game, level: pick.level, levelNumber: pick.levelNumber };
}

/** A finished spin level. */
export interface SpinResult {
  game: string;
  level: string;
  gameTitle: string;
  outcome: Outcome;
  tries: number;
  maxTries: number;
  scoreLabel?: string;
  score?: number;
  perfect?: boolean;
  completedAt: string;
}

const NAMESPACE = "dg:spin:v1";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseSpinResult(json: unknown): SpinResult | null {
  if (!isRecord(json)) return null;
  const { game, level, gameTitle, outcome, tries, maxTries, scoreLabel, score, perfect, completedAt } = json;
  const ok =
    typeof game === "string" &&
    typeof level === "string" &&
    typeof gameTitle === "string" &&
    (outcome === "won" || outcome === "lost") &&
    Number.isInteger(maxTries) &&
    (maxTries as number) >= 1 &&
    (maxTries as number) <= 100 &&
    Number.isInteger(tries) &&
    (tries as number) >= 1 &&
    (tries as number) <= (maxTries as number) &&
    (scoreLabel === undefined || (typeof scoreLabel === "string" && scoreLabel.length <= 80)) &&
    (score === undefined || (Number.isInteger(score) && (score as number) >= 0 && (score as number) <= 100)) &&
    (perfect === undefined || typeof perfect === "boolean") &&
    typeof completedAt === "string" &&
    Number.isFinite(Date.parse(completedAt));
  if (!ok) return null;
  return {
    game,
    level,
    gameTitle,
    outcome,
    tries: tries as number,
    maxTries: maxTries as number,
    ...(scoreLabel !== undefined ? { scoreLabel } : {}),
    ...(score !== undefined ? { score: score as number } : {}),
    ...(perfect !== undefined ? { perfect } : {}),
    completedAt,
  };
}

/**
 * Spin progress on the device: finished levels, boards in progress, the last
 * spin's game and the spins started per puzzle day. Its keys (`dg:spin:v1:*`)
 * are separate from `ResultStore`'s, so nothing here reaches daily results.
 */
export class SpinStore {
  constructor(private readonly store: KeyValueStore) {}

  private read(key: string): unknown {
    try {
      const raw = this.store.getItem(`${NAMESPACE}:${key}`);
      return raw === null ? null : JSON.parse(raw);
    } catch {
      return null;
    }
  }

  private write(key: string, value: unknown): void {
    this.store.setItem(`${NAMESPACE}:${key}`, JSON.stringify(value));
  }

  results(): Map<string, SpinResult> {
    const raw = this.read("results");
    const map = new Map<string, SpinResult>();
    if (!isRecord(raw)) return map;
    for (const [key, value] of Object.entries(raw)) {
      const r = parseSpinResult(value);
      if (r && key === levelKey(r.game, r.level)) map.set(key, r);
    }
    return map;
  }

  get(game: string, level: string): SpinResult | null {
    return this.results().get(levelKey(game, level)) ?? null;
  }

  /** Save a finished level. The first finish stands, like daily results. */
  record(result: SpinResult): SpinResult {
    const parsed = parseSpinResult(result);
    if (!parsed) throw new Error("invalid spin result");
    const all = this.results();
    const key = levelKey(parsed.game, parsed.level);
    const existing = all.get(key);
    if (existing) return existing;
    all.set(key, parsed);
    this.write("results", Object.fromEntries(all));
    this.store.removeItem(`${NAMESPACE}:board:${key}`);
    return parsed;
  }

  /**
   * Forget a finished level, so it plays from the start. For the day's free
   * game coming round to a level this device finished on an earlier day.
   */
  startOver(game: string, level: string): void {
    const all = this.results();
    const key = levelKey(game, level);
    if (!all.delete(key)) return;
    this.write("results", Object.fromEntries(all));
    this.store.removeItem(`${NAMESPACE}:board:${key}`);
  }

  loadBoard(game: string, level: string): unknown {
    return this.read(`board:${levelKey(game, level)}`);
  }

  saveBoard(game: string, level: string, state: unknown): void {
    this.write(`board:${levelKey(game, level)}`, state);
  }

  lastGame(): string | null {
    const raw = this.read("last");
    return typeof raw === "string" ? raw : null;
  }

  /** Spins started on puzzle day `day`. */
  spinsOn(day: number): number {
    const raw = this.read("count");
    return isRecord(raw) && raw.day === day && Number.isInteger(raw.count) ? (raw.count as number) : 0;
  }

  /** Count a new spin on puzzle day `day` and remember its game. Returns today's count. */
  countSpin(day: number, game: string): number {
    const count = this.spinsOn(day) + 1;
    this.write("count", { day, count });
    this.write("last", game);
    return count;
  }
}
