"use client";

import { type ReactNode, useId, useLayoutEffect, useRef } from "react";

interface Props {
  open: boolean;
  title: string;
  onClose(): void;
  onBack?(): void;
  centered?: boolean;
  children: ReactNode;
}

/** The part of the screen the player can see: less than the window while a phone keyboard is up. */
function seen() {
  const view = window.visualViewport;
  return view ? { top: view.offsetTop, height: view.height } : { top: 0, height: window.innerHeight };
}

/**
 * Thin wrapper over the native <dialog> element (focus trap and Esc for free).
 * It opens where the player is and is part of the page, so a long one makes
 * the page scroll instead of scrolling on its own. Its fields stay above a
 * phone keyboard like any other (lib/keyboard.ts).
 */
export function Dialog({ open, title, onClose, onBack, centered, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    // Close the previous top-layer dialog synchronously, before showing this one.
    for (const other of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) {
      if (other !== dialog) other.close();
    }
    dialog.style.setProperty("--dialog-top", `${Math.round(window.scrollY + seen().top + 16)}px`);
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog?.open) return;
    const { top, height } = seen();
    const offset = top + Math.max(16, (height - dialog.offsetHeight) / 2);
    dialog.style.setProperty("--dialog-top", `${Math.round(window.scrollY + offset)}px`);
    back.current?.focus({ preventScroll: true });
  }, [open, title]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      data-centered={centered || undefined}
      aria-labelledby={titleId}
      onClose={(e) => {
        // Native close events arrive later, possibly after a controlled switch or reopen.
        if (open && e.target === ref.current && !e.currentTarget.open) onClose();
      }}
      onKeyDown={(e) => { if (e.key === "Escape") e.stopPropagation(); }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // backdrop click
      }}
    >
      <div className="dialog-body">
        <header className="dialog-header">
          {onBack && (
            <button ref={back} type="button" className="icon-button" aria-label="Back" onClick={onBack}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <path d="M16 9H2m7-7L2 9l7 7" />
              </svg>
            </button>
          )}
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
