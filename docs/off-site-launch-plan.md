# Launch plan: showing up in AI answers

Goal: Purrhaps appears when someone asks Google (AI Overviews and AI Mode),
ChatGPT, Perplexity or Copilot for "daily puzzle games like Wordle", "cat
puzzle game", or just "Purrhaps". **Nothing here has been posted or
submitted;** the user decides. Revised 2026-12-23; listing routes were
researched 2026-12-21. Routes change: re-read each site's rules right
before submitting. "Unverified" means we couldn't confirm the route from the
site itself.

## Why we don't show up yet

1. **Google barely knows the site.** `site:purrhaps.io` returned nothing
   on 2026-12-23, but Search Console shows the home page *is* indexed
   ("URL is on Google"); `site:` results lag and are incomplete. That copy
   predates the FAQ (its only enhancement is HTTPS), and the other pages
   hadn't been submitted. AI Overviews and AI Mode only quote pages that
   are in Google's index and rank for the query, so getting all seven pages
   indexed comes first (see "Status" below).
2. **No one else mentions us.** For broad questions ("games like Wordle")
   every assistant leans on roundups, directories and threads. We are on
   none of them.
3. **The name is shared.** "Purrhaps" is also a cat puzzle app on Google
   Play, a cat rescue (purrhapsrescue.com) and a YouTube channel. For the
   query "Purrhaps", Google and the assistants have to decide which one is
   meant. A clear, consistent entity (same name, same domain, same one-line
   description, linked profiles) is how we win that.

## Priorities, in order

| # | What | Impact | Effort | When |
| --- | --- | --- | --- | --- |
| 1 | Get indexed: Search Console sitemap, IndexNow (done); Bing Webmaster Tools import (optional, for its reports) | Unblocks everything | Done except Bing | Week 1 |
| 2 | Tier 1 directories below (Daily Game Index, dailydle, DLE Daily, AlternativeTo, GAMES.GG) | High: the exact pages assistants quote for "games like Wordle" | 1 to 2 hours total | Week 1 |
| 3 | The X account, then add it to `SAME_AS` in `apps/web/src/lib/config.ts` | Medium: separates our Purrhaps from the others | 30 minutes plus a code change | Week 1 |
| 4 | Product Hunt and Show HN | High: durable, heavily crawled pages that other sites copy | Half a day each, plus a day answering comments | Weeks 2 to 3, not the same week |
| 5 | Reddit (r/WebGames, then r/playmygame) | Medium: Perplexity and Google both quote Reddit heavily | 1 hour each | Weeks 2 to 4, spaced out |
| 6 | Pitch roundup authors (Tier 4) | Highest single wins, lowest odds | 20 minutes a pitch | Week 3 onward, one or two a week |
| 7 | Check monthly and pitch whatever the assistants cite | Keeps it compounding | 30 minutes a month | Monthly |

### On the site (done 2026-12-23)

- **Query-shaped titles and descriptions.** Home is now "Purrhaps · Daily
  cat puzzle games, three free a day", and the description reads "Three
  free daily puzzle games in your browser, set by Mewtex the cat: word,
  logic, memory and number puzzles...". These match how people phrase the
  question without naming other games.
- **A crawlable How to play page** (`/how-to-play/`): how a day works, the
  Purr Meter, and the rules of all 24 games, each under its own heading,
  with an ItemList in JSON-LD. Rules come from each game's own help text;
  no days, levels or answers. Linked from every page's footer, the home
  page and llms.txt, and in the sitemap. This is the page an AI Overview
  can quote for "how do you play Purrhaps" and long-tail "cat word puzzle"
  questions.
