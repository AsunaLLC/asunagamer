"use client";

import { pickLine } from "@purrhaps/theme";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import {
  deleteAccount,
  expectedProviderCount,
  type OAuthProvider,
  sendSignInEmail,
  signInWithProvider,
  signOut,
  useAccount,
  useEnabledProviders,
  verifyEmailCode,
} from "@/lib/account";
import { CODE_LENGTH, CODE_MAX, CODE_MIN, cleanCode, SendCodeError } from "@/lib/authErrors";
import { openBillingPortal, startCheckout } from "@/lib/billing";
import { BASE_PATH, PREMIUM_ENABLED, PREMIUM_PRICE_LABEL } from "@/lib/config";
import { currentPuzzleNumber } from "@/lib/day";
import { type PremiumState, refreshPremium, usePremium } from "@/lib/premium";
import { BotCheckBox, type BotCheckHandle } from "./BotCheckBox";
import { Dialog } from "./Dialog";
import { MewtexSays } from "./MewtexSays";
import { PaymentFailed, SubscriptionCancelled } from "./PaymentFailed";

type Step =
  | { kind: "choose" }
  | { kind: "code"; email: string; resendAt: number; earlier?: boolean }
  | { kind: "confirm-delete" };

const PROVIDERS: { id: OAuthProvider; label: string }[] = [
  { id: "google", label: "Continue with Google" },
  { id: "apple", label: "Continue with Apple" },
];

const RESEND_SECONDS = 60;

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
  // Room for the provider buttons while their check runs, so the email form never jumps when they
  // arrive (or doesn't, if the check fails). This panel opens on a tap, so it is never prerendered.
  const [reserved] = useState(() => (enabled === null ? expectedProviderCount() : 0));
  const providers = PROVIDERS.filter((p) => enabled?.includes(p.id));
  const premium = usePremium();
  const paymentFailed = PREMIUM_ENABLED && premium.status === "ready" && !premium.value.premium && premium.value.paymentFailed === true;
  const [cancelled, setCancelled] = useState(false);
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // No email is going out, but a code from an earlier one still works.
  const [offerCode, setOfferCode] = useState(false);
  const botCheck = useRef<BotCheckHandle>(null);
  // Mewtex's line changes daily; read the date after hydration, not during render.
  const [lineSeed, setLineSeed] = useState(0);
  useEffect(() => {
    setLineSeed(currentPuzzleNumber());
  }, []);

  const signedIn = account.status === "signed-in";
  useEffect(() => {
    if (signedIn || step.kind !== "code") return;
    // A mail app can leave this tab suspended for most of the cooldown.
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((step.resendAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, signedIn]);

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

  async function buyPremium() {
    // Not sent to checkout: this account already has a subscription, so show that one.
    if ((await startCheckout()) !== "redirecting") refreshPremium();
  }

  function sendCode(address: string) {
    setOfferCode(false);
    setSending(true);
    const choosing = step.kind === "choose";
    const google = choosing && providers.some((p) => p.id === "google");
    void run(async () => {
      try {
        await sendSignInEmail(address, { captchaToken: await botCheck.current?.token(), google });
        setCode("");
        enterCode(address, RESEND_SECONDS);
      } catch (err) {
        if (!(err instanceof SendCodeError)) throw err;
        // A code went out moments ago (sign-in was closed and reopened, say): ask for that one.
        if (err.reason === "wait") return enterCode(address, err.seconds);
        setOfferCode(choosing && err.reason === "paused");
        throw err;
      } finally {
        setSending(false);
      }
    });
  }

  function enterCode(address: string, resendIn: number, earlier = false) {
    setSecondsLeft(resendIn);
    setStep({ kind: "code", email: address, resendAt: Date.now() + resendIn * 1000, earlier });
  }

  function submitEmail(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    sendCode(email.trim());
  }

  function checkCode(value: string) {
    if (step.kind !== "code" || busy) return;
    void run(() => verifyEmailCode(step.email, value));
  }

  function changeCode(raw: string) {
    const next = cleanCode(raw);
    setCode(next);
    // A pasted or autofilled code arrives all at once: check it straight away.
    if (next.length >= CODE_MIN && next.length - code.length > 1) checkCode(next);
  }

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
          {paymentFailed ? <PaymentFailed onCancelled={() => setCancelled(true)} /> : <PremiumLine premium={premium} />}
          {cancelled && !paymentFailed && <SubscriptionCancelled />}
          {PREMIUM_ENABLED && premium.status === "ready" && !premium.value.premium && !paymentFailed && (
            <button
              type="button"
              className="primary-button account-wide"
              disabled={busy}
              onClick={() => void run(buyPremium)}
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
          {providers.map((p) => (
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
          {Array.from({ length: Math.max(0, reserved - providers.length) }, (_, i) => (
            <span key={`slot-${i}`} className="ghost-button account-wide account-provider-slot" aria-hidden="true">
              {PROVIDERS[0]!.label}
            </span>
          ))}
          <form className="account-form" onSubmit={submitEmail}>
            <label htmlFor="account-email">Email address</label>
            <input
              id="account-email"
              className="account-input"
              type="email"
              autoComplete="email"
              autoCapitalize="off"
              spellCheck={false}
              disabled={busy}
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <BotCheckBox start ref={botCheck} />
            <button type="submit" className="primary-button account-wide" disabled={busy}>
              {sending ? "Sending..." : "Email me a code"}
            </button>
          </form>
          <p className="muted account-legal">
            By signing in you agree to the <a href={`${BASE_PATH}/terms/`}>terms</a>. See how we handle your data in
            the <a href={`${BASE_PATH}/privacy/`}>privacy policy</a>.
          </p>
        </>
      )}

      {!signedIn && step.kind === "code" && (
        <>
          <MewtexSays mood="smug" line="Check your email." />
          <p className="account-email" role="status">
            {step.earlier ? "Enter the newest code we sent to" : `We sent an ${CODE_LENGTH}-digit code to`}{" "}
            <bdi>{step.email}</bdi>
          </p>
          <form
            className="account-form"
            onSubmit={(e) => {
              e.preventDefault();
              checkCode(code);
            }}
          >
            <label htmlFor="account-code">Code from the email</label>
            <input
              id="account-code"
              className="account-input account-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              disabled={busy}
              required
              minLength={CODE_MIN}
              maxLength={CODE_MAX}
              pattern={`[0-9]{${CODE_MIN},${CODE_MAX}}`}
              value={code}
              onChange={(e) => changeCode(e.target.value)}
            />
            <button type="submit" className="primary-button account-wide" disabled={busy || code.length < CODE_MIN}>
              Sign in
            </button>
          </form>
          <p className="muted">No email yet? Check your spam folder.</p>
          <BotCheckBox start={secondsLeft === 0} ref={botCheck} />
          <button
            type="button"
            className="ghost-button account-wide"
            disabled={busy || secondsLeft > 0}
            onClick={() => sendCode(step.email)}
          >
            {sending ? "Sending..." : secondsLeft > 0 ? `Send a new code in ${secondsLeft}s` : "Send a new code"}
          </button>
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => {
              setEmail("");
              setCode("");
              setError(null);
              setStep({ kind: "choose" });
            }}
          >
            Use a different email
          </button>
        </>
      )}

      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      {!signedIn && step.kind === "choose" && offerCode && (
        <button
          type="button"
          className="ghost-button account-wide"
          disabled={busy}
          onClick={() => {
            setError(null);
            setOfferCode(false);
            enterCode(email.trim(), 0, true);
          }}
        >
          Enter a code I already have
        </button>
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
