# Switching production to live Stripe payments

**Status:** production has used live Stripe since 2026-12-25 01:04 UTC, and
**sales have been open** since 01:29 UTC. The first real purchase was checked
and refunded the same day (step 5). Still to do: "Afterwards".

This moves production (`qvskhrntyactrowgazqv`) from the Stripe sandbox to real
payments. Staging stays on the sandbox for good.

The switch changes four Edge Function secrets on production and nothing in
the site, so it needs no deploy. **Don't start step 4 without the owner's
go-ahead for real payments.**

This repo is public: no keys, customer ids, names or emails in here. Secrets
live in the macOS Keychain under account `purrhaps`.

## 1. Before the switch

- [x] **Managed Payments is active on the live account** (Stripe Support, in
      chat, 2026-12-25). Stripe then acts as merchant of record and handles
      sales tax and VAT.
- [x] Selling before the country block is on: the owner's decision, 2026-12-25.
      We cancel and refund any sale from an uncovered country, and the terms
      say so. "Every day" below finds them.
- [x] The Managed Payments billing code is on `main` and deployed to
      production with `pnpm supabase:push`.
- [x] The terms and privacy pages describe Managed Payments.
- [x] The owner has approved the switch, with sales closed (2026-12-25).
- [x] The owner has approved opening sales, and one real $3 purchase and refund
      (2026-12-25).
- [x] The failed-payment fix is on `main` and on production, with its
      migration (checked 2026-12-25).
- [x] The live account has its product, price, portal, webhook and payment
      methods (step 2).
- [x] The email settings and the production key are done (step 3).
- [x] Tested on staging with Managed Payments and test cards (2026-12-25):
      checkout, card change, declined renewals paid both ways, cancelling,
      refunds, duplicates and account deletion.
- [x] The key passes `scripts/stripe-key-check.sh live
      price_1Upif1DA3qPEOG4hSXceWHn1` (2026-12-25). Run it again just before
      the switch; it charges nothing.

## 2. What the live account has

Made and checked with the Stripe CLI on 2026-12-23: an unpaid $3.00 payment
page and the portal both opened, and nothing was charged. None of these ids
is secret.

| Thing | Setting |
| --- | --- |
| Product `prod_VrRY4mK5hu9kn8` | "Purrhaps Premium", tax code `txcd_10201004` (streamed games, subscription; eligible for Managed Payments). **Never give it a default price**: Stripe refuses to deactivate a default price, and that is how we stop sales (step 6). |
| Price `price_1Upif1DA3qPEOG4hSXceWHn1` | $3.00 USD a month, tax behavior `inclusive`. **Keep it inclusive**: Managed Payments adds tax on top of any other price. |
| Customer portal `bpc_1Upif5DA3qPEOG4hQAyM9suN` | The default, which the code relies on. Update card, name, email, phone: on. **Update address: off**, so a subscriber can't move to a country where the tax is ours. Invoice history: on. Cancel: on, at the end of the billing period. Change plan and pause: off. Links to `/terms/` and `/privacy/`. |
| Webhook `we_1Upif2DA3qPEOG4h1qK6J1by` | Production's `stripe-webhook`, events `customer.subscription.created`, `.updated`, `.deleted` and `checkout.session.completed`, API version `2026-11-18.endive` |
| Payment methods `pmc_1UnVkTDA3qPEOG4h46DP0o26` | Cards (including Apple Pay) and Link only. **Managed Payments ignores this** and has its own setting (step 3). |

Its signing secret is in the Keychain as `STRIPE_LIVE_WEBHOOK_SECRET`.

**The CLI's live login has its own config file.** With only `-p`, logging in
also moves plain `stripe` commands to the new profile, which would point
every other session on the machine at live. Keep plain `stripe` on the
sandbox and use this for live:

```sh
live() { stripe "$@" --live --config "$HOME/.config/stripe/live.toml" -p purrhaps-live; }
live get /v1/account | grep '"id"'     # acct_1UnVjyDA3qPEOG4h
stripe get /v1/account | grep '"id"'   # acct_1UnThlRkwdBT0rC9, the sandbox
```

## 3. Settings made in the live Dashboard

Stripe has no API for these.

**Managed Payments.** The owner did 1 to 3 on 2026-12-25. Support passed 4 to a
specialized team, who will email; launch doesn't wait for it.

