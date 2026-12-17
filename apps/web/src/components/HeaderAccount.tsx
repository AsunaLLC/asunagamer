"use client";

import { useState } from "react";
import { useAccount } from "@/lib/account";
import { ACCOUNT_PROMPTS } from "@/lib/config";
import { AccountDialog } from "./AccountDialog";

/** Header button: "Sign in" for guests, "Synced" once signed in. Only while account prompts are on. */
export function HeaderAccount() {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  if (!ACCOUNT_PROMPTS) return null;
  // Hold the button's place while the account loads, so the header doesn't move when it appears.
  if (account.status === "loading") {
    return (
      <span className="header-account is-pending" aria-hidden="true">
        Sign in
      </span>
    );
  }
  if (account.status !== "guest" && account.status !== "signed-in") return null;

  const signedIn = account.status === "signed-in";
  return (
    <>
      <button
        type="button"
        className={`header-account${signedIn ? " synced" : ""}`}
        data-testid="header-account"
        onClick={() => setOpen(true)}
      >
        {signedIn ? (
          <>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Synced
          </>
        ) : (
          "Sign in"
        )}
      </button>
      {open && <AccountDialog open onClose={() => setOpen(false)} />}
    </>
  );
}
