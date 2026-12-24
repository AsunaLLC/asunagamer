"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount } from "@/lib/account";
import { fetchDashboard, fetchEventIngestStatus, fetchPayments, fetchTraffic, NotAdminError } from "@/lib/admin";
import {
  change,
  compact,
  type Dashboard,
  daysBetween,
  type Deployment,
  type EventIngestStatus,
  formatMoney,
  formatMoneyMap,
  gameFlags,
  type Kpi,
  type Payments,
  type PayMode,
  percent,
  RANGES,
  type RangeDays,
  shortDay,
  type SiteTraffic,
} from "@/lib/admin-data";
import { fetchLevelCatalog } from "@/lib/cdn";
import { useDev } from "@/lib/dev";
import { AccountButton } from "../AccountButton";
import { Wordmark } from "../Mascot";
import { BarList, ColumnChart, LineChart } from "./Charts";

const REPO = "https://github.com/AsunaLLC/asunagamer";

type Load<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };

const PAGE_NAMES: Record<string, string> = {
  landing: "Home",
  play: "Today's puzzles",
  spin: "Random game",
  games: "All days",
  auth: "Sign-in",
  other: "Other pages",
};

const ERROR_NAMES: Record<string, string> = {
  game: "Game",
  manifest: "Puzzle files",
  script: "Page script",
  promise: "Page promise",
  save: "Saving",
  sync: "Account sync",
  checkout: "Checkout",
  sign_in: "Sign-in",
  unknown: "Unknown",
};

