// The amateur scene: the eight IMMAF circuits' rankings, the championships (each circuit's own,
// GAMMA's and IMMAF's world championships) with their brackets, and the medal tables. The stage says
// where your own amateur stands, or what the circuit, the championship or the table comes down to.

import { fmtDate, ymd } from "../../core/time";
import { capital, plural } from "../../core/util";
import { countryOf, landOf } from "../../data/countries";
import { DIVISIONS } from "../../data/divisions";
import { CIRCUITS, PROMOTIONS, type PromoId } from "../../data/promotions";
import type { Fighter, World } from "../../model/types";
import { amDivisions, amPlace, amRankOf } from "../../world/amateur";
import { FIELD_LEAD } from "../../world/champdates";
import { medalTable, qualifyLine } from "../../world/championships";
import { amRecordText, fullName } from "../../world/core";
import { useWorld } from "../../state/store";
import { Championships, champGroups, ChampNames, champOver, champSay, champWhere, pickChamp, upcomingChamp } from "../amateur/championships";
import { Medals, medallists, type MedalView } from "../amateur/medals";
import { AmRankings } from "../amateur/rankings";
import { Fig } from "../art";
import { ScrollRow } from "../components";
import { go, Link, useVisit } from "../router";
import { NextUp, Stage } from "../stage";

type Tab = "rankings" | "championships" | "medals";
const TABS: { id: Tab; label: string }[] = [
  { id: "rankings", label: "Circuit rankings" },
  { id: "championships", label: "Championships" },
  { id: "medals", label: "Medal tables" },
];

const YOU = "Not ranked yet: a fight on the circuit puts a fighter on the list.";

export function Amateur({ tab, sel }: { tab?: string; sel?: string }) {
  const w = useWorld();
  const t: Tab = TABS.find((x) => x.id === tab)?.id ?? "rankings";
  const own = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && f.status === "active");
  const mine = own.filter((f) => f.amateur);
  const [medals, setMedals] = useVisit<MedalView>("amateur.medals", { kind: "all", real: false });
  const tabs = (
    <ScrollRow className="tabs" active={t} label="Amateur">
      {TABS.map((x) => <button key={x.id} className={x.id === t ? "on" : ""} aria-current={x.id === t ? "page" : undefined} onClick={() => go(`/amateur/${x.id}`)}>{x.label}</button>)}
    </ScrollRow>
  );
  if (t === "championships") {
    const list = champGroups(w);
    const g = pickChamp(list, sel);
    const golds = g?.brackets.filter((x) => x.medals?.gold && w.fighters[x.medals.gold]?.ctrl).length ?? 0;
    const countries = new Set(g?.brackets.flatMap((x) => x.slots[0] ?? []).map((id) => (id ? w.fighters[id]?.country : undefined)).filter(Boolean)).size;
    return (
      <>
        <Stage
          className="am-stage"
          tabs={tabs}
          eyebrow={<><span className="tag">{g ? champWhere(g) : "IMMAF and GAMMA"}</span>{g && <span>{g.kind === "continental" ? "The circuit's championship" : "World championships"}</span>}</>}
          first={g ? String(g.year) : undefined}
          title={g ? g.title.replace(/ \d{4}$/, "").replace(/^(IMMAF|GAMMA) /, "") : "The championships"}
          say={g ? champSay(w, g) : "The circuits' championships run between March and September, the world championships in October and November."}
          figs={g && g.brackets.length > 0 ? <><Fig n={g.brackets.length} k={champOver(g) ? "Champions" : "Brackets"} tone={champOver(g) ? "gold" : undefined} /><Fig n={countries} k={countries === 1 ? "Country" : "Countries"} />{golds > 0 && <Fig n={golds} k={golds === 1 ? "Gold for you" : "Golds for you"} tone="red" />}</> : undefined}
          right={mine.length || !g ? <Mine w={w} list={mine} /> : <ChampNames w={w} g={g} />}
        />
        <div className="wrap page-body"><Championships w={w} list={list} pick={g} /></div>
      </>
    );
  }
  if (t === "medals") {
    const table = medalTable(w, medals);
    const top = table[0];
    const best = medallists(w, medals, 1)[0];
    return (
      <>
        <Stage
          className="am-stage"
          tabs={tabs}
          eyebrow={<><span className="tag gold">Medal tables</span><span>{medals.real ? "With the real medals from before this world" : "This world's own medals"}</span></>}
          title={top ? countryOf(top.country).name : "No medals yet"}
          say={top ? `${plural(top.g, "gold")}, ${plural(top.s, "silver")} and ${plural(top.b, "bronze")}${table[1] ? `, ahead of ${landOf(table[1].country)}` : ""}.` : "The first championships of this world haven't been fought."}
          right={best && best.g > 0 ? <NextUp k="First among the medallists" title={<Link to={`/fighter/${best.f.id}`}>{fullName(best.f)}</Link>}><p>{plural(best.g, "gold")}{best.s ? `, ${plural(best.s, "silver")}` : ""}{best.b ? `, ${plural(best.b, "bronze")}` : ""}</p></NextUp> : <Mine w={w} list={mine} />}
        />
        <div className="wrap page-body"><Medals w={w} v={medals} set={setMedals} table={table} /></div>
      </>
    );
  }
  // Your amateur's own circuit first, then the one of the part of the world your fighter is from.
  const home = own[0] ? CIRCUITS.find((c) => PROMOTIONS[c].region === countryOf(own[0].country).region) : undefined;
  const from = mine[0]?.promo && CIRCUITS.includes(mine[0].promo) ? mine[0].promo : undefined;
  const cid = (sel && CIRCUITS.includes(sel as PromoId) ? sel : from ?? home ?? CIRCUITS[0]) as PromoId;
  const me = mine.filter((f) => f.promo === cid).sort((a, b) => (amRankOf(w, a)?.rank ?? 99) - (amRankOf(w, b)?.rank ?? 99))[0];
  const rank = me ? amRankOf(w, me) : null;
  const ev = upcomingChamp(w, "continental", cid);
  const divs = amDivisions(cid);
  return (
    <>
      <Stage
        className="am-stage"
        tabs={tabs}
        eyebrow={<><span className={me ? "tag red" : "tag"}>{me ? (w.career.mode === "manager" ? "Your client" : "Your place") : "The circuit"}</span><span>{me ? PROMOTIONS[cid].name : "Ranked to ten at every weight"}</span></>}
        first={me ? fullName(me) : undefined}
        title={me ? (rank ? (rank.champ ? `Champion at ${DIVISIONS[me.div].name.toLowerCase()}` : `#${rank.rank} at ${DIVISIONS[me.div].name.toLowerCase()}`) : `Unranked at ${DIVISIONS[me.div].name.toLowerCase()}`) : PROMOTIONS[cid].name}
        say={me ? wayIn(w, me) : ev ? `The championships are on ${fmtDate(ev.day, { year: false })} in ${ev.city}. The top four at every weight go, picked from these lists on ${fmtDate(Math.max(w.day, ev.day - FIELD_LEAD.continental), { year: false })}.` : `This year's championships are over. The next field is picked from these lists in ${ymd(w.day).y + 1}.`}
        figs={me ? <><Fig n={amRecordText(me)} k="Amateur record" />{(me.medals ?? []).length > 0 && <Fig n={me.medals!.length} k={me.medals!.length === 1 ? "Medal" : "Medals"} tone="gold" />}</> : <><Fig n={divs.reduce((n, d) => n + (w.amRanks?.[cid]?.[d]?.length ?? 0), 0)} k="Ranked fighters" /><Fig n={divs.filter((d) => w.promos[cid]?.champs[d]).length} k={`Champions at ${divs.length} weights`} /></>}
        right={me ? <Around w={w} f={me} promo={cid} /> : mine.length ? <Mine w={w} list={mine} /> : undefined}
      />
      <div className="wrap page-body"><AmRankings w={w} circuit={cid} /></div>
    </>
  );
}

