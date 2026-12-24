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
    create function cron.schedule(text, text, text) returns bigint language sql as 'select 1';
    create function public.is_dev() returns boolean language sql stable
      as $$ select coalesce(current_setting('test.admin', true), '') = 'on' $$;
    grant usage on schema public to anon, authenticated;
    grant usage on schema cron to anon, authenticated;
  `);
  await db.exec(sql("20261220000000_events.sql").replace("create extension if not exists pg_cron;", ""));
  await db.exec(sql("20261224120000_event_limits.sql"));
  await db.exec("grant select on public.events to anon, authenticated;");
});

beforeEach(async () => {
  await db.exec(`
    reset role;
    truncate public.events restart identity;
    update public.event_ingest_limits set
      hour_start = date_trunc('hour', now()), hour_kept = 0,
      day_start = (now() at time zone 'UTC')::date, day_kept = 0,
      rejected_total = 0, last_rejected_at = null, last_rejected_reason = null;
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
});
