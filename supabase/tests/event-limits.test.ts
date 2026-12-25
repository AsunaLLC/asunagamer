import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const sql = (name: string) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8");
const db = new PGlite();

const event = (env = "production") => ({ env, name: "visit", page: "landing", props: {} });
const log = async (events: unknown) =>
  (await db.query<{ kept: number }>("select public.log_events($1::jsonb) as kept", [JSON.stringify(events)])).rows[0]!.kept;

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.role() returns text language sql stable
      as $$ select current_setting('role', true) $$;
    grant usage on schema auth to anon, authenticated, service_role;
    create schema cron;
    create table cron.jobs (name text, schedule text, command text);
    create table cron.job (jobid bigint, jobname text);
    create table cron.job_run_details (jobid bigint, start_time timestamptz, status text);
    create function cron.schedule(name text, schedule text, command text) returns bigint language sql
      as $$ insert into cron.jobs values (name, schedule, command) returning 1 $$;
    create function public.is_dev() returns boolean language sql stable
      as $$ select coalesce(current_setting('test.admin', true), '') = 'on' $$;
    grant usage on schema public to anon, authenticated;
    grant usage on schema cron to anon, authenticated;
  `);
  await db.exec(sql("20261220000000_events.sql").replace("create extension if not exists pg_cron;", ""));
  await db.exec(sql("20261224120000_event_limits.sql"));
  await db.exec(sql("20261225020000_fix_event_rollup.sql"));
  await db.exec(sql("20261225030000_event_storage.sql"));
  await db.exec("grant select on public.events to anon, authenticated;");
});

beforeEach(async () => {
  await db.exec(`
    reset role;
    truncate public.events restart identity;
    truncate public.event_daily;
    update public.event_ingest_limits set
      hour_start = date_trunc('hour', now()), hour_kept = 0,
      day_start = (now() at time zone 'UTC')::date, day_kept = 0,
      rejected_total = 0, last_rejected_at = null, last_rejected_reason = null,
      storage_limit = 104857600, storage_bytes = 0, storage_checked_at = null,
      storage_rejected_total = 0, storage_last_rejected_at = null;
  `);
});

afterAll(async () => db.close());

describe("anonymous usage limits", () => {
  it("keeps valid events and skips malformed notes without affecting play or quota", async () => {
    expect(await log([event(), { env: "production", name: "invalid" }, { ...event(), props: [] }, event("staging")])).toBe(2);
    expect((await db.query("select count(*)::int as n from public.events")).rows).toEqual([{ n: 2 }]);
    expect((await db.query("select hour_kept, day_kept from public.event_ingest_limits")).rows).toEqual([{ hour_kept: 2, day_kept: 2 }]);
  });

  it("rejects oversized calls and does not count them as stored events", async () => {
    expect(await log(null)).toBe(0);
    expect(await log({})).toBe(0);
    expect(await log(Array.from({ length: 26 }, () => event()))).toBe(0);
    expect(await log([{ ...event(), props: { message: "x".repeat(17000) } }])).toBe(0);
    expect((await db.query("select day_kept, rejected_total from public.event_ingest_limits")).rows).toEqual([{ day_kept: 0, rejected_total: 0 }]);
  });

  it("enforces the hourly and daily limits across all environments", async () => {
    await db.exec("update public.event_ingest_limits set hour_kept = 99999");
    expect(await log([event(), event("staging"), event()])).toBe(1);
    expect((await db.query("select hour_kept, day_kept, rejected_total, last_rejected_reason from public.event_ingest_limits")).rows)
      .toEqual([{ hour_kept: 100000, day_kept: 1, rejected_total: 2, last_rejected_reason: "hour limit" }]);
    expect(await log([event()])).toBe(0);
    await db.exec("update public.event_ingest_limits set hour_kept = 0, day_kept = 249999");
    expect(await log([event(), event("staging")])).toBe(1);
    expect((await db.query("select day_kept, rejected_total, last_rejected_reason from public.event_ingest_limits")).rows)
      .toEqual([{ day_kept: 250000, rejected_total: 4, last_rejected_reason: "day limit" }]);
  });

  it("resets counters in new windows without clearing visibility of rejections", async () => {
    await db.exec(`update public.event_ingest_limits set hour_start = now() - interval '2 hours', hour_kept = 100000,
      day_start = (now() at time zone 'UTC')::date - 1, day_kept = 250000,
      rejected_total = 3, last_rejected_at = now() - interval '1 day', last_rejected_reason = 'day limit'`);
    expect(await log([event()])).toBe(1);
    expect((await db.query("select hour_kept, day_kept, rejected_total from public.event_ingest_limits")).rows)
      .toEqual([{ hour_kept: 1, day_kept: 1, rejected_total: 3 }]);
  });

  it("allows guests to send but not read events or quota rows; only admins see status", async () => {
    await db.exec("set role anon");
    expect(await log([event()])).toBe(1);
    expect((await db.query("select count(*)::int as n from public.events")).rows).toEqual([{ n: 0 }]);
    await expect(db.query("select * from public.event_ingest_limits")).rejects.toThrow();
    await expect(db.query("select public.event_ingest_status()")).rejects.toThrow();
    await db.exec("reset role; set role authenticated");
    await expect(db.query("select public.event_ingest_status()")).rejects.toThrow("Admins only");
    await db.exec("set test.admin = 'on'");
    expect((await db.query("select public.event_ingest_status() as status")).rows[0]).toMatchObject({
      status: { hourLimit: 100000, dayLimit: 250000, hourKept: 1, dayKept: 1, rejectedTotal: 0 },
    });
    await db.exec("reset role; reset test.admin; set role service_role");
    expect((await db.query("select public.event_ingest_status() as status")).rows[0]).toMatchObject({
      status: { hourLimit: 100000, dayLimit: 250000, hourKept: 1, dayKept: 1, rejectedTotal: 0 },
    });
  });

  it("measures the table and indexes; a representative event uses a few hundred physical bytes", async () => {
    const size = async () => (await db.query<{ n: number }>("select pg_total_relation_size('public.events')::int as n")).rows[0]!.n;
    const before = await size();
    const representative = { env: "production", name: "puzzle_finish", page: "play", mode: "daily", puzzleNumber: 123, slot: 2,
      gameId: "common-thread", puzzleId: "common-thread@2026-12-24T00:00:00Z",
      props: { outcome: "won", perfect: false, score: 80, tries: 2, maxTries: 6 } };
    expect(await log(Array.from({ length: 25 }, () => representative))).toBe(25);
    for (let i = 0; i < 39; i++) {
      await db.exec(`insert into public.events (env,name,page,mode,puzzle_number,slot,game_id,puzzle_id,props)
        select env,name,page,mode,puzzle_number,slot,game_id,puzzle_id,props from public.events limit 25`);
    }
    const delta = (await size()) - before;
    const bytesPerEvent = delta / 1000;
    if (process.env.EVENT_SIZE_AUDIT) console.log({ before, delta, bytesPerEvent });
    expect(bytesPerEvent).toBeGreaterThan(150);
    expect(bytesPerEvent).toBeLessThan(900);
  });

  it("refuses physical capacity separately, exposes it only to admins and resumes when room is available", async () => {
    await db.exec("set role anon");
    await db.exec("reset role; update public.event_ingest_limits set storage_limit = 1; set role anon");
    expect(await log([event(), event()])).toBe(0);
    expect((await db.query("select count(*)::int as n from public.events")).rows).toEqual([{ n: 0 }]);
    await db.exec("reset role; set test.admin = 'on'");
    expect((await db.query("select public.event_ingest_status() as status")).rows[0]).toMatchObject({
      status: { storageLimit: 1, storageFull: true, storageRejectedTotal: 2, storageReason: "storage limit", rejectedTotal: 2 },
    });
    await db.exec("reset test.admin; update public.event_ingest_limits set storage_limit = 104857600; set role anon");
    expect(await log([event()])).toBe(1);
    await db.exec("reset role; set test.admin = 'on'");
    expect((await db.query("select public.event_ingest_status() as status")).rows[0]).toMatchObject({
      status: { storageFull: false, storageReason: null, storageRejectedTotal: 2 },
    });
  });

  it("rolls up today and removes 90-day-old events even while the storage cap is full", async () => {
    await log([{ env: "production", name: "puzzle_finish", page: "play", props: { outcome: "won", perfect: true, score: 100 } }]);
    await log([event()]);
    await db.exec(`update public.events set at = now() - interval '91 days' where name = 'visit';
      update public.event_ingest_limits set storage_limit = 1;`);
    expect(await log([event()])).toBe(0);
    await db.exec("select public.rollup_events()");
    expect((await db.query("select count(*)::int as n from public.events where name = 'visit'")).rows).toEqual([{ n: 0 }]);
    expect((await db.query(`select n::int, wins::int, perfects::int, score_sum::int from public.event_daily
      where name = 'puzzle_finish' and env = 'production'`)).rows).toEqual([{ n: 1, wins: 1, perfects: 1, score_sum: 100 }]);
    expect((await db.query("select storage_checked_at from public.event_ingest_limits")).rows).toEqual([{ storage_checked_at: null }]);
    await db.exec("update public.event_ingest_limits set storage_limit = 104857600");
    expect(await log([event()])).toBe(1);
  });

  it("keeps the rollup's Seattle midnight boundary when the storage cap is in place", async () => {
    await log([event()]);
    await db.exec(`insert into public.events (at,env,name,page,props)
      select ((now() at time zone 'America/Los_Angeles')::date - 1)::timestamp at time zone 'America/Los_Angeles'
        + interval '1 minute', 'production', 'visit', 'landing', '{}'::jsonb;`);
    await db.exec("select public.rollup_events(); select public.rollup_events()");
    expect((await db.query("select n::int from public.event_daily where name = 'visit' order by day")).rows).toEqual([{ n: 1 }, { n: 1 }]);
  });

  it("compacts a full table after cleanup and can accept notes again without touching daily totals", async () => {
    await db.exec(`insert into public.events (at,env,name,page,mode,puzzle_number,slot,game_id,puzzle_id,props)
      select case when n <= 900 then now() - interval '91 days' else now() end, 'production', 'puzzle_finish', 'play', 'daily',
        123, 2, 'common-thread', 'common-thread@2026-12-24T00:00:00Z',
        '{"outcome":"won","perfect":false,"score":80,"tries":2,"maxTries":6}'::jsonb
      from generate_series(1,1000) n;
      update public.event_ingest_limits set storage_limit = pg_total_relation_size('public.events');`);
    const before = (await db.query<{ n: number }>("select storage_limit::int as n from public.event_ingest_limits")).rows[0]!.n;
    expect(await log([event()])).toBe(0);
    await db.exec("select public.rollup_events()");
    expect((await db.query("select n::int from public.event_daily where name = 'puzzle_finish'")).rows).toEqual([{ n: 100 }]);
    await db.exec("vacuum (full, analyze) public.events");
    const after = (await db.query<{ n: number }>("select pg_total_relation_size('public.events')::int as n")).rows[0]!.n;
    expect(after).toBeLessThan(before);
    expect(await log([event()])).toBe(1);
    expect((await db.query("select schedule, command from cron.jobs where name = 'compact-events'")).rows)
      .toEqual([{ schedule: "17 4 * * *", command: "vacuum (full, analyze) public.events" }]);
  });
});
