import { type KeyValueStore, MemoryStore, ResultStore } from "@dg/core";

/** localStorage when usable (it throws in some private modes), memory otherwise. */
function browserStore(): KeyValueStore {
  try {
    const probe = "dg:probe";
    window.localStorage.setItem(probe, probe);
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return new MemoryStore();
  }
}

const stores = new Map<string, ResultStore>();

export function getResultStore(namespace = "dg:v1"): ResultStore {
  let store = stores.get(namespace);
  if (!store) {
    store = new ResultStore(browserStore(), namespace);
    stores.set(namespace, store);
  }
  return store;
}
