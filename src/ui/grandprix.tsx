// The Grand Prix brackets on a promotion's page: the quarterfinals, semifinals, final and winner.

import { money } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import type { PromoId } from "../data/promotions";
import type { World } from "../model/types";
import { latestGps, type GpBracket } from "../world/grandprix";
import { FighterLink, Panel, ScrollRow } from "./components";

function Round({ w, t, r }: { w: World; t: GpBracket; r: number }) {
  const slots = t.slots[r];
  if (!slots) return <span className="dim">-</span>;
  const next = t.slots[r + 1];
  const out = [];
  for (let p = 0; p < slots.length / 2; p++) {
    const won = next?.[p];
    const who = (id: string | null) =>
      id ? (
        <span className={won ? (won === id ? "br-w" : "br-l") : undefined}>
          <FighterLink w={w} id={id} short flag={false} />
        </span>
      ) : (
        // Once the round is booked, a place nobody could fill is a bye.
        <span className="dim">{t.made[r] ? "Bye" : "TBA"}</span>
      );
    out.push(
      <div key={p} className="br-pair">
        {who(slots[2 * p])} <span className="dim">v</span> {who(slots[2 * p + 1])}
      </div>,
    );
  }
  return <>{out}</>;
}

export function GpBrackets({ w, promo }: { w: World; promo: PromoId }) {
  const list = latestGps(w).filter((t) => t.promo === promo).slice(0, 3);
  if (!list.length) return null;
  const live = list.find((t) => !t.done);
  return (
    <Panel title="Grand Prix" hint={live ? `${live.year} ${DIVISIONS[live.div].name}: ${money(live.prize)} and the next title shot` : "Eight fighters, three wins, a title shot"} flush>
      <ScrollRow className="br-wrap" label="The Grand Prix brackets">
        <table className="tbl bracket">
          <thead><tr><th>Year</th><th>Quarterfinals</th><th>Semifinals</th><th>Final</th><th>Winner</th></tr></thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id}>
                <td><b>{t.year}</b><div className="tiny dim">{DIVISIONS[t.div].name}</div></td>
                <td><Round w={w} t={t} r={0} /></td>
                <td><Round w={w} t={t} r={1} /></td>
                <td><Round w={w} t={t} r={2} /></td>
                <td>{t.winner ? <FighterLink w={w} id={t.winner} /> : <span className="dim">-</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollRow>
    </Panel>
  );
}
