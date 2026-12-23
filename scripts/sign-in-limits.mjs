/**
 * The bot check, limits and strength of sign-in codes, in Supabase Auth. See
 * README → "Bot check and sign-in limits".
 *
 *   pnpm sign-in-limits <staging|production>                  show the settings
 *   pnpm sign-in-limits <staging|production> on [--emails n]  bot check on, limits set
 *   pnpm sign-in-limits <staging|production> off              roll back: check off, old limits
 *                                                             (codes stay as `on` made them)
 *
 * `on` first makes sure the live site already sends the check's token: Supabase
 * refuses every email sign-in without one. Reads the Supabase CLI's login and
 * the Turnstile secret from the macOS Keychain, or SUPABASE_ACCESS_TOKEN and
 * TURNSTILE_SECRET_KEY. Never prints either.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const SITES = {
  // Staging shares production's email allowance, so it gets a small part of it.
  staging: {
    ref: "sunqrwhsspopwxajppuk",
    siteKeyVariable: "STAGING_TURNSTILE_SITE_KEY",
    secret: "TURNSTILE_STAGING_SECRET_KEY",
    emails: 10,
  },
  production: {
    ref: "qvskhrntyactrowgazqv",
    siteKeyVariable: "TURNSTILE_SITE_KEY",
    secret: "TURNSTILE_SECRET_KEY",
    emails: 100,
    url: "https://purrhaps.io",
  },
};

/** Code requests per five minutes from one IP address (Supabase also allows a first burst of 30). */
const PER_ADDRESS = 5;
/**
 * Checking a code has no bot check, so a code must not be guessable: 8 digits
 * (CODE_LENGTH in apps/web/src/lib/authErrors.ts), 15 minutes, and 10 tries
 * per five minutes from one IP address.
 */
const CODES = { mailer_otp_length: 8, mailer_otp_exp: 900, rate_limit_verify: 10 };
/** Supabase's defaults, which both projects had before the bot check. */
const BEFORE = { security_captcha_enabled: false, rate_limit_email_sent: 30, rate_limit_otp: 30 };
const SHOWN = [
  "security_captcha_enabled",
  "security_captcha_provider",
  "rate_limit_email_sent",
  "rate_limit_otp",
  "rate_limit_verify",
  "smtp_max_frequency",
  "mailer_otp_length",
  "mailer_otp_exp",
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function keychain(service, account) {
  const value = spawnSync("security", ["find-generic-password", "-s", service, "-a", account, "-w"], {
    encoding: "utf8",
  }).stdout?.trim();
  const encoded = value?.match(/^go-keyring-base64:(.+)$/)?.[1];
  return encoded ? Buffer.from(encoded, "base64").toString("utf8") : value;
}

const [name, action = "show", ...rest] = process.argv.slice(2);
const site = SITES[name];
if (!site || !["show", "on", "off"].includes(action)) {
  fail("Usage: pnpm sign-in-limits <staging|production> [on [--emails n] | off]");
}
const emails = rest[0] === "--emails" ? Number(rest[1]) : site.emails;
if (!Number.isInteger(emails) || emails < 1) fail("--emails needs a whole number of emails an hour.");

const token = process.env.SUPABASE_ACCESS_TOKEN || keychain("Supabase CLI", "supabase");
if (!token) fail("Not logged in to Supabase: run `npx supabase login`.");

async function auth(method, body) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${site.ref}/config/auth`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) fail(`Supabase answered ${res.status} to ${method}.`);
  return res.json();
}

/** Whether the scripts the live home page loads carry this site key. */
async function liveSiteHas(siteKey) {
  const html = await (await fetch(site.url, { cache: "no-store" })).text();
  const scripts = [...new Set(html.match(/\/_next\/static\/[^"'\\]+\.js/g) ?? [])];
  const bodies = await Promise.all(scripts.map(async (path) => (await fetch(site.url + path)).text()));
  return bodies.some((body) => body.includes(siteKey));
}

if (action === "on") {
  const secret = process.env.TURNSTILE_SECRET_KEY || keychain(site.secret, "purrhaps");
  if (!secret) fail(`No Turnstile secret: set TURNSTILE_SECRET_KEY, or add ${site.secret} to the Keychain.`);
  const siteKey = spawnSync("gh", ["variable", "get", site.siteKeyVariable], { encoding: "utf8" }).stdout?.trim();
  if (!siteKey) fail(`The repository variable ${site.siteKeyVariable} is not set.`);
  if (site.url && !(await liveSiteHas(siteKey))) {
    fail(`${site.url} doesn't run the bot check yet. Deploy it first, or every email sign-in would fail.`);
  }
  if (!site.url) console.log("Staging is behind Cloudflare Access: make sure its last deploy has the bot check.");
  // The email says how long its code lasts, so it changes with the setting.
  const email = readFileSync(new URL("../supabase/templates/sign-in-code.html", import.meta.url), "utf8");
  await auth("PATCH", {
    ...CODES,
    mailer_templates_magic_link_content: email,
    mailer_templates_confirmation_content: email,
    security_captcha_enabled: true,
    security_captcha_provider: "turnstile",
    security_captcha_secret: secret,
    rate_limit_email_sent: emails,
    rate_limit_otp: PER_ADDRESS,
  });
}
if (action === "off") await auth("PATCH", BEFORE);

const config = await auth("GET");
console.log(`${name} (${site.ref})`);
for (const key of SHOWN) console.log(`  ${key}: ${config[key]}`);
