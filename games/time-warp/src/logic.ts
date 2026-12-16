import { seededShuffle } from "@purrhaps/play/shuffle";

// US theatrical openings and television debuts; other releases specify their market.
const eras = [
  [
    ["1993-06", "Jurassic Park opens in the US"],
    ["1994-09", "Friends premieres on NBC"],
    ["1995-11", "Toy Story opens in the US"],
    ["1997-12", "Titanic opens in the US"],
    ["1999-03", "The Matrix opens in the US"],
  ],
  [
    ["2001-05", "Shrek opens in the US"],
    ["2003-05", "Finding Nemo opens in the US"],
    ["2004-02", "Facebook launches at Harvard"],
    ["2005-04", "First YouTube video uploaded"],
    ["2007-06", "First iPhone goes on sale in the US"],
  ],
  [
    ["2010-07", "Inception opens in the US"],
    ["2010-10", "Instagram launches on iOS"],
    ["2011-04", "Game of Thrones debuts on HBO"],
    ["2011-11", "Minecraft 1.0 releases"],
    ["2012-05", "The Avengers opens in the US"],
  ],
  [
    ["2013-11", "Frozen opens in the US"],
    ["2016-07", "Stranger Things debuts on Netflix"],
    ["2018-02", "Black Panther opens in the US"],
    ["2021-09", "Squid Game debuts on Netflix"],
    ["2023-07", "Barbie opens in the US"],
  ],
] as const;

export function timeline(seed: number) {
  const entries = eras.flatMap((era, i) => {
    // Keep a close pair in every timeline.
    const pool: readonly (readonly [string, string])[] = era;
    const pair = i === 2 ? pool.slice(seed % 4, seed % 4 + 2)
      : seededShuffle(pool, seed * 4 + i).slice(0, 2).sort();
    return pair.map(([date, label]) => ({
      label, value: new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
        .format(new Date(`${date}-01T00:00:00Z`)),
    }));
  });
  return { title: "Earliest to latest", entries };
}
