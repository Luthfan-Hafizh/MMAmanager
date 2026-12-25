// The Training page's techniques: the moves the fighter has, the ones this week grows, the
// coach's pick for the camp, and the drilling focus as tiles that say what it buys.

import { useMemo } from "react";
import { drillOptions, LEVEL_GIVES, nextText, techFit, techProgress, weeksTo } from "../career/techniques";
import { MASTERY_NAMES, TECHNIQUES, TECH_IDS, type TechGroup, type TechId } from "../data/techniques";
import type { Fighter, FighterCareer, TrainingPlan, World } from "../model/types";
import type { TechWeek } from "../career/training";
import { changed } from "../state/store";
import { Panel } from "./components";
import { wordsFor } from "../career/clientwords";
import { plural } from "../core/util";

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
  const say = wordsFor(w, f);
  const mul = INT_GROWTH[plan.intensity] * growthMul;
  const options = useMemo(() => drillOptions(w, f, plan, mul), [w, f, plan, mul]);
  const drill = fc.plan.drill ?? null;
  const setDrill = (t: TechId | null) => {
    fc.plan = { ...fc.plan, drill: t };
    changed();
  };
  const known = TECH_IDS.filter((t) => (f.tech[t] ?? 0) >= 1);
  const growing = techs.slice(0, 5);
  const others = TECH_IDS.filter((t) => (f.tech[t] ?? 0) < 3 && !options.some((o) => o.tech === t));
  const other = drill && !options.some((o) => o.tech === drill) ? drill : "";
  return (
    <>
      <div className="grid">
        <div className="c5">
          <Panel title="Techniques" hint={say("What this week grows: your styles' moves grow fastest")}>
            {growing.length ? (
              <ul className="tq">
                {growing.map((x) => {
                  const p = prog[x.tech] ?? 0;
                  const fit = techFit(f, x.tech);
                  return (
                    <li key={x.tech}>
                      <div>
                        <span><b>{TECHNIQUES[x.tech].name}</b> <Pips n={x.level} />{x.signature && <span className="mini-tag gold">Style move</span>}{x.focus && <span className="mini-tag good">Drilled</span>}</span>
                        <small>{nextText(MASTERY_NAMES[Math.min(3, x.level + 1)], weeksTo(p, x.progress))}</small>
                      </div>
                      <i aria-hidden="true"><em style={{ width: `${p * 100}%` }} /></i>
                      <p>{TECHNIQUES[x.tech].desc} <span className={fit.tone}>{say(fit.label)}</span> ({fit.uses})</p>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="small dim">This week's sessions don't work on any technique.</p>}
          </Panel>
        </div>
        <div className="c7">
          <Panel title="Extra focus" hint="The drilling sessions go to one move">
            <div className="tp-drill">
            <div role="radiogroup" aria-label="Technique to focus on">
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
            <select className="input tp-other" aria-label="Another technique to focus on" value={other} onChange={(e) => e.target.value && setDrill(e.target.value as TechId)}>
              <option value="">Another move…</option>
              {others.map((t) => (
                <option key={t} value={t}>{TECHNIQUES[t].name} ({MASTERY_NAMES[f.tech[t] ?? 0].toLowerCase()})</option>
              ))}
            </select>
            </div>
            {drill && (
              <p className="small muted" style={{ marginTop: 10 }}>
                {TECHNIQUES[drill].name}: {Math.round((prog[drill] ?? 0) * 100)}% to {MASTERY_NAMES[Math.min(3, (f.tech[drill] ?? 0) + 1)].toLowerCase()}. It still grows from the sessions that use it; the focus adds the drilling on top. Moves also grow in fights: a finish with one counts for weeks of drilling.
              </p>
            )}
          </Panel>
        </div>
      </div>
      <Panel title={say("Your moves")} jump="Your moves" hint={`${plural(known.length, "move")} in the game plan`}>
        {known.length ? (
          <div className="tq-all">
            {GROUPS.map((g) => {
              const ids = known.filter((t) => TECHNIQUES[t].group === g);
              if (!ids.length) return null;
              return (
                <div key={g}>
                  <h4>{g}</h4>
                  <ul>{ids.sort((a, b) => (f.tech[b] ?? 0) - (f.tech[a] ?? 0)).map((t) => <li key={t} title={`${TECHNIQUES[t].desc} ${LEVEL_GIVES[f.tech[t] ?? 0]}.`}><span>{TECHNIQUES[t].name}</span><Pips n={f.tech[t] ?? 0} /></li>)}</ul>
                </div>
              );
            })}
          </div>
        ) : <p className="small dim">No moves in the game plan yet: the week's sessions start them.</p>}
      </Panel>
    </>
  );
}
