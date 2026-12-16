import { type KeyValueStore, MemoryStore, ResultStore } from "@purrhaps/core";

/** localStorage when usable (it throws in some private modes), memory otherwise. */
export function browserStore(): KeyValueStore {
  try {
    const probe = "dg:probe";
    window.localStorage.setItem(probe, probe);
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return new MemoryStore();
  }
}

let storage: KeyValueStore | undefined;
let instance: ResultStore | undefined;

export function getStorage(): KeyValueStore {
  return (storage ??= browserStore());
}

export function getResultStore(): ResultStore {
  instance ??= new ResultStore(getStorage());
  return instance;
}
