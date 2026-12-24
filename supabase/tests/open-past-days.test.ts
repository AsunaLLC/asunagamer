import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dayKey } from "../../scripts/backup-day";

const sql = (name: string) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8");
const db = new PGlite({ extensions: { pgcrypto } });
const PLAYER = "00000000-0000-4000-8000-000000000001";
const SECRET = "a test secret that is long enough";
const HOUR = 3_600_000;

/** Send a result as the player's browser would: every field is the browser's word. */
const merge = (completedAt = new Date().toISOString()) =>
  db.query("select public.merge_results($1::jsonb)", [JSON.stringify([{
    puzzle_id: "fat-cat", game_id: "fat-cat", puzzle_number: 1, slot: 1, game_title: "Fat Cat", outcome: "won",
    tries: 1, max_tries: 3, share_body: "x", completed_at: completedAt,
  }])]);

/** Would the player get the day that was free from `from` to `until` (hours from now)? */
const canOpen = async (from: number, until: number, ids = ["fat-cat", "ranked"]) =>
  (await db.query<{ ok: boolean }>("select public.can_open_day($1, $2, $3) as ok", [
    ids, new Date(Date.now() + from * HOUR).toISOString(), new Date(Date.now() + until * HOUR).toISOString(),
  ])).rows[0]!.ok;

const premium = (on: boolean) => db.query("select set_config('test.premium', $1, false)", [on ? "on" : "off"]);

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema extensions; create schema vault;
    create extension pgcrypto schema extensions;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select '${PLAYER}'::uuid $$;
    create function public.is_premium() returns boolean language sql stable
      as $$ select coalesce(current_setting('test.premium', true), '') = 'on' $$;
    create table vault.decrypted_secrets (name text, decrypted_secret text);
    insert into vault.decrypted_secrets values ('day_key_secret', '${SECRET}');
    insert into auth.users values ('${PLAYER}');
  `);
  for (const name of ["20261216000000_results.sql", "20261217000000_results_by_puzzle.sql", "20261224130000_open_past_days.sql", "20261225000000_day_keys_by_date.sql"]) await db.exec(sql(name));
});

beforeEach(async () => {
  await db.exec("truncate public.results");
  await premium(false);
});

describe("can_open_day", () => {
  it("opens a day whose result arrived while it was free, and no other day", async () => {
    await merge();
    expect(await canOpen(-12, 12)).toBe(true);
    expect(await canOpen(-12, 12, ["ranked"])).toBe(false);
  });

  it("ignores a result sent after the day ended, whatever date it claims", async () => {
    await merge(new Date(Date.now() - 36 * HOUR).toISOString());
    await merge(new Date(Date.now() - 40 * HOUR).toISOString()); // an "earlier finish" replaces the row, not its proof
    expect(await canOpen(-48, -24)).toBe(false);
  });

  it("opens everything with Premium, and keeps what was finished with it", async () => {
    expect(await canOpen(-48, -24)).toBe(false);
    await merge(); // before subscribing: proves nothing about that day
    await premium(true);
    expect(await canOpen(-48, -24)).toBe(true);
    await merge();
    await premium(false);
    expect(await canOpen(-48, -24)).toBe(true);
    expect(await canOpen(-48, -24, ["ranked"])).toBe(false);
  });
});

it("free_day_key gives today's key, the one backups are encrypted with, and no other day's", async () => {
  const seattle = (daysFromNow: number) => new Date(Date.now() + daysFromNow * 24 * HOUR).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const key = async (date: string) => (await db.query<{ key: string | null }>("select public.free_day_key($1) as key", [date])).rows[0]!.key;
  expect(await key(seattle(0))).toBe(dayKey(seattle(0), SECRET).toString("base64"));
  expect(await key(seattle(-2))).toBeNull();
  expect(await key(seattle(2))).toBeNull();
});
