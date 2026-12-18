"use client";

import { pickLine } from "@purrhaps/theme";
import { type SubmitEvent, useEffect, useState } from "react";
import {
  deleteAccount,
  type OAuthProvider,
  sendSignInLink,
  signInWithProvider,
  signOut,
  useAccount,
  useEnabledProviders,
} from "@/lib/account";
import { BASE_PATH } from "@/lib/config";
import { currentPuzzleNumber } from "@/lib/day";
import { Dialog } from "./Dialog";
import { MewtexSays } from "./MewtexSays";

type Step =
  | { kind: "choose" }
  | { kind: "sent"; email: string; resendAt: number }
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
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [email, setEmail] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Mewtex's line changes daily; read the date after hydration, not during render.
  const [lineSeed, setLineSeed] = useState(0);
  useEffect(() => {
    setLineSeed(currentPuzzleNumber());
  }, []);

  const signedIn = account.status === "signed-in";
  useEffect(() => {
    if (signedIn || step.kind !== "sent") return;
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

  function sendLink(address: string) {
    void run(
      () => sendSignInLink(address),
      () => {
        setSecondsLeft(RESEND_SECONDS);
        setStep({ kind: "sent", email: address, resendAt: Date.now() + RESEND_SECONDS * 1000 });
      },
    );
  }

  function submitEmail(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    sendLink(email.trim());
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
            <label htmlFor="account-email">Email address</label>
            <input
              id="account-email"
              className="account-input"
              type="email"
              autoComplete="email"
              disabled={busy}
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button type="submit" className="primary-button account-wide" disabled={busy}>
              Email me a sign-in link
            </button>
          </form>
          <p className="muted account-legal">
            By signing in you agree to the <a href={`${BASE_PATH}/terms/`}>terms</a>. See how we handle your data in
            the <a href={`${BASE_PATH}/privacy/`}>privacy policy</a>.
          </p>
        </>
      )}

      {!signedIn && step.kind === "sent" && (
        <>
          <MewtexSays mood="smug" line="Check your email." />
          <p className="account-email" role="status">
            We sent a sign-in link to <bdi>{step.email}</bdi>
          </p>
          <p>Open the latest link in this browser on this device.</p>
          <p className="muted">No email yet? Check your spam folder.</p>
          <button
            type="button"
            className="ghost-button account-wide"
            disabled={busy || secondsLeft > 0}
            onClick={() => sendLink(step.email)}
          >
            {secondsLeft > 0 ? `Resend link in ${secondsLeft}s` : "Resend link"}
          </button>
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => {
              setEmail("");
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
    </div>
  );
}
