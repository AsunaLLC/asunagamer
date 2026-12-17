"use client";

import { useState } from "react";
import { useAccount } from "@/lib/account";
import { AccountDialog } from "./AccountDialog";

/**
 * A line of text that opens sign-in (guests) or the account menu. It sits in
 * the profile dialog, the results sheet and Statistics. Hidden when accounts are off.
 */
export function AccountButton() {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  if (account.status === "disabled") return null;

  const signedIn = account.status === "signed-in";
  return (
    <>
      <p className="account-link muted">
        {signedIn ? "Your results sync to your account. " : "Keep your streak on every device. "}
        <button type="button" className="text-button" data-testid="account-link" onClick={() => setOpen(true)}>
          {signedIn ? "Account" : "Sign in"}
        </button>
      </p>
      {/* Mounted only while open, so a closed copy never sits inside the dialog around it. */}
      {open && <AccountDialog open onClose={() => setOpen(false)} />}
    </>
  );
}
