// Balanced columns: sections of different heights placed so the columns end about level, with no
// holes between them. The sections keep the order they're written in (for the keyboard and a
// screen reader too), and once the reader has touched one it stays in its column: opening or
// folding a section never sends another across the page.

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Between two columns, and between two panels in one (--gap in css/base.css). */
const GAP = 12;

/**
 * The column of each section, by their heights: the first ones on top of a column each, from the
 * left, and the rest where the tallest column comes out shortest.
 */
export function columnsFor(heights: number[], n: number): number[] {
  const at = heights.map((_, i) => Math.min(i, n - 1));
  const rest = heights.length - n;
  if (n <= 1 || rest <= 0) return at;
  const tops = heights.slice(0, n);
  // A long list: each to the shortest column so far.
  if (n ** rest > 20000) {
    for (let i = n; i < heights.length; i++) {
      const c = tops.indexOf(Math.min(...tops));
      at[i] = c;
      tops[c] += heights[i];
    }
    return at;
  }
  let best = at.slice();
  let cost = Infinity;
  const walk = (i: number) => {
    if (i === heights.length) {
      const hi = Math.max(...tops);
      const c = hi + (hi - Math.min(...tops)) / 1000;
      if (c < cost) {
        cost = c;
        best = at.slice();
      }
      return;
    }
    for (let c = 0; c < n; c++) {
      if (tops[c] + heights[i] > cost) continue;
      at[i] = c;
      tops[c] += heights[i];
      walk(i + 1);
      tops[c] -= heights[i];
    }
  };
  walk(n);
  return best;
}

/** `min`: the narrowest a column may be, in pixels; `max`: how many at most. */
export function Flow({ children, min = 340, max = 3, className }: { children: ReactNode; min?: number; max?: number; className?: string }) {
  const host = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    let cols = 0;
    let held = false;
    let at = new Map<Element, number>();
    const watched = new Set<Element>();
    let frame = 0;
    // The sections are watched, not the host: its own new height is nobody's news, and their widths
    // follow its width, so a narrower window is heard here too. A section that grows moves the ones
    // under it at once, before anything is drawn; a new balance, or another number of columns, waits
    // for the next frame, because it changes the very sizes being reported.
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (columns() === cols) stack();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    });
    const columns = () => Math.max(1, Math.min(max, el.children.length, Math.floor((el.clientWidth + GAP) / (min + GAP))));
    const place = () => {
      const items = [...el.children] as HTMLElement[];
      for (const x of items) if (!watched.has(x)) { watched.add(x); ro?.observe(x); }
      const n = columns();
      if (n !== cols) el.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
      if (n === 1) {
        for (const x of items) x.style.gridArea = x.style.marginTop = "";
        cols = 1;
        return;
      }
      if (n !== cols || !held || at.size !== items.length || items.some((x) => !at.has(x))) {
        const c = columnsFor(items.map((x) => x.offsetHeight + GAP), n);
        at = new Map(items.map((x, i) => [x, c[i]]));
        cols = n;
      }
      stack();
    };
    /** Each section under the one before it, in the column it has. */
    const stack = () => {
      if (cols < 2) return;
      const tops = Array<number>(cols).fill(0);
      for (const x of [...el.children] as HTMLElement[]) {
        const c = at.get(x);
        if (c === undefined) continue;
        x.style.gridArea = `1 / ${c + 1}`;
        x.style.marginTop = `${tops[c]}px`;
        tops[c] += x.offsetHeight + GAP;
      }
    };
    const hold = () => { held = true; };
    place();
    // A section that comes or goes, whoever put it there.
    const mo = typeof MutationObserver === "undefined" ? null : new MutationObserver(place);
    mo?.observe(el, { childList: true });
    el.addEventListener("pointerdown", hold, true);
    el.addEventListener("keydown", hold, true);
    return () => {
      ro?.disconnect();
      mo?.disconnect();
      cancelAnimationFrame(frame);
      el.removeEventListener("pointerdown", hold, true);
      el.removeEventListener("keydown", hold, true);
    };
  }, [min, max]);
  return <div ref={host} className={`flow${className ? ` ${className}` : ""}`}>{children}</div>;
}
