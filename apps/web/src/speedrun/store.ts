import { alignRun, type KeyValueStore, parseSpeedrunRun, SPEEDRUN_SCHEMA_VERSION, type SpeedrunGameRef, type SpeedrunRun } from "@purrhaps/core";
import { browserStore } from "@/lib/storage";

/**
 * Everything the speedrun keeps lives under this prefix, never under the
 * player's `dg:` keys: a run can't touch real results, boards or streaks.
 */
export const SPEEDRUN_PREFIX = "purrhaps:speedrun:v1:";
const RUN_KEY = `${SPEEDRUN_PREFIX}run`;

/** A level's board, by level id (`<game-id>.<hash>`): every game and level keeps its own. */
const stateKey = (levelId: string) => `${SPEEDRUN_PREFIX}state:${levelId}`;

export class SpeedrunStore {
  constructor(private readonly store: KeyValueStore) {}

  private read(key: string): unknown {
    const raw = this.store.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  loadRun(): SpeedrunRun | null {
    return parseSpeedrunRun(this.read(RUN_KEY));
  }

  saveRun(run: SpeedrunRun): void {
    this.store.setItem(RUN_KEY, JSON.stringify(run));
  }

  loadState(levelId: string): unknown {
    return this.read(stateKey(levelId));
  }

  saveState(levelId: string, state: unknown): void {
    this.store.setItem(stateKey(levelId), JSON.stringify(state));
  }

  clearState(levelId: string): void {
    this.store.removeItem(stateKey(levelId));
  }

  /** Forget the run and every board it saved. */
  reset(): void {
    const keys: string[] = [];
    for (let i = 0; i < (this.store.length ?? 0); i++) {
      const key = this.store.key?.(i);
      if (key?.startsWith(SPEEDRUN_PREFIX)) keys.push(key);
    }
    for (const key of keys) this.store.removeItem(key);
    this.store.removeItem(RUN_KEY);
  }
}

let instance: SpeedrunStore | null = null;

/** Browser only: call from effects and event handlers, never during render. */
export function getSpeedrunStore(): SpeedrunStore {
  instance ??= new SpeedrunStore(browserStore());
  return instance;
}

/** A new run over these games. Ids avoid `crypto.randomUUID`, which phones on plain-HTTP LAN addresses lack. */
export function newRun(games: readonly SpeedrunGameRef[], now = new Date()): SpeedrunRun {
  const id = `${now.toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 8)}`;
  const at = now.toISOString();
  return alignRun({ schemaVersion: SPEEDRUN_SCHEMA_VERSION, id, startedAt: at, updatedAt: at, order: [], entries: {} }, games);
}
