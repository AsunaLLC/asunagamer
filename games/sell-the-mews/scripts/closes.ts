/**
 * Month-end closing prices from SEC Form N-PORT (fund holdings reports), for
 * Sell the Mews stories. See ../DATA.md.
 *
 *   pnpm --filter @purrhaps/game-sell-the-mews closes --ua "Your Name you@example.com" \
 *     --tickers AAPL,KO --from 2025-04 --to 2026-09 --out closes.json
 *
 * Every fund reports each holding's share count (`balance`) and market value
 * (`valUSD`) at its fiscal quarter-end, valued at that day's close, so
 * valUSD / balance is the stock's close. Fund families' quarters end in
 * different months, so together they cover every month. Each month is read
 * from at least two funds where possible; the output keeps every filing link
 * and flags any month where they disagree by more than a cent.
 *
 * SEC fair access: declare who you are in --ua (name and email), and keep to a
 * few requests a second (this waits 150 ms between downloads and caches every
 * file under the OS temp folder, so a rerun downloads nothing new).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    ua: { type: "string" },
    tickers: { type: "string" },
    from: { type: "string" },
    to: { type: "string" },
    out: { type: "string" },
    confirm: { type: "string", default: "2" },
  },
});
if (!values.ua || !values.tickers || !values.from || !values.to) {
  throw new Error('usage: closes --ua "Name email" --tickers A,B --from YYYY-MM --to YYYY-MM [--out file]');
}

/** CUSIPs of the household names stories use. Add more as needed (from any 10-K cover or N-PORT holding). */
const CUSIPS: Record<string, string> = {
  AAPL: "037833100", NVDA: "67066G104", MSFT: "594918104", AMZN: "023135106", TSLA: "88160R101", META: "30303M102",
  GOOGL: "02079K305", NFLX: "64110L106", JPM: "46625H100", WMT: "931142103", DIS: "254687106", NKE: "654106103",
  BA: "097023105", INTC: "458140100", UNH: "91324P102", COST: "22160K105", PLTR: "69608A108", AMD: "007903107",
  AVGO: "11135F101", KO: "191216100", MCD: "580135101", SBUX: "855244109", F: "345370860", GM: "37045V100",
  UBER: "90353T100", ORCL: "68389X105", CMG: "169656105", LLY: "532457108", TGT: "87612E106",
};
/** Broad-index fund trusts whose series' fiscal quarters, between them, end in every month. */
const TRUSTS = [36405, 1100663, 819118, 52848, 734383, 35315, 904333];

const cache = join(tmpdir(), "purrhaps-nport");
mkdirSync(cache, { recursive: true });
const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function fetchText(url: string, file: string): string {
  const path = join(cache, file);
  if (!existsSync(path)) {
    execFileSync("curl", ["-s", "-f", "-m", "120", "-A", values.ua!, "--compressed", "-o", path, url]);
    sleep(150);
  }
  return readFileSync(path, "utf8");
}

const tickers = values.tickers.split(",").map((t) => t.trim().toUpperCase());
for (const t of tickers) if (!CUSIPS[t]) throw new Error(`no CUSIP for ${t}: add it to CUSIPS`);
const need = Number(values.confirm);

const filings: { trust: number; date: string; accession: string }[] = [];
for (const trust of TRUSTS) {
  const id = String(trust).padStart(10, "0");
  const sub = JSON.parse(fetchText(`https://data.sec.gov/submissions/CIK${id}.json`, `trust-${trust}.json`)) as {
    filings: { recent: { form: string[]; reportDate: string[]; accessionNumber: string[] } };
  };
  const r = sub.filings.recent;
  r.form.forEach((form, i) => {
    if (form === "NPORT-P") filings.push({ trust, date: r.reportDate[i]!, accession: r.accessionNumber[i]! });
  });
}

function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

const months: string[] = [];
for (let [y, m] = values.from.split("-").map(Number) as [number, number]; `${y}-${String(m).padStart(2, "0")}` <= values.to; m === 12 ? (y++, (m = 1)) : m++) {
  months.push(`${y}-${String(m).padStart(2, "0")}`);
}

type Reading = { close: number; fund: string; url: string };
const out: Record<string, Record<string, { close: number; sources: string[]; funds: string[]; spread: number }>> = {};
for (const month of months) {
  const end = monthEnd(month);
  const readings: Record<string, Reading[]> = Object.fromEntries(tickers.map((t) => [t, []]));
  let opened = 0;
  for (const f of filings.filter((x) => x.date === end)) {
    if (tickers.every((t) => readings[t]!.length >= need) || opened >= 120) break;
    opened++;
    const url = `https://www.sec.gov/Archives/edgar/data/${f.trust}/${f.accession.replace(/-/g, "")}/primary_doc.xml`;
    let xml: string;
    try {
      xml = fetchText(url, `${f.accession}.xml`);
    } catch {
      continue;
    }
    const fund = /<seriesName>(.*?)<\/seriesName>/.exec(xml)?.[1] ?? f.accession;
    for (const t of tickers) {
      if (readings[t]!.length >= need) continue;
      const block = new RegExp(`<invstOrSec>(?:(?!</invstOrSec>)[\\s\\S])*?<cusip>${CUSIPS[t]}</cusip>[\\s\\S]*?</invstOrSec>`).exec(xml)?.[0];
      if (!block) continue;
      const bal = Number(/<balance>(.*?)<\/balance>/.exec(block)?.[1]);
      const val = Number(/<valUSD>(.*?)<\/valUSD>/.exec(block)?.[1]);
      if (/<units>NS<\/units>/.test(block) && bal > 0 && val > 0) readings[t]!.push({ close: Math.round((val / bal) * 100) / 100, fund, url });
    }
  }
  for (const t of tickers) {
    const rs = readings[t]!;
    if (!rs.length) {
      console.error(`${t} ${month}: no fund holding found`);
      continue;
    }
    const closes = rs.map((x) => x.close).sort((a, b) => a - b);
    const spread = Math.round((closes.at(-1)! - closes[0]!) * 100) / 100;
    (out[t] ??= {})[month] = { close: closes[Math.floor(closes.length / 2)]!, sources: rs.map((x) => x.url), funds: rs.map((x) => x.fund), spread };
    const note = rs.length < need ? ` only ${rs.length} fund(s)` : spread > 0.01 ? ` funds disagree by $${spread}` : "";
    if (note) console.error(`${t} ${month}:${note}`);
  }
  console.error(`${month}: read ${opened} filing(s)`);
}

const json = `${JSON.stringify(out, null, 1)}\n`;
if (values.out) writeFileSync(values.out, json);
else process.stdout.write(json);
