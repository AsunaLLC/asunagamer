#!/usr/bin/env bash
# Can a Stripe key do everything the Edge Functions ask of it? Makes each call
# they make, with a throwaway customer and an unpaid Checkout page, then
# expires the page and deletes the customer. Charges nothing.
#
# Usage: scripts/stripe-key-check.sh sandbox <price id>
#        scripts/stripe-key-check.sh live <price id>
# "sandbox" uses the Stripe CLI's own login. "live" reads the restricted key
# from the macOS Keychain (service STRIPE_LIVE_SECRET_KEY, account purrhaps)
# and never prints it.
set -euo pipefail

mode="${1:-}"
price="${2:-}"
if [[ ! "$mode" =~ ^(sandbox|live)$ || ! "$price" =~ ^price_ ]]; then
  echo "Usage: $0 sandbox|live <price id>" >&2
  exit 2
fi

flags=()
if [ "$mode" = live ]; then
  STRIPE_API_KEY="$(security find-generic-password -a purrhaps -s STRIPE_LIVE_SECRET_KEY -w)"
  export STRIPE_API_KEY
  [[ "$STRIPE_API_KEY" == rk_live_* ]] || { echo "The stored key is not a live restricted key." >&2; exit 2; }
  flags=(--live)
fi

customer=""
session=""
failed=0
reply=""

# call <label> <get|post|delete> <path> [args...]: fails only on a missing
# permission or an unexpected error. A made-up id answering "no such" is fine.
call() {
  local label="$1" verb="$2" path="$3" kind message
  shift 3
  [ "$verb" = get ] || set -- "$@" --confirm
  reply="$(stripe "$verb" "$path" ${flags[@]+"${flags[@]}"} "$@" 2>/dev/null || true)"
  kind="$(jq -r 'if .error then (.error.code // .error.type) else "ok" end' <<<"$reply" 2>/dev/null || true)"
  if [ "$kind" = ok ] || { [ "$kind" = resource_missing ] && [[ "$path" == *_doesnotexist* ]]; }; then
    echo "ok    $label"
  else
    message="$(jq -r '.error.message // empty' <<<"$reply" 2>/dev/null | sed -E 's/[rs]k_(live|test)_[^ ]+/<key>/g' || true)"
    echo "FAIL  $label: ${message:-no answer from Stripe}"
    failed=1
  fi
}

cleanup() {
  [ -z "$session" ] || call "expire the unpaid page" post "/v1/checkout/sessions/$session/expire"
  [ -z "$customer" ] || call "delete the throwaway customer" delete "/v1/customers/$customer"
  [ "$failed" = 0 ] || exit 1
}
trap cleanup EXIT

call "Customers: write" post /v1/customers -d "description=Purrhaps key check, safe to delete"
customer="$(jq -r '.id // empty' <<<"$reply")"
[ -n "$customer" ] || exit 1

call "Customers: read" get "/v1/customers/$customer"
call "Checkout Sessions: write" post /v1/checkout/sessions \
  -d mode=subscription -d "customer=$customer" \
  -d "line_items[0][price]=$price" -d "line_items[0][quantity]=1" -d "managed_payments[enabled]=true" \
  -d "success_url=https://purrhaps.io/" -d "cancel_url=https://purrhaps.io/"
session="$(jq -r '.id // empty' <<<"$reply")"

call "Checkout Sessions: read" get "/v1/checkout/sessions?customer=$customer&limit=10"
call "Customer portal: write" post /v1/billing_portal/sessions -d "customer=$customer" -d "return_url=https://purrhaps.io/"
call "Subscriptions: read (list)" get "/v1/subscriptions?customer=$customer&status=all&limit=100"
call "Subscriptions: read (one)" get /v1/subscriptions/sub_doesnotexist
call "Subscriptions: write (cancel)" delete /v1/subscriptions/sub_doesnotexist
call "Invoices: read" get "/v1/invoices?customer=$customer&limit=10"
call "Invoices: write (void)" post /v1/invoices/in_doesnotexist/void
