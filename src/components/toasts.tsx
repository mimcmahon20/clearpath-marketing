"use client";

import { Mail, Undo2, X } from "lucide-react";
import { useEffect } from "react";
import { type Note, type UndoToast, useApp, usePausable } from "./app-state";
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
  const { held, hold } = usePausable(toast, clearUndo);
  return (
    <div
      className={`cp-toast${held ? " is-held" : ""}`}
      onMouseEnter={() => hold("over", true)}
      onMouseLeave={() => hold("over", false)}
      onFocus={() => hold("focus", true)}
      onBlur={() => hold("focus", false)}
    >
      <span role="status">
        {toast.text}
        {toast.tip && <small>{toast.tip}</small>}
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
      <span className="app-toast-time" aria-hidden />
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
