// The Grand Prix brackets on a promotion's page: the quarterfinals, semifinals, final and winner.

import { money } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import type { PromoId } from "../data/promotions";
import type { World } from "../model/types";
import { latestGps } from "../world/grandprix";
import { Panel } from "./components";
import { useVisit } from "./router";
import { Bracket, BracketName, bracketNote, BracketRow } from "./world/bracket";

const ROUNDS = ["Quarterfinals", "Semifinals", "Final"];

export function GpBrackets({ w, promo }: { w: World; promo: PromoId }) {
  const list = latestGps(w).filter((t) => t.promo === promo).slice(0, 4);
  const [pick, setPick] = useVisit(`gp.${promo}`, "");
  if (!list.length) return null;
  const live = list.find((t) => !t.done);
  const t = list.find((x) => x.id === pick) ?? live ?? list[0];
  return (
    <Panel title="Grand Prix" hint={live ? `${live.year} ${DIVISIONS[live.div].name}: ${money(live.prize)} and the next title shot` : "Eight fighters, three wins, a title shot"}>
      {list.length > 1 && <BracketRow label="The Grand Prix brackets" value={t.id} onPick={setPick} items={list.map((x) => ({ key: x.id, top: String(x.year), name: DIVISIONS[x.div].name, note: bracketNote(w, x.slots, x.evs, ROUNDS, x.winner) }))} />}
      <Bracket
        w={w}
        data={{
          slots: t.slots,
          rounds: ROUNDS.map((name, r) => ({ name, day: t.evs[r] ? w.events[t.evs[r]!]?.day : undefined })),
          boutOf: (r, p) => (t.evs[r] ? w.events[t.evs[r]!]?.bouts.map((id) => w.bouts[id]).find((x) => x?.gp?.id === t.id && x.gp.round === r && x.gp.slot === p) : undefined),
          // Once the round is booked, a place nobody could fill is a bye.
          bye: (r) => !!t.made[r],
        }}
        endName="Winner"
        end={<BracketName w={w} id={t.winner} cls="won" />}
      />
    </Panel>
  );
}
