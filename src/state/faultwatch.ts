// The player is told when a part of the game fails (core/faults.ts): once for each kind, in a line.
// What goes wrong in a button or a timer, where nothing of ours is watching, is noted here too.

import { noteFault, onFault } from "../core/faults";
import { getState, toast } from "./store";

/** Not ours, or nothing wrong: a sound the browser wouldn't start, a page left mid-load, a layout that settled late. */
const FINE = /AbortError|NotAllowedError|ResizeObserver loop|dynamically imported module/;

export function startFaultWatch(): void {
  let last = "";
  onFault((f) => toast(`Something went wrong in ${f.where}. It was skipped and the career goes on: Settings has the details.`, "bad"));
  const note = (e: unknown) => {
    const text = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    if (FINE.test(text) || text === last) return;
    last = text;
    setTimeout(() => (last = ""), 400);
    // A page that failed has said so itself (ui/fault.tsx).
    if (getState().world?.faults?.some((f) => f.text === text)) return;
    noteFault(getState().world, "a button or a timer", e);
  };
  window.addEventListener("error", (e) => note(e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => note(e.reason));
}
