// Your database, as in FIFA's edited squads: the changes made in the editor on the title
// screen, to the real fighters and gyms (the same in every world), kept in this browser and
// put into a new career when it starts with "My database". It travels as a data-pack file.

import { bareEdit, PACK_KIND, type DataPack } from "../world/datapack";
import type { Edit } from "../model/types";

const KEY = "mmam:database";

export interface Database {
  edits: Edit[];
  /** When it last changed (a real time, for the title screen). */
  at: number;
}

export function readDatabase(): Database {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null") as Database | null;
    if (d && Array.isArray(d.edits)) return d;
  } catch {
    /* unreadable: an empty one */
  }
  return { edits: [], at: 0 };
}

export function writeDatabase(edits: Edit[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ edits: edits.map(bareEdit), at: Date.now() } satisfies Database));
  } catch {
    /* full or private: the editor says so when it can't keep a change */
  }
}

export function clearDatabase(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

/** How many fighters and gyms it changes. */
export function databaseSize(d = readDatabase()): { fighters: number; gyms: number } {
  const fighters = d.edits.filter((e) => e.k === "fighter").length;
  return { fighters, gyms: d.edits.length - fighters };
}

/** It as a data pack: every change is to a real fighter or gym, so it loads into any career. */
export function databasePack(d = readDatabase()): DataPack {
  return { kind: PACK_KIND, v: 1, world: "database", edits: d.edits.map((e) => ({ ...bareEdit(e), r: 1 as const })) };
}
