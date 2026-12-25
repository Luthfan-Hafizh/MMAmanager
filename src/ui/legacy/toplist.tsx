// A list with its first name large, the way the rankings show a champion: the record book and the
// statistics leaders. The player's own place stands under the list when it's further down.

import { useState, type ReactNode } from "react";
import { Flag } from "../components";
import { Link } from "../router";
import { useMedia } from "../screen";

export interface TopRow {
  key: string;
  /** The place on the list, from 1. */
  n: number;
  /** The fighter's id, when they are in this world. */
  id?: string;
  name: string;
  country: string;
  /** "28 wins". */
  value: string;
  /** The same in a row under the first, where the list's title already says what it counts: "28". */
  brief?: string;
  /** A line under it: the fight, the sample, what came before this world. */
  note?: string;
  me?: boolean;
}

/** How many columns a page of lists takes so that its last row is full, or as full as it can be. */
export const evenly = (n: number, max = 5): number => [max, max - 1, max - 2].map((c) => ({ c, holes: (c - (n % c)) % c })).sort((a, b) => a.holes - b.holes || b.c - a.c)[0].c;

const Name = ({ r }: { r: TopRow }) => (r.id ? <Link to={`/fighter/${r.id}`}>{r.name}</Link> : <span title="Not in this world: the real record stands">{r.name}</span>);

export function TopList({ title, hint, rows, own, empty, more }: { title: string; hint?: ReactNode; rows: TopRow[]; own?: TopRow; empty?: string; more?: ReactNode }) {
  const phone = useMedia("(max-width: 700px)");
  const [open, setOpen] = useState(false);
  // A phone shows the first five of a long list, the rest a tap away.
  const cut = phone && !more && rows.length > 6 && !open;
  const [top, ...rest] = cut ? rows.slice(0, 5) : rows;
  return (
    <article className="lg-col">
      <h3>{title}</h3>
      {hint && <p className="lg-hint">{hint}</p>}
      {!top ? <p className="lg-none">{empty ?? "Nothing yet."}</p> : (
        <>
          <p className={`lg-name${top.me ? " me" : ""}`}><Name r={top} /></p>
          <p className="lg-val"><Flag code={top.country} /> <b>{top.value}</b>{top.note && <span>{top.note}</span>}</p>
          <ol className="lg-rows">
            {rest.map((r) => <Row key={r.key} r={r} />)}
            {own && <><li className="lg-gap" aria-hidden="true" /><Row r={own} /></>}
          </ol>
          {more}
          {phone && !more && rows.length > 6 && <button type="button" className="textlink lg-more" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Top 5" : `Top ${rows.length}`}</button>}
        </>
      )}
    </article>
  );
}

function Row({ r }: { r: TopRow }) {
  return (
    <li className={r.me ? "me" : undefined} title={r.note}>
      <b>{r.n}</b>
      <Flag code={r.country} />
      <Name r={r} />
      <em>{r.brief ?? r.value}</em>
    </li>
  );
}
