import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const sql = (name: string) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8");
const db = new PGlite();

type Counts = {
  puzzles: { puzzleId: string; loads: number; starts: number; finishes: number; wins: number; avgScore: number | null }[];
  visits: number;
  dayCompletes: number;
  shares: number;
  randomLoads: number;
  randomFinishes: number;
};
interface Day { today: boolean; current: Counts | null; previous: Counts | null }

interface Event { name: string; n?: number; id?: string; mode?: string | null; env?: string; score?: number; outcome?: string }
const add = async (at: string, { name, n, id, mode = "daily", env = "production", score, outcome }: Event) => {
  await db.query("insert into public.events (at, env, name, mode, puzzle_number, puzzle_id, props) values ($1, $2, $3, $4, $5, $6, $7)", [
    at, env, name, mode, n ?? null, id ?? null, JSON.stringify({ ...(score !== undefined && { score }), ...(outcome && { outcome }) }),
  ]);
};
const day = async (date: string, number: number, now: string, env = "production") =>
  (await db.query<{ d: Day }>("select public.admin_day_at($1, $2, $3, $4) as d", [date, number, env, now])).rows[0]!.d;
const loads = (c: Counts | null) => c?.puzzles.reduce((sum, p) => sum + p.loads, 0);

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.role() returns text language sql stable as $$ select current_setting('test.role', true) $$;
    create schema cron;
    create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
    create function public.is_dev() returns boolean language sql stable as $$ select current_setting('test.dev', true) = 'yes' $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
  `);
  await db.exec(sql("20261220000000_events.sql").replace("create extension if not exists pg_cron;", ""));
  await db.exec(sql("20261229220000_admin_day.sql"));
});

beforeEach(async () => {
  await db.exec("reset role; reset test.role; reset test.dev; truncate public.events;");
});

afterAll(async () => db.close());

describe("admin_day", () => {
  it("counts only that day's own puzzles, on that date, in that deployment", async () => {
    const at = "2026-12-28T20:00:00Z";
    await add(at, { name: "puzzle_load", n: 5, id: "a" });
    await add(at, { name: "puzzle_load", n: 5, id: "a" });
    await add(at, { name: "puzzle_start", n: 5, id: "a" });
    await add(at, { name: "puzzle_finish", n: 5, id: "a", score: 100, outcome: "won" });
    await add(at, { name: "puzzle_finish", n: 5, id: "a", score: 0, outcome: "lost" });
    await add(at, { name: "day_complete", n: 5 });
    await add(at, { name: "share", n: 5 });
    // A Premium player on an earlier day, Day 5 opened a day later, a random game, and staging.
    await add(at, { name: "puzzle_load", n: 2, id: "b" });
    await add(at, { name: "day_complete", n: 2 });
    await add(at, { name: "share", n: 2 });
    await add("2026-12-29T20:00:00Z", { name: "puzzle_load", n: 5, id: "a" });
    await add(at, { name: "puzzle_load", mode: "spin", id: "c/l1" });
    await add(at, { name: "puzzle_finish", mode: "spin", id: "c/l1", score: 90, outcome: "won" });
    await add(at, { name: "share", mode: "spin" });
    await add(at, { name: "visit", mode: null });
    await add(at, { name: "visit", mode: null, env: "staging" });
    await add("2026-12-29T20:00:00Z", { name: "visit", mode: null });
    await add(at, { name: "puzzle_load", n: 5, id: "a", env: "staging" });
    expect((await day("2026-12-28", 5, "2026-12-29T21:00:00Z")).current).toEqual({
      puzzles: [{ puzzleId: "a", loads: 2, starts: 1, finishes: 2, wins: 1, avgScore: 50 }],
      visits: 1, dayCompletes: 1, shares: 1, randomLoads: 1, randomFinishes: 1,
    });
  });

  it("compares today with yesterday up to the same time, and an earlier day with the full day before", async () => {
    // Yesterday 13:29 and 13:31 in Seattle; today 13:00.
    await add("2026-12-28T21:29:00Z", { name: "puzzle_load", n: 5, id: "a" });
    await add("2026-12-28T21:31:00Z", { name: "puzzle_load", n: 5, id: "a" });
    await add("2026-12-28T21:29:00Z", { name: "visit", mode: null });
    await add("2026-12-28T21:31:00Z", { name: "visit", mode: null });
    await add("2026-12-29T21:00:00Z", { name: "puzzle_load", n: 6, id: "b" });
    const today = await day("2026-12-29", 6, "2026-12-29T21:30:00Z");
    expect([today.today, loads(today.current), loads(today.previous), today.previous?.visits]).toEqual([true, 1, 1, 1]);
    const later = await day("2026-12-29", 6, "2026-12-30T21:30:00Z");
    expect([later.today, loads(later.current), loads(later.previous), later.previous?.visits]).toEqual([false, 1, 2, 2]);
  });

  it("cuts days at Seattle midnight, and keeps the time of day across a clock change", async () => {
    await add("2027-03-14T07:59:59Z", { name: "puzzle_load", n: 80, id: "a" }); // Mar 13 23:59:59 PST
    await add("2027-03-14T08:00:00Z", { name: "puzzle_load", n: 81, id: "b" }); // Mar 14 00:00 PST
    await add("2027-03-15T06:59:59Z", { name: "puzzle_load", n: 81, id: "b" }); // Mar 14 23:59:59 PDT
    const sunday = await day("2027-03-14", 81, "2027-03-20T00:00:00Z");
    expect([loads(sunday.current), loads(sunday.previous)]).toEqual([2, 1]);
    // Noon on the day after a 23-hour day: yesterday counts to its own noon, PDT.
    await add("2027-03-14T18:59:00Z", { name: "puzzle_load", n: 81, id: "b" });
    await add("2027-03-14T19:01:00Z", { name: "puzzle_load", n: 81, id: "b" });
    expect(loads((await day("2027-03-15", 82, "2027-03-15T19:00:00Z")).previous)).toBe(2);
  });

  it("answers zeros for a quiet day, and nothing for Day 1's day before or deleted events", async () => {
    const quiet = await day("2026-12-29", 6, "2026-12-29T21:30:00Z");
    expect(quiet.current).toEqual({ puzzles: [], visits: 0, dayCompletes: 0, shares: 0, randomLoads: 0, randomFinishes: 0 });
    expect((await day("2026-12-24", 1, "2026-12-29T21:30:00Z")).previous).toBeNull();
    const now = "2027-03-29T12:00:00Z"; // 90 days back is 04:00 on Dec 29 in Seattle
    expect(await day("2026-12-31", 8, now)).toMatchObject({ current: { shares: 0 }, previous: { shares: 0 } });
    expect(await day("2026-12-30", 7, now)).toMatchObject({ current: { shares: 0 }, previous: null });
    expect(await day("2026-12-29", 6, now)).toMatchObject({ current: null, previous: null });
  });

  it("refuses a day that hasn't come, and anything malformed", async () => {
    const now = "2026-12-30T07:59:00Z"; // still Dec 29 in Seattle
    await expect(day("2026-12-30", 7, now)).rejects.toThrow("Bad day");
    await expect(day("2026-12-29", 0, now)).rejects.toThrow("Bad day");
    await expect(day("2026-12-29", 6, now, "local")).rejects.toThrow("Bad day");
  });

  it("lets in devs and the service key only, and hides the inner function from everyone", async () => {
    const ask = "select public.admin_day('2026-12-25', 2, 'production')";
    await db.exec("set role authenticated");
    await expect(db.query(ask)).rejects.toThrow("Admins only");
    await db.exec("set test.dev = 'yes'");
    await expect(db.query(ask)).resolves.toBeTruthy();
    await db.exec("reset test.dev; reset role; set role service_role; set test.role = 'service_role'");
    await expect(db.query(ask)).resolves.toBeTruthy();
    for (const role of ["anon", "authenticated", "service_role"]) {
      await db.exec(`reset role; set role ${role}`);
      await expect(db.query("select public.admin_day_at('2026-12-25', 2, 'production', now())")).rejects.toThrow(/permission denied/);
    }
    await db.exec("reset role; set role anon");
    await expect(db.query(ask)).rejects.toThrow(/permission denied/);
  });
});
