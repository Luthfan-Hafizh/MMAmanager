// What the screen allows: whether a width holds, how wide an element is, and how much room a word
// takes in the heavy face.

import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from "react";

/** Whether a media query holds right now, and again whenever that changes. */
export function useMedia(query: string): boolean {
  const watch = useCallback(
    (cb: () => void) => {
      const q = window.matchMedia(query);
      q.addEventListener("change", cb);
      return () => q.removeEventListener("change", cb);
    },
    [query],
  );
  return useSyncExternalStore(watch, () => window.matchMedia(query).matches, () => false);
}

/**
 * The room inside an element, followed as it changes. It may turn up later than the page it's on (a
 * file still loading, a chart that waits for its third point): it's measured the moment it's there.
 */
export function useWidth<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [el, hold] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!el) return;
    const see = () => {
      const pad = getComputedStyle(el);
      setWidth(Math.floor(el.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight)));
    };
    see();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(see);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [el]);
  return [hold, width];
}

/** Widths of the capitals in the stage's face (Archivo, 62% wide, weight 900), in ems. */
const EM: Record<string, number> = {
  A: 0.518, B: 0.486, C: 0.501, D: 0.497, E: 0.45, F: 0.39, G: 0.531, H: 0.501, I: 0.251, J: 0.441, K: 0.498, L: 0.42, M: 0.693,
  N: 0.506, O: 0.542, P: 0.473, Q: 0.542, R: 0.497, S: 0.457, T: 0.463, U: 0.491, V: 0.478, W: 0.717, X: 0.488, Y: 0.469, Z: 0.463,
  "'": 0.201, "’": 0.201, "-": 0.228, ".": 0.21, " ": 0.24, Æ: 0.72, Œ: 0.75,
};

/** How wide a name is in that face, in ems: the size it can have is the room divided by this. */
export function emOf(text: string): number {
  let sum = 0;
  for (const c of text.toUpperCase().normalize("NFD")) if (!/\p{M}/u.test(c)) sum += EM[c] ?? 0.52;
  return sum;
}
