"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { takeReturnPath, useAccount } from "@/lib/account";
import { flushEvents, track, trackError } from "@/lib/events";
import { Mascot } from "./Mascot";

/**
 * Where Google, Apple and email links land. The Supabase client finishes the
 * sign-in from the URL on its own; this page waits for it, then goes back to
 * where the player started.
 */
export function AuthCallback() {
  const account = useAccount();
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    if (account.status === "loading") return;
    if (account.status === "disabled") {
      setFailure("Accounts aren't available right now.");
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const errorCode = params.get("error_code") ?? hash.get("error_code");
    const reported = [params, hash].some((p) => p.has("error") || p.has("error_description"));
    // Supabase removes ?code only after a successful PKCE exchange. A different
    // browser may still have a signed-in session, but not this link's verifier.
    if (errorCode === "otp_expired") {
      trackError("sign_in", "otp_expired");
      setFailure("That link expired or was already used. Go back to today and sign in again for a new code.");
    } else if (reported || errorCode) {
      trackError("sign_in", `callback error ${errorCode ?? "reported"}`.slice(0, 80));
      setFailure("We couldn't finish signing you in. Go back to today and try signing in again.");
    } else if (params.has("code") || account.status === "guest") {
      trackError("sign_in", "no session after callback");
      setFailure("Sign-in links only work on the same device and in the same browser that requested them. Go back to today and type the code from the email instead.");
    } else {
      track({ name: "sign_in" });
      flushEvents();
      window.location.replace(takeReturnPath());
    }
  }, [account.status]);

  return (
    <main className="page auth-callback">
      <Mascot mood={failure ? "error" : "smug"} className="mascot-hero" />
      {failure ? (
        <>
          <h1 className="today-title">Sign-in failed</h1>
          <p className="today-sub">{failure}</p>
          <Link href="/" className="primary-button">
            Back to today
          </Link>
        </>
      ) : (
        <p className="today-sub" aria-busy="true">
          Signing you in…
        </p>
      )}
    </main>
  );
}
