"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";

interface Props {
  open: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
}

/**
 * Thin wrapper over the native <dialog> element (focus trap and Esc for free).
 * It opens where the player is and is part of the page, so a long one makes
 * the page scroll instead of scrolling on its own.
 */
export function Dialog({ open, title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const place = (top: number) => dialog.style.setProperty("--dialog-top", `${Math.round(window.scrollY + top)}px`);
      place(16);
      dialog.showModal();
      place(Math.max(16, (window.innerHeight - dialog.offsetHeight) / 2));
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onClose={(e) => {
        // React bubbles close events from a dialog opened inside this one.
        if (e.target === ref.current) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // backdrop click
      }}
    >
      <div className="dialog-body">
        <header className="dialog-header">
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
