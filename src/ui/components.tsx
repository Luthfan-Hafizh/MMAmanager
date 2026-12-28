// Shared interface pieces.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { flagUrl, countryOf } from "../data/countries";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import { attrBand, stars as starsOf } from "../model/attributes";
import type { Fact, Fighter, NewsKind, World } from "../model/types";
import { formOf, isInterim, rankOf, recordText, fullName } from "../world/core";
import { Link, useVisit } from "./router";
import { useFold } from "./jump";
import { signaturesOf, topSignatures } from "../world/traits";

/** What kind of story a news item is, in words (the News page filters use the plurals). */
export const NEWS_KIND: Record<NewsKind, string> = {
  result: "Result",
  title: "Title",
  signing: "Signing",
  release: "Release",
  retire: "Retirement",
  injury: "Injury",
  ranking: "Rankings",
  upset: "Upset",
  bonus: "Bonus",
  booking: "Booking",
  other: "News",
};

/** Two fighters' traits face to face, for a tale of the tape ("Heavy hands" against "Glass jaw"). */
export function TraitsVersus({ a, b }: { a: Fighter; b: Fighter }) {
  if (!signaturesOf(a).length && !signaturesOf(b).length) return null;
  const chips = (f: Fighter) =>
    topSignatures(f, 4).map((t) => (
      <span key={t.id} className={`sig-chip${t.good ? "" : " weak"}`} title={`${t.desc}${t.effect ? ` ${t.effect}` : ""}`}>{t.name}</span>
    ));
  return (
    <div className="tape-traits" style={{ marginTop: 8 }}>
      <div className="l">{chips(a)}</div>
      <div className="k">Traits</div>
      <div>{chips(b)}</div>
    </div>
  );
}

export function Flag({ code, lg }: { code: string; lg?: boolean }) {
  const [bad, setBad] = useState(false);
  if (bad || !code) return <span className="badge" style={{ height: 14, padding: "0 3px", fontSize: 10 }}>{code}</span>;
  return <img className={`flag${lg ? " lg" : ""}`} src={flagUrl(code, lg ? 40 : 20)} alt={countryOf(code).name} title={countryOf(code).name} loading="lazy" onError={() => setBad(true)} />;
}

export function RankBadge({ w, f }: { w: World; f: Fighter }) {
  const r = rankOf(w, f);
  if (r === 0) return <span className="rank c" title="Champion">C</span>;
  if (isInterim(w, f)) return <span className="rank ic" title="Interim champion">IC</span>;
  if (r) return <span className="rank" title={`Ranked #${r}`}>{r}</span>;
  return null;
}

export function FighterLink({ w, id, rank, flag = true, short, record }: { w: World; id: string; rank?: boolean; flag?: boolean; short?: boolean; record?: boolean }) {
  const f = w.fighters[id];
  if (!f) return <span className="dim">Unknown</span>;
  return (
    <Link to={`/fighter/${f.id}`} className={`flink${f.ctrl ? " me" : ""}`}>
      {flag && <Flag code={f.country} />}
      {rank && <RankBadge w={w} f={f} />}
      <span className="nm">{short ? f.surname : fullName(f)}</span>
      {record && <span className="dim small nowrap">{recordText(f)}</span>}
    </Link>
  );
}

/** The last fights as badges. `brief`: a dash for none, for a table's cell. */
export function Form({ w, f, n = 5, brief }: { w: World; f: Fighter; n?: number; brief?: boolean }) {
  const form = formOf(w, f, n).reverse();
  if (!form.length) {
    const none = f.rec.w + f.rec.l + f.rec.d + f.am.w + f.am.l + f.am.d > 0 ? "None in this world yet" : "No fights yet";
    return brief ? <span className="dim" title={none}>–</span> : <span className="dim small">{none}</span>;
  }
  return (
    <span className="form">
      {form.map((r, i) => (
        <i key={i} className={r}>{r === "NC" ? "N" : r}</i>
      ))}
    </span>
  );
}

