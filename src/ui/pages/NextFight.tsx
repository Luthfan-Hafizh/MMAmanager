// The next fight: a strip with both corners, the days and the odds over its four steps (the camp, the
// opponent, the game plan, fight week), each a page of its own with its answer on the stage
// (ui/fight/). Without a fight: what stands in the way of one, and what a camp is.

import { useEffect } from "react";
import type { FightPlan } from "../../engine/plan";
import { startCamp } from "../../career/camp";
import { pushBack } from "../../career/coachread";
import { setCampPlan } from "../../career/intel";
import { unreadReport } from "../../career/waiting";
import { changed, toast, useWorld } from "../../state/store";
import { Empty } from "../components";
import { fightTab, keepFightTab, type FightTab } from "../fighttab";
import { Between } from "../fight/between";
import { CampTab } from "../fight/camp";
import { OpponentTab, type FightTabProps } from "../fight/opponent";
import { PlanTab } from "../fight/plan";
import { FightStrip } from "../fight/strip";
import { WeekAsks, WeekTab, weekWaits } from "../fight/week";
import { OfferPanel } from "../offer";
import { fightsAhead } from "../places";
import { go, useRoute } from "../router";
import { TodayStage } from "../today";
import { FighterSwitch } from "./Training";

export function NextFight({ id }: { id?: string }) {
  const w = useWorld();
  const route = useRoute();
  // Which of the fight's four steps is open: the address says, or the one open last (ui/fighttab.ts).
  const tab = fightTab(route.query);
  useEffect(() => keepFightTab(tab), [tab]);
  // An agency's fights open on the client who fights next.
  const fid = id && w.career.fc[id] ? id : fightsAhead(w)[0]?.f.id ?? w.career.fighters[0];
  const open = (t: FightTab) => go(`${id ? `/fight/${id}` : "/fight"}?tab=${t}`);
  const f = w.fighters[fid];
  const fc = w.career.fc[fid];
  // Home asks for what hasn't been seen: the camp's set-up once its page has been open, the report
  // once the opponent's has (career/waiting.ts).
  const bid = f?.booked;
  useEffect(() => {
    const bout = bid ? w.bouts[bid] : undefined;
    if (!f || !bout || bout.status !== "booked" || bout.pending) return;
    const c = w.career.fc[fid]?.camp;
    if (tab === "camp" && c && !c.looked) {
      c.looked = true;
      changed();
    } else if (tab === "opponent") {
      const m = unreadReport(w, f, bout);
      if (m) {
        m.read = true;
        changed();
      }
    }
  }, [tab, bid, fid]);
  if (!f || !fc) return <div className="wrap page-body"><Empty title="No fighter" /></div>;
  const b = f.booked ? w.bouts[f.booked] : null;
  if (!b || b.status !== "booked" || b.pending) {
    return (
      <>
        <TodayStage w={w} f={f} />
        <div className="wrap page-body stack">
          {w.career.fighters.length > 1 && <div className="row"><FighterSwitch w={w} id={fid} base="/fight" /></div>}
          <OfferPanel w={w} f={f} />
          <Between w={w} f={f} />
        </div>
      </>
    );
  }
  if (!fc.camp || fc.camp.bout !== b.id) startCamp(w, f, b);
  const camp = fc.camp!;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const waits = tab === "week" ? undefined : weekWaits(w, f, b);
  const props: FightTabProps = {
    w, f, opp, b, camp, open,
    onPlan: (p: FightPlan) => {
      // A coach of your own with an ego says so when the plan turns against his read (career/coachread.ts).
      const word = pushBack(w, f, camp, camp.plan, p);
      setCampPlan(w, camp, p);
      if (word) toast(word, "info");
      changed();
    },
    first: waits && <WeekAsks m={waits} onOpen={() => open("week")} />,
    lead: <FighterSwitch w={w} id={fid} base="/fight" />,
  };
  return (
    <>
      <FightStrip w={w} f={f} opp={opp} b={b} />
      {tab === "camp" && <CampTab {...props} />}
      {tab === "opponent" && <OpponentTab {...props} />}
      {tab === "plan" && <PlanTab {...props} />}
      {tab === "week" && <WeekTab {...props} />}
    </>
  );
}