function ms(v: number): string {
  return v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`;
}

function mib(v: number): string {
  return `${(v / 1024 / 1024).toFixed(1)} MiB`;
}

/** Marks a number as sandbox money. */
function TestTag() {
  return <span className="admin-flag">Test</span>;
}

function Tile({ label, value, kpi, sub, test }: { label: string; value: string; kpi?: Kpi; sub?: string; test?: boolean }) {
  const delta = kpi ? change(kpi) : null;
  return (
    <div className="admin-tile">
      <span className="admin-tile-label">
        {label}
        {test && <TestTag />}
      </span>
      <span className="admin-tile-value">{value}</span>
      {kpi && (
        <span className="admin-tile-sub">
          {delta === null
            ? kpi.previous === 0
              ? "None the period before"
              : ""
            : `${delta > 0 ? "Up" : delta < 0 ? "Down" : "Same as"} ${delta === 0 ? "" : `${Math.abs(delta)}% vs `}the period before`}
        </span>
      )}
      {sub && <span className="admin-tile-sub">{sub}</span>}
    </div>
  );
}

function Section({ id, title, children, note }: { id: string; title: string; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <section className="admin-section" aria-labelledby={id}>
      <div className="admin-section-head">
        <h2 id={id}>{title}</h2>
        {note && <p className="admin-section-note">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Unavailable({ message }: { message: string }) {
  return (
    <p className="admin-unavailable" role="status">
      {message}
    </p>
  );
}

function Overview({ d, mode, payments }: { d: Dashboard; mode: PayMode; payments: Load<Payments> }) {
  const subs = payments.status === "ready" ? payments.data.subscriptions : null;
  const revenue = payments.status === "ready" ? payments.data.revenue : null;
  const test = mode === "test";
  const missing = payments.status === "loading" ? "…" : "–";
  return (
    <Section id="admin-overview" title="Overview">
      <div className="admin-tiles">
        <Tile label="Visits" value={compact(d.kpis.visits.current)} kpi={d.kpis.visits} />
        <Tile label="Puzzles finished" value={compact(d.kpis.finishes.current)} kpi={d.kpis.finishes} />
        <Tile label="Days finished" value={compact(d.kpis.dayCompletes.current)} kpi={d.kpis.dayCompletes} />
        <Tile label="New accounts" value={compact(d.kpis.signups.current)} kpi={d.kpis.signups} />
        <Tile label="Shares" value={compact(d.kpis.shares.current)} kpi={d.kpis.shares} />
        <Tile label="Errors" value={compact(d.kpis.errors.current)} kpi={d.kpis.errors} />
        <Tile label="Accounts" value={compact(d.accounts.total)} sub="In all, including the team's" />
        <Tile
          label="Active Premium"
          test={test}
          value={subs?.ok ? compact(subs.active + subs.trialing) : missing}
          sub={subs?.ok ? "Subscriptions in Stripe" : subs?.error}
        />
        <Tile
          label="Monthly recurring revenue"
          test={test}
          value={subs?.ok ? formatMoneyMap(subs.mrr) : missing}
          sub={subs?.ok ? (test ? "Stripe test mode" : "Live Stripe") : subs?.error}
        />
        <Tile
          label="Revenue in range"
          test={test}
          value={revenue?.ok ? formatMoneyMap(revenue.paid) : missing}
          sub={revenue?.ok ? `${revenue.invoices} paid ${revenue.invoices === 1 ? "invoice" : "invoices"}` : revenue?.error}
        />
      </div>
    </Section>
  );
}

function Adoption({ d }: { d: Dashboard }) {
  const days = d.daily.map((r) => r.day);
  const f = d.funnel;
  return (
    <Section id="admin-adoption" title="Adoption" note="Counts are per page load and device, never per person: events carry no id.">
      <div className="admin-grid">
        <LineChart
          title="Visits"
          note="Page opens, and those from devices that had never finished a puzzle"
          days={days}
          series={[
            { name: "All visits", slot: 1, values: d.daily.map((r) => r.visits) },
            { name: "First-time devices", slot: 2, values: d.daily.map((r) => r.newVisits) },
          ]}
        />
        <LineChart
          title="Puzzles finished"
          note="Daily and random games"
          days={days}
          series={[
            { name: "Puzzles finished", slot: 1, values: d.daily.map((r) => r.finishes) },
            { name: "Days finished", slot: 3, values: d.daily.map((r) => r.dayCompletes) },
          ]}
        />
        <BarList
          title="Daily puzzle funnel"
          note="Each step as a share of loads"
          rows={[
            { label: "Loaded", value: f.loads },
            { label: "Started", value: f.starts, detail: `${percent(f.starts, f.loads) ?? 0}% of loads` },
            { label: "Finished", value: f.finishes, detail: `${percent(f.finishes, f.loads) ?? 0}% of loads` },
            { label: "Whole day done", value: f.dayCompletes },
          ]}
        />
        <BarList
          title="Visits by streak"
          note="The device's current streak when it opened the site"
          rows={d.streaks.map((s) => ({ label: s.bucket === "1" ? "1 day" : `${s.bucket} days`, value: s.visits }))}
        />
        <ColumnChart title="New accounts" days={days} series={[{ name: "New accounts", slot: 1, values: d.daily.map((r) => r.signups) }]} />
        <ColumnChart title="Checkouts started" days={days} series={[{ name: "Checkouts started", slot: 2, values: d.daily.map((r) => r.checkoutStarts) }]} />
      </div>
    </Section>
  );
}

function Revenue({ mode, payments }: { mode: PayMode; payments: Load<Payments> }) {
  const test = mode === "test";
  const title = test ? "Revenue (test money)" : "Revenue";
  if (payments.status === "loading") return <Section id="admin-revenue" title={title}><p className="admin-loading">Asking Stripe…</p></Section>;
  if (payments.status === "error") return <Section id="admin-revenue" title={title}><Unavailable message={payments.message} /></Section>;
  const { subscriptions: subs, revenue, range } = payments.data;
  const days = daysBetween(range.from, range.to);
  // One chart per currency, so their amounts are never added or drawn on one scale.
  const paid = revenue.ok ? Object.keys(revenue.paid).sort() : [];
  const currencies = paid.length > 0 ? paid : ["usd"];
  const cents = new Map(revenue.ok ? revenue.daily.map((r) => [`${r.day} ${r.currency}`, r.cents]) : []);
  return (
    <Section
      id="admin-revenue"
      title={title}
      note={`From ${test ? "the Stripe sandbox" : "Stripe"}, before refunds, tax and Stripe's fees come out. Sales abroad count in US dollars, whatever the buyer paid in. Monthly recurring revenue counts active subscriptions at their list price.`}
    >
      {subs.ok ? (
        <div className="admin-tiles">
          <Tile label="Monthly recurring revenue" test={test} value={formatMoneyMap(subs.mrr)} sub={subs.unpriced ? `${subs.unpriced} without a readable price` : undefined} />
          <Tile label="Active subscriptions" test={test} value={compact(subs.active)} sub={`${subs.trialing} trialing`} />
          <Tile label="Past due" test={test} value={compact(subs.pastDue)} />
          <Tile label="Ended in range" test={test} value={compact(subs.ended)} />
        </div>
      ) : (
        <Unavailable message={subs.error} />
      )}
      {revenue.ok ? (
        currencies.map((currency) => (
          <ColumnChart
            key={currency}
            title={`${test ? "Test money paid" : "Paid"} per day in ${currency.toUpperCase()} (UTC)`}
            days={days}
            series={[{ name: "Paid", slot: 1, values: days.map((day) => cents.get(`${day} ${currency}`) ?? 0) }]}
            format={(v) => formatMoney(v, currency)}
            axisFormat={(v) => formatMoney(v, currency)}
          />
        ))
      ) : (
        (subs.ok || subs.error !== revenue.error) && <Unavailable message={revenue.error} />
      )}
    </Section>
  );
}

