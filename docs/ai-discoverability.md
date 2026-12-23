# AI discoverability

How Purrhaps gets found when someone asks ChatGPT, Perplexity, Copilot,
Claude or Gemini for "daily puzzle games like Wordle", and how to tell
whether it's working. Classic search (metadata, canonicals, sitemap, game
guide) is in `docs/seo-scoreboard.md`; this file builds on it.

## What the site serves

| What | Where | Source |
| --- | --- | --- |
| robots.txt naming each AI and search crawler, all allowed except `/cdn/` | `/robots.txt` | `apps/web/src/app/robots.ts`, list in `apps/web/src/lib/discovery.ts` |
| "What is Purrhaps?" and a visible, always-open FAQ | landing page, in the prerendered HTML | `apps/web/src/components/About.tsx`, copy in `discovery.ts` |
| FAQPage JSON-LD repeating the FAQ word for word | landing page `@graph`, `@id` `/#faq` | `apps/web/src/app/page.tsx` |
| Plain-text site summary with links and every game's tagline | `/llms.txt` | `apps/web/src/app/llms.txt/route.ts` |
| How to play: the day, the Purr Meter and every game's rules, with ItemList JSON-LD | `/how-to-play/` (sitemap, footer link) | `apps/web/src/app/how-to-play/page.tsx`, rules from `games/<id>/package.json` via `apps/web/src/lib/guide.ts` |
| Entity details: WebSite `@id`, `disambiguatingDescription`, `sameAs` from `SAME_AS` | landing page `@graph` | `apps/web/src/app/page.tsx`, `apps/web/src/lib/config.ts` |
| IndexNow key | `/bc19db967fa7de617f7046fd50d8e514.txt` | `apps/web/public/` |

Rules for this content:

- **No daily data, ever.** Everything comes from the random library's game
  titles and taglines (`public/cdn/levels/catalog.json`, the same source as
  `/games/`) and from constants. Never put a day's games, answers, levels or
  the schedule in robots, llms.txt, the FAQ or JSON-LD. `/cdn/` stays
  disallowed: it holds the bundles and manifests.
- **Facts only.** The FAQ answers follow the build: the "Is it free?" and
  "Do I need an account?" answers change with `PREMIUM_ENABLED` and
  `ACCOUNTS_ENABLED`, so they never promise more than the site does. Change
  the copy in `discovery.ts`; the page and the JSON-LD both read it.
- **One neutral comparison.** "If you enjoy a daily puzzle like Wordle" in
  the body text, and llms.txt says Purrhaps isn't affiliated with Wordle or
  The New York Times. Don't put other games' names in titles, descriptions,
  keywords or headings.
- **Staging stays closed.** Staging keeps `noindex` on every page, has no
  sitemap, and its robots.txt shuts every AI crawler out (`Disallow: /`).
  Bingbot and Googlebot follow the `*` group there, so they can still read
  the noindex tags.

`node check-seo.mjs` (production) and `node check-seo.mjs --staging` in
`apps/web` test all of this in CI: each crawler's robots group, the visible
FAQ matching its JSON-LD, llms.txt links, and the IndexNow key.

## Cloudflare (zone purrhaps.io)

Cloudflare can block AI crawlers at the edge or add `Disallow` lines to
robots.txt. **Checked in the dashboard on 2026-12-21:** every AI policy
Allow (Bot Preference Sync on, but nothing to sync), all 36 crawlers in AI
Crawl Control unblocked, Bot Fight Mode and AI Labyrinth off, no custom,
rate-limiting or managed security rules, and Crawler Hints turned on.
ClaudeBot, GPTBot, Applebot and Googlebot were already crawling. Recheck
after any change to the zone's security settings:

1. **Security > Settings**, filter **Bot traffic**, open **AI Crawler and
   Agent access policies**. Search, Agent and Training: **Allow (do not
   block)**. Personal Agents: Allow. Save.
2. **AI Crawl Control > Crawlers**: no crawler in our robots list set to
   **Block**. This page also shows each crawler's request counts, a quick
   way to see whether ChatGPT, Claude and Perplexity are reading the site.
3. **Security > Settings > Bot traffic**: note whether Bot Fight Mode is on.
   It challenges unverified automation; verified crawlers pass.
4. **Security > Security rules**: no custom rule blocking by user agent,
   `cf.verified_bot_category` or `cf.bot_management`.
5. **Caching > Configuration > Crawler Hints**: turn **on**. Cloudflare then
   sends IndexNow pings with its own key whenever a page changes, so Bing
   hears about new pages without anyone running anything.

Verify: `curl -s https://purrhaps.io/robots.txt` shows our groups (after
deploy) and no `BEGIN Cloudflare Managed content` block with `Disallow`
lines.

