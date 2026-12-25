import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const sql = (name: string) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8");
const db = new PGlite();

const HOUR = 3_600_000;
const addEvents = async (...at: string[]) => {
  for (const t of at) await db.query("insert into public.events (at, env, name, page) values ($1, 'production', 'visit', 'landing')", [t]);
};
/** Runs the hourly job at :07 every hour from `from` to `to`, as pg_cron does. */
const runHourly = async (from: string, to: string) => {
  for (let t = Date.parse(from); t <= Date.parse(to); t += HOUR) {
    await db.query("select public.rollup_events_at($1)", [new Date(t).toISOString()]);
  }
};
const daily = async () =>
  Object.fromEntries(
    (await db.query<{ day: string; n: number }>("select day::text as day, n from public.event_daily order by day")).rows.map((r) => [r.day, r.n]),
  );

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.role() returns text language sql stable as $$ select current_setting('role', true) $$;
    create schema cron;
    create table cron.job (jobid bigserial primary key, jobname text, schedule text, command text);
    create table cron.job_run_details (runid bigserial primary key, jobid bigint, status text, start_time timestamptz);
    create function cron.schedule(text, text, text) returns bigint language sql
      as 'insert into cron.job (jobname, schedule, command) values ($1, $2, $3) returning jobid';
    grant usage on schema public to anon, authenticated;
  `);
  await db.exec(sql("20261220000000_events.sql").replace("create extension if not exists pg_cron;", ""));
  await db.exec(sql("20261225020000_fix_event_rollup.sql"));
});

beforeEach(async () => {
  await db.exec("reset role; truncate public.events, public.event_daily, cron.job_run_details;");
});

afterAll(async () => db.close());

describe("rollup_events", () => {
  it("leaves finished days alone, so a day with totals no longer breaks the run", async () => {
    // Production's failure: the 21st already had totals, then the run on the 23rd re-inserted its afternoon.
    await addEvents("2027-01-21T22:00:00Z", "2027-01-22T12:00:00Z", "2027-01-23T09:00:00Z");
    await db.exec("insert into public.event_daily (day, env, name, page, mode, game_id, n, wins, perfects, score_sum, ms_sum) values ('2027-01-21', 'production', 'visit', 'landing', '', '', 5, 0, 0, 0, 0)");
    await db.query("select public.rollup_events_at($1)", ["2027-01-23T10:07:00Z"]);
    await db.query("select public.rollup_events_at($1)", ["2027-01-23T11:07:00Z"]);
    expect(await daily()).toEqual({ "2027-01-21": 5, "2027-01-22": 1, "2027-01-23": 1 });
  });

  it("splits days at Seattle midnight", async () => {
    // 2027-01-20 23:59:59 PST, then 2027-01-21 00:00 PST.
    await addEvents("2027-01-21T07:59:59Z", "2027-01-21T08:00:00Z", "2027-01-22T07:59:59Z", "2027-01-22T08:00:00Z");
    await runHourly("2027-01-20T08:07:00Z", "2027-01-24T08:07:00Z");
    expect(await daily()).toEqual({ "2027-01-20": 1, "2027-01-21": 2, "2027-01-22": 1 });
  });

  it("counts the 23-hour day when the clocks go forward", async () => {
    await addEvents(
      "2027-03-14T07:59:59Z", // Mar 13 23:59:59 PST
      "2027-03-14T08:00:00Z", // Mar 14 00:00 PST
      "2027-03-14T09:59:59Z", // Mar 14 01:59:59 PST
      "2027-03-14T10:00:00Z", // Mar 14 03:00 PDT
      "2027-03-15T06:59:59Z", // Mar 14 23:59:59 PDT
      "2027-03-15T07:00:00Z", // Mar 15 00:00 PDT
    );
    await runHourly("2027-03-12T08:07:00Z", "2027-03-17T07:07:00Z");
    expect(await daily()).toEqual({ "2027-03-13": 1, "2027-03-14": 4, "2027-03-15": 1 });
  });

  it("counts the 25-hour day when the clocks go back", async () => {
    await addEvents(
      "2027-11-07T06:59:59Z", // Nov 6 23:59:59 PDT
      "2027-11-07T07:00:00Z", // Nov 7 00:00 PDT
      "2027-11-07T08:30:00Z", // Nov 7 01:30 PDT
      "2027-11-07T09:30:00Z", // Nov 7 01:30 PST, the hour again
      "2027-11-08T07:59:59Z", // Nov 7 23:59:59 PST
      "2027-11-08T08:00:00Z", // Nov 8 00:00 PST
    );
    await runHourly("2027-11-05T07:07:00Z", "2027-11-10T08:07:00Z");
    expect(await daily()).toEqual({ "2027-11-06": 1, "2027-11-07": 4, "2027-11-08": 1 });
  });

  it("still drops raw events after 90 days", async () => {
    await addEvents("2027-01-01T12:00:00Z", "2027-03-30T12:00:00Z");
    await db.query("select public.rollup_events_at($1)", ["2027-04-02T12:07:00Z"]);
    expect((await db.query<{ n: number }>("select count(*)::int as n from public.events")).rows).toEqual([{ n: 1 }]);
  });
});

describe("rollup_health", () => {
  it("tells a guest when the rollup last ran, how it went and when it last worked", async () => {
    await db.exec(`
      insert into cron.job_run_details (jobid, status, start_time)
      select jobid, s, t from cron.job, (values
        ('succeeded', timestamptz '2027-01-01T05:07:00Z'),
        ('failed',    timestamptz '2027-01-01T06:07:00Z'),
        ('running',   timestamptz '2027-01-01T07:07:00Z')) v(s, t)
      where jobname = 'rollup-events';
      set role anon;
    `);
    const { rows } = await db.query<{ h: Record<string, string> }>("select public.rollup_health() as h");
    expect(rows[0]!.h).toEqual({
      lastRunAt: "2027-01-01T06:07:00+00:00",
      lastStatus: "failed",
      lastSuccessAt: "2027-01-01T05:07:00+00:00",
    });
    await expect(db.query("select public.rollup_events_at(now())")).rejects.toThrow(/permission denied/);
    await expect(db.query("select public.rollup_events()")).rejects.toThrow(/permission denied/);
  });
});
