# Sell the Mews: where the stories come from

Every puzzle is a real company's recent stock story: 18 to 36 month-end
closing prices (21 for new stories, seven months a chapter) and three or four
dated headlines a chapter.

## Prices: SEC Form N-PORT (current source)

Every registered US fund files Form N-PORT. Its public quarter-end report
lists each holding's share count (`balance`) and market value (`valUSD`), and
funds value US-listed stocks at that day's closing price, so
`valUSD / balance` is the stock's official close on the report date. Fund
families' fiscal quarters end in different months, so between them every
month-end is covered.

- **Terms:** "SEC-created content and EDGAR public filing content are free to
  access and reuse" (<https://www.sec.gov/about/webmaster-frequently-asked-questions>).
  A closing price is a fact. Have a lawyer confirm before launch or
  monetizing, as for every data source.
- **Shown to players:** "Month-end closing prices from US fund holdings
  reports (SEC Form N-PORT)". The payload's `closeSources` keeps one filing
  link per month for audit; it is never shown.
- **How late:** holdings become public 60 days after the quarter-end, so a
  month's close is available about two months later (October 2026 in late
  December 2026).

### Refreshing prices

```sh
pnpm --filter @purrhaps/game-sell-the-mews closes --ua "Your Name you@example.com" \
  --tickers AAPL,KO --from 2025-04 --to 2026-09 --out closes.json
```

`scripts/closes.ts` reads seven broad index-fund trusts (Vanguard, iShares,
Fidelity, Schwab), finds the stock by CUSIP (add new names to `CUSIPS`) and
reads each month from **two different funds**. It prints any month with only
one fund or where funds disagree by more than a cent; a story needs both
readings to agree. Where a company buys back its own shares, compare with the
monthly "average price paid per share" table in its 10-Q or 10-K: each average
should sit between the neighbouring month-end closes.

**SEC fair access** (<https://www.sec.gov/os/accessing-edgar-data>): always
declare who you are in the User-Agent (name and email, as `--ua` does; EDGAR
returns 403 without it), stay well under 10 requests a second (the script
waits 150 ms between downloads) and don't re-download: the script caches every
file in the OS temp folder.

**Splits:** N-PORT prices are per share on the day. Divide every month before a
split by its ratio so the series matches the shares at the story's end
(`scripts/story.ts` does this from the `Split Ratio` column). Check each
company's 8-K filings for splits inside the story's window.

## Headlines

Each headline is a dated news event in our own words, with its `source` (a
reputable news report, Wikipedia or an SEC filing) and `date`. Open the page
and confirm the date before using it; the date must fall in the headline's
month, so the news was public by the close it trades at.

- Prefer events most adults remember. No product minutiae, no deaths,
  disasters, health or partisan politics; market-moving government policy
  (tariffs, a government stake) is fine in neutral words.
- **Most headlines must point the way the price went next** (over the next two
  months): the quality gate allows at most one that doesn't. Company press
  releases are nearly always upbeat, so find what investors actually reacted
  to; a headline may say how the news landed ("…worry investors") when its
  source says so, but never a share price or how far the shares moved.

## Making a story

```sh
pnpm --filter @purrhaps/game-sell-the-mews story --csv closes.csv --company "Whisker Widgets" \
  --from 2025-04 --months 18 --headlines candidates.json --out puzzle.json
```

`closes.csv` has `Date,Close,Split Ratio` rows (one per month, from
`closes.json`). `candidates.json` holds up to eight candidate headlines a
chapter (`{ "chapters": [[{ "month", "date", "text", "tone", "source", "keep"? }]] }`),
one per month. The tool tries every selection of three or four a chapter
(`--per-chapter 3-4`), keeps the ones that pass `qualityProblems`, and picks the
one a typical news reader clears most often. If nothing passes it prints the
nearest misses: usually a month where the price turned has no honest headline.

## Older stories: Quandl WIKI Prices

Stories published before the 2026-12-29 rules use Quandl WIKI Prices ("released
into the public domain", stopped updating 11 April 2018;
<https://data.nasdaq.com/databases/WIKIP/documentation>). They keep their old
rules in the content test and aren't held to the new quality gate.

**Never use** Yahoo Finance, Stooq, Alpha Vantage, Polygon, EODHD, Financial
Modeling Prep, Twelve Data's free tier or a brokerage API (including the
Robinhood tools): their terms forbid republishing. Kaggle copies don't clear
their upstream terms.
