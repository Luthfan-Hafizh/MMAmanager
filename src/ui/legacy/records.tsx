// The record book: who holds the most of it on the stage, how close your own fighter is to a page of
// it, and every list with its holder's name large.

import { countWord, listText } from "../../core/util";
import { PROMOTIONS, PROMO_IDS, type PromoId, the } from "../../data/promotions";
import { RECORDS_SOURCE } from "../../data/realrecords";
import type { Fighter, World } from "../../model/types";
import { fullName } from "../../world/core";
import { realBook, records, recordStanding, type RecordEntry, type RecordRow, type RecordScope } from "../../world/legacy";
import { Seg } from "../components";
import { Flow } from "../flow";
import { go, Link, useVisit } from "../router";
import { NextUp, Stage } from "../stage";
import { DivRow } from "../world/divs";
import { evenly, TopList, type TopRow } from "./toplist";

const RANKED = PROMO_IDS.filter((p) => PROMOTIONS[p].rankSize > 0);

/** The one who tops the most lists (a tie: the first of them to). */
function mostOf(rec: RecordRow[]): { e: RecordEntry; lists: RecordRow[] } | null {
  const by = new Map<string, { e: RecordEntry; lists: RecordRow[] }>();
  for (const r of rec) {
    const e = r.rows[0];
    if (!e) continue;
    const k = e.f?.id ?? e.name;
    const at = by.get(k);
    if (at) at.lists.push(r);
    else by.set(k, { e, lists: [r] });
  }
  return [...by.values()].sort((a, b) => b.lists.length - a.lists.length)[0] ?? null;
}

/** The records an active fighter is closest to: the holder isn't them, and the gap is a small part of it. */
function nextToFall(rec: RecordRow[]): { r: RecordRow; x: RecordEntry; gap: number }[] {
  const out: { r: RecordRow; x: RecordEntry; gap: number }[] = [];
  for (const r of rec) {
    const top = r.rows[0];
    if (!top || r.low) continue;
    const x = r.rows.slice(1).find((e) => e.f?.status === "active" && e.f.id !== top.f?.id);
    if (x && top.v - x.v <= Math.max(2, top.v * 0.25)) out.push({ r, x, gap: top.v - x.v });
  }
  return out.sort((a, b) => a.gap / a.r.rows[0].v - b.gap / b.r.rows[0].v).slice(0, 4);
}

const low = (r: RecordRow) => r.label.charAt(0).toLowerCase() + r.label.slice(1);

export function Records({ w, promo, tabs }: { w: World; promo?: string; tabs: React.ReactNode }) {
  const pick: PromoId | "all" = promo === "all" ? "all" : RANKED.includes(promo as PromoId) ? (promo as PromoId) : "ufc";
  const real = pick !== "all" && Object.keys(realBook(pick)).length > 0;
  const [scope, setScope] = useVisit<RecordScope>("legacy.records", "all");
  const sc: RecordScope = real ? scope : "world";
  const rec = records(w, pick, sc);
  const most = mostOf(rec);
  const own = [...w.career.fighters, ...(w.career.retiredFighter ? [w.career.retiredFighter] : [])].map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && !f.amateur);
  // The places your own hold in their promotion's book, the best first.
  const places = own.map((f) => ({ f, lines: recordStanding(w, f) })).filter((x) => x.lines.length).slice(0, 2);
  const chase = nextToFall(rec);
  const book = pick === "all" ? "the all-time book" : `${the(pick)}'s record book`;
  const source =
    pick === "all"
      ? "Over whole careers, every promotion counted."
      : sc === "all"
        ? `The real ${PROMOTIONS[pick].short} record book (${pick === "ufc" ? RECORDS_SOURCE : pick === "pfl" && PROMOTIONS.pfl.short !== "PFL" ? "title defences, from the PFL's years and the WSOF's before it" : "title defences"}), with every fight in this world added to it.`
        : `In ${the(pick)} since the world began.`;
  return (
    <>
      <Stage
        className="lg-stage"
        tabs={tabs}
        eyebrow={<><span className="tag">The record book</span><span>{pick === "all" ? "Whole careers" : PROMOTIONS[pick].name}</span></>}
        first={most ? (most.lists.length > 1 ? `Holds the most records in ${book}` : `First in ${book}`) : undefined}
        title={most ? (most.e.f ? <Link to={`/fighter/${most.e.f.id}`}>{most.e.name}</Link> : most.e.name) : "No records yet"}
        say={most ? (most.lists.length > 1 ? `${countWord(most.lists.length)} of the ${countWord(rec.filter((r) => r.rows.length).length).toLowerCase()} records: ${listText(most.lists.map(low))}.` : `${most.lists[0].label}: ${most.e.text.split(" · ")[0]}.`) : "The lists fill in as the years go by."}
        right={
          places.length ? (
            <NextUp k={w.career.mode === "manager" ? "Your clients in the book" : "Your page of it"} title={places.length === 1 ? places[0].lines[0] : undefined}>
              {places.length === 1
                ? places[0].lines.slice(1, 4).map((l) => <p key={l}>{l}</p>)
                : places.map((x) => <p key={x.f.id}><b>{fullName(x.f)}</b>: {x.lines[0].charAt(0).toLowerCase() + x.lines[0].slice(1)}</p>)}
            </NextUp>
          ) : chase.length ? (
            <dl className="ab-side">
              <h2>Next to fall</h2>
              {chase.map(({ r, x, gap }) => <div key={r.label}><dt>{r.label}</dt><dd><Link to={`/fighter/${x.f!.id}`}>{x.name}</Link><small>{gap === 0 ? `level with ${r.rows[0].name}` : `${gap} behind ${r.rows[0].name}`}</small></dd></div>)}
            </dl>
          ) : undefined
        }
      />
      <div className="wrap page-body">
        <DivRow label="Records at" value={pick} onPick={(p) => go(`/legacy/records/${p}`)} picks={[...RANKED.map((p) => ({ id: p, label: PROMOTIONS[p].short, name: PROMOTIONS[p].name })), { id: "all", label: "Whole careers" }]} />
        <div className="lg-bar">
          {real && <Seg value={scope} onChange={setScope} options={[{ v: "all", label: "All time" }, { v: "world", label: "Since this world began" }]} />}
          <p>{source}</p>
        </div>
        <Flow min={225} max={evenly(rec.length)} className="lg-cols">
          {rec.map((r) => <TopList key={r.label} title={r.label} rows={r.rows.map((x, i) => row(x, i))} empty="Fills in as the years go by." />)}
        </Flow>
      </div>
    </>
  );
}

const row = (x: RecordEntry, i: number): TopRow => {
  const [value, before] = x.text.split(" · ");
  return { key: `${x.f?.id ?? x.name}-${i}`, n: i + 1, id: x.f?.id, name: x.name, country: x.country, value, brief: value.split(" ")[0], note: [x.note, before].filter(Boolean).join(", ") || undefined, me: !!x.f?.ctrl };
};
