// The Hall of Fame: the newest class on the stage, who is in line for the next one, and every
// member's plaque.

import { DIVISIONS } from "../../data/divisions";
import { plural } from "../../core/util";
import { ymd } from "../../core/time";
import type { Fighter, World } from "../../model/types";
import { fullName, recordText } from "../../world/core";
import { hofCase, hofEligibleYear, hofWatch, HOF_LEGACY, legacyText } from "../../world/legacy";
import { Fig } from "../art";
import { Flag, Panel } from "../components";
import { Link } from "../router";
import { NextUp, Stage } from "../stage";
import { divWord } from "../world/divs";

const pts = (f: Fighter) => Math.round(f.legacy ?? 0);

export function Hall({ w, tabs }: { w: World; tabs: React.ReactNode }) {
  const years = [...new Set(w.hof.map((h) => h.year))].sort((a, b) => b - a);
  const klass = (y: number) => w.hof.filter((h) => h.year === y).map((h) => w.fighters[h.fighter]).filter((f): f is Fighter => !!f);
  const { waiting, bound } = hofWatch(w);
  const t = ymd(w.day);
  // The class goes in on the first Saturday of July.
  const july = t.m > 6 || years[0] === t.y ? t.y + 1 : t.y;
  const next = waiting.filter((f) => hofEligibleYear(w, f) <= july).slice(0, 3);
  const latest = years.length ? klass(years[0]) : [];
  const done = new Set(w.hof.map((h) => h.fighter));
  const mine = [...new Set([...w.career.fighters, ...(w.career.retiredFighter ? [w.career.retiredFighter] : [])])].map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && !done.has(f.id));
  return (
    <>
      <Stage
        className="lg-stage"
        tabs={tabs}
        eyebrow={<><span className="tag gold">Hall of Fame</span><span>{latest.length ? `The class of ${years[0]}` : "Inducted every July at International Fight Week"}</span></>}
        title={latest.length ? <span className="hf-names">{latest.map((f) => <Link key={f.id} to={`/fighter/${f.id}`}>{fullName(f)}</Link>)}</span> : `The first class: July ${july}`}
        say={`Three a year at most: the best careers of the retired, with a legacy of ${HOF_LEGACY} or more and ten months out of the cage.`}
        figs={w.hof.length > 0 ? <><Fig n={w.hof.length} k={w.hof.length === 1 ? "Member" : "Members"} tone="gold" /><Fig n={years.length} k={years.length === 1 ? "Class" : "Classes"} /></> : undefined}
        right={
          next.length ? (
            <NextUp k={`In line for July ${july}`} title={next.map((f) => f.surname).join(", ")}>
              <p>{next.length === 1 ? "One career is waiting for the call." : `${plural(next.length, "career")} waiting for the call.`}</p>
            </NextUp>
          ) : undefined
        }
      />
      <div className="wrap page-body stack">
        <div className="hf-next">
          {mine.length > 0 && (
            <Panel title={w.career.mode === "manager" ? "Your clients" : "Yours"} hint={`${HOF_LEGACY} is the mark`}>
              <ul className="hf-mine">
                {mine.sort((a, b) => (b.legacy ?? 0) - (a.legacy ?? 0)).slice(0, 6).map((f) => (
                  <li key={f.id}>
                    <p><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link><b>{pts(f)} of {HOF_LEGACY}</b></p>
                    <div className="hf-bar"><i style={{ width: `${Math.min(100, ((f.legacy ?? 0) / HOF_LEGACY) * 100)}%` }} /></div>
                    <small>{(f.legacy ?? 0) >= HOF_LEGACY ? (f.status === "retired" ? `In line for July ${hofEligibleYear(w, f)}` : "A Hall of Fame career already: retire, and wait for the call") : f.status === "retired" ? "Short of the mark" : "Belts, defences and wins over the best names build it"}</small>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {waiting.length > 0 && <Panel title="Waiting for the call" hint="Retired, with the career for it"><Line list={waiting} note={(f) => `July ${hofEligibleYear(w, f)}`} /></Panel>}
          {bound.length > 0 && <Panel title="Still fighting" hint="A Hall of Fame career already"><Line list={bound} note={(f) => divWord(f.div)} /></Panel>}
        </div>
        {years.map((y) => (
          <Panel key={y} title={`Class of ${y}`}>
            <div className="hf-plaques">{klass(y).map((f) => <Plaque key={f.id} w={w} f={f} />)}</div>
          </Panel>
        ))}
      </div>
    </>
  );
}

function Line({ list, note }: { list: Fighter[]; note: (f: Fighter) => string }) {
  return (
    <ol className="lg-rows hf-line">
      {list.map((f, i) => <li key={f.id}><b>{i + 1}</b><Flag code={f.country} /><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link><small>{note(f)}</small><em>{pts(f)}</em></li>)}
    </ol>
  );
}

/** A Hall of Famer's plaque: the name, the belts, the best wins and the years. */
function Plaque({ w, f }: { w: World; f: Fighter }) {
  const c = hofCase(w, f);
  return (
    <article className="hf-plaque">
      {w.career.fc[f.id] && <span className="mini-tag gold">Yours</span>}
      <h4><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link></h4>
      {f.nick && <p className="hf-nick">"{f.nick}"</p>}
      <p className="hf-meta"><Flag code={f.country} /> {DIVISIONS[f.div].name}, {recordText(f)}{c.years ? `, ${c.years}` : ""}</p>
      <p className="hf-cite">{c.citation}</p>
      {c.titles.length > 0 && <p className="lg-belts">{c.titles.map((t) => <i key={t}>{t}</i>)}</p>}
      {c.wins.length > 0 && <p className="hf-wins">Best wins: {c.wins.map((x, i) => <span key={x.f.id}>{i ? ", " : ""}<Link to={`/fighter/${x.f.id}`}>{x.f.surname}</Link> ({x.how}, {x.year})</span>)}</p>}
      <p className="hf-pts"><b>{pts(f)}</b> legacy, {legacyText(f.legacy ?? 0).replace(/^./, (x) => x.toLowerCase())}</p>
    </article>
  );
}
