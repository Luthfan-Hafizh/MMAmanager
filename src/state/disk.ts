// Where the saves are kept: two stores in the browser's IndexedDB. "saves" holds each save's
// head under its key, and the parts it's made of (state/codec.ts) under `${career}#p#${name}`,
// shared by the career's save, its monthly backups and the player's copies. "meta" holds what
// each save says of itself, for the lists, with the parts it needs.
//
// Everything a save writes goes in one transaction: the new parts, the head that lists them,
// its line in the list and the old parts nobody needs any more. Closing the tab half-way
// leaves the save before it as it was. Two tabs on the same career can't trip over each other
// either: what's on the disk is read inside that same transaction.

import type { SaveMeta } from "./persist";

/** Compressed, or plain text in a browser that can't compress. */
export type Bytes = Uint8Array | string;

export interface Change {
  put: [key: string, data: Bytes][];
  meta: [key: string, meta: SaveMeta][];
  drop: string[];
  dropMeta: string[];
}

export interface Disk {
  /** What every save says of itself. */
  metas(): Promise<SaveMeta[]>;
  /** The parts of a career that are there. */
  parts(career: string): Promise<Set<string>>;
  /** A save's head, with the parts its line in the list names, all as they are at one moment. */
  read(key: string, career: string): Promise<{ head?: Bytes; parts: Map<string, Bytes> }>;
  /** Some of a career's parts. */
  some(career: string, names: string[]): Promise<Map<string, Bytes>>;
  /**
   * All or nothing. `plan` sees the disk as it is at that moment and says what to write, or
   * null to write nothing (false).
   */
  write(career: string, plan: (metas: SaveMeta[], parts: Set<string>) => Change | null): Promise<boolean>;
}

const DB = "mma-manager";
const STORE = "saves";
const META = "meta";

const under = (career: string) => `${career}#p#`;
export const partKey = (career: string, name: string) => under(career) + name;
const allParts = (career: string) => IDBKeyRange.bound(under(career), `${under(career)}\uffff`);
const named = (career: string, keys: IDBValidKey[]) => new Set(keys.map((k) => String(k).slice(under(career).length)));

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** One transaction over both stores: `work` asks for what it needs, and the answer is whatever it returns once everything is done. */
async function transact<T>(mode: IDBTransactionMode, work: (saves: IDBObjectStore, meta: IDBObjectStore, fail: (e: unknown) => void) => () => T): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction([STORE, META], mode);
      let out: (() => T) | null = null;
      let why: unknown = null;
      t.oncomplete = () => resolve(out!());
      t.onabort = () => reject(why ?? t.error ?? new Error("The browser didn't write the save."));
      out = work(t.objectStore(STORE), t.objectStore(META), (e) => {
        why = e;
        t.abort();
      });
    });
  } finally {
    db.close();
  }
}

export const browserDisk: Disk = {
  metas: () =>
    transact("readonly", (_s, meta) => {
      const all = meta.getAll() as IDBRequest<SaveMeta[]>;
      return () => all.result;
    }),

  parts: (career) =>
    transact("readonly", (saves) => {
      const keys = saves.getAllKeys(allParts(career));
      return () => named(career, keys.result);
    }),

  read: (key, career) =>
    transact("readonly", (saves, meta) => {
      const head = saves.get(key) as IDBRequest<Bytes | undefined>;
      const parts = new Map<string, Bytes>();
      const line = meta.get(key) as IDBRequest<SaveMeta | undefined>;
      line.onsuccess = () => {
        for (const name of Object.keys(line.result?.parts ?? {})) {
          const p = saves.get(partKey(career, name)) as IDBRequest<Bytes | undefined>;
          p.onsuccess = () => p.result !== undefined && parts.set(name, p.result);
        }
      };
      return () => ({ head: head.result, parts });
    }),

  some: (career, names) =>
    transact("readonly", (saves) => {
      const parts = new Map<string, Bytes>();
      for (const name of names) {
        const p = saves.get(partKey(career, name)) as IDBRequest<Bytes | undefined>;
        p.onsuccess = () => p.result !== undefined && parts.set(name, p.result);
      }
      return () => parts;
    }),

  write: (career, plan) =>
    transact("readwrite", (saves, meta, fail) => {
      let did = false;
      const metas = meta.getAll() as IDBRequest<SaveMeta[]>;
      const keys = saves.getAllKeys(allParts(career));
      // Asked for in order, so the metas are there by the time the keys are.
      keys.onsuccess = () => {
        try {
          const c = plan(metas.result, named(career, keys.result));
          if (!c) return;
          did = true;
          for (const [key, data] of c.put) saves.put(data, key);
          for (const [key, m] of c.meta) meta.put(m, key);
          for (const key of c.drop) saves.delete(key);
          for (const key of c.dropMeta) meta.delete(key);
        } catch (e) {
          did = false;
          fail(e);
        }
      };
      return () => did;
    }),
};
