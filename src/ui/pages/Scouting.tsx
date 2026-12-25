// Scouting, in three tabs (/scouting?tab=all): the fighters worth a call today, with the best of them on
// the stage and what they'd say to you; every fighter in the sport; and the 50 best amateurs. Whoever
// you pick, you sit down with (/scouting/<id>, Signing.tsx).

import { useMemo } from "react";
import { AGENT_COST, AGENTS_MAX, clientCapacity, hireStaff, scoutAccuracy } from "../../career/agency";
import { openSitting } from "../../career/signing";
import { leads } from "../../career/stable";
import { money, plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { the } from "../../data/promotions";
import { changed, toast, useWorld } from "../../state/store";
import { firstName, fullName } from "../../world/core";
import { AskedPanel, EveryoneTable, LeadsPanel } from "../agency/scout";
import { Fig } from "../art";
import { Empty, Tabs } from "../components";
import { GuideMark } from "../guide";
import { go, Link, useRoute } from "../router";
import { NextUp, Stage } from "../stage";

type ScoutTab = "call" | "all" | "watch";
const TABS: { id: ScoutTab; label: string }[] = [
  { id: "call", label: "Worth a call" },
  { id: "all", label: "Every fighter" },
  { id: "watch", label: "The 50 best amateurs" },
];

export function Scouting() {
  const w = useWorld();
  const a = w.career.agency;
  const asked = useRoute().query.get("tab");
  const tab = TABS.find((t) => t.id === asked)?.id ?? "call";
  const list = useMemo(() => leads(w, 8), [w, w.stamp]);
  if (!a) return <div className="wrap page-body"><Empty title="Not a manager career" /></div>;
  const n = w.career.fighters.length;
  const cap = clientCapacity(w);
  const full = n >= cap;
  const best = list[0];
  const f = best?.f;
  const p = best ? Math.round(best.p * 100) : 0;
  const going = f ? openSitting(w, f) : undefined;
  return (
    <>
      <Stage
        eyebrow="Scouting"
        first={f ? "Worth a call" : undefined}
        title={f ? f.surname : "Nobody this week"}
        say={f ? `${best.why}. ${fullName(f)} ${f.promo ? `fights at ${DIVISIONS[f.div].name.toLowerCase()} for ${the(f.promo)}` : `is a free agent at ${DIVISIONS[f.div].name.toLowerCase()}`}.` : "Nobody good enough is likely to listen. A better name or a lower cut opens more doors."}
        figs={
          <>
            <Fig n={full ? "Full" : cap - n} k={full ? `${n} of ${cap} places taken` : `Free ${cap - n === 1 ? "place" : "places"}, of ${cap}`} tone={full ? "bad" : undefined} />
            <Fig n={`${a.cut}%`} k="Your cut" />
            <Fig n={`${Math.round(scoutAccuracy(w) * 10)} in 10`} k={a.roles?.scout ? "Outlooks your scout gets right" : "Outlooks right, without a scout"} />
          </>
        }
        right={
          full ? (
            <NextUp k="Every place is taken" title="Another agent" acts={a.staff < AGENTS_MAX ? <button className="btn primary" onClick={() => { toast(hireStaff(w)); changed(); }}>Hire one, {money(AGENT_COST)} a month</button> : <Link to="/agency" className="btn primary">Your clients</Link>}>
              <p>{a.staff < AGENTS_MAX ? "Room for two more clients. You can look around in the meantime, but nobody can sign." : "There's no desk left. Somebody has to go before somebody can come."}</p>
            </NextUp>
          ) : f ? (
            <NextUp
              k={p >= 50 ? "More likely than not" : p >= 30 ? "It could go either way" : "It will take some talking"}
              title={`${p}% they sign`}
              acts={<><Link to={`/scouting/${f.id}`} className="btn primary">{going ? "Go back to the table" : `Sit down with ${firstName(f)}`}</Link><Link to={`/fighter/${f.id}`} className="btn">Their page</Link></>}
            >
              <p>That's before you've said a word. What you say, what you promise and what you take all move it.</p>
            </NextUp>
          ) : (
            <NextUp k="Look further" title="The whole sport" acts={<Link to="/scouting?tab=all" className="btn primary">Every fighter</Link>}><p>{plural(Object.keys(w.fighters).length, "fighter")}, and everybody has a number.</p></NextUp>
          )
        }
        tabs={<Tabs tabs={TABS} value={tab} onChange={(t) => go(t === "call" ? "/scouting" : `/scouting?tab=${t}`, { keepScroll: true })} />}
        acts={<Link to="/agency?tab=office" className="btn sm">Change your cut</Link>}
      />
      <div className="wrap page-body">
        <GuideMark at="scout" value={[w.career.pitches.length, w.career.pitches[w.career.pitches.length - 1]?.fighter, n]}>
          {tab === "call" ? <div className="stack"><LeadsPanel w={w} list={list} /><AskedPanel w={w} /></div> : <EveryoneTable w={w} watch={tab === "watch"} />}
        </GuideMark>
      </div>
    </>
  );
}
