# Wiki Pulse

Five mystery graphs of real Wikipedia traffic and six famous names, one of
them a decoy with no graph. The graphs come one at a time, like five
questions (progress shows "2 / 5"): read the spikes (dates, yearly cycles,
viral peaks), pick a name and Submit. Each graph has its own two tries: right
first time scores 2 points, right on the second 1, and a wrong answer crosses
that name off. Miss twice (or leave only one name) and the answer is shown for
0 points. Either way the story behind the spikes stays up until you tap Next,
so every player sees all five graphs. The score is the average of the five
graphs (points out of 10, times 10); 7 of 10 wins. After the game, each graph
is reviewed with its real subject, its points and the events behind its spikes.

## Data

Every series is real and baked into the puzzle payload when the content is
written. The game runs in a sandboxed iframe with no network, so nothing is
fetched at play time.

- **Source:** [Wikimedia REST pageviews API](https://wikimedia.org/api/rest_v1/#/Pageviews%20data),
  `per-article/{project}/all-access/{agent}/{article}/daily/{start}/{end}`.
- **Filter:** all access methods (desktop, mobile web, apps); agent `user`, so
  known bots and spiders are excluded.
- **Shape:** `views[i]` is the average daily views over the 7 days from
  `source.start + 7i`, rounded. A week with no rows is `null` (no views were
  logged under that title yet). `peak` is the single busiest day.
- The payload records `source` (`project`, `agent`, `start`, `weeks`,
  `fetched`) and each subject's exact `article` title, and the results review
  shows the source line to players.

### Launch puzzle (`content/daily/2026-12-16T10-59-48Z.json`)

English Wikipedia, `user` agent, 2019-12-30 to 2025-12-28 (313 weeks), fetched
2026-12-16.

| Graph | Article | Busiest day | Notes on the title |
| --- | --- | --- | --- |
| A | `Matthew Perry` | 29 Oct 2023, 8,784,586 | |
| B | `Ramadan` | 13 Apr 2021, 254,174 | |
| C | `Elizabeth II` | 8 Sep 2022, 8,399,082 | |
| D | `Daylight saving time` | 3 Nov 2024, 163,400 | |
| E | `Oppenheimer (film)` | 23 Jul 2023, 1,362,922 | No views under this title before 8 Oct 2021; the draft article was moved here on 22 Feb 2022 (it was briefly moved away and back on 29 Mar 2024). |
| Decoy | `Barbie (film)` | not used | |

Notes and stories were checked against the series (each note sits on a visible
bump; see the content tests) and against the events' dates.

### Playtest levels (`content/playtest/wiki-pulse.json`)

Three more puzzles (approachable, typical, hard) with their sources, title
checks and per-level simulations in [PLAYTEST.md](PLAYTEST.md).

### Demo data (`src/demo-data.json`)

The how-to-play demo uses real series for subjects that are not in the launch
puzzle (Super Bowl, Christmas, Wordle, FIFA World Cup, Summer Olympic Games,
with Halloween as the decoy), same window and filter.

## Writing a puzzle

1. Copy the launch file's shape. List six subjects (alphabetical reads best),
   five graphs with `subject` indices, a `story` and up to four dated `notes`
   each, and a `decoy` sentence for the subject with no graph. Leave `views`
   as `[]` and `peak` as `{ "date": "", "views": 0 }`.
2. Bake the data:
   `pnpm --filter @purrhaps/game-wiki-pulse pageviews <file>.json` (a day file, a
   playtest file or a bare puzzle)
3. Verify it against the API at any time:
   `pnpm --filter @purrhaps/game-wiki-pulse pageviews <file>.json --check`
4. `pnpm --filter @purrhaps/game-wiki-pulse test` checks the payload, that notes
   land on bumps, that no two curves look alike, and the difficulty bots.

Pick subjects whose curves have different signatures (one-off spikes, yearly
cycles, a late start) but put at least two confusable pairs in each puzzle, so
shapes narrow the field and dates decide it. Check move history for article
titles: views follow the title, not the page.
