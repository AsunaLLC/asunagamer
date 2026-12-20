"use client";

import { createContext, type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { loadEnabledProviders, useAccount } from "@/lib/account";
import { AccountDialog, AccountPanel } from "./AccountDialog";
import { Dialog } from "./Dialog";

const OpenAccount = createContext<((trigger: HTMLButtonElement) => void) | null>(null);

/** Profile and Statistics keep their state while account actions replace the content. */
export function DialogWithAccount({ title, onClose, children, centered }: {
  title: string;
  onClose(): void;
  children: ReactNode;
  centered?: boolean;
}) {
  const account = useAccount();
  const [showAccount, setShowAccount] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const accountTitle = account.status === "signed-in" ? "Your account" : "Sign in";

  useLayoutEffect(() => {
    if (!showAccount) {
      trigger.current?.focus();
      trigger.current = null;
    }
  }, [showAccount]);

  function openAccount(button: HTMLButtonElement) {
    trigger.current = button;
    setShowAccount(true);
  }

  const back = () => setShowAccount(false);
  return (
    <Dialog
      open
      title={showAccount ? accountTitle : title}
      centered={centered || showAccount}
      onClose={onClose}
      onBack={showAccount ? back : undefined}
    >
      <div className="dialog-content" hidden={showAccount}>
        <OpenAccount.Provider value={openAccount}>{children}</OpenAccount.Provider>
      </div>
      {showAccount && <AccountPanel onClose={back} />}
    </Dialog>
  );
}

/**
 * A line of text that opens sign-in (guests) or the account menu. It sits in
 * the profile dialog, the results sheet and Statistics. Hidden when accounts are off.
 */
export function AccountButton() {
  const account = useAccount();
  const openStep = useContext(OpenAccount);
  const [open, setOpen] = useState(false);
  usePrefetchProviders(account.status === "guest");
  if (account.status === "disabled") return null;

  const signedIn = account.status === "signed-in";
  return (
    <>
      <p className="account-link muted">
        {signedIn ? "Your results sync to your account. " : "Keep your streak on every device. "}
        <button
          type="button"
          className="text-button"
          data-testid="account-link"
          onClick={(e) => openStep ? openStep(e.currentTarget) : setOpen(true)}
        >
          {signedIn ? "Account" : "Sign in"}
        </button>
      </p>
      {open && <AccountDialog open onClose={() => setOpen(false)} />}
    </>
  );
}

/** The profile's sign-in section for guests: the one place in the header to sign in. */
export function SignInSection() {
  const account = useAccount();
  const openStep = useContext(OpenAccount);
  const [open, setOpen] = useState(false);
  usePrefetchProviders(account.status === "guest");
  if (account.status !== "guest") return null;

  return (
    <section className="profile-signin" aria-label="Sign in">
      <p>Keep your streak and results on every device.</p>
      <button
        type="button"
        className="primary-button"
        data-testid="account-link"
        onClick={(e) => openStep ? openStep(e.currentTarget) : setOpen(true)}
      >
        Sign in
      </button>
      {open && <AccountDialog open onClose={() => setOpen(false)} />}
    </section>
  );
}

/** Ask which sign-in providers are on as soon as a way to sign in shows, so their buttons are ready when it opens. */
export function usePrefetchProviders(guest: boolean) {
  useEffect(() => {
    if (guest) void loadEnabledProviders();
  }, [guest]);
}
