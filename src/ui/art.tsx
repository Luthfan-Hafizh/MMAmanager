// Drawn pieces of the look: the header every page opens with, accuracy donuts, the body-target figure.

import { useEffect, useRef, type ReactNode } from "react";

/** The cage from above in thin lines, behind a stage. */
export function CageLines({ className }: { className?: string }) {
  const at = (r: number, i: number) => [50 + r * Math.cos((Math.PI / 8) * (2 * i + 1)), 50 + r * Math.sin((Math.PI / 8) * (2 * i + 1))].map((x) => x.toFixed(2)).join(",");
  return (
    <svg className={`cage-l${className ? ` ${className}` : ""}`} viewBox="0 0 100 100" aria-hidden="true">
      {[48, 44, 27].map((r) => <polygon key={r} points={Array.from({ length: 8 }, (_, i) => at(r, i)).join(" ")} />)}
    </svg>
  );
}

/** One figure at the header's right: a rank, a count. */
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
 * A page's header: a slim panel that opens with the page's answer (the fight, the rank, the balance)
 * rather than its name; the bar above says that. `corners`: a fight's header, lit by the red corner
 * and the blue. Its tabs hang from the bar, over it, and stay while the page scrolls.
 */
export function Band({ eyebrow, title, first, sub, right, children, tabs, corners, className, head, plain }: { eyebrow?: ReactNode; title: ReactNode; first?: ReactNode; sub?: ReactNode; right?: ReactNode; children?: ReactNode; tabs?: ReactNode; corners?: boolean; className?: string; /** What stands as the title, as a bill does; the title itself is only read out then. */ head?: ReactNode; plain?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const hasTabs = !!tabs;
  // What else sticks on the page (a table's head, its filters) goes under the tabs.
  useEffect(() => {
    const row = ref.current;
    if (!row || !hasTabs) return;
    const root = document.documentElement.style;
    const set = () => root.setProperty("--band-tabs", `${row.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(row);
    return () => {
      ro.disconnect();
      root.removeProperty("--band-tabs");
    };
  }, [hasTabs]);
  const main = (
    <div className="band-main">
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h1 className={plain ? "ec-title" : undefined}>
        {first && <span className="first">{first}</span>}
        {title}
      </h1>
      {head}
      {sub && <div className="sub">{sub}</div>}
      {children}
    </div>
  );
  return (
    <>
      {tabs && <div className="st-foot" ref={ref}>{tabs}</div>}
      <section className={`band${corners ? " corners" : ""}${className ? ` ${className}` : ""}`}>
        <div className="wrap">{right ? <div className="band-grid">{main}<div className="band-side">{right}</div></div> : main}</div>
      </section>
    </>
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

/** A header's row of figures: a number and what it is. */
export function Figs({ children }: { children: ReactNode }) {
  return <div className="figs">{children}</div>;
}
export function Fig({ n, k, tone }: { n: ReactNode; k: ReactNode; tone?: "good" | "bad" | "gold" | "red" }) {
  return <div className={tone ?? ""}><b>{n}</b><span>{k}</span></div>;
}
