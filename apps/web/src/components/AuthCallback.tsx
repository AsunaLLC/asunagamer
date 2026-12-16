"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { takeReturnPath, useAccount } from "@/lib/account";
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
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const reported = params.get("error_description") ?? hash.get("error_description");
    if (reported) {
      setFailure(reported);
      return;
    }
    if (account.status === "signed-in") window.location.replace(takeReturnPath());
    else if (account.status === "guest") setFailure("That sign-in link didn't work. It may have expired or been used already.");
    else if (account.status === "disabled") setFailure("Accounts aren't available right now.");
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
