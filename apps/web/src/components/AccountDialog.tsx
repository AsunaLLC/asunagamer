"use client";

import { pickLine } from "@purrhaps/theme";
import { type SubmitEvent, useEffect, useState } from "react";
import {
  deleteAccount,
  type OAuthProvider,
  sendEmailCode,
  signInWithProvider,
  signOut,
  useAccount,
  useEnabledProviders,
  verifyEmailCode,
} from "@/lib/account";
import { openBillingPortal, startCheckout } from "@/lib/billing";
import { BASE_PATH, PREMIUM_ENABLED, PREMIUM_PRICE_LABEL } from "@/lib/config";
import { currentPuzzleNumber } from "@/lib/day";
import { type PremiumState, usePremium } from "@/lib/premium";
import { Dialog } from "./Dialog";
import { MewtexSays } from "./MewtexSays";

type Step =
  | { kind: "choose" }
  | { kind: "code"; email: string }
  | { kind: "confirm-delete" };

const PROVIDERS: { id: OAuthProvider; label: string }[] = [
  { id: "google", label: "Continue with Google" },
  { id: "apple", label: "Continue with Apple" },
];

/** Sign-in for guests; email, sign-out and account deletion for signed-in players. */
export function AccountDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const account = useAccount();
  return (
    <Dialog open={open} title={account.status === "signed-in" ? "Your account" : "Sign in"} centered onClose={onClose}>
      {open && <AccountPanel onClose={onClose} />}
    </Dialog>
  );
}

export function AccountPanel({ onClose }: { onClose(): void }) {
  const account = useAccount();
  const enabled = useEnabledProviders();
  const premium = usePremium();
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Mewtex's line changes daily; read the date after hydration, not during render.
  const [lineSeed, setLineSeed] = useState(0);
  useEffect(() => {
    setLineSeed(currentPuzzleNumber());
  }, []);

  /** Run an account action, showing its error in the dialog instead of throwing. */
  async function run(action: () => Promise<void>, after?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await action();
      after?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function submitEmail(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const address = email.trim();
    void run(
      () => sendEmailCode(address),
      () => setStep({ kind: "code", email: address }),
    );
  }

  function submitCode(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step.kind !== "code") return;
    void run(() => verifyEmailCode(step.email, code.trim()), onClose);
  }

  const signedIn = account.status === "signed-in";

  return (
    <div className="account" aria-busy={busy}>
      {signedIn && step.kind !== "confirm-delete" && (
        <>
          <MewtexSays mood="smug" line={pickLine("signedIn", lineSeed)} />
          <p className="account-email">
            Signed in{account.email ? " as " : ""}
            {account.email && <b>{account.email}</b>}
          </p>
          <p className="muted">Your results and streak sync to every device you sign in on.</p>
          <PremiumLine premium={premium} />
          {PREMIUM_ENABLED && premium.status === "ready" && !premium.value.premium && (
            <button
              type="button"
              className="primary-button account-wide"
              disabled={busy}
              onClick={() => void run(async () => void (await startCheckout()))}
            >
              Get Premium for {PREMIUM_PRICE_LABEL}
            </button>
          )}
          {PREMIUM_ENABLED && premium.status === "ready" && premium.value.premium && premium.value.source === "subscription" && (
            <button type="button" className="ghost-button account-wide" disabled={busy} onClick={() => void run(openBillingPortal)}>
              Manage subscription
            </button>
          )}
          <button
            type="button"
            className="ghost-button account-wide"
            disabled={busy}
            onClick={() => void run(signOut, onClose)}
          >
            Sign out
          </button>
          <button
            type="button"
            className="text-button account-danger"
            disabled={busy}
            onClick={() => setStep({ kind: "confirm-delete" })}
          >
            Delete account
          </button>
        </>
      )}

      {signedIn && step.kind === "confirm-delete" && (
        <>
          <p>
            This deletes your account and every result saved in it, on all devices. It can&apos;t be undone.
            {PREMIUM_ENABLED && " Any Premium subscription is cancelled right away, with no further charges."}
          </p>
          <button
            type="button"
            className="primary-button account-wide account-delete"
            disabled={busy}
            onClick={() => void run(deleteAccount, onClose)}
          >
            Delete my account
          </button>
          <button type="button" className="text-button" disabled={busy} onClick={() => setStep({ kind: "choose" })}>
            Keep it
          </button>
        </>
      )}

      {!signedIn && step.kind === "choose" && (
        <>
          <MewtexSays mood="smug" line={pickLine("signIn", lineSeed)} />
          <p className="muted">
            Optional. Without an account, your results stay on this device. Sign in to keep your streak on every
            device.
          </p>
          {PROVIDERS.filter((p) => enabled?.includes(p.id)).map((p) => (
            <button
              key={p.id}
              type="button"
              className="ghost-button account-wide"
              disabled={busy || account.status === "loading"}
              onClick={() => void run(() => signInWithProvider(p.id))}
            >
              {p.label}
            </button>
          ))}
          <form className="account-form" onSubmit={submitEmail}>
            <label htmlFor="account-email">Or get a code by email</label>
            <input
              id="account-email"
              className="account-input"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button type="submit" className="primary-button account-wide" disabled={busy}>
              Email me a code
            </button>
          </form>
          <p className="muted account-legal">
            By signing in you agree to the <a href={`${BASE_PATH}/terms/`}>terms</a>. See how we handle your data in
            the <a href={`${BASE_PATH}/privacy/`}>privacy policy</a>.
          </p>
        </>
      )}

      {!signedIn && step.kind === "code" && (
        <form className="account-form" onSubmit={submitCode}>
          <p>
            We emailed <b>{step.email}</b>. Type the code from that email, or open its link in this browser. Check your spam folder if it isn&apos;t there in a minute.
          </p>
          <label htmlFor="account-code">Code</label>
          <input
            id="account-code"
            className="account-input account-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6,10}"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button type="submit" className="primary-button account-wide" disabled={busy}>
            Sign in
          </button>
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => {
              setCode("");
              setError(null);
              setStep({ kind: "choose" });
            }}
          >
            Use a different email
          </button>
        </form>
      )}

      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function paidThrough(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** The player's Premium status. Always one line, so the dialog keeps its height while it loads. */
function PremiumLine({ premium }: { premium: PremiumState }) {
  let text: string;
  if (premium.status === "unknown") text = "Premium: checking...";
  else if (!premium.value.premium) text = "Premium: off. Premium unlocks every past day.";
  else if (premium.value.source === "staff") text = "Premium: on (staff account).";
  else text = `Premium: on, paid through ${paidThrough(premium.value.periodEnd)}.`;
  return (
    <p className="muted account-premium" data-premium={premium.status === "ready" ? String(premium.value.premium) : "unknown"}>
      {text}
    </p>
  );
}
