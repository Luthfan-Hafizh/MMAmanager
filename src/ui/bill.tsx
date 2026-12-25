// Two names on one line, as large as the page lets them be: the fight on Today's stage, the camp's,
// an event's main event. Both are set in the same size, the largest at which each fits its half.

import { useLayoutEffect, useRef, type ReactNode } from "react";

export interface Corner {
  first?: ReactNode;
  last: string;
  /** Rank, record: the line under the name. */
  line?: ReactNode;
}

export function Bill({ a, b, mid, max = 84, min = 30, wrap, lost }: { a: Corner; b: Corner; mid?: ReactNode; max?: number; min?: number; wrap?: (side: "a" | "b", name: ReactNode) => ReactNode; /** The fight is over, and this one lost it. */ lost?: "a" | "b" }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const names = [...el.querySelectorAll<HTMLElement>(".bill-n")];
    // Measured at the largest size; what doesn't fit its side brings both names down.
    const size = () => {
      el.style.setProperty("--bill", `${max}px`);
      return Math.floor(max * Math.min(1, ...names.map((n) => (n.offsetWidth > 0 ? ((n.closest(".bill-s") as HTMLElement).clientWidth - 2) / n.offsetWidth : 1))));
    };
    const fit = () => {
      el.classList.remove("stack-up");
      let px = size();
      // Two long names on a phone: one above the other instead, as on a poster.
      if (px < min) {
        el.classList.add("stack-up");
        px = Math.min(size(), Math.round(max * 0.62));
      }
      el.style.setProperty("--bill", `${Math.max(min * 0.8, px)}px`);
    };
    fit();
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      // Not here: a new size of the names is a new height for the box being watched.
      requestAnimationFrame(fit);
    });
    ro.observe(el);
    // The narrow face arrives after the first paint on a cold start.
    document.fonts?.ready.then(fit).catch(() => {});
    return () => ro.disconnect();
  }, [a.last, b.last, max, min]);
  const side = (c: Corner, s: "a" | "b") => {
    const name = <span className="bill-n">{c.last}</span>;
    return (
      <div className={`bill-s ${s}${lost ? (lost === s ? " lost" : " won") : ""}`}>
        {c.first && <span className="bill-f">{c.first}</span>}
        {wrap ? wrap(s, name) : name}
        {c.line && <span className="bill-l">{c.line}</span>}
      </div>
    );
  };
  return (
    <div className="bill" ref={box}>
      {side(a, "a")}
      <div className="bill-m">{mid ?? "vs"}</div>
      {side(b, "b")}
    </div>
  );
}
