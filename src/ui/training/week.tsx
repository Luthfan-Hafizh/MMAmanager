// The week: the focus, the intensity and the job on the stage, with the head coach's word on what he
// built from them; the ten sessions on a board, each day with the load it leaves; what ten weeks of it
// would build; and what every session trains. "Write it yourself" turns the board into the plan.

import type { CSSProperties } from "react";
import { coachNotes, currentWeek, FOCUS_IDS, FOCUS_NAMES } from "../../career/coachweek";
import { wordsFor } from "../../career/clientwords";
import { JOB_IDS, JOBS, jobOf, lostSlots, setJob, type JobId } from "../../career/grind";
import { coachFor } from "../../career/staff";
import { coachQuality, fatigueLabel, INT_LOAD, INTENSITY_NAMES, neckNote, planName, riskLabel, SESSION_IDS, SESSIONS, SLOT_NAMES, TEMPLATES, templatePlan, type planPreview } from "../../career/training";
import { fmtDate, nextDow } from "../../core/time";
import { lowerStart, money, plural } from "../../core/util";
import { TECHNIQUES } from "../../data/techniques";
import { ATTR_INFO, type AttrKey } from "../../model/attributes";
import type { Fighter, FighterCareer, SessionId, TrainingPlan, World } from "../../model/types";
import { changed } from "../../state/store";
import { InjuryCard } from "../advice";
import { Fig } from "../art";
import { Panel, Seg } from "../components";
import { GuideMark } from "../guide";
import { TeamLines } from "../homeparts";
import { Link } from "../router";
import type { StageText } from "../stage";
import { voiceOf } from "../voice";