export function Ovr({ v, sm }: { v: number; sm?: boolean }) {
  const band = v >= 88 ? "a-elite" : v >= 80 ? "a-great" : v >= 72 ? "a-good" : v >= 62 ? "a-fair" : v >= 52 ? "a-weak" : "a-poor";
  return <span className={`ovr${sm ? " sm" : ""} ${band}`}>{Math.round(v)}</span>;
}

export function Stars({ v }: { v: number }) {
  const s = starsOf(v);
  const full = Math.floor(s);
  const half = s - full >= 0.5;
  return (
    <span className="stars" title={`${s} stars`}>
      {"★".repeat(full)}
      {half ? "½" : ""}
      <span className="off" aria-hidden>{"★".repeat(5 - full - (half ? 1 : 0))}</span>
    </span>
  );
}

/** An attribute's number, coloured by the tier of the number shown (the Attributes panel is in attrs.tsx). */
export function AttrValue({ v }: { v: number }) {
  return <b className={`a-${attrBand(Math.round(v))}`}>{Math.round(v)}</b>;
}

/**
 * A panel. Inside a JumpPage (jump.tsx) it folds, remembered in this browser, and has a link in
 * the row under the tabs: `jump` names it there when the title isn't plain text, and `keep`
 * keeps it open on a phone, where all but the first two start folded.
 */
export function Panel({ title, hint, acts, children, flush, className, jump, keep }: { title?: ReactNode; hint?: ReactNode; acts?: ReactNode; children: ReactNode; flush?: boolean; className?: string; jump?: string; keep?: boolean }) {
  const label = jump ?? (typeof title === "string" ? title : undefined);
  const fold = useFold(title !== undefined ? label : undefined, keep);
  return (
    <section {...fold.props} className={`panel${fold.folded ? " folded" : ""} ${className ?? ""}`}>
      {title !== undefined && (
        <div className="panel-h">
          <h3 onClick={fold.foldable ? fold.toggle : undefined}>{title}</h3>
          {hint && <span className="hint">{hint}</span>}
          {acts && !fold.folded && <div className="acts">{acts}</div>}
          {fold.foldable && (
            <button className="fold-btn" aria-expanded={!fold.folded} aria-label={`${fold.folded ? "Open" : "Fold"} ${label}`} title={fold.folded ? "Open" : "Fold"} onClick={fold.toggle}>
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          )}
        </div>
      )}
      {!fold.folded && <div className={`panel-b${flush ? " flush" : ""}`}>{children}</div>}
    </section>
  );
}

/**
 * A page's two columns, and one panel that goes under whichever of them ends first, before anything
 * is drawn, so neither leaves a hole beside the other. `float` is told whether it stands in the wide one.
 */
export function Columns({ main, side, float, className }: { main: ReactNode; side: ReactNode; float: (wide: boolean) => ReactNode; className?: string }) {
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLElement>(null);
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const l = a.current;
    const r = b.current;
    if (!l || !r) return;
    const tall = (el: HTMLElement) => [...el.children].reduce((n, x) => n + (x.classList.contains("col-float") ? 0 : (x as HTMLElement).offsetHeight + 12), 0);
    const place = () => {
      // One column (a phone): where it's written.
      if (l.offsetTop !== r.offsetTop) return;
      const extra = (l.querySelector<HTMLElement>(":scope > .col-float") ?? r.querySelector<HTMLElement>(":scope > .col-float"))?.offsetHeight ?? 0;
      const [x, y] = [tall(l), tall(r)];
      setWide(Math.abs(x + extra - y) < Math.abs(y + extra - x));
    };
    place();
    const ro = new ResizeObserver(() => requestAnimationFrame(place));
    ro.observe(l);
    ro.observe(r);
    return () => ro.disconnect();
  });
  const box = <div className="col-float">{float(wide)}</div>;
  return (
    <div className={`wrap page-body${className ? ` ${className}` : ""}`}>
      <div className="stack" ref={a}>{main}{wide && box}</div>
      <aside className="stack" ref={b}>{side}{!wide && box}</aside>
    </div>
  );
}

