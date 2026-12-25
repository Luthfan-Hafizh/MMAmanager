// Drawn pieces of the look: the stage every page opens with, accuracy donuts, the body-target figure.

import { useEffect, useRef, type ReactNode } from "react";

/** One giant figure at the stage's right: a rank, a count. */
export function Mark({ children, gold, label, sub }: { children: ReactNode; gold?: boolean; label?: ReactNode; sub?: ReactNode }) {
  return (
    <div className={`mark${gold ? " gold" : ""}`}>
      <div className="mark-big">{children}</div>
      {label && <div className="mark-label">{label}</div>}
      {sub && <div className="mark-sub">{sub}</div>}
    </div>
  );
}

/**
 * The stage: the dark top of every page, which opens with the page's answer (the fight, the rank, the
 * balance) rather than its name. `size`: a title that is a sentence or a long name, a step smaller.
 * `corners`: a fight's stage, closed by the red and the blue. With tabs, the stage slides up under the
 * bar as the page scrolls and its tabs stay, to go to another part from anywhere.
 */
export function Band({ eyebrow, title, first, sub, right, children, tabs, size, corners, className, head, plain }: { eyebrow?: ReactNode; title: ReactNode; first?: ReactNode; sub?: ReactNode; right?: ReactNode; children?: ReactNode; tabs?: ReactNode; size?: "md" | "sm" | "xs"; corners?: boolean; className?: string; /** What stands as the title, as a bill does; the title itself is only read out then. */ head?: ReactNode; plain?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const hasTabs = !!tabs;
  useEffect(() => {
    const el = ref.current;
    const row = el?.querySelector<HTMLElement>(":scope > .wrap .tabs");
    if (!el || !row || !hasTabs) return;
    // How far the band goes up before it stops: all of it but the tabs.
    // And what stays: what else sticks on the page (a table's head, its filters) goes under it.
    const root = document.documentElement.style;
    const set = () => {
      el.style.setProperty("--band-up", `${Math.max(0, el.offsetHeight - row.offsetHeight)}px`);
      root.setProperty("--band-tabs", `${row.offsetHeight}px`);
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    ro.observe(row);
    return () => {
      ro.disconnect();
      root.removeProperty("--band-tabs");
    };
  }, [hasTabs]);
  return (
    <section ref={ref} className={`band${size ? ` band-${size}` : ""}${tabs ? " has-tabs" : ""}${corners ? " corners" : ""}${className ? ` ${className}` : ""}`}>
      <div className="wrap">
        <div className={right ? "band-grid" : undefined}>
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h1 className={plain ? "ec-title" : undefined}>
              {first && <span className="first">{first}</span>}
              {title}
            </h1>
            {head}
            {sub && <div className="sub">{sub}</div>}
            {children}
          </div>
          {right && <div>{right}</div>}
        </div>
        {tabs}
      </div>
    </section>
  );
}

/** An accuracy donut, as UFC.com draws them. */
export function Donut({ value, size = 96, color = "var(--red)" }: { value: number; size?: number; color?: string }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`${Math.round(v * 100)}%`}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--sheet-3)" strokeWidth="14" />
      <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="14" strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 50 50)" />
    </svg>
  );
}

/** A stage's row of figures: a number and what it is. */
export function Figs({ children }: { children: ReactNode }) {
  return <div className="figs">{children}</div>;
}
export function Fig({ n, k, tone }: { n: ReactNode; k: ReactNode; tone?: "good" | "bad" | "gold" | "red" }) {
  return <div className={tone ?? ""}><b>{n}</b><span>{k}</span></div>;
}
