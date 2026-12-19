import { expect, test } from "./fixtures";
import { publicShareBody } from "../src/lib/share";
import { playerName } from "../src/lib/format";
import { recordChallenge } from "../src/social/book";
import { decodeLink, encodeLink, isGroup, isPlayer, isScore, type Score } from "../src/social/links";

const player = {
  id: "94433a6f-5593-4ea0-91b4-d047ced96080",
  displayName: "灯り 🎲",
  color: "#ab32ce",
};
const group = { id: "1c42f2fa-5b19-4f79-af31-6859e7bda52c", name: "Amis du café" };
const score: Score = { puzzleNumber: 1, gameId: "word-hunt", outcome: "won", tries: 2, maxTries: 6 };

function fragment(json: string) {
  return `#challenge=${Buffer.from(json).toString("base64url")}`;
}

test("a new game's text card needs no host registration", () => {
  const card = "Mewtex's patent office: 4 of 5 approved!\n\nTwo whiskers left. 猫の勝ち";
  expect(publicShareBody(card)).toBe(card);
  expect(publicShareBody("a".repeat(600))).toHaveLength(600);
  expect(publicShareBody("Mew\u0000tex\r\n\u202e9 lives\u007f")).toBe("Mewtex\n9 lives");
});

test("share text preserves existing game cards", () => {
  for (const text of [
    "🟪🟧⬛\n🟪🟪🟪", "3 shots · Perfect!", "1 of 3 pocketed", "11/28 pairs in order", "94.5% accuracy",
    "Hole in one!", "Missed in 6", "2 strokes", "2/12 paws", "3 links", "No connection", "2/3 correct\n🟪⬛🟪",
    "⚖️ 1 weighing\n🟪🟪🟪🟪🟪", "🔬 2 tests\n⬛🟪🟪", "⬛⬇️\n🟧⬆️\n🟪",
  ]) {
    expect(publicShareBody(text)).toBe(text);
  }
});

test("reject blank, oversized and link-bearing cards explicitly", () => {
  for (const text of [
    " \n\u0000", "x".repeat(601), "11/28 pairs in order\nhttps://invalid.example/",
    "Visit www.example.org", "Try example.com/play", "//example.org", "h\u200bttps://host",
    "http:\u0000//host", "mailto:cat@example.org", "https：／／host",
  ]) {
    expect(publicShareBody(text)).toBeNull();
  }
});

test("challenge and invite share only public fields, including Unicode names", () => {
  const profile = { ...player, email: "private@example.org", friends: [player] };
  const result = { ...score, shareBody: "private", scoreLabel: "Game headline", completedAt: "2026-12-16T10:00:00Z", answer: "private" };
  const team = { ...group, members: [profile] };
  const challenge = encodeLink({ kind: "challenge", player: profile, scores: [result] });
  const invite = encodeLink({ kind: "invite", player: profile, group: team });

  expect(challenge).toBe(fragment(JSON.stringify({ v: 1, player, score })));
  expect(invite).toBe(`#invite=${Buffer.from(JSON.stringify({ v: 1, player, group })).toString("base64url")}`);
  expect(decodeLink(challenge)).toEqual({ kind: "challenge", player, scores: [score] });

  // A day's scores travel together as v2; one score keeps the v1 bytes above.
  const second: Score = { ...score, gameId: "time-warp", outcome: "lost", tries: 1, maxTries: 1 };
  const day = encodeLink({ kind: "challenge", player: profile, scores: [result, { ...second, shareBody: "x" } as Score] });
  expect(day).toBe(fragment(JSON.stringify({ v: 2, player, scores: [score, second] })));
  expect(decodeLink(day)).toEqual({ kind: "challenge", player, scores: [score, second] });
  expect(decodeLink(invite)).toEqual({ kind: "invite", player, group });
});

test("old links show the same cat name as a new link without a color", () => {
  const legacy = { ...player, displayName: "Guest 9443" };
  const current = { id: legacy.id, displayName: playerName(legacy), avatar: "snow" } as const;
  expect(current.displayName).not.toBe(legacy.displayName);
  expect(playerName({ ...legacy, displayName: "Guest 9444" })).toBe("Guest 9444");
  for (const sender of [legacy, current]) {
    const link = decodeLink(encodeLink({ kind: "challenge", player: sender, scores: [score] }));
    expect(link?.player).toEqual(sender);
    expect(playerName(link!.player)).toBe(current.displayName);
  }
});

test("challenge and invite names cannot smuggle links into the fragment", () => {
  const linked = { ...player, displayName: "https://example.org" };
  expect(() => encodeLink({ kind: "challenge", player: linked, scores: [score] })).toThrow();
  expect(decodeLink(fragment(JSON.stringify({ v: 1, player: linked, score })))).toBeNull();
  expect(() => encodeLink({ kind: "invite", player, group: { ...group, name: "example.org" } })).toThrow();
});

