"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** A popup. The browser's own dialog keeps focus inside, closes on Escape and gives focus back. */
export function Dialog({ open, onClose, title, sub, children }: { open: boolean; onClose: () => void; title: string; sub?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="cp-dialog"
      aria-labelledby={id}
      onClose={onClose}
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
