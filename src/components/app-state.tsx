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
  /** When its time runs out. */
  until: number;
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
  /** The latest action that can be taken back. The ones before it wait underneath and come up next. */
  undo: UndoToast | null;
  notes: Note[];
  offerUndo(toast: Omit<UndoToast, "id" | "until">): void;
  /** Puts away the message on screen. An earlier one that still has time comes back. */
  clearUndo(): void;
  retimeUndo(id: number, until: number): void;
  clearMessages(): void;
  say(text: string, mail?: boolean): void;
  dismiss(id: number): void;
}

const Context = createContext<AppState | null>(null);

let ids = 0;

export function AppStateProvider({ children }: { children: ReactNode }) {
  const { data, kept } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [now, setNow] = useState(() => Date.now());
  const [undos, setUndos] = useState<UndoToast[]>([]);
  const undo = undos.at(-1) ?? null;
  const [notes, setNotes] = useState<Note[]>([]);

  const dismiss = useCallback((id: number) => setNotes((all) => all.filter((n) => n.id !== id)), []);
  const say = useCallback((text: string, mail = false) => {
    const id = ++ids;
    // A new note takes the place of the last one. Emails stay until they have had their time.
    setNotes((all) => [...all.filter((n) => n.mail).slice(-2), { id, text, mail }]);
  }, []);
  const clearUndo = useCallback(() => {
    const at = Date.now();
    setUndos((all) => all.slice(0, -1).filter((u) => u.until > at));
  }, []);
  const clearMessages = useCallback(() => (setUndos([]), setNotes([])), []);
  const offerUndo = useCallback((toast: Omit<UndoToast, "id" | "until">) => {
    const next = { ...toast, id: ++ids, until: Date.now() + DECISION_MS };
    setUndos((all) => [...all, next]);
  }, []);
  const retimeUndo = useCallback((id: number, until: number) => setUndos((all) => all.map((u) => (u.id === id ? { ...u, until } : u))), []);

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
          setUndos((all) => all.filter((u) => u.adId !== ad.id));
        }
        setNow(Date.now());
      },
      Math.max(0, next - Date.now()) + 30,
    );
    return () => clearTimeout(t);
  }, [next, say]);

  const value = useMemo(
    () => ({ data, kept, now, undo, notes, offerUndo, clearUndo, retimeUndo, clearMessages, say, dismiss }),
    [data, kept, now, undo, notes, offerUndo, clearUndo, retimeUndo, clearMessages, say, dismiss],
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
  const { retimeUndo } = useApp();
  // Less than the full time when this message was under a newer one.
  const [start] = useState(() => Math.max(0, toast.until - Date.now()));
  const [held, setHeld] = useState(false);
  const reasons = useRef(new Set<string>());
  const left = useRef(start);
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

  const { id, adId } = toast;
  useEffect(() => {
    const why = reasons.current;
    run();
    return () => {
      stop();
      // Another message took this one's place while it was held, so its time goes on without it.
      if (!why.size) return;
      const until = Date.now() + left.current;
      retimeUndo(id, until);
      if (adId) moveDeadline(adId, until);
    };
  }, [run, stop, id, adId, retimeUndo]);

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
      const until = Date.now() + left.current;
      retimeUndo(id, until);
      if (adId) moveDeadline(adId, until);
      run();
    }
    setHeld(is);
  };
  return { held, hold, start };
}
