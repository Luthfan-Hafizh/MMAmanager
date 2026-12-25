// The frame of New career: the steps in one row, the stage with who is being made, a choice of a few,
// and the foot with the way on, always in view. The new fighter after a retirement uses it too.

import type { CSSProperties, ReactNode } from "react";
import { radioKeys, rovingTab } from "../components";
import { Icons, Logo } from "../icons";
import { emOf } from "../screen";

export interface Crumb {
  key: string;
  label: string;
  state: "on" | "done" | "";
  go?: () => void;
}

/** The steps so far and to come, and the way out. */
export function MakeBar({ crumbs, out, logo }: { crumbs: Crumb[]; out: { label: string; go: () => void }; logo?: boolean }) {
  const at = crumbs.findIndex((c) => c.state === "on");
  return (
    <div className="mk-bar">
      {logo && <span className="mk-logo"><Logo size={26} /></span>}
      <nav className="mk-steps" aria-label="Steps">
        {crumbs.map((c, n) => (
          <button key={c.key} type="button" className={c.state} disabled={!c.go && c.state !== "on"} aria-current={c.state === "on" ? "step" : undefined} onClick={c.go}>
            <i>{n + 1}</i>{c.label}
          </button>
        ))}
      </nav>
      <span className="mk-count" aria-hidden="true">{at + 1} of {crumbs.length}<b>{crumbs[at]?.label}</b></span>
      <button type="button" className="mk-out" onClick={out.go}>{Icons.x()}<span>{out.label}</span></button>
    </div>
  );
}

/** The stage: who is being made, as large as the name lets it be, and the figures behind it. */
export function MakeStage({ bar, eyebrow, first, title, blank, say, figs, children, className }: { bar: ReactNode; eyebrow?: ReactNode; first?: string; title: string; /** The title only stands in for a name that isn't there yet. */ blank?: boolean; say?: ReactNode; figs?: ReactNode; children?: ReactNode; className?: string }) {
  const em = (first ? emOf(first) * 0.86 + 0.26 : 0) + emOf(title) + 0.1;
  return (
    <section className={`band mk-stage${className ? ` ${className}` : ""}`}>
      <div className="wrap">
        {bar}
        <div className={`mk-in${figs ? "" : " solo"}`}>
          <div className="mk-who">
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h1 className={blank ? "ph" : undefined} style={{ "--em": em.toFixed(2), "--word": (Math.max(...`${first ?? ""} ${title}`.split(/\s+/).map(emOf)) + 0.05).toFixed(2) } as CSSProperties}>
              {first && <span>{first} </span>}
              {title}
            </h1>
            {say && <p className="st-say">{say}</p>}
          </div>
          {figs && <div className="figs">{figs}</div>}
        </div>
        {children}
      </div>
    </section>
  );
}

/** The foot: who it is, what's still missing, and Back and Next. */
export function MakeFoot({ who, say, missing, back, next, busy }: { who: ReactNode; say?: ReactNode; missing?: { text: string; fix?: () => void } | null; back?: { label?: string; go: () => void }; next: { label: ReactNode; to?: string; go: () => void }; busy?: boolean }) {
  return (
    <div className="mk-foot on-dark">
      <div className="wrap">
        <div className="mk-fw">
          <b>{who}</b>
          {say && <span>{say}</span>}
        </div>
        {missing && (missing.fix ? <button type="button" className="mk-miss" onClick={missing.fix}>{missing.text}</button> : <span className="mk-miss">{missing.text}</span>)}
        <div className="mk-fa">
          {back && <button type="button" className="btn" onClick={back.go}>{back.label ?? "Back"}</button>}
          <button type="button" className="go" disabled={!!missing || busy} onClick={next.go}>
            <span>{next.label}{next.to && <em>: {next.to}</em>}</span>{Icons.arrow()}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface Pick<T extends string> {
  v: T;
  label: ReactNode;
  sub?: ReactNode;
  title?: string;
  /** Why it can't be picked now: it stands where the line under the name would. */
  off?: string;
}

/** A few choices side by side, one of them made. */
export function Picks<T extends string>({ label, value, options, onChange, cols, className }: { label: string; value: T; options: Pick<T>[]; onChange: (v: T) => void; cols?: number; className?: string }) {
  const can = options.filter((o) => !o.off).map((o) => o.v);
  return (
    <div className={`pks${className ? ` ${className}` : ""}`} role="radiogroup" aria-label={label} style={cols ? ({ "--cols": cols } as CSSProperties) : undefined} onKeyDown={(e) => can.length === options.length && radioKeys(e, can, onChange)}>
      {options.map((o) => (
        <button key={o.v} type="button" className={`pk${o.v === value ? " on" : ""}`} role="radio" aria-checked={o.v === value} disabled={!!o.off} tabIndex={can.length === options.length ? rovingTab(can, value, o.v) : undefined} title={o.title} onClick={() => onChange(o.v)}>
          <b>{o.label}</b>
          {(o.off ?? o.sub) && <span>{o.off ?? o.sub}</span>}
        </button>
      ))}
    </div>
  );
}
