// The greatest of all time: number one's case on the stage with where the points come from, where
// your own fighter stands and who is next above them, and the all-time list.

import { fmtLong } from "../../core/time";
import { listText, nth } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { careerRecap } from "../../career/retire";
import type { Fighter, World } from "../../model/types";
import { fullName, nameLines, recordText } from "../../world/core";
import { goatCase, goatList, legacyParts, legacyText } from "../../world/legacy";
import { Fig } from "../art";
import { Flag, Panel } from "../components";
import { WhyLine, WhyList } from "../legacywhy";
import { Link } from "../router";
import { Stage } from "../stage";

const pts = (f: Fighter) => Math.round(f.legacy ?? 0);

export function Goat({ w, tabs }: { w: World; tabs: React.ReactNode }) {
  const list = goatList(w, 100);
  const g = goatCase(w);
  const retired = w.career.retiredFighter ? w.fighters[w.career.retiredFighter] : undefined;
  const ids = [...new Set([...w.career.fighters, ...(retired ? [retired.id] : [])])];
  const own = ids.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f).sort((a, b) => (b.legacy ?? 0) - (a.legacy ?? 0));
  const mine = new Set(ids);
  return (
    <>
      {g ? <Top w={w} g={g} list={list} tabs={tabs} /> : <Stage tabs={tabs} title="Nobody yet" say="Belts and defences at the top count most, then wins over the best, finishes, and time at the top of the pound-for-pound list." />}
      <div className="wrap page-body stack">
        {own.length > 0 && own[0].id !== g?.f.id && <Places w={w} own={own.slice(0, 5)} list={list} />}
        <Panel title="The all-time list" hint="Belts and defences at the top count most, then the names beaten, finishes, and time at the top of the pound-for-pound list">
          <ol className="lg-list" start={2}>
            {list.slice(1, 31).map((f, i) => (
              <li key={f.id} className={mine.has(f.id) ? "me" : undefined}>
                <b>{i + 2}</b>
                <div>
                  <Link to={`/fighter/${f.id}`}>{fullName(f)}</Link>
                  <small><Flag code={f.country} /> {DIVISIONS[f.div].name}, {recordText(f)}, {w.hof.some((h) => h.fighter === f.id) ? "Hall of Fame" : f.status === "retired" ? "retired" : f.promo ? PROMOTIONS[f.promo].short : "free agent"}</small>
                  <WhyLine w={w} f={f} />
                </div>
                <em title={legacyText(f.legacy ?? 0)}>{pts(f)}</em>
              </li>
            ))}
          </ol>
        </Panel>
        {retired && (
          <Panel title={`${fullName(retired)}'s career`}>
            <ul className="lg-recap">{careerRecap(w, retired).lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
          </Panel>
        )}
      </div>
    </>
  );
}

function Top({ w, g, list, tabs }: { w: World; g: NonNullable<ReturnType<typeof goatCase>>; list: Fighter[]; tabs: React.ReactNode }) {
  const { f, next, lead, since, c } = g;
  const n = nameLines(f);
  const hof = w.hof.find((h) => h.fighter === f.id);
  return (
    <Stage
      className="lg-stage"
      tabs={tabs}
      eyebrow={<><span className="tag gold">The greatest of all time</span>{w.career.fc[f.id] && <span className="tag red">Yours</span>}<span>{DIVISIONS[f.div].name}, {recordText(f)}{c.years ? `, ${c.years}` : ""}</span></>}
      first={n.first}
      title={<Link to={`/fighter/${f.id}`}>{n.last}</Link>}
      say={c.citation}
      figs={
        <>
          <Fig n={pts(f)} k="Legacy" tone="gold" />
          <Fig n={`+${lead}`} k={next ? `Ahead of ${next.surname}` : "Ahead"} />
          {c.defenses > 0 && <Fig n={c.defenses} k={c.defenses === 1 ? "Title defence" : "Title defences"} />}
          {f.rec.w > 0 && <Fig n={`${Math.round((c.finishes / f.rec.w) * 100)}%`} k="Of the wins finished" />}
        </>
      }
      right={
        legacyParts(w, f).length > 1 ? <div className="lg-why"><p>Where the {pts(f)} points come from</p><WhyList w={w} f={f} max={6} /></div> : (
          <ol className="rn-ladder" aria-label="The five greatest">
            {list.slice(0, 5).map((x, i) => <li key={x.id}><Link to={`/fighter/${x.id}`}><b>{i + 1}</b><span>{fullName(x)}</span><em className="lg-n">{pts(x)}</em></Link></li>)}
          </ol>
        )
      }
    >
      <p className="lg-notes">
        {c.titles.length > 0 && <span className="lg-belts">{c.titles.map((t) => <i key={t}>{t}</i>)}</span>}
        {c.wins.length > 0 && <span>Best wins: {c.wins.map((x, i) => <span key={x.f.id}>{i ? ", " : ""}<Link to={`/fighter/${x.f.id}`}>{fullName(x.f)}</Link> ({x.how}, {x.year})</span>)}</span>}
        {(since !== undefined || hof) && <span>{listText([...(since !== undefined ? [`number one since ${fmtLong(since)}`] : []), ...(hof ? [`in the Hall of Fame's class of ${hof.year}`] : [])]).replace(/^./, (x) => x.toUpperCase())}</span>}
      </p>
    </Stage>
  );
}

/** Where yours stand: the place, who's next above, and what the points are made of. */
function Places({ w, own, list }: { w: World; own: Fighter[]; list: Fighter[] }) {
  const manager = w.career.mode === "manager";
  const line = (f: Fighter): string => {
    const i = list.indexOf(f);
    if (i > 0) return `${Math.max(1, pts(list[i - 1]) - pts(f))} behind ${fullName(list[i - 1])} at #${i}.`;
    const last = list[list.length - 1];
    if (!last) return "The list is still empty.";
    return `The list's last name, ${fullName(last)}, has ${pts(last)}.`;
  };
  const f = own[0];
  const at = (x: Fighter) => { const i = list.indexOf(x); return i < 0 ? "–" : `#${i + 1}`; };
  if (own.length > 1) {
    return (
      <Panel title={manager ? "Where your clients stand" : "Where yours stand"}>
        <ol className="lg-list one">
          {own.map((x) => <li key={x.id} className="me"><b>{at(x)}</b><div><Link to={`/fighter/${x.id}`}>{fullName(x)}</Link><small>{legacyText(x.legacy ?? 0)}. {line(x)}</small><WhyLine w={w} f={x} n={4} /></div><em>{pts(x)}</em></li>)}
        </ol>
      </Panel>
    );
  }
  const i = list.indexOf(f);
  return (
    <Panel title={manager ? "Where your client stands" : "Where you stand"} hint={legacyText(f.legacy ?? 0)}>
      <div className="lg-mine">
        <p><b>{i < 0 ? pts(f) : nth(i + 1)}</b><span>{i < 0 ? `legacy ${pts(f) === 1 ? "point" : "points"}, not on the list yet` : `of all time, with ${pts(f)} legacy points`}</span><small>{line(f)}</small></p>
        {pts(f) > 0 ? <WhyList w={w} f={f} max={6} /> : <p className="lg-none">The first points come with wins over ranked names, a belt, or a big finish.</p>}
      </div>
    </Panel>
  );
}
