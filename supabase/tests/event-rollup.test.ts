import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const sql = (name: string) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8");
const db = new PGlite();

// Seattle midnight `daysAgo` days back, plus `hours`.
const seattle = (daysAgo: number, hours: number) =>
  `(((now() at time zone 'America/Los_Angeles')::date - ${daysAgo})::timestamp + interval '${hours} hours') at time zone 'America/Los_Angeles'`;
const daily = async () =>
  (await db.query<{ ago: number; n: number }>(
    `select ((now() at time zone 'America/Los_Angeles')::date - day)::int as ago, n
       from public.event_daily order by day`,
  )).rows;

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.role() returns text language sql stable as $$ select current_setting('role', true) $$;
    create schema cron;
    create function cron.schedule(text, text, text) returns bigint language sql as 'select 1';
  `);
  await db.exec(sql("20261220000000_events.sql").replace("create extension if not exists pg_cron;", ""));
  await db.exec(sql("20261225010000_fix_event_rollup.sql"));
});

afterAll(async () => db.close());

describe("rollup_events", () => {
  it("rebuilds only yesterday and today, and keeps running when earlier days already have totals", async () => {
    await db.exec(`
      insert into public.events (at, env, name, page) values
        (${seattle(2, 20)}, 'production', 'visit', 'landing'),
        (${seattle(1, 1)}, 'production', 'visit', 'landing'),
        (${seattle(1, 23)}, 'production', 'visit', 'landing'),
        (${seattle(0, 0.01)}, 'production', 'visit', 'landing');
      insert into public.event_daily (day, env, name, page, mode, game_id, n, wins, perfects, score_sum, ms_sum)
      values ((now() at time zone 'America/Los_Angeles')::date - 2, 'production', 'visit', 'landing', '', '', 5, 0, 0, 0, 0);
    `);
    await db.exec("select public.rollup_events()");
    await db.exec("select public.rollup_events()");
    expect(await daily()).toEqual([{ ago: 2, n: 5 }, { ago: 1, n: 2 }, { ago: 0, n: 1 }]);
  });
});