/** What the place on the list leads to; the stage already says the place itself. */
function wayIn(w: World, f: Fighter): string {
  const q = qualifyLine(w, f);
  return !q ? YOU : q.startsWith("In the") || !q.includes(": ") ? q : capital(q.slice(q.indexOf(": ") + 2));
}

/** The places around your amateur on the circuit's list. */
function Around({ w, f, promo }: { w: World; f: Fighter; promo: PromoId }) {
  const champ = w.promos[promo]?.champs[f.div];
  const ids = [...(champ ? [champ] : []), ...(w.amRanks?.[promo]?.[f.div] ?? []).filter((id) => id !== champ)].filter((id) => w.fighters[id]);
  if (!ids.length) return null;
  const at = ids.indexOf(f.id);
  const from = Math.max(0, Math.min((at < 0 ? ids.length : at) - 2, ids.length - (at < 0 ? 4 : 5)));
  return (
    <ol className="rn-ladder" aria-label={`The places around ${f.surname}`}>
      {ids.slice(from, from + (at < 0 ? 4 : 5)).map((id) => <li key={id} className={id === f.id ? "me" : undefined}><Link to={`/fighter/${id}`}><b>{amPlace(w, promo, f.div, id)}</b><span>{fullName(w.fighters[id])}</span></Link></li>)}
      {at < 0 && <li className="me"><Link to={`/fighter/${f.id}`}><b>–</b><span>{fullName(f)}</span></Link></li>}
    </ol>
  );
}

/** Your amateurs, and what each one's place leads to. */
function Mine({ w, list }: { w: World; list: Fighter[] }) {
  if (!list.length) return null;
  return (
    <NextUp k={w.career.mode === "manager" ? "Your amateurs" : "Your way in"} title={list.length === 1 ? <Link to={`/fighter/${list[0].id}`}>{fullName(list[0])}</Link> : undefined}>
      {list.slice(0, 3).map((f) => <p key={f.id}>{list.length > 1 && <><Link to={`/fighter/${f.id}`}><b>{fullName(f)}</b></Link>: </>}{qualifyLine(w, f) ?? YOU}</p>)}
    </NextUp>
  );
}
