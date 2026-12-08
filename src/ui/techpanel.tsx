// The Training page's techniques: the moves the fighter has, the ones this week grows, the
// coach's pick for the camp, and the drilling focus as tiles that say what it buys.

import { useMemo } from "react";
import { campAdvice, drillOptions, LEVEL_GIVES, nextText, techFit, techProgress, weeksTo } from "../career/techniques";
import { MASTERY_NAMES, TECHNIQUES, TECH_IDS, type TechGroup, type TechId } from "../data/techniques";
import type { Fighter, FighterCareer, TrainingPlan, World } from "../model/types";
import type { TechWeek } from "../career/training";
import { changed } from "../state/store";
import { Panel } from "./components";

const INT_GROWTH = [0.6, 1, 1.3];
const GROUPS: TechGroup[] = ["Boxing", "Kicks", "Clinch", "Wrestling", "Top game", "Submissions", "Defence"];

/** A level as three pips: ●●○. */
export function Pips({ n }: { n: number }) {
  return (
    <span className="tp-pips" aria-label={`${MASTERY_NAMES[n]}, level ${n} of 3`} title={MASTERY_NAMES[n]}>
      {[1, 2, 3].map((k) => <i key={k} className={k <= n ? "on" : ""} />)}
    </span>
  );
}

export function TechniquesPanel({ w, f, fc, plan, techs, growthMul }: { w: World; f: Fighter; fc: FighterCareer; plan: TrainingPlan; techs: TechWeek[]; growthMul: number }) {
  const prog = techProgress(w, f);
  const mul = INT_GROWTH[plan.intensity] * growthMul;
  const options = useMemo(() => drillOptions(w, f, plan, mul), [w, f, plan, mul]);
  const advice = campAdvice(w, f);
  const drill = fc.plan.drill ?? null;
  const setDrill = (t: TechId | null) => {
    fc.plan = { ...fc.plan, drill: t };
    changed();
  };
  const known = TECH_IDS.filter((t) => (f.tech[t] ?? 0) >= 1);
  const growing = techs.slice(0, 5);
  const others = TECH_IDS.filter((t) => (f.tech[t] ?? 0) < 3 && !options.some((o) => o.tech === t));
  return (
    <Panel title="Techniques" hint="Sessions grow the moves they use; your styles' moves grow fastest">
      {advice && (
        <div className={`tp-advice${drill === advice.tech ? " on" : ""}`}>
          <div className="tp-adv-k">Coach, for the {advice.opp.surname} camp</div>
          <p><b>Drill the {TECHNIQUES[advice.tech].name.toLowerCase()}.</b> {advice.why}</p>
          {drill === advice.tech ? <span className="mini-tag good">Drilling it</span> : <button type="button" className="btn sm" onClick={() => setDrill(advice.tech)}>Drill it</button>}
        </div>
      )}

      <div className="tp-h">Your moves <span className="dim">· {known.length} in the game plan</span></div>
      {known.length ? (
        <div className="tp-known">
          {GROUPS.map((g) => {
            const ids = known.filter((t) => TECHNIQUES[t].group === g);
            if (!ids.length) return null;
            return (
              <div key={g} className="tp-kg">
                <span className="tp-kg-n">{g}</span>
                <span className="tp-kc">
                  {ids.sort((a, b) => (f.tech[b] ?? 0) - (f.tech[a] ?? 0)).map((t) => (
                    <span key={t} className="tp-chip" title={`${TECHNIQUES[t].desc} ${LEVEL_GIVES[f.tech[t] ?? 0]}.`}>{TECHNIQUES[t].name} <Pips n={f.tech[t] ?? 0} /></span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      ) : <p className="small dim">No moves in the game plan yet: the week's sessions start them.</p>}

      <div className="tp-h">Growing this week</div>
      {growing.length ? (
        <div className="tp-rows">
          {growing.map((x) => {
            const p = prog[x.tech] ?? 0;
            const fit = techFit(f, x.tech);
            const next = Math.min(3, x.level + 1);
            return (
              <div key={x.tech} className="tp-row">
                <div className="spread small">
                  <span>
                    <b>{TECHNIQUES[x.tech].name}</b> <Pips n={x.level} />
                    {x.signature && <span className="mini-tag gold">Style move</span>}
                    {x.focus && <span className="mini-tag good">Focus</span>}
                  </span>
                  <span className="dim">{nextText(MASTERY_NAMES[next], weeksTo(p, x.progress))}</span>
                </div>
                <div className="bar thin"><i style={{ width: `${p * 100}%` }} /></div>
                <div className="tp-sub">
                  {TECHNIQUES[x.tech].desc} <span className={fit.tone}>{fit.label}</span> <span className="dim">({fit.uses})</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : <p className="small dim">This week's sessions don't work on any technique.</p>}

      <div className="tp-h">Extra focus <span className="dim">· the drilling sessions go to one move</span></div>
      <div className="tp-drill" role="radiogroup" aria-label="Technique to focus on">
        <button type="button" role="radio" aria-checked={!drill} className={`tp-dt${!drill ? " on" : ""}`} onClick={() => setDrill(null)}>
          <b>No extra focus</b>
          <span>Drilling spread over the week</span>
        </button>
        {options.map((o) => (
          <button key={o.tech} type="button" role="radio" aria-checked={drill === o.tech} className={`tp-dt${drill === o.tech ? " on" : ""}`} onClick={() => setDrill(o.tech)} title={`${TECHNIQUES[o.tech].desc} Next: ${LEVEL_GIVES[Math.min(3, o.level + 1)]}.`}>
            <b>{TECHNIQUES[o.tech].name} <Pips n={o.level} /></b>
            <span>{nextText(MASTERY_NAMES[Math.min(3, o.level + 1)], o.with)}{!Number.isFinite(o.without) ? " (only with the focus)" : o.without <= 52 ? ` (~${o.without} without)` : " (slow without)"}</span>
            {(o.advised || o.signature) && <em>{o.advised ? "Coach's pick" : "Style move"}</em>}
          </button>
        ))}
      </div>
      <select className="input tp-other" aria-label="Another technique to focus on" value={drill && !options.some((o) => o.tech === drill) ? drill : ""} onChange={(e) => e.target.value && setDrill(e.target.value as TechId)}>
        <option value="">Another move…</option>
        {others.map((t) => (
          <option key={t} value={t}>{TECHNIQUES[t].name} ({MASTERY_NAMES[f.tech[t] ?? 0].toLowerCase()})</option>
        ))}
      </select>
      {drill && (
        <p className="tiny dim" style={{ margin: "8px 0 0" }}>
          {TECHNIQUES[drill].name}: {Math.round((prog[drill] ?? 0) * 100)}% to {MASTERY_NAMES[Math.min(3, (f.tech[drill] ?? 0) + 1)].toLowerCase()}. It still grows from the sessions that use it; the focus adds the drilling on top. Moves also grow in fights: a finish with one counts for weeks of drilling.
        </p>
      )}
    </Panel>
  );
}
