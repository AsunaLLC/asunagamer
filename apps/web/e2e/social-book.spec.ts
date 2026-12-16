import { MemoryStore } from "@purrhaps/core";
import { expect, test } from "@playwright/test";
import {
  bookKey, history, joinGroup, readBook, recordChallenge, setFriend, setMember, standings, type Book,
} from "../src/social/book";
import type { Player, Score } from "../src/social/links";

const me = { id: "00000000-0000-4000-8000-000000000001", displayName: "Sky", color: "#003355" };
const guest = { ...me, id: "00000000-0000-4000-8000-000000000002", displayName: "Sea" };
const group = { id: "00000000-0000-4000-8000-000000000003", name: "Morning crew" };
const score: Score = { puzzleNumber: 3, gameId: "example", tries: 3, maxTries: 6, outcome: "won" };
const game = { puzzleNumber: 3, game: { id: "example", version: "1" }, maxTries: 6 };
const games = [game, { ...game, game: { id: "second", version: "1" } }];
const challenge = { kind: "challenge", player: guest, scores: [score] } as const;
const empty: Book = { contacts: [], groups: [] };

test("challenge survives a reload, but never adds a friend or replaces the first score", () => {
  const store = new MemoryStore();
  const book = recordChallenge(empty, challenge, me.id, 3, games);
  store.setItem(bookKey(me.id), JSON.stringify(book));
  const saved = readBook(store, me.id);
  expect(saved.contacts).toEqual([{ player: guest, scores: [score], friend: false }]);
  expect(readBook(store, guest.id)).toEqual(empty);
  const changed = { ...challenge, scores: [{ ...score, tries: 1 }] };
  expect(recordChallenge(saved, changed, me.id, 3, games)).toEqual(saved);
  const friends = setFriend(saved, guest.id, true);
  expect(setFriend(friends, guest.id, true).contacts).toHaveLength(1);
  expect(setFriend(friends, guest.id, false)).toEqual(saved);
});

test("reject own, expired, premature, unavailable or mismatched challenges", () => {
  for (const result of [
    recordChallenge(empty, challenge, guest.id, 3),
    recordChallenge(empty, challenge, me.id, 4),
    recordChallenge(empty, challenge, me.id, 2),
    recordChallenge(empty, challenge, me.id, 3, null),
    recordChallenge(empty, challenge, me.id, 3, [{ ...game, maxTries: 5 }]),
    recordChallenge(empty, challenge, me.id, 3, [{ ...game, game: { id: "other" } }]),
    // Every score must belong to one of today's puzzles.
    recordChallenge(empty, { ...challenge, scores: [score, { ...score, gameId: "other" }] }, me.id, 3, games),
  ]) expect(typeof result).toBe("string");
});

test("a challenge carries a day's puzzles: each score is kept per puzzle, the first one sticks", () => {
  const second: Score = { ...score, gameId: "second", tries: 2 };
  const first = recordChallenge(empty, challenge, me.id, 3, games) as Book;
  const both = recordChallenge(first, { ...challenge, scores: [{ ...score, tries: 1 }, second] }, me.id, 3, games) as Book;
  expect(both.contacts[0]?.scores).toEqual([score, second]);
  const record = history([score, { ...second, tries: 4 }], both.contacts[0]!, 3);
  expect(record.tally).toEqual({ win: 0, tie: 1, loss: 1 });
});

test("joining saves just the inviter locally, independent of friend status", () => {
  const joined = joinGroup(empty, group, guest);
  expect(joinGroup(joined, group, guest)).toEqual(joined);
  expect(joined.groups).toEqual([{ group, members: [guest.id] }]);
  expect(joined.contacts[0]?.friend).toBe(false);
  const removed = setMember(joined, group.id, guest.id, false);
  expect(removed.groups[0]?.members).toEqual([]);
  expect(setMember(removed, group.id, guest.id, true)).toEqual(joined);
});

test("standings hide all scores until completion, tie losses and leave missing scores unranked", () => {
  const row = (id: Player["id"], ...scores: Score[]) => ({ player: { ...guest, id }, scores, friend: true });
  const loss: Score = { ...score, outcome: "lost", tries: 6 };
  const members = [
    row("missing"), row("lost", loss), row("tied", score), row("last try", { ...score, tries: 6 }),
    row("forfeit", { ...loss, tries: 1 }), row("other", { ...score, gameId: "different" }),
  ];
  expect(standings(me, undefined, members).every((r) => !r.score && !r.rank)).toBe(true);
  expect(standings(me, score, members).map((r) => [r.player.id, r.rank])).toEqual([
    [me.id, 1], ["tied", 1], ["last try", 3], ["lost", 4], ["forfeit", 4], ["missing", null], ["other", null],
  ]);
});

test("head-to-head only counts compatible shared results through today", () => {
  const ours = [1, 2, 3, 4, 5, 6].map((puzzleNumber) => ({ ...score, puzzleNumber }));
  const scores = [
    { ...score, puzzleNumber: 1, tries: 2 }, { ...score, puzzleNumber: 2, tries: 4 }, score,
    { ...score, puzzleNumber: 4, maxTries: 7 }, { ...score, puzzleNumber: 6 },
  ];
  const record = history(ours, { player: guest, friend: true, scores }, 5);
  expect(record.tally).toEqual({ win: 1, tie: 1, loss: 1 });
  expect(record.matches.map(({ own }) => own.puzzleNumber)).toEqual([3, 2, 1]);
});
