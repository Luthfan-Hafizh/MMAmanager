// The market: what the promotions are short of and who in the stable fits, how the matchmakers take the
// agency's calls, and the other agencies with yours among them.

import { standings } from "../../career/stable";
import { ties } from "../../career/promoter";
import { REGIONS } from "../../data/countries";
import { PROMOTIONS, type PromoId } from "../../data/promotions";
import type { World } from "../../model/types";
import { Panel, PromoBadge } from "../components";

const word = (t: number) => (t >= 75 ? "Friends" : t >= 60 ? "Good terms" : t >= 45 ? "Fair" : t >= 30 ? "Tired of you" : "Cold");

/** The agency's standing with each promotion's matchmakers. */
export function TiesPanel({ w }: { w: World }) {
  const list: PromoId[] = ["ufc", "pfl", ...(Object.keys(w.career.ties ?? {}) as PromoId[]).filter((p) => p !== "ufc" && p !== "pfl" && p !== "one")];
  return (
    <Panel title="With the matchmakers" hint="Clients who deliver, and pitches that land, build it">
      <ul className="ag-t">
        {list.slice(0, 8).map((p) => {
          const t = ties(w, p);
          return (
            <li key={p}>
              <PromoBadge p={p} />
              <span>{word(t)}</span>
              <i><s className={t >= 60 ? "good" : t < 45 ? "bad" : ""} style={{ width: `${Math.max(3, Math.round(t))}%` }} /></i>
              <b>{Math.round(t)}</b>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** The agencies by name, yours among them. */
export function AgenciesPanel({ w }: { w: World }) {
  const list = standings(w);
  return (
    <Panel title="The agencies" hint="They sign the medallists and the unbeaten prospects first">
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th className="r">#</th><th>Agency</th><th className="sm-hide">Region</th><th className="r">Reputation</th><th className="r">Fighters</th><th className="r">UFC, {PROMOTIONS.pfl.short}, ONE</th></tr></thead>
          <tbody>
            {list.map((a, i) => (
              <tr key={a.id} className={a.mine ? "me" : ""}>
                <td className="r">{i + 1}</td>
                <td><b>{a.name}</b></td>
                <td className="sm-hide dim">{a.mine ? "Yours" : REGIONS[a.region as keyof typeof REGIONS]?.name ?? a.region}</td>
                <td className="r"><b>{a.rep}</b></td>
                <td className="r">{a.n}</td>
                <td className="r">{a.big}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ag-note">Reputation follows the clients: the promotions they fight for, their rankings and belts, and whether they win.</p>
    </Panel>
  );
}
