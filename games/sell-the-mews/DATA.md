# Sell the Mews: where the stories come from

Every puzzle is a real company's stock story: 24 to 36 month-end share prices
and 9 to 15 dated headlines.

## Prices

**Source: Quandl WIKI Prices** ("End of day stock prices, dividends and splits
for 3,000 US companies, curated by the Quandl community and released into the
public domain"). The feed stopped updating on 11 April 2018, so stories must
end by **March 2018**. Later stories need a price source we are licensed to
republish (Tiingo, Twelve Data and similar sell redistribution rights).

- Documentation: <https://data.nasdaq.com/databases/WIKIP/documentation>
- Per-ticker CSVs: `https://data.nasdaq.com/api/v3/datasets/WIKI/<TICKER>.csv`
  with a free Nasdaq Data Link API key. The shipped stories (AAPL, NVDA) were
  read from archived copies of those same files on the Wayback Machine.
- Prices are month-end closes, divided by any split later in the story (so
  they match the shares at its end), rounded to cents. Dividends are left out.

**Never use** Yahoo Finance, Stooq, Alpha Vantage, Polygon, EODHD, Financial
Modeling Prep or Twelve Data's free tiers: their terms forbid republishing.
Kaggle copies don't clear their upstream terms. Before launch or monetizing,
have a lawyer confirm the WIKI dedication (see the design brief's sourcing
table).

## Headlines

Each headline is a fact from an English Wikipedia article (CC BY-SA 4.0),
written in our own words, with the article's URL in `source`. The review
credits every article. Pick the month from a dated sentence on the page; drop
anything Wikipedia dates only to a year or a season. No deaths, disasters,
anyone's health, or politics.

## Making a story

```sh
pnpm --filter @purrhaps/game-sell-the-mews story \
  --csv WIKI-AAPL.csv --company Apple --from 2007-01 --months 36 \
  --headlines candidates.json --out puzzle.json
```

`candidates.json` holds up to eight candidate headlines per chapter
(`{ "chapters": [[{ "month", "text", "tone", "source", "keep"? }]] }`). The
tool tries every five-a-chapter selection, keeps the ones that pass
`qualityProblems` (holding is Knocked off, random moves get at most 50% of the
best run, the best run beats holding 1.5 times and moves after chapter 1, and
at least two headlines mislead), and picks the one a typical-player bot clears
most often. If nothing passes, the story is too forgiving: pick another
window.