function Games({ d, titles }: { d: Dashboard; titles: Map<string, string> }) {
  return (
    <Section id="admin-games" title="Games" note="Win rate and scores are per finish. Load times are from the frame starting to the game being ready.">
      {d.games.length === 0 ? (
        <p className="viz-empty">No plays in this range yet.</p>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Game</th>
                <th scope="col">Loads</th>
                <th scope="col">Started</th>
                <th scope="col">Finished</th>
                <th scope="col">Win rate</th>
                <th scope="col">Average score</th>
                <th scope="col">Purrfect</th>
                <th scope="col">Load (median / slowest 5%)</th>
                <th scope="col">Errors</th>
                <th scope="col">Feedback</th>
                <th scope="col">Check</th>
              </tr>
            </thead>
            <tbody>
              {d.games.map((g) => {
                const flags = gameFlags(g);
                const win = percent(g.wins, g.finishes);
                const perfect = percent(g.perfects, g.finishes);
                return (
                  <tr key={`${g.gameId}:${g.mode}`}>
                    <th scope="row">
                      {titles.get(g.gameId) ?? g.gameId}
                      <span className="admin-mode">{g.mode === "daily" ? "Daily" : "Random"}</span>
                    </th>
                    <td>{compact(g.loads)}</td>
                    <td>{compact(g.starts)}</td>
                    <td>{compact(g.finishes)}</td>
                    <td>{win === null ? "–" : `${win}%`}</td>
                    <td>{g.avgScore === null ? "–" : g.avgScore}</td>
                    <td>{perfect === null ? "–" : `${perfect}%`}</td>
                    <td>{g.loadP50 === null ? "–" : `${ms(g.loadP50)} / ${ms(g.loadP95 ?? g.loadP50)}`}</td>
                    <td>{compact(g.errors)}</td>
                    <td>{g.feedback ? `${g.feedback}${g.cutVotes ? ` (${g.cutVotes} cut)` : ""}` : "–"}</td>
                    <td>
                      {flags.length === 0 ? (
                        <span className="muted">Fine</span>
                      ) : (
                        <ul className="admin-flags">
                          {flags.map((f) => (
                            <li key={f.label} className="admin-flag" title={f.why}>
                              <span className="admin-flag-icon" aria-hidden="true">!</span>
                              {f.label}
                              <span className="visually-hidden">: {f.why}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function Traffic({ d, site }: { d: Dashboard; site: Load<SiteTraffic> }) {
  const cf = site.status === "ready" ? site.data.traffic : null;
  const visits = d.kpis.visits.current;
  return (
    <Section id="admin-traffic" title="Traffic" note="Cloudflare Web Analytics counts every visitor on purrhaps.io (UTC days). Our own events add where visits came from inside the site.">
      {site.status === "loading" && <p className="admin-loading">Asking Cloudflare…</p>}
      {site.status === "error" && <Unavailable message={site.message} />}
      {cf && !cf.ok && <Unavailable message={cf.error} />}
      {cf?.ok && (
        <div className="admin-grid">
          <LineChart
            title="Visitors (Cloudflare)"
            days={daysBetween(site.status === "ready" ? site.data.range.from : d.range.from, site.status === "ready" ? site.data.range.to : d.range.to)}
            series={(() => {
              const range = site.status === "ready" ? daysBetween(site.data.range.from, site.data.range.to) : [];
              const byDay = new Map(cf.daily.map((r) => [r.day, r]));
              return [
                { name: "Visits", slot: 1 as const, values: range.map((day) => byDay.get(day)?.visits ?? 0) },
                { name: "Page views", slot: 2 as const, values: range.map((day) => byDay.get(day)?.pageViews ?? 0) },
              ];
            })()}
          />
          <BarList title="Referring sites (Cloudflare)" rows={cf.referrers.map((r) => ({ label: r.name || "Direct or unknown", value: r.visits }))} />
          <BarList title="Countries" rows={cf.countries.map((r) => ({ label: r.name || "Unknown", value: r.visits }))} />
          <BarList title="Top pages" note="Page views" rows={cf.paths.map((r) => ({ label: r.name || "/", value: r.pageViews }))} />
          <BarList title="Devices" rows={cf.devices.map((r) => ({ label: r.name || "Unknown", value: r.visits }))} />
        </div>
      )}
      <div className="admin-grid">
        <BarList title="Pages opened (our events)" rows={d.traffic.pages.map((p) => ({ label: PAGE_NAMES[p.page] ?? p.page, value: p.visits }))} />
        <BarList title="Referring sites (our events)" rows={d.traffic.referrers.map((r) => ({ label: r.host || "Direct or unknown", value: r.visits }))} />
        <div className="admin-tiles admin-tiles-tight">
          <Tile label="Opened from the home screen" value={`${percent(d.traffic.standalone, visits) ?? 0}%`} sub={`${compact(d.traffic.standalone)} of ${compact(visits)} visits`} />
        </div>
      </div>
    </Section>
  );
}

function Health({ d, titles, ingest }: { d: Dashboard; titles: Map<string, string>; ingest: Load<EventIngestStatus> }) {
  const days = d.daily.map((r) => r.day);
  return (
    <Section
      id="admin-health"
      title="Health"
      note={
        <>
          Checks after every deploy: <a href={`${REPO}/actions/workflows/health.yml`}>health check</a>,{" "}
          <a href={`${REPO}/actions/workflows/production.yml`}>production deploys</a>,{" "}
          <a href={`${REPO}/actions/workflows/staging.yml`}>staging deploys</a>.
        </>
      }
    >
      {ingest.status === "ready" && ingest.data.rejectedTotal > 0 && (
        <p className="admin-unavailable" role="status">
          This project’s usage limits dropped {compact(ingest.data.rejectedTotal)} anonymous event attempts. Counts may be incomplete.
          {ingest.data.lastRejectedAt && ` Last: ${new Date(ingest.data.lastRejectedAt).toLocaleString("en-US")}${ingest.data.lastRejectedReason ? ` (${ingest.data.lastRejectedReason})` : ""}.`}
        </p>
      )}
      {ingest.status === "ready" && ingest.data.storage && (
        <p className={ingest.data.storage.full ? "admin-unavailable" : "admin-section-note"} role="status">
          Anonymous event storage: {mib(ingest.data.storage.bytes)} of {mib(ingest.data.storage.limit)}.
          {ingest.data.storage.full && " Storage limit reached; new notes are being dropped. Daily totals and play are unaffected."}
          {ingest.data.storage.rejectedTotal > 0 && ` ${compact(ingest.data.storage.rejectedTotal)} notes dropped for storage.`}
        </p>
      )}
      {ingest.status === "error" && <Unavailable message={`Usage limits: ${ingest.message}`} />}
      <div className="admin-grid">
        <ColumnChart title="Errors" days={days} series={[{ name: "Errors", slot: 2, values: d.daily.map((r) => r.errors) }]} />
        <LineChart
          title="Game load time"
          days={days}
          format={ms}
          axisFormat={ms}
          series={[
            { name: "Median", slot: 1, values: d.daily.map((r) => r.loadP50) },
            { name: "Slowest 5%", slot: 2, values: d.daily.map((r) => r.loadP95) },
          ]}
        />
        <BarList title="Errors by kind" rows={d.health.byKind.map((k) => ({ label: ERROR_NAMES[k.kind] ?? k.kind, value: k.count }))} empty="No errors" />
      </div>
      {d.health.top.length > 0 && (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <caption>Most frequent errors</caption>
            <thead>
              <tr>
                <th scope="col">Kind</th>
                <th scope="col">Message</th>
                <th scope="col">Game</th>
                <th scope="col">Count</th>
                <th scope="col">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {d.health.top.map((e, i) => (
                <tr key={i}>
                  <td>{ERROR_NAMES[e.kind] ?? e.kind}</td>
                  <td className="admin-message">{e.message || "(no message)"}</td>
                  <td>{e.gameId ? (titles.get(e.gameId) ?? e.gameId) : "–"}</td>
                  <td>{compact(e.count)}</td>
                  <td>{new Date(e.lastSeen).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

/**
 * The admin dashboard: staging only (the page checks IS_STAGING), dev accounts
 * only. The database and the Edge Function refuse everyone else; the checks
 * here only decide what to show.
 */
export function AdminDashboard() {
  const account = useAccount();
  const dev = useDev();
  const [days, setDays] = useState<RangeDays>(30);
  const [env, setEnv] = useState<Deployment>("production");
  const [rev, setRev] = useState(0);
  const [board, setBoard] = useState<Load<Dashboard>>({ status: "loading" });
  // Never remembered: the dashboard opens on live money every time.
  const [mode, setMode] = useState<PayMode>("live");
  const [site, setSite] = useState<Load<SiteTraffic>>({ status: "loading" });
  const [loadedPayments, setPayments] = useState<Load<Payments>>({ status: "loading" });
  const [ingest, setIngest] = useState<Load<EventIngestStatus>>({ status: "loading" });
  const [titles, setTitles] = useState<Map<string, string>>(new Map());
  const [denied, setDenied] = useState(false);
  const allowed = dev.status === "ready" && dev.dev;

  useEffect(() => {
    fetchLevelCatalog()
      .then((c) => setTitles(new Map(c.games.map((g) => [g.game.id, g.title]))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    setBoard({ status: "loading" });
    fetchDashboard(days, env).then(
      (data) => live && setBoard({ status: "ready", data }),
      (err: unknown) => {
        if (!live) return;
        if (err instanceof NotAdminError) setDenied(true);
        setBoard({ status: "error", message: err instanceof Error ? err.message : "Could not load the dashboard." });
      },
    );
    return () => {
      live = false;
    };
  }, [allowed, days, env, rev]);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    setSite({ status: "loading" });
    fetchTraffic(days).then(
      (data) => live && setSite({ status: "ready", data }),
      (err: unknown) => {
        if (!live) return;
        if (err instanceof NotAdminError) setDenied(true);
        setSite({ status: "error", message: err instanceof Error ? err.message : "Traffic is unavailable." });
      },
    );
    return () => {
      live = false;
    };
  }, [allowed, days, rev]);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    setPayments({ status: "loading" });
    fetchPayments(days, mode).then(
      (data) => live && setPayments({ status: "ready", data }),
      (err: unknown) => {
        if (!live) return;
        if (err instanceof NotAdminError) setDenied(true);
        setPayments({ status: "error", message: err instanceof Error ? err.message : "Payments are unavailable." });
      },
    );
    return () => {
      live = false;
    };
  }, [allowed, days, mode, rev]);

  // Between a tap and its new numbers, the old mode's must not show under the new mode's name.
  const payments: Load<Payments> =
    loadedPayments.status === "ready" && loadedPayments.data.mode !== mode ? { status: "loading" } : loadedPayments;

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    setIngest({ status: "loading" });
    fetchEventIngestStatus(env).then(
      (data) => live && setIngest({ status: "ready", data }),
      (err: unknown) => {
        if (!live) return;
        if (err instanceof NotAdminError) setDenied(true);
        setIngest({ status: "error", message: err instanceof Error ? err.message : "Could not load usage limits." });
      },
    );
    return () => {
      live = false;
    };
  }, [allowed, env, rev]);

  const refresh = useCallback(() => setRev((r) => r + 1), []);
  const updated = useMemo(
    () => (board.status === "ready" ? new Date(board.data.range.generatedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : null),
    [board],
  );

  let body: React.ReactNode;
  if (account.status === "loading" || (account.status === "signed-in" && dev.status === "unknown")) {
    body = <p className="admin-loading">Checking your account…</p>;
  } else if (account.status === "disabled") {
    body = <Unavailable message="Accounts aren't set up in this build, so there is no dashboard." />;
  } else if (account.status === "guest") {
    body = (
      <div className="admin-gate">
        <p>Sign in with an admin account to see the dashboard.</p>
        <AccountButton />
      </div>
    );
  } else if (!allowed || denied) {
    body = (
      <div className="admin-gate">
        <p>This page is for admins. You're signed in as {account.email ?? "an account"} without admin access.</p>
        <AccountButton />
      </div>
    );
  } else {
    body = (
      <>
        <div className="admin-controls" role="group" aria-label="Dashboard filters">
          <div className="admin-segment" role="radiogroup" aria-label="Range">
            {RANGES.map((r) => (
              <button key={r} type="button" role="radio" aria-checked={days === r} onClick={() => setDays(r)}>
                {r} days
              </button>
            ))}
          </div>
          <div className="admin-segment" role="radiogroup" aria-label="Deployment">
            {(["production", "staging"] as const).map((e) => (
              <button key={e} type="button" role="radio" aria-checked={env === e} onClick={() => setEnv(e)}>
                {e === "production" ? "purrhaps.io" : "Staging"}
              </button>
            ))}
          </div>
          <div className="admin-segment" role="radiogroup" aria-label="Payments">
            {(["live", "test"] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
                {m === "live" ? "Live payments" : "Test payments"}
              </button>
            ))}
          </div>
          <button type="button" className="admin-refresh" onClick={refresh}>
            Refresh
          </button>
          {board.status === "ready" && (
            <span className="admin-updated muted">
              {shortDay(board.data.range.from)} to {shortDay(board.data.range.to)}, Seattle days · updated {updated}
            </span>
          )}
        </div>
        {mode === "test" && (
          <p className="admin-test-note" role="status">
            <TestTag />
            Every payment number below is a test payment, not real money. Staging's are included.
          </p>
        )}
        {board.status === "loading" && <p className="admin-loading">Loading the numbers…</p>}
        {board.status === "error" && <Unavailable message={board.message} />}
        {board.status === "ready" && (
          <>
            <Overview d={board.data} mode={mode} payments={payments} />
            <Adoption d={board.data} />
            <Revenue mode={mode} payments={payments} />
            <Games d={board.data} titles={titles} />
            <Traffic d={board.data} site={site} />
            <Health d={board.data} titles={titles} ingest={ingest} />
          </>
        )}
      </>
    );
  }

  return (
    <div className="page admin-page">
      <header className="site-header">
        <Link href="/" className="wordmark home-link">
          <Wordmark />
        </Link>
        <div className="header-end">
          <Link href="/" className="header-back-link">
            ← Today
          </Link>
        </div>
      </header>
      <main className="admin">
        <p className="dev-tools-banner">
          <span className="dev-tools-badge">Dev</span>
          Dev tools: only dev accounts see this page, and only on staging
        </p>
        <h1 className="admin-title">Admin dashboard</h1>
        {body}
      </main>
    </div>
  );
}
