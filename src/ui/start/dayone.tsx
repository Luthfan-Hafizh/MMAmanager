// The real world a new career starts in: the cards ahead of it, and who holds each belt.

import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, type PromoId } from "../../data/promotions";
import { REGION_IDS } from "../../data/countries";
import { Panel } from "../components";

const B = __BUILD__;
const BELTS = ["ufc", "pfl", "ksw"] as const;

const date = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return { d: d.getUTCDate(), m: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), w: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }) };
};
const last = (name: string) => {
  const bits = name.split(" ");
  // "van Steenis", "De Fries": the small words belong to the family name.
  const i = bits.findIndex((x, k) => k > 0 && /^(van|von|de|da|dos|du|der|den|el|al|bin)$/i.test(x));
  const at = i > 0 ? i : bits.length - 1;
  return { first: bits.slice(0, at).join(" "), last: bits.slice(at).join(" ") };
};
const PRO = Object.values(PROMOTIONS).filter((p) => ["major", "league", "regional", "local"].includes(p.tier)).length;
const AMATEUR = Object.values(PROMOTIONS).filter((p) => p.tier === "amateur").length;

/** What the game holds, in four figures. */
export const FACTS: { n: string; k: string }[] = [
  { n: B.roster.toLocaleString("en-US"), k: "real fighters, from the UFC, the PFL and KSW" },
  { n: String(PRO), k: `promotions in ${REGION_IDS.length} regions, and ${AMATEUR} amateur circuits` },
  { n: "77", k: "fighting styles, and no two fight alike" },
  { n: "34/18/48", k: "knockouts, submissions and decisions in a hundred UFC fights, here as there" },
];

export function DayOne() {
  const belts = (Object.keys(DIVISIONS) as DivisionId[]).filter((d) => B.champs.some(([, x]) => x === d));
  const holds = (p: PromoId, d: DivisionId) => B.champs.find(([q, x]) => q === p && x === d)?.[2];
  return (
    <section className="ts-day">
      <div className="sec-h"><h2>The real world on day one</h2><span className="hint">Monday 30 November 2026</span></div>
      <div className="ts-two">
        <Panel title="The first cards" hint="Real dates, real main events">
          <ol className="ts-cards">
            {B.ahead.map(([p, name, iso, city, a, b]) => {
              const d = date(iso);
              return (
                <li key={`${p}${iso}${name}`}>
                  <span className="ex-d"><b>{d.d}</b>{d.m}</span>
                  <strong>{last(a).last} – {last(b).last}</strong>
                  <small>{name}<span>{city}</span></small>
                </li>
              );
            })}
          </ol>
        </Panel>
        <Panel title="The champions" hint="On 30 November">
          <table className="tbl ts-belts">
            <thead><tr><th aria-label="Division"><span className="sm-hide">Division</span></th>{BELTS.map((p) => <th key={p}>{PROMOTIONS[p].short}</th>)}</tr></thead>
            <tbody>
              {belts.map((d) => (
                <tr key={d}>
                  <th scope="row"><span className="sm-hide">{DIVISIONS[d].name}</span><span className="sm-only">{DIVISIONS[d].short}</span></th>
                  {BELTS.map((p) => {
                    const who = holds(p, d);
                    const n = who ? last(who) : null;
                    return <td key={p} className={n ? undefined : "dim"}>{n ? <><span className="sm-hide">{n.first} </span>{n.last}</> : "–"}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </section>
  );
}
