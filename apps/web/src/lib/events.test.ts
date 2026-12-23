import { describe, expect, it } from "vitest";
import {
  createEventQueue,
  isLocalHost,
  MAX_BATCH,
  MAX_ERRORS_PER_PAGE,
  MAX_PER_PAGE,
  optedOut,
  pageOf,
  referrerHost,
  toWire,
  type WireEvent,
} from "./events";

describe("optedOut", () => {
  it("honours Global Privacy Control and Do Not Track", () => {
    expect(optedOut({ globalPrivacyControl: true })).toBe(true);
    expect(optedOut({ doNotTrack: "1" })).toBe(true);
    expect(optedOut({ doNotTrack: "0" })).toBe(false);
    expect(optedOut({})).toBe(false);
  });
});

describe("isLocalHost", () => {
  it("never sends from local builds", () => {
    expect(isLocalHost("localhost")).toBe(true);
    expect(isLocalHost("127.0.0.1")).toBe(true);
    expect(isLocalHost("[::1]")).toBe(true);
    expect(isLocalHost("purrhaps.io")).toBe(false);
    expect(isLocalHost("staging.purrhaps.io")).toBe(false);
  });
});

describe("pageOf", () => {
  it("names pages after the base path", () => {
    expect(pageOf("/", "")).toBe("landing");
    expect(pageOf("/play/", "")).toBe("play");
    expect(pageOf("/asunagamer/", "/asunagamer")).toBe("landing");
    expect(pageOf("/asunagamer/spin/", "/asunagamer")).toBe("spin");
    expect(pageOf("/games/fat-cat/", "")).toBe("games");
    expect(pageOf("/auth/callback/", "")).toBe("auth");
    expect(pageOf("/privacy/", "")).toBe("other");
  });
});

describe("referrerHost", () => {
  it("keeps only another site's host name", () => {
    expect(referrerHost("https://t.co/abc?x=1", "purrhaps.io")).toBe("t.co");
    expect(referrerHost("https://purrhaps.io/play/", "purrhaps.io")).toBeUndefined();
    expect(referrerHost("", "purrhaps.io")).toBeUndefined();
    expect(referrerHost("not a url", "purrhaps.io")).toBeUndefined();
  });
});

describe("toWire", () => {
  it("rounds and clamps numbers, trims messages and drops empty fields", () => {
    const wire = toWire(
      { name: "puzzle_finish", mode: "daily", gameId: "fat-cat", puzzleId: "fat-cat", puzzleNumber: 3, slot: 1, props: { score: 140.4, tries: 2.6, perfect: true } },
      "production",
    );
    expect(wire).toEqual({
      env: "production",
      name: "puzzle_finish",
      mode: "daily",
      gameId: "fat-cat",
      puzzleId: "fat-cat",
      puzzleNumber: 3,
      slot: 1,
      props: { score: 100, tries: 3, perfect: true },
    });
    expect(toWire({ name: "error", props: { kind: "game", message: "x".repeat(500) } }, "staging").props?.message).toHaveLength(200);
    expect(toWire({ name: "visit", props: { ms: Number.NaN } }, "production").props).toEqual({});
  });
});

function queue() {
  const sent: WireEvent[][] = [];
  let timer: (() => void) | null = null;
  const q = createEventQueue({
    send: (batch) => sent.push(batch),
    env: "production",
    later: (run) => {
      timer = run;
      return () => (timer = null);
    },
  });
  return { q, sent, fire: () => timer?.() };
}

describe("createEventQueue", () => {
  it("sends after a wait, in one batch", () => {
    const { q, sent, fire } = queue();
    q.track({ name: "visit" });
    q.track({ name: "share" });
    expect(sent).toHaveLength(0);
    fire();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.map((e) => e.name)).toEqual(["visit", "share"]);
  });

  it("sends at once when a batch is full, and on flush", () => {
    const { q, sent } = queue();
    expect(MAX_BATCH).toBe(25);
    for (let i = 0; i < MAX_BATCH; i++) q.track({ name: "share" });
    expect(sent).toHaveLength(1);
    q.track({ name: "visit" });
    q.flush();
    expect(sent).toHaveLength(2);
    expect(q.pending()).toBe(0);
  });

  it("caps events and errors per page", () => {
    const { q, sent } = queue();
    for (let i = 0; i < 50; i++) q.track({ name: "error", props: { kind: "script", message: "boom" } });
    q.flush();
    expect(sent.flat()).toHaveLength(MAX_ERRORS_PER_PAGE);
    for (let i = 0; i < 1000; i++) q.track({ name: "share" });
    q.flush();
    expect(sent.flat()).toHaveLength(MAX_PER_PAGE);
  });
});