/**
 * Three columns of panels, and the panels that go under whichever column ends first, before anything is
 * drawn: no column leaves a hole beside the others. With room for two or one (css/today.css) the columns
 * stand under each other in the order they're written.
 */
export function Thirds({ cols, floats, className }: { cols: [ReactNode, ReactNode, ReactNode]; floats: { key: string; el: ReactNode }[]; className?: string }) {
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [at, setAt] = useState<number[]>(() => floats.map((_, i) => i % 3));
  const tries = useRef({ key: "", n: 0 });
  useLayoutEffect(() => {
    const cells = refs.current.filter((x): x is HTMLDivElement => !!x);
    if (cells.length < 3) return;
    const place = () => {
      const tops = cells.map((c) => c.offsetTop);
      // How many stand side by side: with fewer than three, only those are balanced.
      const row = cells.filter((_, i) => tops[i] === tops[0]).length;
      const tall = cells.map((c) => [...c.children].reduce((n, x) => n + (x.classList.contains("col-float") ? 0 : (x as HTMLElement).offsetHeight + 12), 0));
      const size = floats.map((x) => cells.map((c) => c.querySelector<HTMLElement>(`:scope > .col-float[data-k="${x.key}"]`)).find((e) => e)?.offsetHeight ?? 0);
      const next = floats.map((_, k) => {
        let best = 0;
        for (let i = 1; i < 3; i++) if (row === 3 ? tall[i] < tall[best] - 8 : false) best = i;
        if (row < 3) best = 2;
        tall[best] += size[k] + 12;
        return best;
      });
      const key = `${cells[0].clientWidth}:${row}:${floats.map((x) => x.key).join()}`;
      if (tries.current.key !== key) tries.current = { key, n: 0 };
      // A panel's height changes with its column's width: a few goes at it, then it stays.
      if (next.some((v, i) => v !== at[i]) && tries.current.n++ < 4) setAt(next);
    };
    place();
    let width = cells[0].clientWidth;
    const ro = new ResizeObserver(() => {
      if (cells[0].clientWidth === width) return;
      width = cells[0].clientWidth;
      requestAnimationFrame(place);
    });
    ro.observe(cells[0]);
    return () => ro.disconnect();
  });
  return (
    <div className={`wrap page-body thirds${className ? ` ${className}` : ""}`}>
      {cols.map((c, i) => (
        <div key={i} className="stack" ref={(e) => void (refs.current[i] = e)}>
          {c}
          {floats.map((x, k) => ((at[k] ?? 2) === i ? <div key={x.key} className="col-float" data-k={x.key}>{x.el}</div> : null))}
        </div>
      ))}
    </div>
  );
}

/**
 * One row of a tale of the tape: A's value, the label, B's value. `d` is A minus B in the
 * row's own sense (positive: A is better); the better side is marked, with the gap if `gap`
 * says how to write it. Rows with no better side (stance, division) leave `d` out.
 */
export function TapeRow({ label, a, b, d, gap, title }: { label: ReactNode; a: ReactNode; b: ReactNode; d?: number; gap?: (n: number) => string; title?: string }) {
  const on = d === undefined || Math.abs(d) < 1e-9 ? 0 : d > 0 ? 1 : -1;
  const g = on && gap ? gap(Math.abs(d!)) : "";
  return (
    <div className="tt-row" title={title}>
      <div className={`v a${on > 0 ? " on" : ""}`}>{on > 0 && g && <span className="gap-note">+{g}</span>}<span>{a}</span></div>
      <div className="k">{label}</div>
      <div className={`v b${on < 0 ? " on" : ""}`}><span>{b}</span>{on < 0 && g && <span className="gap-note">+{g}</span>}</div>
    </div>
  );
}

