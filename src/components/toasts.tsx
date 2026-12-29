"use client";

import { Mail, Undo2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { DECISION_MS } from "@/lib/derive";
import { useTourStep } from "@/lib/tour/state";
import { type Note, type UndoToast, useApp, usePausable } from "./app-state";
import { DoneIcon } from "./decision-kinds";
import { Key } from "./shortcuts";

/** Sits just above the bottom bar on every page. */
export function Toasts() {
  const { undo, notes } = useApp();
  if (!undo && !notes.length) return null;
  return (
    <div className="app-toast">
      {notes.map((n) => (
        <NoteToast key={n.id} note={n} />
      ))}
      {undo && <UndoMessage key={undo.id} toast={undo} />}
    </div>
  );
}

function UndoMessage({ toast }: { toast: UndoToast }) {
  const { clearUndo, data } = useApp();
  const { held, hold, start } = usePausable(toast, clearUndo);
  // The tour explains this message, so its time waits until that step is over.
  const explained = useTourStep() === "undo";
  const holding = useRef(hold);
  useEffect(() => {
    holding.current = hold;
  });
  useEffect(() => holding.current("tour", explained), [explained]);
  return (
    <div
      className={`cp-toast${held ? " is-held" : ""}`}
      data-tour="toast"
      onMouseEnter={() => hold("over", true)}
      onMouseLeave={() => hold("over", false)}
      onFocus={() => hold("focus", true)}
      onBlur={() => hold("focus", false)}
    >
      <span className="app-said">
        <DoneIcon kind={toast.kind} />
        <span role="status">
          {toast.text}
          {toast.tip && <small>{toast.tip}</small>}
        </span>
      </span>
      <button
        type="button"
        className="cp-btn"
        onClick={() => {
          toast.undo();
          clearUndo();
        }}
      >
        <Undo2 className="cp-i" aria-hidden />
        Undo
        {data?.settings.shortcuts && <Key>Z</Key>}
      </button>
      <span className="app-toast-time" style={{ animationDelay: `${start - DECISION_MS}ms` }} aria-hidden />
    </div>
  );
}

function NoteToast({ note }: { note: Note }) {
  const { dismiss } = useApp();
  useEffect(() => {
    const t = setTimeout(() => dismiss(note.id), 6000);
    return () => clearTimeout(t);
  }, [note.id, dismiss]);
  return (
    <div className="cp-toast is-note">
      {note.mail && <Mail className="cp-i" aria-hidden />}
      <span role="status">{note.text}</span>
      <button type="button" className="cp-btn" aria-label="Close this message" onClick={() => dismiss(note.id)}>
        <X className="cp-i" aria-hidden />
      </button>
    </div>
  );
}