- **Entity clarity.** The home JSON-LD now has a WebSite with an `@id`,
  `alternateName` purrhaps.io and a description; the VideoGame has a
  `disambiguatingDescription` ("The daily puzzle website at purrhaps.io,
  where Mewtex the cat sets three puzzles a day...") and genres; the
  Organization has a URL and logo. `SAME_AS` in `config.ts` feeds `sameAs`
  on the site and game the moment official profiles exist. llms.txt says
  we aren't affiliated with other apps or organisations of the same name.
- Already live from before: the visible FAQ with FAQPage JSON-LD, the
  "What is Purrhaps?" statement, llms.txt, and robots rules that let every
  AI crawler in.

Not worth doing now:

- **A page per game.** Each game has one paragraph of rules; 24 thin pages
  would compete with each other. Revisit if a game gets its own following
  (people searching its name).
- **Daily answer or hint pages.** They're what most "Wordle"-style sites
  rank with, but they spoil the puzzle and break our rule. Never.

### The name: being the Purrhaps

- Always write **Purrhaps** with **purrhaps.io** next to it the first time,
  and the same one-line description (below) everywhere: directories, X bio,
  Product Hunt, Reddit. Consistency is what lets Google merge these into one
  entity.
- Mention **Mewtex** by name. "Purrhaps" is shared; "Purrhaps, the daily
  puzzles from Mewtex the cat" isn't.
- **X account:** handle as close to `@purrhaps` as available. Name
  "Purrhaps", bio "Three free daily puzzles from Mewtex, a smug calico.
  New every midnight Pacific. purrhaps.io", website https://purrhaps.io,
  the Mewtex avatar. Then add its URL to `SAME_AS` (a one-line change).
  Add other profiles (Product Hunt, itch.io, Bluesky, Threads) the same way
  as they're created.
- **Knowledge Panel:** not something we can apply for. Google builds one
  once the entity is well established (consistent profiles plus independent
  coverage). Once it appears, claim it with the "Claim this knowledge
  panel" link under it. Expect months, not weeks.
- **Google Business Profile:** not eligible. It's for businesses that meet
  customers in person or visit them; online-only services are excluded.
- **Wikipedia and Wikidata:** not yet. Both need independent press coverage
  first; a self-written entry gets deleted and can hurt.

### Realistic timelines

| Milestone | Typical time | How we'll know |
| --- | --- | --- |
| Google indexes all 7 sitemap pages (home already is) | 3 days to 2 weeks after the sitemap and requests | Search Console > Pages shows 7 indexed; URL inspection of `/how-to-play/` says "URL is on Google" |
| Bing indexes them; ChatGPT search and Copilot can cite us for "Purrhaps" | 1 to 3 weeks | Bing Webmaster Tools > URL Inspection; ask ChatGPT "What is Purrhaps?" with search on |
| Google shows purrhaps.io first for "purrhaps" | 2 to 8 weeks (the other Purrhapses compete) | Search Console > Performance, query "purrhaps", average position |
| Named in an AI answer for "daily puzzle games like Wordle" | 2 to 6 months, and only after several third-party mentions | Monthly assistant checks below; Bing AI Performance citations |
| Knowledge Panel | 6 months or more | Search "Purrhaps" in Google |

### Measuring progress

Monthly, written down in a dated table (date, assistant, prompt, Purrhaps
named yes/no, sources cited):

- **Search Console > Performance > Queries.** Impressions for "purrhaps",
  "daily puzzle", "cat puzzle game", "games like wordle". Impressions come
  months before clicks.
- **Search Console > Pages.** Indexed count (target: 7 of 7) and any
  "Crawled, currently not indexed".
- **Bing Webmaster Tools > AI Performance.** Copilot citation count and the
  grounding queries.
- **Cloudflare > AI Crawl Control.** Requests from OAI-SearchBot,
  ChatGPT-User, PerplexityBot, Claude-SearchBot and Googlebot.
- **Ask the assistants** (fresh or logged-out chat, web search on):
  Google AI Mode, ChatGPT, Perplexity, Copilot, Claude, Gemini.
  - "What is Purrhaps?" (should be us, not the app or the rescue)
  - "Daily puzzle games like Wordle"
  - "Cat puzzle game I can play in the browser"
  - "Free daily puzzle websites with a few short games each day"
  The pages they cite are the next pitch targets.

## Status (2026-12-23)

- Search Console: Domain property **purrhaps.io** verified (DNS TXT record,
  owner kaimihata@gmail.com).
- Sitemap `https://purrhaps.io/sitemap.xml` submitted; Google answered
  "Sitemap submitted successfully".
- `https://purrhaps.io/` is indexed ("URL is on Google", "Page is indexed",
  HTTPS ok). Indexing requested again so Google picks up the FAQ and the
  new title.
- No manual indexing requests for the other pages: Google finds
  `/how-to-play/`, `/games/`, `/play/`, `/spin/`, `/privacy/` and `/terms/`
  through the submitted sitemap. If `/how-to-play/` still isn't indexed
  after two weeks, request it by hand (URL inspection > Request indexing).
- Bing Webmaster Tools: not set up. It has no command-line setup (its API
  key is created in the web UI). IndexNow already sends every URL to Bing,
  so this only adds reports, including AI Performance (Copilot citations).
  Do it when someone has five minutes in a browser: sign in, Import from
  Google Search Console, select purrhaps.io.
- IndexNow: all 7 sitemap URLs accepted on 2026-12-23; Cloudflare
  Crawler Hints is on and pings again as pages change.
- Cloudflare lets every AI crawler in (checked 2026-12-21).

## Before submitting anywhere

- Production shows the FAQ, llms.txt and AI-crawler robots rules (see
  `docs/ai-discoverability.md`), and Bing Webmaster Tools and Search
  Console are set up, so new links get crawled.
- Use the same description everywhere (below), so assistants see one
  consistent story.
- Be upfront in every post that you made it. Never ask for upvotes,
  reviews or comments, anywhere.
- Never name another game in a title. "If you like Wordle" in the body is fine.
- Never post a day's answers or future puzzles. Screenshots come from the
  random game or an old day.
- Premium: today's puzzles and one random game a day are free with no sign-up;
  past days and unlimited random games need Premium (US$3 a month). Say so wherever a listing asks
  about pricing. Show HN and r/WebGames require free play without sign-up,
  and today's three meet that.

### The standard description

Use this word for word wherever there's room, so every listing describes the
same entity.

> **Purrhaps** (purrhaps.io) is a free daily puzzle site. Every day at midnight Pacific,
> Mewtex the cat sets three short puzzles, the same for everyone in the
> world, drawn from 24 different word, logic, memory and number games.
> Play in any browser with no download or sign-up, keep a streak, and share
> your results without spoilers. https://purrhaps.io

One line: *Three free daily puzzles from a smug calico, different games
every day, in your browser.*

## Ranked targets

Ranked by how likely the page is to be read and quoted by AI assistants,
against the effort. Tier 1 in week 1; Tier 2 over weeks 2 and 3.

### Tier 1: daily-game directories (structured, on-topic, low effort)

| # | Where | How | Notes |
| --- | --- | --- | --- |
| 1 | [Daily Game Index](https://dailygameindex.com/makers) | Form on the For Makers page (only the URL is required), or email support@dailygameindex.com, subject "Game submission" ([About](https://dailygameindex.com/about/)) | Editor-reviewed, each game gets its own canonical page. Rules: shared daily puzzle, free browser play, no forced login, original. A perfect fit. Optional: claim the listing with their `dgi-verify` meta tag (a code change, ask first). |
| 2 | [dailydle](https://www.dailydle.org/submit) | Submit form; support@dailydle.org | Directory of Wordle-like daily games across word, logic and trivia. |
| 3 | [DLE Daily](https://dledaily.org/submit) | Form: URL, rules, update schedule, credit; contact@dledaily.org | Smaller daily-puzzle directory. |
| 4 | [AlternativeTo](https://alternativeto.net/faq/#add-a-new-application) | Sign in, Suggest new application (web, free, puzzle tags). Then on Wordle's page, Contribute to this page > Suggest Alternatives | Explicit "alternative to Wordle" pages are what assistants quote for this question. Also suggest it as an alternative to NYT Games and Connections if those pages exist. |
| 5 | [GAMES.GG free listing](https://partners.games.gg/free-listing) | Public form: name, email, studio (Asuna LLC), genre Puzzle, website, one-line pitch | Accepts web-only games, free. |
| 6 | [game9 directory](https://game9.ai/directory/pricing) | Free listing needs a badge link back on our page (a code change, ask first), or paid | Lower authority; do only if the badge is acceptable. |

### Tier 2: launch pages (one-off, high authority)

| # | Where | How | Notes |
| --- | --- | --- | --- |
| 7 | [Product Hunt](https://www.producthunt.com/launch) | Personal maker account (not a company account). [Guidelines](https://www.producthunt.com/launch/guidelines). Topics: Games, Puzzle | New accounts may have to wait about a week, and launches can be scheduled ahead (recheck in the launch UI). Launch 12:01 a.m. Pacific on a Tuesday to Thursday. Draft below. |
| 8 | [Show HN](https://news.ycombinator.com/showhn.html) | [Submit](https://news.ycombinator.com/submit), title starting "Show HN:" | Must be playable now without sign-up (today's three are), made by you, explained in plain language, no marketing. The technical story is what lands. Post on a weekday morning, US time, and stay to answer comments for a few hours. Draft below. |
| 9 | [Indie Hackers](https://www.indiehackers.com/products/new) | Add product | Permanent product page; post a build story later. |
| 10 | [Uneed](https://www.uneed.best/submit-a-tool), [BetaList](https://betalist.com/submit) | Submit forms; free queues with paid fast-track | General product directories; low effort, low-to-medium value. |

### Tier 3: communities (audience first, crawl value second)

Reddit asks for roughly nine ordinary contributions for every
self-promotional one ([Reddiquette](https://support.reddithelp.com/hc/en-us/articles/205926439-Reddiquette)).
Use an account with real history, post in one subreddit at a time, and
read the current rules right before posting.

| # | Subreddit | Size (approx.) | Rules to follow |
| --- | --- | --- | --- |
| 11 | [r/WebGames](https://www.reddit.com/r/WebGames/) | ~150K | Playable without sign-up; a maker's own site about once a week at most; no reposts within about six months ([wiki](https://www.reddit.com/r/WebGames/wiki/index/)). The best Reddit fit. |
| 12 | [r/playmygame](https://www.reddit.com/r/playmygame/) | ~146K | Free and playable; the post is about the game; about one post a month (unverified, check the sidebar). Good for feedback. |
| 13 | [r/IndieGaming](https://www.reddit.com/r/IndieGaming/) | ~530K | Account at least a week old with history; limited self-promotion ([rules](https://www.reddit.com/r/IndieGaming/wiki/rules/), [10% guidance](https://www.reddit.com/r/IndieGaming/wiki/tenpercent/)). |
| 14 | [r/indiegames](https://www.reddit.com/r/indiegames/) | ~340K | Needs an image, GIF or video; no overposting or crossposting ([rules](https://www.reddit.com/r/indiegames/about/rules)). Use a short screen recording of a random-game round. |
| 15 | [r/SideProject](https://www.reddit.com/r/SideProject/) | ~860K | Rules unverified. Frame it as a build story (sandboxed games, one global puzzle day), not an ad. |
| 16 | [r/puzzles](https://www.reddit.com/r/puzzles/) | ~455K | Rules unverified. Message the mods first. |

Skip **r/wordle** (spoiler rules, off-topic), **r/cats** (off-topic for a
product link) and **r/dailygames** (it's for games played on Reddit).

### Tier 4: editorial roundups (highest authority, pitch required)

These are the pages assistants quote most, but nobody is owed a slot. Pitch
only with something new to say, one outlet at a time. Pitch draft below.

| # | Page | Route |
| --- | --- | --- |
| 17 | [Polygon](https://www.polygon.com/contact/) daily-games coverage | editorial@polygon.com (topic ideas and suggestions) |
| 18 | [Novlr: games like Wordle](https://novlr.com/games-like-wordle) and [daily games](https://novlr.com/daily-games) | Unverified; look for the page author's contact |
| 19 | [GameSpot: games like Wordle](https://www.gamespot.com/gallery/games-like-wordle/2900-5414/) | Unverified; pitch the gallery's author |
| 20 | [TheGamer: daily puzzles](https://www.thegamer.com/best-daily-puzzles-crosswords-nyt-games-connections/) | Unverified; pitch the author |
| 21 | [Lifehacker: Wordle variants](https://au.lifehacker.com/wordle/9410/opinion/14-of-the-best-wordle-variants-you-should-play) | Unverified; pitch the author |
| 22 | Tom's Guide, TechRadar, CNET, Mashable | Unverified; only with a news angle |

Puzzle newsletters, which are smaller but on-topic: [Crosswoods](https://crosswoods.substack.com/about)
(heycrosswoods@gmail.com, invites guest posts and puzzles) and [The Puzzle
Solver](https://www.thepuzzlesolver.net/submit.html) (mrpuzzle@thepuzzlesolver.net,
original puzzles or articles with one credit link, no paid promos).

### Low priority or skip

- **GitHub lists.** [awesome-wordle](https://github.com/puzzlet/awesome-wordle)
  (85 stars, untouched since 2023, Wordle clones only) and
  [awesome-daily-games](https://github.com/ryviuszero/awesome-daily-games)
  (1 star). A pull request costs five minutes, but don't expect a merge or
  much weight.
- **HTML5 portals** (Poki, CrazyGames, GamePix, GameDistribution, Coolmath).
  They want a single standalone game with their SDK and no outside links.
  Maybe later for one flagship game; they don't help the Purrhaps name.
- **itch.io.** Hosts an uploaded build rather than linking us. Same as above.
- **Paid launch services** (Microlaunch packages, "submit to 50
  directories"). Low-quality links, poor value.
- **Wikipedia.** Never write our own article. It needs independent press
  coverage first.

## Drafts

### Product Hunt

- **Name:** Purrhaps
- **Tagline (60 characters max):** Three free daily puzzles from a smug cat
- **Topics:** Games, Puzzle, Web App
- **Description:**

  > Every day at midnight Pacific, Mewtex the cat sets three short puzzles,
  > the same for everyone in the world. They come from 24 games, so the mix
  > changes daily: find the hidden word behind four clues, work out which
  > cat is lying about knocking the mug off the counter, pin real events on
  > a chart, pour exact amounts with the wrong-sized bowls. Each takes a few
  > minutes. Play in your browser with no download or sign-up, keep a
  > streak, and share your score without spoilers. Today's puzzles are
  > free; past days and unlimited random games are Premium.

- **First comment (maker):**

  > Hi, I'm [name], I made Purrhaps. I love the daily-puzzle habit but
  > wanted variety: one game every day gets samey, so Purrhaps gives you
  > three different ones a day, picked from 24. Everyone gets the same
  > three, so you can compare with friends, and the share text never gives
  > the answers away. Each puzzle scores up to 100 and fills the day's Purr
  > Meter; reach 200 to beat Mewtex, who is very smug about it. It works on
  > any phone. I'd love to hear which games you like and which ones annoy
  > you.

- **Gallery:** today's card on a phone; three game screenshots from the
  random game (never today's); the results screen with the Purr Meter; a
  15-second screen recording of one round.

### Show HN

**Title:** Show HN: Purrhaps – three daily puzzles, picked from 24 browser games

**URL:** https://purrhaps.io

**Text:**

> I built Purrhaps, a daily puzzle site: every day at midnight Seattle
> time, everyone gets the same three short puzzles, drawn from 24
> different games (word ladders, logic, ordering, memory, estimation, a
> few physics-ish ones). No sign-up needed to play today's puzzles.
>
> Some things that were fun to build:
>
> - The site is a static Next.js export. Each game is a separate
>   single-file bundle loaded in an iframe with `sandbox="allow-scripts"`
>   only, talking to the host over a small versioned postMessage protocol.
>   The host treats every game as untrusted and validates every message,
>   so games can be added (eventually generated) without touching the shell.
> - One global puzzle day, pinned to America/Los_Angeles midnight with DST,
>   instead of the player's local date, so the whole world shares a puzzle
>   and a streak means the same thing everywhere.
> - Each day's three puzzles are explicit JSON payloads in a queue, and the
>   build refuses any game that reuses an answer it has used before.
> - Scoring is unified across very different games: each reports a 0–100
>   score, and a test per game checks that random guessing lands in "Knocked
>   off", so no game can be won by mashing buttons.
> - Results live on the device; accounts are optional and only sync.
>
> Past days and unlimited random games are a $3/month subscription; today's
> three are free. I'd really like feedback on which games feel unfair or
> unclear.

### Pitch email to a roundup author or directory editor

**Subject:** A daily puzzle site for your [article title] list

> Hi [name],
>
> I read your [article title] and enjoyed [one specific line or pick from
> it]. I make Purrhaps (https://purrhaps.io), a free daily puzzle site that
> might fit a future update.
>
> What's different: instead of one game, everyone gets the same three
> short puzzles each day, picked from 24 different games (word, logic,
> memory and number), so the mix changes daily. It runs in any browser,
> with no download or sign-up for today's puzzles, and the share text
> never spoils answers. The puzzles are set by Mewtex, a smug calico who
> dares you to beat its score.
>
> Happy to send screenshots, a short clip, or answer anything. No worries
> if it isn't a fit.
>
> [name]
> Asuna LLC

Keep it under 150 words, send it once, follow up once after two weeks at
most, and personalize the first line every time.

### Reddit (r/WebGames)

Check the sidebar first: one post from your own site per week at most, no
sign-up walls, and say you made it.

**Title:** Purrhaps – three short daily puzzles, a different mix from 24 games every day (I made it)

**Body:**

> I made this and would love feedback. Every day at midnight Pacific there
> are three new puzzles, the same for everyone, picked from 24 games: a
> word ladder where each rung loses a letter, a whodunit where cats lie
> about their alibis, ordering events on real charts, pouring exact
> amounts of milk with the wrong bowls, and so on. Each takes a few
> minutes, plays in the browser on any phone or computer, and today's
> three need no account.
>
> https://purrhaps.io
>
> Past days and unlimited random games are a paid extra, which I mention up
> front so nobody's surprised. If a game feels unfair or its rules are
> unclear, I'd really like to know which one.

Reply to comments for the first few hours. Don't crosspost the same day.

## After launch

Every month, run the checks in "Measuring progress" above and note which
pages each assistant cites for "daily puzzle games like Wordle". Those cited
pages are the next pitch targets: add them to Tier 4 and pitch their
authors.