/**
 * Two fighters' shapes on one chart: a ring of axes (0 to `max`), A filled in the red
 * corner's colour, B drawn over it in the blue corner's, so the difference shows at a glance.
 */
export function RadarChart({ axes, a, b, max = 20, names, size = 260 }: { axes: string[]; a: number[]; b: number[]; max?: number; names?: [string, string]; size?: number }) {
  const n = axes.length;
  const c = size / 2;
  const r = size / 2 - 42;
  const pt = (i: number, v: number) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const k = Math.max(0, Math.min(1, v / max));
    return [c + Math.cos(ang) * r * k, c + Math.sin(ang) * r * k] as const;
  };
  const poly = (vs: number[]) => vs.map((v, i) => pt(i, v).join(",")).join(" ");
  return (
    <figure className="radar">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${names ? `${names[0]} against ${names[1]}: ` : ""}${axes.map((x, i) => `${x} ${Math.round(a[i])} to ${Math.round(b[i])}`).join(", ")}`}>
        {[0.25, 0.5, 0.75, 1].map((k) => <polygon key={k} points={poly(axes.map(() => max * k))} className="radar-ring" />)}
        {axes.map((_, i) => { const [x, y] = pt(i, max); return <line key={i} x1={c} y1={c} x2={x} y2={y} className="radar-ring" />; })}
        <polygon points={poly(a)} className="radar-a" />
        <polygon points={poly(b)} className="radar-b" />
        {axes.map((x, i) => {
          const [lx, ly] = pt(i, max * 1.2);
          return (
            <text key={x} x={lx} y={ly} className="radar-t" textAnchor={Math.abs(lx - c) < 8 ? "middle" : lx > c ? "start" : "end"} dominantBaseline="middle">
              {x}
              <tspan x={lx} dy="13" className="radar-n">{Math.round(a[i])} · {Math.round(b[i])}</tspan>
            </text>
          );
        })}
      </svg>
      {names && <figcaption className="radar-key"><span className="ka">{names[0]}</span><span className="kb">{names[1]}</span></figcaption>}
    </figure>
  );
}

export function Bar({ v, max = 100, kind, thin, title }: { v: number; max?: number; kind?: "red" | "gold" | "info" | "warn"; thin?: boolean; title?: string }) {
  const pct = Math.max(0, Math.min(100, (v / max) * 100));
  return (
    <div className={`bar${thin ? " thin" : ""}${kind ? ` ${kind}` : ""}`} title={title}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

/** `mark` puts a dot on one option (the one a fighter's style would pick, in the game plan); `markTitle` says why. */
/** A slider, filled up to its thumb. */
export function Range({ value, min, max, step, onChange, label, text, className, disabled }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label: string; text?: string; className?: string; disabled?: boolean }) {
  return (
    <input
      type="range"
      className={className}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label={label}
      aria-valuetext={text}
      style={{ ["--v" as string]: `${((value - min) / (max - min || 1)) * 100}%` }}
    />
  );
}

export function Seg<T extends string | number | boolean>({ value, options, onChange, mark, markTitle, disabled, className }: { value: T; options: { v: T; label: string; /** Why it can't be picked now. */ off?: string }[]; onChange: (v: T) => void; mark?: T; markTitle?: string; disabled?: boolean; className?: string }) {
  return (
    <div className={`seg${className ? ` ${className}` : ""}`} role="radiogroup">
      {options.map((o) => (
        <button key={String(o.v)} className={[o.v === value ? "on" : "", o.v === mark ? "way" : ""].filter(Boolean).join(" ")} onClick={() => onChange(o.v)} role="radio" aria-checked={o.v === value} disabled={disabled || (!!o.off && o.v !== value)} title={o.off ?? (o.v === mark ? markTitle : undefined)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A row that scrolls sideways when it doesn't fit (tabs, chips): the edges fade
 * while there's more to see, and the chosen item (".on") is kept in view, without
 * moving the page.
 */
export function ScrollRow({ className, active, label, children, style }: { className: string; active?: string; label?: string; children: ReactNode; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      el.dataset.more = el.scrollWidth - el.scrollLeft - el.clientWidth > 4 ? "1" : "";
      el.dataset.less = el.scrollLeft > 4 ? "1" : "";
    };
    check();
    el.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
      ro?.disconnect();
    };
  }, []);
  useEffect(() => {
    const el = ref.current;
    const on = el?.querySelector<HTMLElement>(".on");
    if (!el || !on || el.scrollWidth <= el.clientWidth) return;
    el.scrollTo({ left: Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2), behavior: "instant" as ScrollBehavior });
  }, [active]);
  return (
    <div ref={ref} className={`${className} scroll-row`} aria-label={label} style={style}>
      {children}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <ScrollRow className="tabs" active={value}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === value} className={t.id === value ? "on" : ""} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </ScrollRow>
  );
}

export interface Col<R> {
  key: string;
  label: string;
  render: (r: R) => ReactNode;
  sort?: (r: R) => number | string;
  align?: "r" | "c";
  width?: number | string;
  title?: string;
  /** Left out on a phone, where the table would otherwise scroll sideways. */
  wide?: boolean;
  /** Left out below a laptop's width too: a long table's least needed column. */
  mid?: boolean;
}

/**
 * The filters above a long list, kept on screen under the top bar while the list scrolls (on a
 * computer; on a phone they'd take half the screen). Its height goes to the page as --tools-h,
 * so a sticky table head sits under it.
 */
export function StickyTools({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    const set = () => host.style.setProperty("--tools-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={ref} className="row sticky-tools">{children}</div>;
}

/**
 * A sortable table. `page`: that many rows at a time, with Previous and Next under it.
 * `stick`: the column names stay on screen while the page scrolls (under StickyTools, if any).
 * `cards`: on a phone a row stands as a card: the first column on a line of its own, the others with
 * their names over them, and the last (a button, mostly) across the foot. The order is picked from a
 * list there, since there are no column names to press.
 */
/** Text sorts as localeCompare does, without making a collator for every comparison. */
const COLLATE = new Intl.Collator();

/** `keep` names the table for Back: the order it was sorted in and the page it was on. */
export function Table<R>({ keep, cols, rows, rowKey, onRow, highlight, initial, compact, limit, page, stick, cards }: { keep: string; cols: Col<R>[]; rows: R[]; rowKey: (r: R) => string; onRow?: (r: R) => void; highlight?: (r: R) => boolean; initial?: { key: string; desc?: boolean }; compact?: boolean; limit?: number; page?: number; stick?: boolean; cards?: boolean }) {
  const [sort, setSort] = useVisit<{ key: string; desc: boolean } | null>(`${keep}.sort`, () => (initial ? { key: initial.key, desc: initial.desc ?? true } : null));
  const [at, setAt] = useVisit(`${keep}.page`, 0);
  const top = useRef<HTMLDivElement | null>(null);
  // A new filter or a new sort starts from the first page; Back to the table, on the page it was on.
  const was = useRef({ rows, sort });
  useEffect(() => {
    if (was.current.rows === rows && was.current.sort === sort) return;
    was.current = { rows, sort };
    setAt(0);
  }, [rows, sort]);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const c = cols.find((x) => x.key === sort.key);
    if (!c?.sort) return rows;
    const s = c.sort;
    // Each row's key worked out once, not again at every comparison: a key such as the overall
    // is costly, and a sort of thousands of fighters asked for it tens of thousands of times.
    const keyed = rows.map((r) => ({ r, k: s(r) }));
    keyed.sort((a, b) => {
      const x = a.k;
      const y = b.k;
      const d = typeof x === "number" && typeof y === "number" ? x - y : COLLATE.compare(String(x), String(y));
      return sort.desc ? -d : d;
    });
    return keyed.map((x) => x.r);
  }, [rows, sort, cols]);
  const pages = page ? Math.max(1, Math.ceil(sorted.length / page)) : 1;
  const cur = Math.min(at, pages - 1);
  const shown = page ? sorted.slice(cur * page, (cur + 1) * page) : limit ? sorted.slice(0, limit) : sorted;
  const turn = (n: number) => {
    setAt(n);
    // Back to the top of the table, below the bars that stay on screen.
    const el = top.current;
    const above = el ? parseFloat(getComputedStyle(el).getPropertyValue("--tools-h")) || 0 : 0;
    if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 120 - above), behavior: "instant" as ScrollBehavior });
  };
  const orders = cards && rows.length > 3 ? cols.filter((c) => c.sort && typeof c.label === "string" && c.label) : [];
  return (
    <>
    {orders.length > 1 && (
      <label className="tbl-by">
        <span>Sorted by</span>
        <select className="input" value={sort?.key ?? ""} onChange={(e) => setSort({ key: e.target.value, desc: true })}>
          {!sort && <option value="">As they come</option>}
          {orders.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </label>
    )}
    <div className={`tbl-wrap${stick ? " stick" : ""}`} ref={top}>
      <table className={`tbl${compact ? " compact" : ""}${cards ? " cards" : ""}`}>
        <thead>
          <tr>
            {cols.map((c) => (
              <th
                key={c.key}
                className={`${c.sort ? "sortable" : ""} ${c.align ?? ""}${c.wide ? " sm-hide" : ""}${c.mid ? " md-hide" : ""}`}
                style={c.width ? { width: c.width } : undefined}
                title={c.title}
                onClick={c.sort ? () => setSort((s) => (s && s.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: true })) : undefined}
                aria-sort={sort?.key === c.key ? (sort.desc ? "descending" : "ascending") : undefined}
              >
                {c.label}
                {sort?.key === c.key ? (sort.desc ? " ▾" : " ▴") : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={rowKey(r)} className={`${onRow ? "click" : ""} ${highlight?.(r) ? "me" : ""}`} {...(onRow ? rowLink(() => onRow(r)) : {})}>
              {cols.map((c) => (
                <td key={c.key} data-k={cards && c.label ? c.label : undefined} className={`${c.align ?? ""}${c.wide ? " sm-hide" : ""}${c.mid ? " md-hide" : ""}`}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {page && sorted.length > page && (
      <div className="tbl-pager">
        <span className="small dim">{(cur * page + 1).toLocaleString("en-US")}–{Math.min(sorted.length, (cur + 1) * page).toLocaleString("en-US")} of {sorted.length.toLocaleString("en-US")}</span>
        <div className="row">
          <button type="button" className="btn sm" disabled={cur === 0} onClick={() => turn(cur - 1)}>Previous</button>
          <span className="small">Page {cur + 1} of {pages}</span>
          <button type="button" className="btn sm" disabled={cur >= pages - 1} onClick={() => turn(cur + 1)}>Next</button>
        </div>
      </div>
    )}
    </>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <b>{title}</b>
      {children}
    </div>
  );
}

export function PromoBadge({ p }: { p: PromoId | null }) {
  if (!p) return <span className="badge">Free agent</span>;
  const def = PROMOTIONS[p];
  const cls = def.tier === "major" ? "red" : def.tier === "league" ? "gold" : def.tier === "tryout" ? "info" : "";
  return <span className={`badge ${cls}`} title={def.name}>{def.short}</span>;
}

export function Spark({ points, w = 140, h = 36, color = "var(--accent)" }: { points: number[]; w?: number; h?: number; color?: string }) {
  if (points.length < 2) return <span className="dim small">Not enough data yet</span>;
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const span = hi - lo || 1;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * (w - 4) + 2, h - 3 - ((p - lo) / span) * (h - 6)]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg className="spark" width={w} height={h} role="img" aria-label={`Trend from ${lo.toFixed(0)} to ${hi.toFixed(0)}`}>
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r="3" fill={color} />
    </svg>
  );
}

/**
 * A dialog over the page. It is drawn on the body, not inside the page: pages slide
 * in with a transform, and a fixed overlay inside a transformed element is placed
 * against that element instead of the screen, which centred the dialog on the whole
 * page, thousands of pixels down a long list. Escape closes it, and focus goes to the
 * dialog and back to where it was.
 */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", key);
    box.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", key);
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  const dialog = (
    <div className="modal-back" onClick={onClose}>
      <div ref={box} tabIndex={-1} className={`modal${wide ? " broad" : ""}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="panel-h">
          <h3>{title}</h3>
          <div className="acts">
            <button className="btn ghost sm" onClick={onClose} aria-label="Close">✕</button>
          </div>
        </div>
        <div className="panel-b">{children}</div>
      </div>
    </div>
  );
  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}

