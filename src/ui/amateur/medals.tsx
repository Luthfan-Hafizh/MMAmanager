// The medal tables: the countries, and the fighters with the most of them.

import { PROMOTIONS } from "../../data/promotions";
import type { ChampKind, Fighter, Medal, World } from "../../model/types";
import { fullName } from "../../world/core";
import { Empty, Flag, Panel, Seg } from "../components";
import { MedalTable } from "../legacy/honours";
import { Link } from "../router";

export interface MedalView {
  kind: ChampKind | "all";
  real: boolean;
}

/** The most decorated fighters, by gold, silver and bronze. */
export function medallists(w: World, v: MedalView, n = 25): { f: Fighter; g: number; s: number; b: number }[] {
  const count = (ms: Medal[], c: Medal["color"]) => ms.filter((m) => m.color === c).length;
  return Object.values(w.fighters)
    .map((f) => ({ f, ms: (f.medals ?? []).filter((m) => (v.real || !m.real) && (v.kind === "all" || m.kind === v.kind) && m.kind !== "other") }))
    .filter((x) => x.ms.length)
    .map(({ f, ms }) => ({ f, g: count(ms, "gold"), s: count(ms, "silver"), b: count(ms, "bronze") }))
    .sort((a, b) => b.g - a.g || b.s - a.s || b.b - a.b)
    .slice(0, n);
}

export function Medals({ w, v, set, table }: { w: World; v: MedalView; set: (v: MedalView) => void; table: { country: string; g: number; s: number; b: number }[] }) {
  const leaders = medallists(w, v);
  return (
    <>
      <div className="lg-bar">
        <Seg value={v.kind} onChange={(kind) => set({ ...v, kind })} options={[{ v: "all", label: "Every championship" }, { v: "worlds", label: "IMMAF Worlds" }, { v: "gamma", label: "GAMMA Worlds" }, { v: "continental", label: "Circuits" }]} />
        <label className="am-real"><input type="checkbox" checked={v.real} onChange={(e) => set({ ...v, real: e.target.checked })} /> With the real medals from before this world</label>
      </div>
      <div className="pm-two">
        <Panel title="By country" flush>
          {table.length === 0 ? <Empty title="No medals yet">The first championships of this world haven't been fought.</Empty> : <MedalTable rows={table.slice(0, 25)} total />}
        </Panel>
        <Panel title="The medallists" flush>
          {leaders.length === 0 ? <Empty title="No medallists yet" /> : (
            <table className="tbl compact am-medals">
              <thead><tr><th>Fighter</th><th className="sm-hide">Now</th><th className="c"><i className="medal-dot gold" />Gold</th><th className="c"><i className="medal-dot silver" />Silver</th><th className="c"><i className="medal-dot" />Bronze</th></tr></thead>
              <tbody>
                {leaders.map(({ f, g, s, b }) => (
                  <tr key={f.id} className={f.ctrl ? "me" : undefined}>
                    <td><Flag code={f.country} /> <Link to={`/fighter/${f.id}`}><b>{fullName(f)}</b></Link></td>
                    <td className="dim sm-hide">{f.status !== "active" ? "Retired" : f.amateur ? "Amateur" : f.promo ? PROMOTIONS[f.promo].short : "Free agent"}</td>
                    <td className="c"><b>{g}</b></td>
                    <td className="c">{s}</td>
                    <td className="c">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </>
  );
}
