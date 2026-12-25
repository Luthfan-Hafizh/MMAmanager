// Training: the week the coach builds, the styles and moves it grows, the body that carries it and the
// gym it happens in. Each is a tab (/training?tab=styles), and the stage answers for the one that's open.

import { useEffect, useMemo, useState } from "react";
import { currentWeek } from "../../career/coachweek";
import { lostSlots } from "../../career/grind";
import { planPreview } from "../../career/training";
import type { World } from "../../model/types";
import { pushAmbience } from "../../state/sound";
import { useWorld } from "../../state/store";
import { fullName } from "../../world/core";
import { Band } from "../art";
import { Tabs } from "../components";
import { go, Link, useRoute } from "../router";
import { Stage } from "../stage";
import { bodyStage, BodyTab } from "../training/body";
import { gymStage, GymTab } from "../training/gym";
import { builtWeek, stylesStage, StylesTab } from "../training/styles";
import { weekStage, WeekTab, type Trained } from "../training/week";

/** In an agency: whose page this is, and a way to the next client's. `tail` keeps the open tab. */
export function FighterSwitch({ w, id, base, tail = "" }: { w: World; id: string; base: string; tail?: string }) {
  if (w.career.fighters.length <= 1) return null;
  return (
    <select className="input fsw" aria-label="Fighter" value={id} onChange={(e) => go(`${base}/${e.target.value}${tail}`)}>
      {w.career.fighters.map((x) => (
        <option key={x} value={x}>{fullName(w.fighters[x])}</option>
      ))}
    </select>
  );
}

type TrainTab = "week" | "styles" | "body" | "gym";
const TABS: { id: TrainTab; label: string }[] = [
  { id: "week", label: "The week" },
  { id: "styles", label: "Styles and moves" },
  { id: "body", label: "Body and weight" },
  { id: "gym", label: "The gym" },
];

export function Training({ id }: { id?: string }) {
  // The gym, faint under the page.
  useEffect(() => pushAmbience("gym", 0.5), []);
  const w = useWorld();
  const asked = useRoute().query.get("tab");
  const tab = TABS.find((x) => x.id === asked)?.id ?? "week";
  const [find, setFind] = useState(false);
  const fid = id && w.career.fc[id] ? id : w.career.fighters[0];
  const f = w.fighters[fid];
  const fc = w.career.fc[fid];
  // The week that will run: the coach's from the focus, or the one written by hand; the day job's sessions lost.
  const runs = useMemo(() => {
    if (!f || !fc) return null;
    const p = currentWeek(w, f, fc.plan);
    const lost = lostSlots(w, f);
    return lost.length ? { ...p, week: p.week.map((s, k) => (lost.includes(k) ? ("rest" as const) : s)) } : p;
  }, [w, f, fc, fc?.plan, fc?.dayJob, fc?.work, w.day, f?.fatigue, f?.injury]);
  const preview = useMemo(() => (f && runs ? planPreview(w, f, runs) : null), [w, f, runs]);
  const built = useMemo(() => (f && fc && tab === "styles" ? builtWeek({ w, f, fc }) : []), [w, f, fc, fc?.plan, fc?.dayJob, fc?.work, w.day, f?.style, tab]);
  if (!f || !fc || !runs || !preview)
    return (
      <Band eyebrow="Training" title="Nobody to train" sub={w.career.mode === "manager" ? "Sign clients from Scouting to plan their training." : "There is no active fighter in this career."}>
        {w.career.mode === "manager" && <Link to="/scouting" className="btn primary" style={{ marginTop: 22 }}>Scouting</Link>}
      </Band>
    );
  const p: Trained = { w, f, fc, runs, preview };
  const base = w.career.fighters.length > 1 ? `/training/${fid}` : "/training";
  const open = (x: TrainTab) => go(`${base}${x === "week" ? "" : `?tab=${x}`}`, { keepScroll: true });
  const s = tab === "week" ? weekStage(p) : tab === "styles" ? stylesStage(p, built) : tab === "body" ? bodyStage(p) : gymStage(p, () => setFind(true));
  return (
    <>
      <Stage
        {...s}
        className="tr"
        size="md"
        eyebrow={<><FighterSwitch w={w} id={fid} base="/training" tail={tab === "week" ? "" : `?tab=${tab}`} />{s.eyebrow}</>}
        tabs={<Tabs<TrainTab> value={tab} onChange={open} tabs={TABS} />}
      />
      <div className="wrap page-body">
        {tab === "week" ? <WeekTab {...p} /> : tab === "styles" ? <StylesTab {...p} built={built} /> : tab === "body" ? <BodyTab {...p} /> : <GymTab {...p} open={find} onClose={() => setFind(false)} />}
      </div>
    </>
  );
}