/**
 * One row of a tale of the tape, in the same look as TapeRow: the better side in green with the
 * gap beside it (when the numbers are plain), the label in the middle.
 */
export function Versus({ label, a, b, fmt, fmtB, higher = "good" }: { label: string; a: number; b: number; fmt?: (v: number) => string; fmtB?: (v: number) => string; higher?: "good" | "bad" | "none" }) {
  const f = fmt ?? ((v: number) => String(Math.round(v)));
  const better = higher === "none" ? 0 : higher === "good" ? a - b : b - a;
  const on = Math.abs(better) < (Math.max(Math.abs(a), Math.abs(b)) <= 1 ? 0.03 : 0.5) ? 0 : Math.sign(better);
  // The gap only where the numbers are plain ones, and the other side isn't a range.
  const gap = on && !fmt && !fmtB ? `+${Math.round(Math.abs(a - b))}` : "";
  return (
    <div className="versus">
      <div className={`l${on > 0 ? " on" : ""}`}>{on > 0 && gap && <span className="gap-note">{gap}</span>}{f(a)}</div>
      <div className="m">{label}</div>
      <div className={`r${on < 0 ? " on" : ""}`}>{(fmtB ?? f)(b)}{on < 0 && gap && <span className="gap-note">{gap}</span>}</div>
    </div>
  );
}

