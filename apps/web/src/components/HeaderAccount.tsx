"use client";

import { useState } from "react";
import { useAccount } from "@/lib/account";
import { ACCOUNT_PROMPTS } from "@/lib/config";
import { AccountDialog } from "./AccountDialog";

/** Guests can sign in here. Account management stays in the profile. */
export function HeaderAccount() {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  if (!ACCOUNT_PROMPTS) return null;

  return (
    <>
      {account.status === "guest" ? (
        <button
          type="button"
          className="header-account"
          data-testid="header-account"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          Sign in
        </button>
      ) : (
        <span className="header-account-space" aria-hidden="true" />
      )}
      {open && <AccountDialog open onClose={() => setOpen(false)} />}
    </>
  );
}
