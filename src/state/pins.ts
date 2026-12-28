// The pages the player keeps at hand: pinned from the bar, in a list of their own in the menu. They
// belong to this computer, not to a career, so only pages that every career has can be pinned.

import { useSyncExternalStore } from "react";

export interface Pin { to: string; label: string }
export const MAX_PINS = 6;
const KEY = "mmam:pins";

function read(): Pin[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Pin[];
    return Array.isArray(v) ? v.filter((x) => typeof x?.to === "string" && typeof x?.label === "string").slice(0, MAX_PINS) : [];
  } catch {
    return [];
  }
}

let list: Pin[] | null = null;
const subs = new Set<() => void>();
const now = (): Pin[] => (list ??= read());

export function usePins(): Pin[] {
  return useSyncExternalStore((l) => (subs.add(l), () => subs.delete(l)), now, now);
}

/** Pin a page, or take it off; false when the list is full. */
export function togglePin(p: Pin): boolean {
  const had = now().some((x) => x.to === p.to);
  if (!had && now().length >= MAX_PINS) return false;
  list = had ? now().filter((x) => x.to !== p.to) : [...now(), p];
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* private mode: this session only */
  }
  for (const l of subs) l();
  return true;
}