export interface Trained {
  w: World;
  f: Fighter;
  fc: FighterCareer;
  /** The week that will run: the coach's from the focus, or the one written by hand; the job's sessions out. */
  runs: TrainingPlan;
  preview: ReturnType<typeof planPreview>;
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

/** A gain over ten weeks, "+0.12"; null when it rounds to nothing. */
export function gain(x: number): string | null {
  return x >= 0.005 ? `+${x.toFixed(2)}` : null;
}

const setPlan = (fc: FighterCareer, x: Partial<TrainingPlan>) => {
  fc.plan = { ...fc.plan, ...x };
  changed();
};

/** What the week is built from: a focus and an intensity, or a set week to write on; and the job beside it. */
function Controls({ w, f, fc }: { w: World; f: Fighter; fc: FighterCareer }) {
  const job = jobOf(fc);
  return (
    <div className="tc">
      <GuideMark at="training" value={[fc.plan.focus, fc.plan.intensity, fc.plan.custom]} className="tc-in">
        {fc.plan.custom ? (
          <label className="tc-r">
            <span>Start from</span>
            <select className="input" value="" onChange={(e) => { const p = templatePlan(e.target.value); setPlan(fc, { week: p.week, intensity: p.intensity, template: "custom", custom: true }); }}>
              <option value="">A set week…</option>
              {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        ) : (
          <div className="tc-r">
            <span>Focus</span>
            <Seg value={fc.plan.focus ?? "balanced"} onChange={(v) => setPlan(fc, { focus: v, custom: false })} options={FOCUS_IDS.map((x) => ({ v: x, label: x === "conditioning" ? "Strength" : FOCUS_NAMES[x] }))} />
          </div>
        )}
        <div className="tc-r">
          <span>Intensity</span>
          <Seg value={fc.plan.intensity} onChange={(v) => setPlan(fc, { intensity: v })} options={INTENSITY_NAMES.map((n, i) => ({ v: i as 0 | 1 | 2, label: n }))} />
        </div>
      </GuideMark>
      <label className="tc-r">
        <span>Job</span>
        <select className="input" value={job} onChange={(e) => { setJob(fc, e.target.value as JobId); changed(); }}>
          {JOB_IDS.map((id) => <option key={id} value={id}>{JOBS[id].name}{JOBS[id].pay ? `, ${money(JOBS[id].pay)} a month` : ""}</option>)}
        </select>
      </label>
      {job !== "none" && <p className="tc-n">{wordsFor(w, f)(`${JOBS[job].note} Those sessions are lost.`)}</p>}
    </div>
  );
}

export function weekStage({ w, f, fc, runs, preview }: Trained): StageText {
  const say = wordsFor(w, f);
  const gym = w.gyms[f.gym];
  const custom = !!fc.plan.custom;
  const camp = fc.camp ? w.bouts[fc.camp.bout] : undefined;
  const opp = camp && w.fighters[camp.a === f.id ? camp.b : camp.a];
  const notes = custom ? coachNotes(w, f, fc.plan, preview.fatigue) : [];
  const eased = !custom && runs.intensity !== fc.plan.intensity;
  const fat = fatigueLabel(preview.fatigue);
  const risk = riskLabel(preview.risk);
  const up = gain(preview.ovr * 10);
  return {
    eyebrow: (
      <>
        {camp && opp && <Link to={w.career.fighters.length > 1 ? `/fight/${f.id}?tab=camp` : "/fight?tab=camp"} className="tag red">Camp for {opp.surname}: {plural(camp.day - w.day, "day")}</Link>}
        <span>The week from {fmtDate(nextDow(w.day + 1, 0), { dow: true, year: false })}</span>
        {gym && <span>{gym.name}</span>}
      </>
    ),
    title: custom ? "A week of your own" : planName(runs),
    who: w.career.mode === "manager" ? "The head coach" : voiceOf(w, "Head coach").name,
    say: custom
      ? notes.length ? notes.join(" ") : say("Your week. I can live with it.")
      : [...(runs.why ?? []), ...(eased ? [`This week runs at ${INTENSITY_NAMES[runs.intensity].toLowerCase()} intensity; your ${INTENSITY_NAMES[fc.plan.intensity].toLowerCase()} comes back after.`] : [])].map(say).join(" ") || say(`${withFocus(fc)} Change the focus or the intensity and I build the week again.`),
    figs: (
      <>
        <Fig n={up ?? "Holds"} k="Overall, ten weeks on" tone={up ? "good" : undefined} />
        <Fig n={Math.round(preview.fatigue)} k={`Fatigue after: ${fat.text.toLowerCase()}`} tone={fat.tone === "bad" ? "bad" : fat.tone === "good" ? "good" : undefined} />
        <Fig n={`${Math.round(preview.growthMul * 100)}%`} k="Of the usual growth" tone={preview.growthMul < 0.7 ? "bad" : undefined} />
        <Fig n={`${(preview.risk * 100).toFixed(1)}%`} k={`Injury risk a week: ${risk.text}`} tone={risk.tone === "bad" ? "bad" : undefined} />
      </>
    ),
    right: <Controls w={w} f={f} fc={fc} />,
  };
}

const withFocus = (fc: FighterCareer) => {
  const x = fc.plan.focus ?? "balanced";
  return x === "balanced" ? "A bit of everything this week." : `Mostly ${lowerStart(FOCUS_NAMES[x])} this week.`;
};

/** What a session trains, in a few words: the three it does most for. */
function trains(s: SessionId, fc: FighterCareer): string {
  if (s === "drilling") return fc.plan.drill ? TECHNIQUES[fc.plan.drill].name : "Every technique in the plan";
  if (s === "recovery") return "Brings the fatigue down";
  if (s === "rest") return "Off: the body catches up";
  return (Object.keys(SESSIONS[s].attrs) as AttrKey[]).slice(0, 3).map((k, i) => (i ? lowerStart(ATTR_INFO[k].name) : ATTR_INFO[k].name)).join(", ");
}

/** Ten sessions, five days: what each is and what it trains, and the load each day leaves. */
function Board({ w, f, fc, runs }: Trained) {
  const custom = !!fc.plan.custom;
  const off = lostSlots(w, f);
  const monday = nextDow(w.day + 1, 0);
  const load = (k: number) => (off.includes(k) ? 0 : SESSIONS[runs.week[k]].load);
  const heavy = (n: number) => Math.round(n > 0 ? n * INT_LOAD[runs.intensity] : n);
  const set = (i: number, s: SessionId) => setPlan(fc, { week: fc.plan.week.map((x, k) => (k === i ? s : x)), template: "custom", custom: true });
  return (
    <ol className="wb">
      {DAYS.map((d, i) => {
        const day = heavy(load(i * 2) + load(i * 2 + 1));
        return (
          <li key={d}>
            <header><b><span className="full">{d}</span><span className="short">{d.slice(0, 3)}</span></b><span>{fmtDate(monday + i, { year: false })}</span></header>
            {[i * 2, i * 2 + 1].map((k) => {
              const job = off.includes(k);
              const s = job ? "rest" : runs.week[k];
              const idle = job || s === "rest";
              return (
                <div key={k} className={`wb-s${idle ? " idle" : ""}`} style={{ "--c": idle ? "var(--line-2)" : SESSIONS[s].color } as CSSProperties}>
                  <small>{k % 2 ? "Evening" : "Morning"}</small>
                  {custom && !job ? (
                    <select aria-label={`${SLOT_NAMES[k]} session`} value={fc.plan.week[k]} onChange={(e) => set(k, e.target.value as SessionId)}>
                      {SESSION_IDS.map((x) => <option key={x} value={x}>{SESSIONS[x].name}</option>)}
                    </select>
                  ) : (
                    <b>{job ? (jobOf(fc) !== "none" && JOBS[jobOf(fc)].slots.includes(k) ? "Day job" : "Selling tickets") : SESSIONS[s].name}</b>
                  )}
                  <p>{job ? "No training" : trains(s, fc)}</p>
                </div>
              );
            })}
            <footer title={`The day's load on the body at ${INTENSITY_NAMES[runs.intensity].toLowerCase()} intensity: hard days raise the fatigue, recovery and rest bring it down`}>
              <i aria-hidden="true"><em className={day < 0 ? "ease" : undefined} style={{ width: `${Math.min(100, (Math.abs(day) / 24) * 100)}%` }} /></i>
              <span>{day < 0 ? `Eases ${-day}` : `Load ${day}`}</span>
            </footer>
          </li>
        );
      })}
    </ol>
  );
}

/** Where the fatigue stands and where a week of this leaves it, on one line with the marks that matter. */
function FatigueLine({ now, after }: { now: number; after: number }) {
  const lab = fatigueLabel(after);
  return (
    <div className="fl">
      <div className="fl-h"><b>Fatigue</b><span>{Math.round(now)} now, <b className={lab.tone}>{Math.round(after)}</b> after a week: {lab.text.toLowerCase()}</span></div>
      <div className="fl-line" role="img" aria-label={`Fatigue ${Math.round(now)} now, ${Math.round(after)} after a week; growth slows over 55, injuries come over 70`}>
        <u style={{ left: "55%" }} /><u style={{ left: "70%" }} />
        <em style={{ left: `${Math.min(now, after)}%`, width: `${Math.abs(after - now)}%` }} />
        <i className="was" style={{ left: `${now}%` }} />
        <i className={lab.tone} style={{ left: `${after}%` }} />
      </div>
      <div className="fl-k" aria-hidden="true"><span style={{ left: 0 }}>Fresh</span><span style={{ left: "55%" }}>Slower</span><span style={{ left: "70%" }}>Injuries</span></div>
    </div>
  );
}

function TenWeeks({ f, runs, preview }: Trained) {
  const top = preview.top.filter(([, v]) => gain(v * 10));
  const most = top[0]?.[1] ?? 1;
  const strength = runs.week.filter((s) => s === "strength").length;
  const neck = [strength ? "" : "Neck work is part of every strength session, and the one thing that builds a chin.", neckNote(f) ?? ""].filter(Boolean).join(" ");
  return (
    <Panel title="Ten weeks of this" hint="The same plan, at today's pace">
      <div className="tg-in">
      <div>
        <FatigueLine now={f.fatigue} after={preview.fatigue} />
        {neck && <p className="tg-n">{neck}</p>}
        <p className="tg-n">Growth slows near the fighter's ceiling and with age. A normal week settles around 50 fatigue; over 55 growth slows, over 70 it drops by a third. Sparring is where most of the injuries happen.</p>
      </div>
      <ul className="tg">
        {top.map(([k, v]) => (
          <li key={k}><span>{ATTR_INFO[k].name}</span><i aria-hidden="true"><em style={{ width: `${(v / most) * 100}%` }} /></i><b className="good">{gain(v * 10)}</b></li>
        ))}
        {top.length === 0 && <li className="none">Little grows at this level and age: the week keeps what is there.</li>}
        <li><span>Chin <small>neck work</small></span><i aria-hidden="true"><em style={{ width: strength ? `${Math.min(1, preview.chin / most) * 100}%` : 0 }} /></i>{strength ? <b className={gain(preview.chin * 10) ? "good" : "dim"}>{gain(preview.chin * 10) ?? "Holds"}</b> : <small>No strength session</small>}</li>
      </ul>
      </div>
    </Panel>
  );
}

function Sessions({ w, f, fc, runs }: Trained) {
  const gym = w.gyms[f.gym];
  const n = (s: SessionId) => runs.week.filter((x) => x === s).length;
  return (
    <Panel title="Sessions" hint="What each one trains, and who runs it">
      <table className="tbl compact tsess">
        <thead><tr><th>Session</th><th className="c">This week</th><th>Trains</th><th>Coach</th><th className="r">Load</th></tr></thead>
        <tbody>
          {SESSION_IDS.map((s) => {
            const d = SESSIONS[s];
            const q = coachFor(w, f, d.area, coachQuality);
            return (
              <tr key={s} className={n(s) ? undefined : "off"}>
                <td className="nowrap"><i className="tsess-c" style={{ background: d.color }} aria-hidden="true" /><b>{d.name}</b></td>
                <td className="c">{n(s) ? <b className="tsess-n">{n(s)}</b> : <span className="dim">–</span>}</td>
                <td className="small muted">{(Object.keys(d.attrs) as AttrKey[]).map((k, i) => `${i ? lowerStart(ATTR_INFO[k].name) : ATTR_INFO[k].name}${d.how?.[k] ? ` (${d.how[k]})` : ""}`).join(", ") + (s === "drilling" ? `, and ${fc.plan.drill ? lowerStart(TECHNIQUES[fc.plan.drill].name) : "every technique"}` : "") || "Brings the fatigue down"}</td>
                <td className="small nowrap">{d.area === "head" ? "Head coach" : d.area === "sc" ? "Strength" : d.area.replace(/^./, (c) => c.toUpperCase())} <span className="dim">{q}{q > coachQuality(gym, d.area) ? ", yours" : ""}</span></td>
                <td className="r">{d.load > 0 ? d.load : <span className="good">−{-d.load}</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}

export function WeekTab(p: Trained) {
  const { w, f, fc } = p;
  const custom = !!fc.plan.custom;
  const hurt = f.injury && f.injury.until > w.day;
  return (
    <div className="stack">
      {hurt && <InjuryCard w={w} f={f} />}
      <Panel
        title="The board" jump="The week"
        hint={custom ? "Written by hand: pick any session to change it" : "Built by the head coach from the focus and the intensity"}
        acts={custom
          ? <button type="button" className="btn sm" onClick={() => setPlan(fc, { custom: false })}>Let the coach build it</button>
          : <button type="button" className="btn sm" onClick={() => setPlan(fc, { week: [...currentWeek(w, f, fc.plan).week], template: "custom", custom: true })}>Write it yourself</button>}
      >
        <Board {...p} />
        {fc.camp && (
          <p className="wb-camp">
            {custom ? "You're writing the weeks of this camp: the camp page shows where they leave the fatigue and the sharpness on the night." : "The camp sets the load: sparring at its peak from six weeks out, one hard week more, then the taper in fight week."}{" "}
            <Link to={w.career.fighters.length > 1 ? `/fight/${f.id}?tab=camp` : "/fight?tab=camp"} className="textlink">The camp, week by week</Link>
          </p>
        )}
      </Panel>
      <TenWeeks {...p} />
      {fc.week?.ran && <Panel title="The team on last week" hint={fc.week.name}><TeamLines w={w} f={f} /></Panel>}
      <Sessions {...p} />
    </div>
  );
}
