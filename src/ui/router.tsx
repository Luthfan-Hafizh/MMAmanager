// A tiny hash router: #/fighter/ufc-joshua-van and so on. And the memory that goes with it: Back
// returns a page as it was left.

import { useCallback, useRef, useSyncExternalStore, type CSSProperties, type ReactNode, type MouseEvent } from "react";

function current(): string {
  const h = window.location.hash.replace(/^#/, "");
  return h || "/home";
}

/** The page an address is on: the first part of it ("fighters"). The rest says what's on the page. */
function pageOf(path: string): string {
  return path.split("?")[0].split("/").filter(Boolean)[0] ?? "home";
}

// ---------- what a page remembers ----------
//
// The search, the filters, the order of a table, what was opened and the place on the page are kept
// for every stop in the browser's history, for as long as the game is open. Each stop carries a
// number of its own in the history. A page opened anew (from the menu, by a link) starts afresh;
// another address of the same page (the next fighter, another promotion) takes its choices along,
// since the page itself stays on the screen.

interface Stop {
  kept: Record<string, unknown>;
  /** How far down the page was the moment it was left, and the lists on it that scroll by themselves (data-keep). */
  y: number;
  lists: Record<string, number>;
}

/** The stops remembered; the oldest go first. */
const STOPS = 200;
const stops = new Map<string, Stop>();
/** Numbers from this visit only: a reload starts the memory again. */
const visit = Math.random().toString(36).slice(2, 8);
let made = 0;
/** The stop on the screen, and its page. */
let at = "";
let page = "";
/** How the last change came about, until it has been dealt with. */
let moved: "new" | "within" | "back" | null = null;

/** The stop on the screen. One without a number (just opened, whoever changed the address) gets it here. */
function here(): Stop {
  const id = (window.history.state as { stop?: string } | null)?.stop;
  const known = id === undefined ? undefined : stops.get(id);
  if (known && id === at) return known;
  // Another stop than the last time: the one just left keeps its place on the page.
  const left = stops.get(at);
  if (left) {
    left.y = window.scrollY;
    left.lists = Object.fromEntries([...document.querySelectorAll<HTMLElement>("main [data-keep]")].map((e) => [e.dataset.keep!, e.scrollTop]));
  }
  const to = pageOf(current());
  const same = to === page;
  page = to;
  if (known) {
    at = id!;
    moved = "back";
    return known;
  }
  // The choices go along on the same page, but for what belonged to that one stop ("name@stop").
  const along = left && same ? Object.entries(left.kept).filter(([k]) => !k.includes("@")) : [];
  const s: Stop = { kept: Object.fromEntries(along), y: 0, lists: {} };
  at = `${visit}-${++made}`;
  moved = same ? "within" : "new";
  stops.set(at, s);
  if (stops.size > STOPS) stops.delete(stops.keys().next().value!);
  window.history.replaceState({ ...(window.history.state as object | null), stop: at }, "");
  return s;
}

const subs = new Set<() => void>();
function sub(cb: () => void) {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
}

/** Straight there: the page's own smooth scrolling is for links within a page. */
const jumpTo = (top: number) => window.scrollTo({ top, behavior: "instant" as ScrollBehavior });

const HANDS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/** Down to where the page was left, once it's long enough again (a page can come in pieces), unless you scroll first. */
function putBack(id: string, { y, lists }: Stop): void {
  const until = performance.now() + 1200;
  let on = true;
  const stop = (e?: Event) => {
    // Alt with an arrow is Back itself.
    if (e instanceof KeyboardEvent && e.altKey) return;
    on = false;
    for (const h of HANDS) window.removeEventListener(h, stop, true);
  };
  for (const h of HANDS) window.addEventListener(h, stop, { capture: true, passive: true });
  const step = () => {
    if (!on) return;
    const room = document.documentElement.scrollHeight - window.innerHeight;
    if (at === id) {
      jumpTo(Math.min(y, room));
      for (const e of document.querySelectorAll<HTMLElement>("main [data-keep]")) e.scrollTop = lists[e.dataset.keep!] ?? 0;
    }
    if (at !== id || room >= y || performance.now() > until) stop();
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

if (typeof window !== "undefined") {
  window.history.scrollRestoration = "manual";
  // One listener for them all, so that a page and what it remembers change in the same moment.
  window.addEventListener("hashchange", () => {
    const s = here();
    const how = moved;
    moved = null;
    for (const cb of [...subs]) cb();
    if (how === "back") putBack(at, s);
    else if (how === "new") jumpTo(0);
  });
}

/**
 * A choice on a page (a search, a filter, a row opened) that is still there when Back returns to it.
 * Like useState, with a name: "news.kind". What belongs to one fighter or event carries its id, so
 * that the next one starts afresh. `own` is for what belongs to this one stop: another address of the
 * same page doesn't take it along.
 */
export function useVisit<T>(name: string, init: T | (() => T), own = false): [T, (v: T | ((was: T) => T)) => void] {
  here();
  const key = own ? `${name}@${at}` : name;
  const start = useRef<{ key: string; v: T } | null>(null);
  if (start.current?.key !== key) start.current = { key, v: typeof init === "function" ? (init as () => T)() : init };
  const first = start.current.v;
  const read = () => {
    const { kept } = here();
    return key in kept ? (kept[key] as T) : first;
  };
  const v = useSyncExternalStore(sub, read, () => first);
  const set = useCallback(
    (next: T | ((was: T) => T)) => {
      const { kept } = here();
      const was = key in kept ? (kept[key] as T) : first;
      kept[key] = typeof next === "function" ? (next as (was: T) => T)(was) : next;
      if (!Object.is(was, kept[key])) for (const cb of [...subs]) cb();
    },
    [key, first],
  );
  return [v, set];
}

// ---------- the addresses ----------

export function useRoute(): { path: string; parts: string[]; query: URLSearchParams } {
  const raw = useSyncExternalStore(sub, current, current);
  const [path, q] = raw.split("?");
  return { path, parts: path.split("/").filter(Boolean), query: new URLSearchParams(q ?? "") };
}

/** Open a page. `keepScroll` for a change within the page (a tab), where jumping to the top would lose the place. */
export function go(path: string, opts: { keepScroll?: boolean } = {}): void {
  if (current() === path) return;
  // The page about to be left keeps its place before anything moves.
  here();
  window.location.hash = path;
  here();
  moved = null;
  if (!opts.keepScroll) jumpTo(0);
}

export function Link({ to, children, className, title, style, onClick, ...aria }: { to: string; children: ReactNode; className?: string; title?: string; style?: CSSProperties; onClick?: () => void; "aria-label"?: string; "aria-current"?: "page" | "true" }) {
  const press = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onClick?.();
    go(to);
  };
  return (
    <a href={`#${to}`} onClick={press} className={className} title={title} style={style} {...aria}>
      {children}
    </a>
  );
}
