import type { Data, Settings } from "../types";
import * as db from "./db";
import type { Change, Row, Table } from "./db";
import { refreshSamples, seed } from "./seed";

/**
 * One copy of the data in memory that the screens read, saved to the browser behind it.
 * Every change goes through `transact`, so a real database could replace db.ts alone.
 */

export interface State {
  data: Data | null;
  /** False when the browser won't let us save, so work is lost when the page closes. */
  kept: boolean;
}

export interface Tx {
  data: Data;
  now: number;
  put<T extends Table>(table: T, row: Row<T>): void;
  drop(table: Table, id: string): void;
  settings(patch: Partial<Settings>): void;
}

const EMPTY: State = { data: null, kept: true };

let state: State = EMPTY;
let started = false;
let queue: Promise<unknown> = Promise.resolve();
let channel: BroadcastChannel | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

/** Saves run one after the other, so what is on disk always matches the order of the work. */
function later(work: () => Promise<void>) {
  queue = queue.then(work).catch(() => {
    if (state.kept) set({ kept: false });
  });
  return queue;
}

async function start() {
  channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("clearpath-review");
  if (channel) channel.onmessage = () => void reload();
  let data: Data | null = null;
  let kept = true;
  try {
    const saved = await db.load();
    data = saved ? refreshSamples(saved, Date.now()) : seed(Date.now());
    if (data !== saved) await db.replaceAll(data);
  } catch {
    kept = false;
    data ??= seed(Date.now());
  }
  set({ data, kept });
}

/** Another tab changed something. */
async function reload() {
  await queue;
  if (!state.kept) return;
  const data = await db.load().catch(() => null);
  if (data) set({ data });
}

export const store = {
  getSnapshot: () => state,
  getServerSnapshot: () => EMPTY,
  subscribe(listener: () => void) {
    listeners.add(listener);
    if (!started) {
      started = true;
      void start();
    }
    return () => void listeners.delete(listener);
  },
};

export function transact<R>(work: (tx: Tx) => R): R {
  if (!state.data) throw new Error("The data has not loaded yet");
  const data = { ...state.data };
  const copied = new Set<Table>();
  const changes = new Map<string, Change>();
  const table = (t: Table) => {
    if (!copied.has(t)) {
      copied.add(t);
      (data[t] as unknown) = { ...data[t] };
    }
    return data[t] as Record<string, Row<Table>>;
  };
  const result = work({
    data,
    now: Date.now(),
    put(t, row) {
      table(t)[row.id] = row;
      changes.set(`${t}/${row.id}`, { table: t, id: row.id, row });
    },
    drop(t, id) {
      delete table(t)[id];
      changes.set(`${t}/${id}`, { table: t, id, row: null });
    },
    settings(patch) {
      data.settings = { ...data.settings, ...patch };
      changes.set("settings", { table: "settings", id: "settings", row: data.settings });
    },
  });
  if (changes.size) {
    set({ data });
    void later(async () => {
      if (!state.kept) return;
      await db.save([...changes.values()]);
      channel?.postMessage("changed");
    });
  }
  return result;
}

export function resetEverything() {
  const data = seed(Date.now());
  set({ data });
  void later(async () => {
    if (!state.kept) return;
    await db.replaceAll(data);
    channel?.postMessage("changed");
  });
}
