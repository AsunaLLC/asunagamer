import { MemoryStore, type KeyValueStore } from "@purrhaps/core";
import { useCallback, useEffect, useState } from "react";
import { bookKey, readBook, recordChallenge, type Book, type Game, type Invite } from "./book";
import { decodeLink } from "./links";

const temporary = new MemoryStore();

function clearFragment() {
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

/** `games`: today's puzzles (null when today isn't published, undefined while unknown). */
export function useBook(id: string, today: number, landing: boolean, games?: readonly Game[] | null) {
  const [book, setBook] = useState<Book>();
  const [invite, setInvite] = useState<Invite>();
  const [notice, setNotice] = useState("");
  const [warning, setWarning] = useState("");

  // Read the latest copy before each edit, including when returning from another tab.
  const update = useCallback((edit?: (current: Book) => Book | string) => {
    let store: KeyValueStore;
    let current: Book;
    try {
      store = window.localStorage;
      current = readBook(store, id);
    } catch {
      store = temporary;
      current = readBook(store, id);
      setWarning("Can’t read saved friends. Changes will last only until you reload.");
    }
    const next = edit ? edit(current) : current;
    if (typeof next === "string") {
      setNotice(next);
      setBook(current);
      return;
    }
    if (next !== current) {
      try {
        store.setItem(bookKey(id), JSON.stringify(next));
      } catch {
        setWarning("Couldn’t save this change. Check your browser’s storage and try again.");
        setBook(current);
        return false;
      }
    }
    setBook(next);
    return true;
  }, [id]);

  useEffect(() => {
    function receive() {
      const hash = window.location.hash;
      setInvite(undefined);
      if (!landing || !/^#(challenge|invite)=/.test(hash)) {
        update();
        return;
      }
      const link = decodeLink(hash);
      setNotice("");
      if (!link) {
        update();
        setNotice("This link is invalid. Ask for a new one.");
      } else if (link.kind === "challenge") {
        if (update((book) => recordChallenge(book, link, id, today, games)) === false) return;
      } else {
        update();
        if (link.player.id !== id) {
          setInvite(link);
          return;
        }
        setNotice("This is your own invitation.");
      }
      clearFragment();
    }

    function refresh(event: StorageEvent) {
      if (!event.key || event.key === bookKey(id)) update();
    }
    receive();
    window.addEventListener("storage", refresh);
    window.addEventListener("hashchange", receive);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("hashchange", receive);
    };
  }, [id, today, landing, games, update]);

  function dismissInvite() {
    setInvite(undefined);
    clearFragment();
  }

  return { book, update, invite, dismissInvite, notice, setNotice, warning };
}
