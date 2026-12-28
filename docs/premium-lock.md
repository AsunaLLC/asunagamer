# The Premium lock

Past days and unlimited random games are Premium; today's puzzles and one
random game a day are free. The server enforces that; the site's
own locks (`apps/web/src/lib/access.ts`) only show the right screen.

## How it works

`pnpm assemble` with Premium on writes no puzzle to the public files. Every
queued day and level goes to `apps/web/edge/generated/locked.json` (gitignored),
which `wrangler pages deploy` bundles into the Pages Function
`functions/cdn/[[path]].ts`. The rules are in `apps/web/edge/lock.ts`:

| Request | Who gets it |
| --- | --- |
| Today, with the day's free random game | Everyone. No sign-in, no database call. |
| A past day | Premium, or a player who finished one of its puzzles (below). |
| A random-game level, by its own address | Premium. Today's free one too: it only comes with today. |
| A later day | Nobody on production. On staging, devs. |

- "Today" is the server's clock, with ten minutes of grace either side of
  midnight for players whose clocks are off.
- The whole queue is in every deployment, so a new day opens at midnight even
  if no deploy ran, and each deployment, at each of its addresses, locks its own
  past days.
- Any doubt keeps a puzzle locked: no session, a database error, an odd reply.
- Answers are `private, no-store`: never cached, never shared between players.
- Never put a `_worker.js` in `apps/web/out`: Pages would then ignore
  `functions/`, and the lock with it. Staging's sign-in helper is
  `functions/api/access-token.ts`, routed in staging builds only.
- `_routes.json` sends only `/cdn/daily/*` and `/cdn/levels/*` to the Function.
  The catalogs, game bundles and pages stay static files.
- `next dev` can't run the Function, so `pnpm dev` keeps puzzles public
  (`assemble --open`), and `scripts/serve-static.mjs` serves them to anyone.
  Run the real thing with `pnpm dlx wrangler@4 pages dev apps/web/out`.

## The free random game

Everyone without Premium gets one level a day, the same for all. It travels
inside today's manifest (`freeLevel`), so it costs no extra request, the server
alone decides which one it is, and the encrypted backup carries it too.
`withFreeLevel` adds it only while the day is today by the server's clock, with
the same ten minutes of grace. A past or later day never includes it, whoever
asks.

The picks are in the private `content/free.json` and in the Function's own
code, never in a public file. `pnpm free-games` draws them with real randomness
(`packages/core/src/freeLevel.ts` has the rules), so this public repository
doesn't give later ones away. Today's pick never changes once the day is live.

## Days a player keeps without Premium

- **Opened on this device:** the browser saves its own copy
  (`apps/web/src/lib/savedDays.ts`), so reopening never asks the server.
- **Finished while signed in:** `can_open_day()` looks for a result the server
  can trust. The browser reports results, so a row alone proves nothing; it
  counts if the database first received it while that day was free
  (`first_synced_at`), or while the player had Premium (`keeps_access`).

A day finished offline or signed out stays on that device only.

## When something is down

| What fails | Today | Past days and levels |
| --- | --- | --- |
| Supabase | Loads. | Locked, "try again later". Saved copies still open. |
| The Function (free quota used up, 100,000 requests a day, resets 00:00 UTC) | Loads from its backup. | Locked, the same. |
| Both at once | Loads only in a browser that already opened it today. | Locked, the same. |

The backup is `cdn/backup/{n}.json`: today (and in the release window tomorrow)
encrypted with AES-256-GCM. `free_day_key()` gives anyone the key while that
date is today in Seattle, by the database's clock, and never again. When the quota runs out,
Cloudflare answers from static files ("fail open", both projects' setting), so
the site gets a placeholder instead of the lock's answer and switches over.
Each deployment carries backups for its own days only, so production needs its
daily deploy for this; the health check starts one if it was missed. Staging,
deployed only on a push, may have none.

Cloudflare also keeps serving a file that an earlier deployment had, for up to a
week, when the current one has nothing at that address. The Function hides that,
but in an outage old public puzzles would come back. So `assemble` puts an empty
placeholder (`{"error":"unavailable"}`) where every day and level used to be;
the site reads one as "the lock is down".

## Secrets

One per environment, at least 32 characters, the same value in two places:

| Environment | GitHub Actions secret | Supabase Vault |
| --- | --- | --- |
| Production | `DAY_KEY_SECRET` | `day_key_secret` in `purrhaps` |
| Staging | `STAGING_DAY_KEY_SECRET` | `day_key_secret` in `purrhaps-staging` |

A deploy build stops if its secret is missing. To rotate, change both and
redeploy; until the deploy finishes only the backup is affected. `pnpm health`
opens production's backup every run, so a mismatch shows up there.

## Limits

- The Function may be 3 MB compressed on the free plan. The queue and levels
  are about 100 KB; `assemble` stops at 2.5 MB.
- Rolling production back to a commit from before the lock makes past days
  public again.
- A player can copy what they are allowed to open, and puzzles from before the
  content split are in this repository's history. Neither is worth building
  against.
