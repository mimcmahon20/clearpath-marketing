"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** A popup. The browser's own dialog keeps focus inside, closes on Escape and gives focus back. */
export function Dialog({ open, onClose, title, sub, full, children }: { open: boolean; onClose: () => void; title: string; sub?: string; /** Fills the screen, for looking at a picture. */ full?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // The browser picks the first button, which is Close. A popup that asks for something starts there instead.
      el.querySelector<HTMLElement>("[data-focus]")?.focus();
    }
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`cp-dialog${full ? " is-full" : ""}`}
      aria-labelledby={id}
      onClose={(e) => {
        // React also passes on the close of a popup opened from inside this one.
        if (e.target === e.currentTarget) onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <>
          <div className="cp-dialog-top">
            <div>
              <h2 className="heading" id={id}>
                {title}
              </h2>
              {sub && <p className="cp-muted">{sub}</p>}
            </div>
            <button type="button" className="cp-btn cp-btn-quiet" onClick={onClose}>
              Close
            </button>
          </div>
          <div className="cp-dialog-body">{children}</div>
        </>
      )}
    </dialog>
  );
}
