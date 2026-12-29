"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { finalizeDue, moveDeadline } from "@/lib/data/actions";
import { store } from "@/lib/data/store";
import { DECISION_MS } from "@/lib/derive";
import type { Data } from "@/lib/types";
import type { DoneKind } from "./decision-kinds";

export const MARKETER_EMAIL = "marketer@clearpath.example";
export const COMPLIANCE_EMAIL = "compliance@clearpath.example";

export interface UndoToast {
  id: number;
  text: string;
  kind: DoneKind;
  tip?: string;
  undo: () => void;
  /** The ad whose decision waits for this message to end. Skips have none. */
  adId?: string;
}
export interface Note {
  id: number;
  text: string;
  mail?: boolean;
}

interface AppState {
  data: Data | null;
  kept: boolean;
  /** Moves on by itself, so "In 7 days" and undo times stay true on a page left open. */
  now: number;
  undo: UndoToast | null;
  notes: Note[];
  offerUndo(toast: Omit<UndoToast, "id">): void;
  clearUndo(): void;
  clearMessages(): void;
  say(text: string, mail?: boolean): void;
  dismiss(id: number): void;
}

const Context = createContext<AppState | null>(null);

let ids = 0;

export function AppStateProvider({ children }: { children: ReactNode }) {
  const { data, kept } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [now, setNow] = useState(() => Date.now());
  const [undo, setUndo] = useState<UndoToast | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);

  const dismiss = useCallback((id: number) => setNotes((all) => all.filter((n) => n.id !== id)), []);
  const say = useCallback((text: string, mail = false) => {
    const id = ++ids;
    // A new note takes the place of the last one. Emails stay until they have had their time.
    setNotes((all) => [...all.filter((n) => n.mail).slice(-2), { id, text, mail }]);
  }, []);
  const clearUndo = useCallback(() => setUndo(null), []);
  const clearMessages = useCallback(() => (setUndo(null), setNotes([])), []);
  const offerUndo = useCallback((toast: Omit<UndoToast, "id">) => setUndo({ ...toast, id: ++ids }), []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Makes decisions final when their undo time ends, including ones left behind by a closed tab.
  const next = useMemo(
    () => (data ? Object.values(data.ads).reduce<number>((min, a) => Math.min(min, a.pending?.finalizeAt ?? Infinity), Infinity) : Infinity),
    [data],
  );
  useEffect(() => {
    if (next === Infinity) return;
    const t = setTimeout(
      () => {
        for (const ad of finalizeDue()) {
          say(`[Mocked] Email sent to ${MARKETER_EMAIL}`, true);
          setUndo((u) => (u?.adId === ad.id ? null : u));
        }
        setNow(Date.now());
      },
      Math.max(0, next - Date.now()) + 30,
    );
    return () => clearTimeout(t);
  }, [next, say]);

  const value = useMemo(
    () => ({ data, kept, now, undo, notes, offerUndo, clearUndo, clearMessages, say, dismiss }),
    [data, kept, now, undo, notes, offerUndo, clearUndo, clearMessages, say, dismiss],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApp(): AppState {
  const value = useContext(Context);
  if (!value) throw new Error("useApp needs AppStateProvider around it");
  return value;
}

/** Pauses the countdown while someone points at the message or has it focused, and carries on where it stopped. */
export function usePausable(toast: UndoToast, onEnd: () => void) {
  const [held, setHeld] = useState(false);
  const reasons = useRef(new Set<string>());
  const left = useRef(DECISION_MS);
  const since = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const run = useCallback(() => {
    stop();
    since.current = Date.now();
    timer.current = setTimeout(onEnd, left.current);
  }, [onEnd, stop]);

  const { adId } = toast;
  useEffect(() => {
    const why = reasons.current;
    run();
    return () => {
      stop();
      // Another message took this one's place while it was held, so its time goes on without it.
      if (why.size && adId) moveDeadline(adId, Date.now() + left.current);
    };
  }, [run, stop, adId]);

  const hold = (reason: string, on: boolean) => {
    const was = reasons.current.size > 0;
    if (on) reasons.current.add(reason);
    else reasons.current.delete(reason);
    const is = reasons.current.size > 0;
    if (was === is) return;
    if (is) {
      stop();
      left.current = Math.max(0, left.current - (Date.now() - since.current));
      // Far enough away to read calmly, close enough that a closed tab still lets the decision stand.
      if (toast.adId) moveDeadline(toast.adId, Date.now() + 10 * 60_000);
    } else {
      if (toast.adId) moveDeadline(toast.adId, Date.now() + left.current);
      run();
    }
    setHeld(is);
  };
  return { held, hold };
}