1. Open [Settings → Managed Payments](https://dashboard.stripe.com/settings/managed-payments)
   in the live account, read the terms and pricing, and click **Get started**.
2. Follow its steps. Stripe reviews eligibility; the product already has an
   eligible tax code. Don't let it change the price or its "inclusive" setting.
3. On the same page, choose whether refund requests Stripe finds eligible are
   approved automatically (the default) or come to us first.
4. Ask [Stripe Support](https://support.stripe.com/contact) for two settings
   the Dashboard doesn't have, on the live account and the sandbox:
   - [Block purchases from countries](https://support.stripe.com/questions/block-payments-from-tax-unsupported-countries)
     where Stripe doesn't take on the tax. Without it they can buy, and the
     tax is ours.
   - ["No local payment methods"](https://support.stripe.com/questions/payment-method-configurations-for-managed-payments).
     Without it, checkout and the portal also offer Cash App Pay in the US,
     and others elsewhere.

The API is no proof that it's active: before anyone had knowingly activated it,
the live account already made a Managed Payments page with the tax inside $3.
Support confirmed it on 2026-12-25. The first real payment then proves it
(step 5).

**Done by 2026-12-25:**

1. **Receipts:** [Settings → Business → Customer emails](https://dashboard.stripe.com/settings/emails).
   Successful payments and Refunds are on. Managed Payments receipts and
   refund emails come from Link whatever this says.
2. **Billing emails:** [Settings → Billing → Subscriptions and emails](https://dashboard.stripe.com/settings/billing/automatic).
   Emails for failed payments and expiring cards are on, and players update
   their card on Stripe's hosted page. When every retry fails, Stripe cancels
   the subscription.
3. **Key:** [API keys](https://dashboard.stripe.com/apikeys). A restricted key,
   in the Keychain as `STRIPE_LIVE_SECRET_KEY`. Everything is None except:

   | Resource | Permission | Used for |
   | --- | --- | --- |
   | Customers | Write | a customer for each new subscriber |
   | Checkout Sessions | Write | open the payment page, find and close old ones |
   | Customer portal | Write | "Manage subscription" |
   | Subscriptions | Write | read them for the webhook and the admin dashboard, cancel them |
   | Invoices | Write | void unpaid ones, read revenue for the admin dashboard |

   To replace it, save the new value without it showing on screen. This asks
   twice; paste it and press Return each time:

   ```sh
   security add-generic-password -U -a purrhaps -s STRIPE_LIVE_SECRET_KEY -w
   ```

   **What it can't do** (tested 2026-12-25): see the balance, payouts,
   transfers, charges or disputes; **refund**; cancel payouts; change products, prices,
   coupons, webhooks or payment methods. Those five permissions also bring
   read access to products, payment intents, setup intents and credit notes.

   **What it still can do:** Subscriptions and Invoices Write can bill a card a
   customer has saved, and Customer portal Write can change the portal's
   settings. The app needs all three. Refunds were settled with the first real
   sale: "permission denied". Keep it that way, so a leaked key can't send
   money out, and refund in the Dashboard.

If the key check names a missing permission, edit the key in the Dashboard.
Its value stays the same.

## 4. The switch

The switch keeps sales closed until everything is checked: with the live price
off, Get Premium says "Premium isn't on sale right now. Check back soon." and
nobody can pay. Opening is
one command. So a to e can run before Managed Payments is confirmed, with the
owner's go-ahead for the switch. Only f has to wait for it.

Run from the repo root, with `live` defined as in step 2.

```sh
PROD=qvskhrntyactrowgazqv
LIVE_PRICE_ID=price_1Upif1DA3qPEOG4hSXceWHn1

# Must print the sandbox's id, then live's (step 2). Stop if not.
stripe get /v1/account | grep '"id"'; live get /v1/account | grep '"id"'
# Must print rk_liv, then whsec_. Stop if not.
for n in STRIPE_LIVE_SECRET_KEY STRIPE_LIVE_WEBHOOK_SECRET; do
  security find-generic-password -a purrhaps -s "$n" -w | cut -c1-6
done

# Close sales.
live post "/v1/prices/$LIVE_PRICE_ID" -d active=false

# a. Stop the sandbox talking to production (not staging's endpoint).
stripe post /v1/webhook_endpoints/we_1Uo0caRkwdBT0rC9VeIFRzQf -d disabled=true

# b. Start the live webhook.
live post /v1/webhook_endpoints/we_1Upif2DA3qPEOG4h1qK6J1by -d disabled=false

# c. Note the time, then set the secrets in one go. The test key is the sandbox
#    key production uses today, for the admin dashboard's Test view.
SWITCH_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"; echo "$SWITCH_AT"
umask 077; SECRETS="$(mktemp)"
{
  printf 'STRIPE_SECRET_KEY='; security find-generic-password -a purrhaps -s STRIPE_LIVE_SECRET_KEY -w
  printf 'STRIPE_WEBHOOK_SECRET='; security find-generic-password -a purrhaps -s STRIPE_LIVE_WEBHOOK_SECRET -w
  printf 'STRIPE_PRICE_ID=%s\n' "$LIVE_PRICE_ID"
  printf 'STRIPE_TEST_SECRET_KEY='; security find-generic-password -a purrhaps -s STRIPE_SANDBOX_SECRET_KEY -w
} > "$SECRETS"
npx --no-install supabase secrets set --remote="$PROD" --env-file "$SECRETS" --yes
rm -f "$SECRETS"

# d. Straight away, forget the sandbox's customers and subscriptions.
sed "s/__SWITCH_AT__/$SWITCH_AT/" supabase/manual/stripe-live-cleanup.sql > /tmp/stripe-cleanup.sql
npx --no-install supabase db query --remote="$PROD" --file /tmp/stripe-cleanup.sql --yes
rm /tmp/stripe-cleanup.sql

# e. Check the live webhook and key for free: a one-day trial with no card,
#    for a customer who isn't a player. Must print 0 (delivered).
C="$(live post /v1/customers -d "description=webhook check, safe to delete" | jq -r .id)"
live post /v1/subscriptions -d customer="$C" -d trial_period_days=1 \
  -d "trial_settings[end_behavior][missing_payment_method]=cancel" \
  -d "items[0][price_data][product]=prod_VrRY4mK5hu9kn8" -d "items[0][price_data][currency]=usd" \
  -d "items[0][price_data][unit_amount]=300" -d "items[0][price_data][recurring][interval]=month" | jq .status
sleep 10
live get "/v1/events?type=customer.subscription.created&limit=1" | jq '.data[0].pending_webhooks'
live delete "/v1/customers/$C" --confirm

# f. Open sales. Only once Managed Payments is confirmed active.
live post "/v1/prices/$LIVE_PRICE_ID" -d active=true
```

On 2026-12-25 production had 2 customers and 1 entitlement, all from sandbox
testing, so expect
`customers_deleted` 2, `entitlements_deleted` 1 and both `_left` counts 0. The
entitlement goes with its customer. That one test player loses Premium;
accounts, results and streaks stay.

A row left over was made during the switch. Look its customer up with
`live get /v1/customers/<id>`: if live Stripe has it, keep it; if it says "No
such customer", delete that row.

Then cancel any sandbox subscription still running for a production player, so
it doesn't renew into nowhere.

## 5. Check it with one real purchase

Use a real card and a player account that isn't staff (staff already have
Premium). It costs $3, refunded at the end; Stripe keeps its fees, roughly 50
cents, and in some places the sales tax.

1. Buy Premium on purrhaps.io. The Stripe page shows $3.00 a month with tax
   included, says "Sold through Link", offers only cards, Apple Pay, Google Pay
   and Link, and has no sandbox badge.
2. Pay on Stripe's page. It returns to the site, and Premium turns on within
   about 20 seconds.
3. In the live Dashboard: the payment is there, and the webhook's event
   deliveries all show 200. Then prove it was a Managed Payments sale. This
   must print `stripe`, and the charge must start with `LINK.COM*`:

   ```sh
   live get "/v1/invoices?limit=1" | jq -r '.data[0].automatic_tax.liability.type'
   live get "/v1/charges?limit=1" | jq -r '.data[0].calculated_statement_descriptor'
   ```

   If not, close sales (step 6) and refund.
4. The receipt email arrives from Link. The card statement says
   `LINK.COM* PURRHAPS` (this can take a day or two).
5. Account → Manage subscription: change the card on Stripe's page, and return
   to the site. Premium is still on.
6. Manage subscription again: cancel. Stripe shows an end date a month away,
   and **Premium stays on** at purrhaps.io.
7. Refund the payment in full in the Dashboard. The production key can't
   (step 3).
8. In the Dashboard, cancel the subscription immediately. Premium turns off,
   and the refund email arrives.

**Done on 2026-12-25** with one $3.00 sale in Washington: Managed Payments, the
tax on Stripe, Premium on within seconds and still on after cancelling. The
refund returned the $3.00, and Stripe returned the $0.28 tax. It kept a $0.39
processing fee; its 3.5% Managed Payments fee wasn't in that entry. Changing the
card was tested only in the sandbox.

If step 2 fails, look at the webhook deliveries first, then the
`stripe-webhook` logs in Supabase. Stripe retries for three days, so a fixed
webhook catches up by itself.

## 6. Rolling back

**Stop new sales, but keep the live keys.** Going back to sandbox keys once
real people pay would break their portal, cancelling and account deletion, and
would hand out Premium for test cards again.

```sh
live post /v1/prices/price_1Upif1DA3qPEOG4hSXceWHn1 -d active=false   # stop
live post /v1/prices/price_1Upif1DA3qPEOG4hSXceWHn1 -d active=true    # resume
```

It takes effect at once. Buying says "Premium isn't on sale right now. Check
back soon."; existing
subscribers keep Premium, renewals, the portal and cancelling. (Payment pages
already open can still be paid, so check for late payments.)

**Don't roll back by turning Managed Payments off.** New sales would then leave
sales tax and VAT to us. If Stripe suspends it, stop sales and ask the owner.

Other problems:

- **Charged but no Premium:** fix the webhook, then resend the failed events
  from the Dashboard. Or refund and cancel.
- **Billing calls refused:** run the key check, and edit the key's permissions.
- **Key leaked:** it could bill saved cards, so act at once. Roll it in
  the Dashboard, save the new one to the Keychain and repeat step 4c with it.
- **Don't set the repository variable `PREMIUM` to `off`** once anyone has
  paid. It hides Manage subscription, and deleting an account would no longer
  cancel its subscription, so Stripe would keep charging.

## Afterwards

- Limit the logins on the machine that did the switch. End the live one with
  `stripe logout --config ~/.config/stripe/live.toml -p purrhaps-live`. The
  everyday login was also authorized for live: run `stripe login --new-session`
  and approve **only the sandbox**. To block live CLI access for everyone, use
  [Settings → Team and security → MCP and CLI access](https://dashboard.stripe.com/settings/mcp).
- With production working, delete `STRIPE_LIVE_WEBHOOK_SECRET` from the Keychain
  (`security delete-generic-password -a purrhaps -s STRIPE_LIVE_WEBHOOK_SECRET`).
  Supabase holds the working copy. Keep `STRIPE_LIVE_SECRET_KEY`: the daily
  check uses it.
- The admin dashboard on staging reads production's Stripe through
  production's `admin-insights`, so it shows real revenue after the switch. It
  opens on Live. Its Test view uses `STRIPE_TEST_SECRET_KEY`, set in step 4c.
  The key check covers what it needs.
- Run the key check again after any change that adds a Stripe call.
- When Stripe turns on the country block, check it with an address in Chile, in
  the sandbox if it's on there. Keep the daily check: the block only works at
  checkout, and buyers can still change their address in Link.

## Every day: sales from uncovered countries

```sh
pnpm uncovered-sales
```

It lists paid sales where Stripe didn't take on the tax, with the country and
no personal details. It only reads. Exit code 0: none. 1: some need a refund.
3: the check itself failed, so run it again.

**Each refund needs the owner's OK.** Then:

```sh
pnpm uncovered-sales refund <invoice id>
```

That ends the subscription at once and, where the key may refund (the
sandbox), refunds it in full and takes it off the list. It asks for
confirmation; an agent with the owner's OK for that sale adds `--yes`. The live
key can't refund, so on live it cancels and then says so: refund it in the Dashboard, then run
`pnpm uncovered-sales done <invoice id>`.

Tested on staging with a sale to Chile (2026-12-25).

## Managed Payments: tax, prices and what buyers see

Every checkout is a [Managed Payments](https://docs.stripe.com/payments/managed-payments)
one. Checked in the sandbox on 2026-12-25:

| Buyer | Pays | Tax inside it |
| --- | --- | --- |
| Seattle, Washington | $3.00 | $0.29 (10.55%) |
| Austin, Texas | $3.00 | $0.22 (8%) |
| Salem, Oregon | $3.00 | none |
| UK | £2.44 | £0.41 VAT (20%) |
| France | €2.91 | €0.49 VAT (20%) |
| Germany | €2.91 | €0.47 VAT (19%) |

- **Who sells:** Asuna LLC provides Premium. Link, a Stripe company, is the
  merchant of record: checkout, receipts and invoices say "Sold through Link".
  Don't call Stripe the seller in anything players read.
- **Card statement:** `LINK.COM* PURRHAPS` (the live account's descriptor).
- **Local currency** can't be turned off. Stripe's rate includes a 2 to 4% fee
  the buyer pays, and the local amount can change at each renewal. We found no
  way for the buyer to switch back to dollars.
- **Refunds:** we can refund in the Dashboard. Buyers can also ask Link, and
  Stripe may refund within 60 days, or without us if we don't answer it within
  48 hours. A refund doesn't end the subscription: cancel it too.
- **Cost:** [3.5% of each payment](https://support.stripe.com/questions/managed-payments-pricing)
  on top of the usual card and subscription fees: roughly 50 cents of each $3
  in the US, and more abroad, before the tax above.
- **Where we sell:** only in the
  [countries where Stripe takes on the tax](https://docs.stripe.com/payments/managed-payments/tax-compliance.md)
  (more than 80), by the billing address typed at checkout. Until Stripe turns
  on its block, buyers elsewhere can pay, and we cancel and refund them.
- **Data requests:** a buyer can ask Link to erase their data. Stripe then ends
  the subscription and deletes the customer; the billing function copes.
- **A declined renewal** can be fixed two ways on Stripe's page. "Update payment
  method" pays and saves the new card. "Pay now" pays but keeps the declined
  card, so the next renewal fails again. Support should suggest the first.