test("maximum-size names and scores round-trip without truncation", () => {
  const guest = { ...player, displayName: "灯".repeat(24), avatar: "siamese" } as const;
  const team = { ...group, name: "友".repeat(32) };
  const loss: Score = {
    puzzleNumber: Number.MAX_SAFE_INTEGER,
    gameId: "a".repeat(64),
    outcome: "lost",
    tries: 100,
    maxTries: 100,
  };
  const day = ["a", "b", "c"].map((c) => ({ ...loss, gameId: c.repeat(64) }));
  for (const link of [
    { kind: "challenge", player: guest, scores: [loss] },
    { kind: "challenge", player: guest, scores: day },
    { kind: "invite", player: guest, group: team },
  ] as const) {
    expect(decodeLink(encodeLink(link))).toEqual(link);
  }
});

test("a re-shared portrait updates the contact without overwriting the first score", () => {
  const book = { contacts: [{ player, friend: true, scores: [score] }], groups: [] };
  const updated = { ...player, avatar: "ginger" } as const;
  expect(recordChallenge(book, {
    kind: "challenge", player: updated, scores: [{ ...score, tries: 1 }],
  }, "me", 1)).toEqual({ contacts: [{ player: updated, friend: true, scores: [score] }], groups: [] });
  for (const avatar of ["not-a-cat", "__proto__", 3, null, {}]) {
    expect(decodeLink(fragment(JSON.stringify({ v: 1, player: { ...player, avatar }, score })))).toBeNull();
  }
});

test("reject invalid identities, colors, control characters and overlong UTF-16 names", () => {
  for (const name of ["", "  ", " Lee", "Lee ", "A\nB", "a\u0085b", "a\u202eb", "a\u2067b", "\ud800"]) {
    expect(isPlayer({ ...player, displayName: name })).toBe(false);
    expect(isGroup({ ...group, name })).toBe(false);
  }
  expect(isPlayer({ ...player, displayName: "🎲".repeat(13) })).toBe(false);
  expect(isGroup({ ...group, name: "🎲".repeat(17) })).toBe(false);
  expect(isGroup({ ...group, id: "not-a-uuid" })).toBe(false);
  for (const invalid of [{ ...player, id: "" }, { ...player, color: "#abc" }]) {
    expect(() => encodeLink({ kind: "challenge", player: invalid, scores: [score] })).toThrow();
    expect(decodeLink(fragment(JSON.stringify({ v: 1, player: invalid, score })))).toBeNull();
  }
});

test("reject invalid score fields on both sides of the codec", () => {
  for (const patch of [
    { puzzleNumber: 0 }, { puzzleNumber: Number.MAX_SAFE_INTEGER + 1 }, { puzzleNumber: 1.1 },
    { gameId: "Word-Hunt" }, { gameId: "a--b" }, { gameId: "a".repeat(65) },
    { tries: 0 }, { tries: 7 }, { tries: 1.5 }, { maxTries: 101 }, { maxTries: 3.5 },
  ]) {
    const invalid = { ...score, ...patch };
    expect(() => encodeLink({ kind: "challenge", player, scores: [invalid] })).toThrow();
    expect(decodeLink(fragment(JSON.stringify({ v: 1, player, score: invalid })))).toBeNull();
  }
  expect(isScore({ ...score, outcome: "draw" })).toBe(false);
  expect(isScore({ ...score, tries: "2" })).toBe(false);
});

test("reject ambiguous fragments, malformed bytes, wrong versions and extra fields", () => {
  const json = JSON.stringify({ v: 1, player, score });
  const valid = fragment(json);
  for (const hash of [
    "", "#challenge=", "#challenge=*", "#challenge=_w", `#challenge=${"a".repeat(10000)}`,
    valid.slice(1), `${valid}=`, `${valid}&${valid.slice(1)}`, `${valid}&invite=abc`,
    valid.replace("challenge", "invite"), fragment("{"), fragment("null"),
    fragment(json.replace('"v":1', '"v":2')), fragment(json.replace('"v":1', '"v":2,"v":1')),
    fragment(JSON.stringify({ v: 1, player, score, group })),
    // v2 needs 2-3 scores from one day, one per game, and never the v1 field.
    fragment(JSON.stringify({ v: 2, player, scores: [score] })),
    fragment(JSON.stringify({ v: 2, player, scores: [score, score] })),
    fragment(JSON.stringify({ v: 2, player, scores: [score, { ...score, gameId: "b", puzzleNumber: 2 }] })),
    fragment(JSON.stringify({ v: 2, player, scores: [score, { ...score, gameId: "b" }], score })),
    fragment(JSON.stringify({ v: 2, player, scores: ["a", "b", "c", "d"].map((gameId) => ({ ...score, gameId })) })),
    fragment(JSON.stringify({ v: 1, player, scores: [score] })),
    fragment(JSON.stringify({ v: 1, player: { ...player, email: "private" }, score })),
    fragment(JSON.stringify({ v: 1, player, score: { ...score, shareBody: "private" } })),
  ]) {
    expect(decodeLink(hash)).toBeNull();
  }
});
