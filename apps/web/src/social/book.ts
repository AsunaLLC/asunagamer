import type { DailyManifest, KeyValueStore } from "@purrhaps/core";
import { isGroup, isPlayer, isScore, type Group, type Player, type Score, type SocialLink } from "./links";

export interface Contact {
  player: Player;
  friend: boolean;
  scores: Score[];
}

export interface LocalGroup {
  group: Group;
  members: string[];
}

export interface Book {
  contacts: Contact[];
  groups: LocalGroup[];
}

export type Invite = Extract<SocialLink, { kind: "invite" }>;
export type Game = Pick<DailyManifest, "puzzleNumber" | "maxTries"> & { game: { id: string } };

export function bookKey(id: string) {
  return `dg:v2:social:${id}`;
}

function isContact(value: unknown): value is Contact {
  return typeof value === "object" && value !== null &&
    "player" in value && isPlayer(value.player) &&
    "friend" in value && typeof value.friend === "boolean" &&
    "scores" in value && Array.isArray(value.scores) && value.scores.every(isScore);
}

function isLocalGroup(value: unknown): value is LocalGroup {
  return typeof value === "object" && value !== null &&
    "group" in value && isGroup(value.group) &&
    "members" in value && Array.isArray(value.members) && value.members.every((id) => typeof id === "string");
}

export function readBook(store: KeyValueStore, id: string): Book {
  const raw = store.getItem(bookKey(id));
  if (raw === null) return { contacts: [], groups: [] };
  const book: unknown = JSON.parse(raw);
  if (typeof book !== "object" || !book ||
      !("contacts" in book) || !Array.isArray(book.contacts) || !book.contacts.every(isContact) ||
      !("groups" in book) || !Array.isArray(book.groups) || !book.groups.every(isLocalGroup)) {
    throw new Error("Invalid social data");
  }
  return { contacts: book.contacts, groups: book.groups };
}

function upsert(book: Book, player: Player, score?: Score): Book {
  const previous = book.contacts.find((c) => c.player.id === player.id);
  const scores = previous?.scores ?? [];
  const contact = {
    player,
    friend: previous?.friend ?? false,
    scores: score ? [...scores.filter((s) => s.puzzleNumber !== score.puzzleNumber), score] : scores,
  };
  return { ...book, contacts: [contact, ...book.contacts.filter((c) => c !== previous)] };
}

export function recordChallenge(
  book: Book,
  link: Extract<SocialLink, { kind: "challenge" }>,
  me: string,
  today: number,
  game?: Game | null,
): Book | string {
  const { player, score } = link;
  if (player.id === me) return "This is your own challenge.";
  if (score.puzzleNumber < today) return `Challenge #${score.puzzleNumber} expired. Only today’s challenges count.`;
  if (score.puzzleNumber > today) return `Challenges for puzzle #${score.puzzleNumber} aren’t open yet.`;
  if (game === null || (game && (game.puzzleNumber !== today || game.game.id !== score.gameId || game.maxTries !== score.maxTries))) {
    return "This challenge doesn’t match today’s game.";
  }
  const prior = book.contacts.find((c) => c.player.id === player.id)?.scores.find((s) => s.puzzleNumber === today);
  // Without a manifest, an earlier import may have named the wrong game.
  if (prior && (!game || compatible(prior, score))) return book;
  return upsert(book, player, score);
}

export function setFriend(book: Book, id: string, friend: boolean): Book {
  return { ...book, contacts: book.contacts.map((c) => c.player.id === id ? { ...c, friend } : c) };
}

export function setMember(book: Book, groupId: string, id: string, add: boolean): Book {
  const groups = book.groups.map((entry) => {
    if (entry.group.id !== groupId || entry.members.includes(id) === add) return entry;
    return { ...entry, members: add ? [...entry.members, id] : entry.members.filter((m) => m !== id) };
  });
  return { ...book, groups };
}

export function joinGroup(book: Book, group: Group, inviter?: Player): Book {
  const existing = book.groups.find((entry) => entry.group.id === group.id);
  if (!existing) book = { ...book, groups: [...book.groups, { group, members: [] }] };
  if (!inviter || existing?.members.includes(inviter.id)) return book;
  return setMember(upsert(book, inviter), group.id, inviter.id, true);
}

export function compatible(a: Score, b: Score): boolean {
  return a.puzzleNumber === b.puzzleNumber && a.gameId === b.gameId && a.maxTries === b.maxTries;
}

/** Lower is better; two losses tie regardless of how many guesses were used. */
function points(score: Score): number {
  return score.outcome === "won" ? score.tries : score.maxTries + 1;
}

export function compare(mine: Score, theirs: Score) {
  const diff = points(mine) - points(theirs);
  return diff < 0 ? "win" : diff > 0 ? "loss" : "tie";
}

export function formatScore(score: Score) {
  return `${score.outcome === "won" ? score.tries : "X"}/${score.maxTries}`;
}

export function history(results: Score[], contact: Contact, today: number) {
  const ours = new Map(results.filter((s) => s.puzzleNumber <= today).map((s) => [s.puzzleNumber, s]));
  const tally = { win: 0, tie: 0, loss: 0 };
  const matches = [];
  for (const score of contact.scores) {
    const own = ours.get(score.puzzleNumber);
    if (!own || !compatible(own, score)) continue;
    tally[compare(own, score)]++;
    matches.push({ own, score });
  }
  matches.sort((a, b) => b.own.puzzleNumber - a.own.puzzleNumber);
  return { tally, matches };
}

export function standings(me: Player, own: Score | undefined, members: Contact[]) {
  const rows = [
    { player: me, score: own },
    ...members.map(({ player, scores }) => ({ player, score: own && scores.find((s) => compatible(own, s)) })),
  ];
  rows.sort((a, b) => {
    if (!a.score || !b.score) return Number(!!b.score) - Number(!!a.score);
    return points(a.score) - points(b.score);
  });
  let rank = 0;
  return rows.map((row, i) => {
    const previous = rows[i - 1]?.score;
    if (row.score && (!previous || points(row.score) !== points(previous))) rank = i + 1;
    return { ...row, rank: row.score ? rank : null };
  });
}
