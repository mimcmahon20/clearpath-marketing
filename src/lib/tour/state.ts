import { useSyncExternalStore } from "react";

/** Where someone is in the guided tour. It lasts through a reload and ends with the tab. */

export type TourSide = "reviewer" | "marketer";

/** Names the screens use to know what the tour is explaining. "end" is the card after the last step. */
export type StepId = "queue" | "read" | "comment" | "decide" | "undo" | "again" | "start" | "about" | "fix" | "keep" | "send" | "wait" | "asked" | "end";

export interface TourAt {
  side: TourSide;
  step: StepId;
  /** Set when the tour has to open the step's page itself, with the sample ads as that step needs them. */
  open: boolean;
  /** The tour opened the page, so it is new to the visitor. */
  landed?: true;
}

const KEY = "clearpath-tour";
const listeners = new Set<() => void>();
let at: TourAt | null = null;
let read = false;

function snapshot(): TourAt | null {
  if (!read) {
    read = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as TourAt | null;
      at = saved && { ...saved, open: true };
    } catch {
      at = null;
    }
  }
  return at;
}

function set(next: TourAt | null) {
  at = next;
  read = true;
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Without storage the tour still works. It only can't survive a reload.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useTour = () => useSyncExternalStore(subscribe, snapshot, () => null);
export const useTourStep = (): StepId | null => useTour()?.step ?? null;

const FIRST: Record<TourSide, StepId> = { reviewer: "queue", marketer: "start" };

export const startTour = (side: TourSide) => set({ side, step: FIRST[side], open: true });
export const goToStep = (step: StepId, open: boolean) => at && set({ side: at.side, step, open });
/** The step's page is on its way. */
export const opened = () => at?.open && set({ ...at, open: false, landed: true });
export const endTour = () => at && set(null);