## Google Search Console

**Status 2026-12-23:** Domain property `purrhaps.io` added and verified
(DNS TXT record via the Cloudflare API, owner kaimihata@gmail.com).
Sitemap submitted. The home page was already indexed; indexing requested
again for it. The other pages are left to the sitemap (step 6 was done
for `/` only). Bing Webmaster Tools isn't set up yet; IndexNow covers
Bing indexing meanwhile. Keep
both `google-site-verification` TXT records in Cloudflare DNS: removing
one can unverify an owner.

1. Open <https://search.google.com/search-console>, signed in with the
   Google account that should own the site.
2. **Add property > Domain**, enter `purrhaps.io`, Continue. Google shows a
   TXT record `google-site-verification=...`. A Domain property covers
   `https`, `www` and every subdomain at once.
3. In Cloudflare, **purrhaps.io > DNS > Records > Add record**: Type `TXT`,
   Name `@`, Content the whole `google-site-verification=...` value. Save.
   (If Google offers to sign in to Cloudflare and add it for you, that works too.)
4. Back in Search Console, **Verify**. It can take a few minutes.
5. **Sitemaps**: submit `https://purrhaps.io/sitemap.xml`. It should read
   Success with 7 discovered pages.
6. **URL inspection**: inspect `https://purrhaps.io/`, then **Request
   indexing**. Repeat for `/how-to-play/`, `/games/`, `/play/` and `/spin/`.
7. Optional check: <https://search.google.com/test/rich-results> on
   `https://purrhaps.io/`. It should find the FAQ, Organization and
   VideoGame data with no errors. Google shows FAQ rich results only for a
   few authoritative sites, so don't expect FAQ snippets in Google; the
   markup is for AI answers and other engines.

Never add a Search Console property for staging.

## Bing Webmaster Tools

ChatGPT search and Microsoft Copilot lean on Bing's index, so this matters
more than its share of searches suggests.

1. Open <https://www.bing.com/webmasters> and sign in (Microsoft, Google or
   Facebook account).
2. Quickest: **Import from Google Search Console** (after the steps above).
   Allow access, select `purrhaps.io`, **Import**. It's verified and its
   sitemap comes along.
   Or **Add your site manually**: `https://purrhaps.io/`, then verify with
   **DNS CNAME** (add the CNAME Bing shows in Cloudflare DNS, proxy status
   **DNS only**) or **Domain Connect**, which adds it for you.
3. **Sitemaps > Submit sitemap**: `https://purrhaps.io/sitemap.xml` (skip if
   imported).
4. **URL Inspection**: inspect `https://purrhaps.io/` and **Request
   indexing** if it isn't indexed yet.
5. **IndexNow** (left menu): after the next ping, our URLs show up here.

## IndexNow

IndexNow tells Bing, Yandex, Seznam, Naver and others that pages changed.
Two routes, either is enough:

- **Crawler Hints** in Cloudflare (step 5 above): automatic, uses
  Cloudflare's own key.
- **`pnpm indexnow`** after a production deploy: checks the key file is
  live on purrhaps.io, reads the live sitemap and submits every URL with our
  key. It refuses staging hosts. It isn't in the deploy workflow yet; adding
  it as a step after the Cloudflare Pages deploy in
  `.github/workflows/production.yml` is a one-line change.

Don't ping more often than pages actually change.

## How to tell it's working

Check monthly; AI answers move slowly and lean on other sites mentioning us
(see `docs/off-site-launch-plan.md`).

1. **Bing Webmaster Tools > AI Performance**: how often Copilot and Bing AI
   summaries cite purrhaps.io, which pages, and the grounding queries.
   The single most direct signal.
2. **Bing > Search Performance** and **Google Search Console >
   Performance**: queries containing "daily puzzle", "puzzle games",
   "games like wordle", "cat puzzle". Watch impressions first; clicks come later.
3. **Cloudflare > AI Crawl Control**: requests by OAI-SearchBot,
   ChatGPT-User, PerplexityBot, Claude-SearchBot. `-User` agents fetch
   pages live for someone's question, so their hits mean an assistant
   opened the site to answer someone.
4. **Ask the assistants.** Use a logged-out or fresh chat with web search
   on, in ChatGPT, Perplexity, Microsoft Copilot, Claude and Gemini:
   - "What are some daily puzzle games like Wordle?"
   - "Free daily puzzle websites with a few short games each day"
   - "Cat-themed daily puzzle game"
   - "What is Purrhaps?"
   Record date, assistant, prompt, whether Purrhaps appears, and which
   sources it cites. The cited sources are the best targets for the
   off-site plan. "What is Purrhaps?" should be answered correctly first;
   the generic prompts take longer.
