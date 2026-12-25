// The amateur circuits' rankings: ten a weight under the champion, the way the professional rankings
// read, with the medals beside the names. One weight class adds the records and the medals in words.

import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { CIRCUITS, PROMOTIONS, type PromoId } from "../../data/promotions";
import type { Fighter, World } from "../../model/types";
import { amDivisions, amMove, amPlace, amRankOf, bestMedal, medalTitle } from "../../world/amateur";
import { amRecordText, fullName } from "../../world/core";
import { Flag } from "../components";
import { go, Link, useVisit } from "../router";
import { DivRow, divPicks } from "../world/divs";

/** "Asia", "Western Europe". */
export const circuitWord = (c: PromoId): string => PROMOTIONS[c].name.replace("IMMAF ", "");

export function AmRankings({ w, circuit }: { w: World; circuit: PromoId }) {
  const [only, setOnly] = useVisit<DivisionId | "all">("amateur.div", "all");
  const divs = amDivisions(circuit);
  const view = only !== "all" && divs.includes(only) ? only : "all";
  return (
    <>
      <DivRow label="Circuits" value={circuit} onPick={(c) => go(`/amateur/rankings/${c}`)} picks={CIRCUITS.map((c) => ({ id: c, label: circuitWord(c), name: PROMOTIONS[c].name }))} />
      <DivRow value={view} onPick={(d) => setOnly(d as DivisionId | "all")} picks={[{ id: "all", label: "All" }, ...divPicks(divs)]} />
      {view === "all" ? <div className="rn-grid">{divs.map((d) => <Column key={d} w={w} promo={circuit} d={d} onAll={() => setOnly(d)} />)}<How /></div> : <One w={w} promo={circuit} d={view} />}
    </>
  );
}

/** What a place on these lists is worth. */
function How() {
  return (
    <article className="rn-col am-how">
      <p className="rn-k">What a place is worth</p>
      <p><b>The top four</b> at a weight go to the circuit's own championships, two rounds over a weekend. The winner is the circuit's champion.</p>
      <p><b>The best of a country</b> goes to the world championships, GAMMA's in October or IMMAF's in November.</p>
      <p>A <i className="medal-dot gold" /> medal beside a name is what professional promotions look at first when they sign amateurs.</p>
    </article>
  );
}

const championOf = (w: World, promo: PromoId, d: DivisionId): Fighter | undefined => {
  const id = w.promos[promo]?.champs[d];
  return id ? w.fighters[id] : undefined;
};

const contenders = (w: World, promo: PromoId, d: DivisionId): Fighter[] => (w.amRanks?.[promo]?.[d] ?? []).filter((id) => amPlace(w, promo, d, id) !== "C").map((id) => w.fighters[id]).filter(Boolean);

function Move({ w, promo, d, id }: { w: World; promo: PromoId; d: DivisionId; id: string }) {
  const m = amMove(w, promo, d, id);
  if (m === "new") return <em className="rn-mv" title="New on the list this month">New</em>;
  if (!m) return null;
  return <em className={`rn-mv ${m > 0 ? "is-up" : "is-down"}`} title={m > 0 ? `Up ${m} this month` : `Down ${-m} this month`}>{Math.abs(m)}</em>;
}

const Dot = ({ f }: { f: Fighter }) => {
  const m = bestMedal(f);
  return m && m.kind !== "other" ? <i className={`medal-dot ${m.color}`} title={medalTitle(m)} /> : null;
};

function Column({ w, promo, d, onAll }: { w: World; promo: PromoId; d: DivisionId; onAll: () => void }) {
  const champ = championOf(w, promo, d);
  const list = contenders(w, promo, d);
  return (
    <article className="rn-col am-c">
      <p className="rn-k"><button type="button" onClick={onAll}>{DIVISIONS[d].name}</button></p>
      <h2 className={champ ? undefined : "vacant"}>{champ ? <Link to={`/fighter/${champ.id}`}>{fullName(champ)}</Link> : "No champion"}</h2>
      <p className="rn-c">{champ ? <><Flag code={champ.country} /> {amRecordText(champ)} amateur <Dot f={champ} /></> : "Crowned at the circuit's championships"}</p>
      {list.length === 0 ? <p className="lg-none">Nobody ranked yet.</p> : (
        <ol className="rn-list">
          {list.map((f) => (
            <li key={f.id} className={f.ctrl ? "me" : undefined}>
              <Link to={`/fighter/${f.id}`}><b>{amPlace(w, promo, d, f.id)}</b><span>{fullName(f)}</span><Dot f={f} /><Move w={w} promo={promo} d={d} id={f.id} /></Link>
            </li>
          ))}
        </ol>
      )}
      <button type="button" className="rn-all" onClick={onAll}>The whole list</button>
    </article>
  );
}

function One({ w, promo, d }: { w: World; promo: PromoId; d: DivisionId }) {
  const champ = championOf(w, promo, d);
  const list = [...(champ ? [champ] : []), ...contenders(w, promo, d)];
  if (!list.length) return <p className="lg-none">Nobody is ranked at {DIVISIONS[d].name.toLowerCase()} yet.</p>;
  return (
    <ol className="rn-p4p am-one">
      {list.map((f) => {
        const m = bestMedal(f);
        const r = amRankOf(w, f);
        return (
          <li key={f.id} className={f.ctrl ? "me" : undefined}>
            <b>{r?.champ ? "C" : amPlace(w, promo, d, f.id)}</b>
            <span><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link><small><Flag code={f.country} /> {amRecordText(f)} amateur</small></span>
            <small>{m && m.kind !== "other" ? <><i className={`medal-dot ${m.color}`} /> {medalTitle(m)}</> : ""} <Move w={w} promo={promo} d={d} id={f.id} /></small>
          </li>
        );
      })}
    </ol>
  );
}