/** The reach row: "~" goes before one nobody has published, and no gap is worked out from it. */
export function ReachVersus({ a, b }: { a: { reach: number; reachGuess?: boolean }; b: { reach: number; reachGuess?: boolean } }) {
  const say = (f: { reachGuess?: boolean }) => (v: number) => `${f.reachGuess ? "~" : ""}${v}`;
  return <Versus label="Reach (in)" a={a.reach} b={b.reach} {...(a.reachGuess || b.reachGuess ? { fmt: say(a), fmtB: say(b) } : {})} />;
}

/**
 * One setting or choice as a row: what it is and a line on what it does on the left, the control
 * on the right, lined up with the rows above and below it. Settings and the fight camp use it.
 */
export function OptRow({ label, help, children, wide }: { label: ReactNode; help?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`opt-row${wide ? " wide" : ""}`}>
      <div className="opt-k">
        <b>{label}</b>
        {help && <span>{help}</span>}
      </div>
      <div className="opt-v">{children}</div>
    </div>
  );
}

/**
 * The key facts of a message or a situation: the short ones side by side in even columns, then what
 * needs a sentence in rows of its own, its words starting where the second column does.
 */
export function Facts({ facts }: { facts: Fact[] }) {
  if (!facts.length) return null;
  const long = (x: Fact) => x.v.length > 36;
  return (
    <div className="facts-in">
      <dl className="facts">
        {[...facts.filter((x) => !long(x)), ...facts.filter(long)].map((x, i) => (
          <div key={i} className={long(x) ? "wide" : ""}>
            <dt>{x.k}</dt>
            <dd className={x.tone ?? ""}>{x.v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// ---------- confirmation in the game's own dialog (not the browser's pop-up) ----------

interface Ask {
  title: string;
  body: ReactNode;
  ok: string;
  cancel?: string;
  danger?: boolean;
}
let asking: (Ask & { resolve: (yes: boolean | null) => void }) | null = null;
const askSubs = new Set<() => void>();

/** Ask before something that can't be taken back. Resolves true on the confirming button. */
export function confirmBox(a: Ask): Promise<boolean> {
  return chooseBox(a).then((x) => x === true);
}

/** A choice between two answers: true for ok, false for the other button, null when it's closed without either. */
export function chooseBox(a: Ask): Promise<boolean | null> {
  asking?.resolve(null);
  return new Promise((resolve) => {
    asking = { ...a, resolve };
    for (const f of askSubs) f();
  });
}

/** Mounted once in the app: shows the question confirmBox asks. */
export function ConfirmHost() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    askSubs.add(f);
    return () => {
      askSubs.delete(f);
    };
  }, []);
  if (!asking) return null;
  const a = asking;
  const done = (yes: boolean | null) => {
    asking = null;
    for (const f of askSubs) f();
    a.resolve(yes);
  };
  return (
    <Modal title={a.title} onClose={() => done(null)}>
      <div className="confirm-body">{a.body}</div>
      <div className="row confirm-acts">
        <button className="btn" onClick={() => done(false)}>{a.cancel ?? "Cancel"}</button>
        <button className={`btn ${a.danger ? "danger" : "primary"}`} onClick={() => done(true)} autoFocus>{a.ok}</button>
      </div>
    </Modal>
  );
}

/** A table row or list row that opens something: by click, or Enter and Space from the keyboard. */
export function rowLink(open: () => void) {
  // A link or a button in the row does its own thing: a name opens its fighter, whatever the row does.
  const own = (e: { target: EventTarget; currentTarget: EventTarget }) => {
    const hit = (e.target as Element).closest?.("a, button, input, select, label, summary");
    return !!hit && hit !== e.currentTarget;
  };
  return {
    onClick: (e: ReactMouseEvent<HTMLElement>) => {
      if (!own(e)) open();
    },
    tabIndex: 0,
    onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => {
      if ((e.key === "Enter" || e.key === " ") && !own(e)) {
        e.preventDefault();
        open();
      }
    },
  };
}

/**
 * The arrow keys in a group of radio tiles, as a radio group has them: the next or the
 * previous tile is picked and takes the focus, Home and End go to the ends. Only the
 * picked tile is in the tab order (`rovingTab`), so Tab moves on past the group.
 */
export function radioKeys<T>(e: ReactKeyboardEvent<HTMLElement>, ids: readonly T[], pick: (v: T) => void): void {
  const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
  if (!step && e.key !== "Home" && e.key !== "End") return;
  const tiles = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  if (!tiles.length || tiles.length !== ids.length) return;
  const at = tiles.indexOf(document.activeElement as HTMLElement);
  const to = e.key === "Home" ? 0 : e.key === "End" ? tiles.length - 1 : (Math.max(at, 0) + step + tiles.length) % tiles.length;
  e.preventDefault();
  pick(ids[to]);
  tiles[to].focus();
}

/** The tab stop in a group of radio tiles: the picked one, or the first when none of these is picked. */
export function rovingTab<T>(ids: readonly T[], value: T, v: T): 0 | -1 {
  return v === value || (!ids.includes(value) && v === ids[0]) ? 0 : -1;
}

/** While a page's code arrives (a moment, the first time it's opened). */
export function Loading() {
  return (
    <div className="wrap page-body" aria-busy="true">
      <p className="muted">Loading…</p>
    </div>
  );
}
