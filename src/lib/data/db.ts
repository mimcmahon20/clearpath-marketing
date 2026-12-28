import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Ad, AdEvent, AdFile, Comment, Data, Finding, Settings, Version } from "../types";

/** The only file that touches the browser's storage. */

const NAME = "clearpath-review";
const VERSION = 1;

/** What a check found for one exact ad, so the same ad is never sent twice from one browser. */
export interface SavedCheck {
  key: string;
  at: number;
  texts: Record<string, string>;
  findings: Finding[];
}

interface Schema extends DBSchema {
  ads: { key: string; value: Ad };
  versions: { key: string; value: Version };
  files: { key: string; value: AdFile };
  comments: { key: string; value: Comment };
  events: { key: string; value: AdEvent };
  settings: { key: string; value: Settings };
  checks: { key: string; value: SavedCheck };
}

export const TABLES = ["ads", "versions", "files", "comments", "events"] as const;
export type Table = (typeof TABLES)[number];
export type Row<T extends Table> = Data[T][string];

export type Change =
  | { table: Table; id: string; row: Row<Table> | null }
  | { table: "settings"; id: "settings"; row: Settings };

let opening: Promise<IDBPDatabase<Schema>> | null = null;

function open() {
  opening ??= openDB<Schema>(NAME, VERSION, {
    upgrade(db) {
      for (const table of [...TABLES, "settings"] as const) db.createObjectStore(table, { keyPath: "id" });
      db.createObjectStore("checks", { keyPath: "key" });
    },
    terminated() {
      opening = null;
    },
  });
  opening.catch(() => (opening = null));
  return opening;
}

/** Everything that is saved, or null when this browser has nothing yet. */
export async function load(): Promise<Data | null> {
  const db = await open();
  const tx = db.transaction([...TABLES, "settings"], "readonly");
  const [settings, ...rows] = await Promise.all([
    tx.objectStore("settings").get("settings"),
    ...TABLES.map((t) => tx.objectStore(t).getAll()),
  ]);
  if (!settings) return null;
  const data = { settings } as Data;
  TABLES.forEach((t, i) => {
    (data[t] as Record<string, unknown>) = Object.fromEntries(rows[i].map((r) => [r.id, r]));
  });
  return data;
}

export async function save(changes: Change[]): Promise<void> {
  if (!changes.length) return;
  const db = await open();
  const tx = db.transaction([...TABLES, "settings"], "readwrite");
  for (const c of changes) {
    const store = tx.objectStore(c.table);
    if (c.row) void store.put(c.row as never);
    else void store.delete(c.id);
  }
  await tx.done;
}

export async function replaceAll(data: Data): Promise<void> {
  const db = await open();
  const tx = db.transaction([...TABLES, "settings"], "readwrite");
  for (const t of TABLES) {
    void tx.objectStore(t).clear();
    for (const row of Object.values(data[t])) void tx.objectStore(t).put(row as never);
  }
  void tx.objectStore("settings").put(data.settings);
  await tx.done;
}

export async function savedCheck(key: string): Promise<SavedCheck | undefined> {
  return (await open()).get("checks", key);
}

export async function saveCheck(check: SavedCheck): Promise<void> {
  await (await open()).put("checks", check);
}

export async function wipe(): Promise<void> {
  if (opening) (await opening).close();
  opening = null;
  await deleteDB(NAME);
}
