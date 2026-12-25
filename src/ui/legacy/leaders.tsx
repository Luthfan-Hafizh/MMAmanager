// The statistics leaders, one side of the game at a time: who leads the most of them on the stage,
// then every list with its first name large and your own place on it. In this world (every fight
// since day one), or the official UFC career numbers the real fighters brought into it.

import { fmtLong } from "../../core/time";
import { countWord, listText } from "../../core/util";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId, the } from "../../data/promotions";
import type { World } from "../../model/types";
import { fullName, nameLines } from "../../world/core";
import { LEADER_MIN, statLeaders, type LeaderList, type LeaderRow, type LeaderScope, type LeaderSide } from "../../world/statleaders";
import { Empty, Seg } from "../components";
import { Flow } from "../flow";
import { go, Link, useVisit } from "../router";
import { Stage } from "../stage";
import { DivRow } from "../world/divs";
import { evenly, TopList, type TopRow } from "./toplist";

const RANKED = PROMO_IDS.filter((p) => PROMOTIONS[p].rankSize > 0);
const SIDE: Record<LeaderSide, string> = { striking: "Striking", wrestling: "Wrestling", grappling: "Grappling" };

export function Leaders({ w, promo, tabs }: { w: World; promo?: string; tabs: React.ReactNode }) {
  const pick: PromoId | "all" = promo === "all" ? "all" : RANKED.includes(promo as PromoId) ? (promo as PromoId) : "ufc";
  const [scope, setScope] = useVisit<LeaderScope>("legacy.scope", "world");
  const [div, setDiv] = useVisit<DivisionId | "all">("legacy.div", "all");
  const [side, setSide] = useVisit<LeaderSide>("legacy.side", "striking");
  const [open, setOpen] = useVisit<Set<string>>("legacy.open", () => new Set());
  // Every qualifier, in order: a list shows the top five (ten when opened) and where the player stands.
  const lists = statLeaders(w, { promo: pick, div, scope, n: 1000 }).filter((l) => l.side === side);
  const divs = DIVISION_IDS.filter((d) => pick === "all" || Object.values(w.fighters).some((f) => f.promo === pick && f.div === d && f.status === "active"));
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const by = new Map<string, { x: LeaderRow; lists: LeaderList[] }>();
  for (const l of lists) {
    const x = l.rows[0];
    if (!x) continue;
    const at = by.get(x.f.id);
    if (at) at.lists.push(l);
    else by.set(x.f.id, { x, lists: [l] });
  }
  const top = [...by.values()].sort((a, b) => b.lists.length - a.lists.length)[0];
  const row = (x: LeaderRow, i: number): TopRow => ({ key: x.f.id, n: i + 1, id: x.f.id, name: fullName(x.f), country: x.f.country, value: x.text, note: x.sub, me: !!x.f.ctrl });
  const where = pick === "all" ? "anywhere" : `in ${the(pick)}`;
  const full = lists.filter((l) => l.rows.length).length;
  const few = (n: number) => countWord(n).toLowerCase();
  return (
    <>
      <Stage
        className="lg-stage"
        tabs={tabs}
        eyebrow={<><span className="tag">{SIDE[side]}</span><span>{div === "all" ? "Every weight class" : DIVISIONS[div].name}, {scope === "world" ? "in this world" : "official UFC careers"}</span></>}
        first={top ? nameLines(top.x.f).first : undefined}
        title={top ? <Link to={`/fighter/${top.x.f.id}`}>{nameLines(top.x.f).last}</Link> : "Nobody leads yet"}
        say={top ? `Leads ${full > 1 ? `${few(top.lists.length)} of the ${few(full)} ${side} lists` : `the one ${side} list with names on it`} ${where}: ${listText(top.lists.slice(0, 3).map((l) => `${l.label.charAt(0).toLowerCase()}${l.label.slice(1)} (${l.rows[0].text})`))}.` : "The lists fill as the fights go by."}
        right={
          <div className="lg-pick">
            <Seg value={side} onChange={setSide} options={(Object.keys(SIDE) as LeaderSide[]).map((v) => ({ v, label: SIDE[v] }))} />
            <Seg value={scope} onChange={setScope} options={[{ v: "world", label: "In this world" }, { v: "official", label: "Official UFC career" }]} />
            <select className="input" value={div} onChange={(e) => setDiv(e.target.value as DivisionId | "all")} aria-label="Weight class">
              <option value="all">Every weight class</option>
              {divs.map((d) => <option key={d} value={d}>{DIVISIONS[d].name}</option>)}
            </select>
          </div>
        }
      />
      <div className="wrap page-body">
        <DivRow label="Leaders at" value={pick} onPick={(p) => go(`/legacy/stats/${p}`)} picks={[...RANKED.map((p) => ({ id: p, label: PROMOTIONS[p].short, name: PROMOTIONS[p].name })), { id: "all", label: "Everyone" }]} />
        <div className="lg-bar">
          <p>
            {scope === "world"
              ? `Active fighters ${pick === "all" ? "anywhere" : `on the ${PROMOTIONS[pick].short} roster`}, with every fight they've had since the world began. Rates need ${LEADER_MIN.fights} fights and ${LEADER_MIN.minutes} minutes.`
              : `The UFC's official career statistics at the start of the world (${fmtLong(w.start)}), for fighters with ${LEADER_MIN.officialFights} UFC fights or more${pick !== "all" && pick !== "ufc" ? `, now on the ${PROMOTIONS[pick].short} roster` : ""}.`}
          </p>
        </div>
        {lists.length === 0 ? (
          <Empty title="Nothing to list yet">{scope === "official" ? "No fighter here has official UFC numbers." : "The lists fill as the fights go by."}</Empty>
        ) : (
          <Flow min={250} max={evenly(lists.length, 4)} className="lg-cols">
            {lists.map((l) => {
              const shown = open.has(l.id) ? 10 : 5;
              const mine = l.rows.findIndex((x) => x.f.ctrl);
              return (
                <TopList
                  key={l.id}
                  title={l.label}
                  hint={l.hint}
                  rows={l.rows.slice(0, shown).map(row)}
                  own={mine >= shown ? row(l.rows[mine], mine) : undefined}
                  empty="Nobody has enough fights for it yet."
                  more={l.rows.length > 5 && <button type="button" className="textlink lg-more" onClick={() => toggle(l.id)} aria-expanded={open.has(l.id)}>{open.has(l.id) ? "Top 5" : `Top ${Math.min(10, l.rows.length)}`}</button>}
                />
              );
            })}
          </Flow>
        )}
      </div>
    </>
  );
}
