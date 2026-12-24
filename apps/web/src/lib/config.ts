/** Display name of the platform. */
export const SITE_NAME = "Purrhaps";

export const SITE_TAGLINE = "Three free daily puzzle games in your browser, set by Mewtex the cat: word, logic, memory and number puzzles, the same for everyone, new every midnight Pacific.";

/**
 * Official Purrhaps profiles elsewhere (the X account, Product Hunt page and
 * so on), as full URLs. Search engines use them to tell this Purrhaps from
 * others with the same name. Only add accounts Asuna LLC runs.
 */
export const SAME_AS: readonly string[] = [];

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Which deployment this build is. staging.purrhaps.io is staging
 * (NEXT_PUBLIC_SITE_ENV=staging): it shows a "Staging" badge and asks search
 * engines not to index it. purrhaps.io (Cloudflare Pages) and local builds
 * leave it unset.
 */
export const IS_STAGING = process.env.NEXT_PUBLIC_SITE_ENV === "staging";

/**
 * Cloudflare Web Analytics site token (the CF_BEACON_TOKEN repo variable,
 * production only). Unset today: Cloudflare injects the beacon automatically
 * (EU, UK and Swiss visitors excluded; see AGENTS.md). When set, the host pages
 * load the beacon themselves and the Web Analytics site must be switched to JS
 * Snippet installation, or visits count twice. Empty loads nothing.
 */
const beaconToken = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN ?? "";
export const CF_BEACON_TOKEN = !IS_STAGING && /^[0-9a-f]{32}$/.test(beaconToken) ? beaconToken : "";

/**
 * Where game bundles and daily manifests are served from. Defaults to the
 * cdn/ folder of this same static site; point it at a real CDN later.
 */
export const CDN_BASE_URL = (process.env.NEXT_PUBLIC_CDN_BASE_URL ?? `${BASE_PATH}/cdn`).replace(/\/$/, "");

/**
 * Optional accounts (Supabase). Both are public values: the publishable key
 * only allows what the database's row-level security allows. Leave them unset
 * and the site is guest-only, with no sign-in button.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const ACCOUNTS_ENABLED = SUPABASE_URL !== "" && SUPABASE_PUBLISHABLE_KEY !== "";

/**
 * Cloudflare Turnstile site key (public) for the bot check before a sign-in
 * code is emailed (lib/botCheck.ts). It must be live before the check is
 * switched on in Supabase, or email sign-in stops working. Empty runs no check.
 */
export const TURNSTILE_SITE_KEY = ACCOUNTS_ENABLED ? (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "") : "";

/**
 * Staging only: production's admin-insights Edge Function. The admin dashboard
 * on staging reads production's numbers there with the staging session (the
 * function checks it against staging's dev list). Empty = this project's own.
 */
export const ADMIN_API_URL = IS_STAGING ? (process.env.NEXT_PUBLIC_ADMIN_API_URL ?? "") : "";

/**
 * In-site playtest feedback: the results screen's "Something off? Tell us"
 * panel. It sends to the `feedback` table in Supabase
 * (supabase/migrations/20261221120000_feedback.sql), so it shows wherever
 * Supabase is configured, staging and production alike. Off renders nothing.
 */
export const FEEDBACK_ENABLED = ACCOUNTS_ENABLED;

/**
 * Invitations to sign in (the streak nudge). Off until
 * a sign-in method works for every player: set NEXT_PUBLIC_ACCOUNT_PROMPTS=on
 * (the ACCOUNT_PROMPTS repo variable for deploys). Sign-in inside the
 * profile and results dialogs is there whenever accounts are enabled.
 */
export const ACCOUNT_PROMPTS = ACCOUNTS_ENABLED && process.env.NEXT_PUBLIC_ACCOUNT_PROMPTS === "on";

/**
 * Purrhaps Premium: past days need a subscription (or a staff account).
 * Off until payments are live: set NEXT_PUBLIC_PREMIUM=on (the PREMIUM repo
 * variable for deploys). Needs accounts; without them every day stays open.
 */
export const PREMIUM_ENABLED = ACCOUNTS_ENABLED && process.env.NEXT_PUBLIC_PREMIUM === "on";

/**
 * The dev tier (`is_dev()` in the database): Browse all games, `?unlock=1`
 * and days after today. On whenever accounts are; then days after today are
 * hidden from everyone else. Guest-only builds (local, CI) keep every day open.
 */
export const DEV_TIER_ENABLED = ACCOUNTS_ENABLED;

/**
 * Anonymous usage and health events (lib/events.ts), stored in the same
 * Supabase project. Off until NEXT_PUBLIC_EVENTS=on (the EVENTS repo variable).
 */
export const EVENTS_ENABLED = ACCOUNTS_ENABLED && process.env.NEXT_PUBLIC_EVENTS === "on";

/** The price as players read it. Keep in step with the Stripe price. */
export const PREMIUM_PRICE_LABEL = "US$3 a month";
