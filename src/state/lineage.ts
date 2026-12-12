// The real title lineages before the world began (scripts/build-lineage.mjs, from
// Wikipedia's lists of UFC and PFL champions, and KSW's from its own article). A separate
// file, fetched only when the title history or a former champion's page is opened.

import { useEffect, useState } from "react";
import type { DivisionId } from "../data/divisions";

export interface PastReign {
  /** The champion's name, as the list gives it. */
  n: string;
  /** Their id when they are in the game. */
  id?: string;
  /** 1 for an interim belt. */
  i?: 1;
  /** Won: YYYY-MM-DD. */
  w: string;
  /** Until: YYYY-MM-DD, or YYYY-MM when only the month is known. */
  u?: string;
  how: "won" | "vacant" | "promoted" | "interim" | "inaugural" | "awarded";
  /** Who they beat for it, for a vacant or interim title. */
  vs?: string;
  ev?: string;
  at?: string;
  d: number;
  e?: "lost" | "stripped" | "vacated" | "retired" | "unified";
  /** Why the belt went, from the list's note. */
  why?: string;
}

export interface Season {
  y: number;
  n: string;
  id?: string;
  /** The runner-up. */
  ru?: string;
  rid?: string;
  ev: string;
  w: string;
}

export interface Lineage {
  src: string[];
  ufc: Partial<Record<DivisionId, PastReign[]>>;
  pfl: Partial<Record<DivisionId, PastReign[]>>;
  ksw?: Partial<Record<DivisionId, PastReign[]>>;
  /** The PFL's season champions, 2018 to 2025, before it had belts. */
  seasons: Partial<Record<DivisionId, Season[]>>;
}

/** The promotions whose real title history is on file. */
export const LINEAGES = ["ufc", "pfl", "ksw"] as const;
export type LineagePromo = (typeof LINEAGES)[number];

/** A division's real reigns before the world began, for a promotion with a real title history. */
export function pastOf(l: Lineage | null | undefined, promo: string, d: DivisionId): PastReign[] {
  return (LINEAGES as readonly string[]).includes(promo) ? l?.[promo as LineagePromo]?.[d] ?? [] : [];
}

let file: Promise<Lineage | null> | null = null;
let ready: Lineage | null = null;

export function loadLineage(): Promise<Lineage | null> {
  if (!file) {
    file = fetch(`${import.meta.env.BASE_URL}data/lineage.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (ready = j as Lineage | null))
      .catch(() => null);
  }
  return file;
}

/** For the headless checks: the file as read from disk. */
export function primeLineage(l: Lineage): void {
  ready = l;
  file = Promise.resolve(l);
}

/** undefined while loading, null when the file isn't there. */
export function useLineage(): Lineage | null | undefined {
  const [l, setL] = useState<Lineage | null | undefined>(ready ?? undefined);
  useEffect(() => {
    if (ready) return;
    let live = true;
    loadLineage().then((x) => {
      if (live) setL(x);
    });
    return () => {
      live = false;
    };
  }, []);
  return l;
}

/** A lineage date for the tables: "7 Feb 1997", or "Jan 1998" when only the month is known. */
export function pastDate(s: string): string {
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const [y, m, d] = s.split("-").map(Number);
  return d ? `${d} ${M[m - 1]} ${y}` : `${M[m - 1]} ${y}`;
}

/** Every reign a fighter held before the world began, newest first. */
export function pastReignsOf(l: Lineage, id: string): { promo: LineagePromo; div: DivisionId; r: PastReign }[] {
  const out: { promo: LineagePromo; div: DivisionId; r: PastReign }[] = [];
  for (const promo of LINEAGES) {
    for (const [div, list] of Object.entries(l[promo] ?? {}) as [DivisionId, PastReign[]][]) {
      for (const r of list) if (r.id === id) out.push({ promo, div, r });
    }
  }
  return out.sort((a, b) => (a.r.w < b.r.w ? 1 : -1));
}
