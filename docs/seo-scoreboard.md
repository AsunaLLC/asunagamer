# Purrhaps search scoreboard · 2026-12-20

The live column is **before deployment**. Local comparisons use the production
static export (no base path, guest mode), starting at `171e218`. The measurements
show what a crawler can read, not a change in Google rankings.

| Signal | Live baseline | Local baseline | Local candidate |
| --- | ---: | ---: | ---: |
| Mobile Lighthouse SEO, home | 100 | 100 | 100 |
| Mobile Lighthouse accessibility, home | 96 | 96 | 100 |
| Lab LCP, home | 3.12 s | 3.46 s | 3.55 s |
| Lab CLS, home | 0 | 0 | 0 |
| Total blocking time, home | 169 ms | 45 ms | 27 ms |
| Public pages returning 200, indexable | 6/6 | 6/6 | 6/6 |
| Unique titles / descriptions | 6 / 4 | 6 / 4 | 6 / 6 |
| Correct canonical URLs | 0 | 0 | 6 |
| Sitemap URLs | 404 | 404 | 6 |
| Pages with OG and Twitter titles and descriptions | 0 | 0 | 6 |
| Pages with OG and Twitter image tags | 0 | 0 | 6 |
| Pages with one H1 | 5 | 5 | 6 |
| Public routes reachable by static links from home, including home | 4 | 4 | 6 |
| Game titles and descriptions in archive HTML | 0 | 0 | 24 |
| Home JSON-LD entities | 0 | 0 | 3 |

Lighthouse 13.9.1, default simulated mobile, one cold homepage navigation
per column. The SEO audit was already at its ceiling. Timing differences are
noisy, not evidence of faster loading. LCP is above the 2.5 s target. TBT is
not INP. Check field LCP, INP and CLS at the 75th percentile in Search Console
when there is enough traffic; these lab runs do not provide field data.

**Live recheck at `a982971` (before the image follow-up):** all six public
routes passed the no-JavaScript crawl, including 24 archive descriptions.
Mobile SEO stayed at 100, accessibility rose from 96 to 100, CLS stayed at
0, LCP measured 3.61 s and TBT 138 ms. This deployment also included other
changes, so the LCP difference cannot be attributed to the SEO work alone.

## What changed and why

1. **Discovery.** The live apex and six public pages returned 200, a missing
   page returned 404, `/games` redirected 308 to `/games/`, HTTP apex and
   HTTPS www redirected 301 to HTTPS apex. HTTP www went via HTTPS www.
   Cloudflare returned robots comments but no sitemap directive. The export
   now advertises one sitemap, using the same trailing-slash URLs as the
   canonicals. No query variants, game bundles, manifests or callbacks.
   The callback remains noindex. Staging has seven noindex pages and no
   sitemap entries; crawlers can still read the noindex tags.
2. **Search and share previews.** Home, play and spin used the same inaccurate
   one-puzzle description. All six pages now have distinct descriptions and
   matching social metadata. The follow-up uses the shared 1200×630 PNG and
   checks its dimensions. English language, mobile viewport and a working SVG favicon
   were already present. No alternate language versions, so no hreflang.
   The baseline had no web manifest; icons and manifest are a separate change.
3. **Content without JavaScript.** The landing skeleton had no H1. It now has
   a heading and visible rules. The archive was just “All days” and navigation.
   Open “Meet the puzzle games” to read the random library's titles and
   taglines and follow links to play and spin. No daily data, level names,
   puzzle schedules, or answers feed the guide. Play and spin still require
   JavaScript to run. The first guide placement moved when Mewtex loaded
   (CLS 0.010 at 390×844 and 0.026 at 320×560). Moving it above that message
   reduced archive CLS to 0.000 at both widths; landing stayed at 0.000.
4. **Schema validation output.** Parsed the exported JSON-LD and resolved
   references locally against the [Schema.org vocabulary](https://schema.org/version/latest/schemaorg-current-https.jsonld),
   including inherited property domains and ranges. Organization 1/1,
   WebSite 4/4, VideoGame 7/7 properties valid; 0 unresolved references.
   The site and game share Asuna LLC as publisher. This does not guarantee
   a Google rich result.
5. **Accessibility.** Lighthouse flagged white Play text at 4.35:1.
   The existing dark purple token gives 5.77:1; the contrast audit now passes.

## Release and recheck

CI checks the production export, then rebuilds with `NEXT_PUBLIC_SITE_ENV=staging`
and checks it locally, without needing access to the staging host. Use the
scheduled **Deploy production** run from `main` (the first hourly run in the
evening release window, Seattle time); confirm the
deployed SHA includes SEO. No manual dispatch is required. From `apps/web`
with Playwright Chromium installed:

```sh
# Against the local staging export, with the same NEXT_PUBLIC_BASE_PATH as the build:
node check-seo.mjs --staging
# After the production deploy:
node check-seo.mjs https://purrhaps.io/
curl -sSI http://purrhaps.io/
curl -sSI https://www.purrhaps.io/
curl -sSI https://purrhaps.io/games
pnpm dlx lighthouse@13.9.1 https://purrhaps.io/ --only-categories=performance,seo,accessibility --chrome-flags=--headless
```

The same checker with no URL tests `out/`. Expect six canonical URLs on
production, zero on staging. Check Cloudflare has preserved the sitemap
directive and is not blocking search bots. Validate the live homepage at
[Schema.org](https://validator.schema.org/).

**Domain owner:** verify the `purrhaps.io` Domain property in Google Search
Console via DNS TXT if not already verified. Submit `https://purrhaps.io/sitemap.xml`.
Inspect `/` and `/games/` with the live URL test, confirm Google's selected
canonical once indexed, and request indexing. Record release date and compare
the next 28 days with the previous 28 by landing page and branded vs non-branded
query: indexed URLs, impressions, clicks, CTR and average position. Allow weeks
for recrawling and ranking changes. Investigate exclusions before adding pages.
