// When something in the game's own code goes wrong. One part of a day failing must not stop the
// calendar, and one page must not take the career with it: what went wrong is noted on the world,
// everything else goes on, and the player is told, with the details to copy (Settings, "If
// something goes wrong"). The checks that play careers fail on any fault noted.

import type { Steps } from "./steps";

export interface Fault {
  /** The part it happened in, in words: "the market", "a fight on UFC 331". */
  where: string;
  text: string;
  /** The game's day, the last time. */
  day: number;
  /** How many times. */
  n: number;
  /** The first lines of where in the code. */
  at?: string;
}

/** Anything with a day and room for its faults: the world. */
export interface Faulty {
  day: number;
  faults?: Fault[];
}

/** Kinds of fault kept; the same one again only counts up. */
const KEEP = 12;

const listeners = new Set<(f: Fault) => void>();

/** Told of every new kind of fault (the store says it to the player). */
export function onFault(f: (x: Fault) => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function noteFault(w: Faulty | null, where: string, e: unknown): Fault {
  const text = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  const at = e instanceof Error ? e.stack?.split("\n").slice(1, 5).map((l) => l.trim().replace(/\(?(?:https?|file):\/\/[^/]*\//, "(")).join(" < ").slice(0, 400) : undefined;
  console.error(`[${where}]`, e);
  const list = w ? (w.faults ??= []) : [];
  const same = list.find((f) => f.where === where && f.text === text);
  if (same) {
    same.n++;
    same.day = w!.day;
    return same;
  }
  const f: Fault = { where, text, day: w?.day ?? 0, n: 1, ...(at ? { at } : {}) };
  list.unshift(f);
  if (list.length > KEEP) list.length = KEEP;
  for (const tell of listeners) tell(f);
  return f;
}

/** One part of the day: if it fails, the fault is noted and the rest of the day goes on without it. */
export function guard<T>(w: Faulty, where: string, work: () => T): T | undefined {
  try {
    return work();
  } catch (e) {
    noteFault(w, where, e);
    return undefined;
  }
}

/** The same for work done in steps (core/steps.ts). */
export function* guardSteps<T>(w: Faulty, where: string, steps: Steps<T>): Steps<T | undefined> {
  try {
    return yield* steps;
  } catch (e) {
    noteFault(w, where, e);
    return undefined;
  }
}

/** The faults as text to send on: what, when, where in the code. */
export function faultText(faults: readonly Fault[], about: string): string {
  return [about, ...faults.map((f) => `${f.where} (${f.n} time${f.n === 1 ? "" : "s"}, last on day ${f.day})\n  ${f.text}${f.at ? `\n  ${f.at}` : ""}`)].join("\n\n");
}
