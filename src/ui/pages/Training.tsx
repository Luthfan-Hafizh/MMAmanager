import { InjuryCard } from "../advice";
import { Fragment, useEffect, useMemo, useState } from "react";
import { pushAmbience } from "../../state/sound";
import { ATTR_INFO, type AttrKey } from "../../model/attributes";
import type { Fighter, FighterCareer, SessionId, TrainingFocus, World } from "../../model/types";
import { coachNotes, currentWeek, FOCUS_IDS, FOCUS_NAMES } from "../../career/coachweek";
import { INTENSITY_NAMES, SESSIONS, SESSION_IDS, SLOT_NAMES, STYLE_COACH, TEMPLATES, coachQuality, fatigueLabel, neckNote, planPreview, styleSessions, templatePlan, trainingWeek } from "../../career/training";
import { FIGHT_STYLES, KIND_NAMES, KIND_STYLES, STYLE_KINDS, masteryName, slotOf, styleFit, type StyleId, type StyleKind } from "../../data/fightstyles";
import { fightStyle, switchStyle } from "../../world/fightstyle";
import { Rng } from "../../core/rng";
import { MASTERY_NAMES, TECHNIQUES, TECH_IDS, type TechId } from "../../data/techniques";
import { changed, useWorld } from "../../state/store";
import { go } from "../router";
import { confirmBox, Empty, FighterLink, Panel, ScrollRow, Seg } from "../components";
import { fullName } from "../../world/core";
import { GymPanel, WeightPanel } from "./Moves";
import { STAFF_ROLES, wageOf, coachFor } from "../../career/staff";
import { money } from "../../core/util";
import { ageAt } from "../../core/time";
import { CLOCKS, longevityFactors } from "../../world/bodyclock";
import { primeWindow } from "../../world/development";

export function FighterSwitch({ w, id, base }: { w: World; id: string; base: string }) {
  if (w.career.fighters.length <= 1) return null;
  return (
    <select className="input" aria-label="Fighter" value={id} onChange={(e) => go(`${base}/${e.target.value}`)}>
      {w.career.fighters.map((x) => (
        <option key={x} value={x}>{fullName(w.fighters[x])}</option>
      ))}
    </select>
  );
}

/** A gain over the forecast's ten weeks, "+0.12"; null when it rounds to nothing. */
function gain(x: number): string | null {
  return x >= 0.005 ? `+${x.toFixed(2)}` : null;
}

export function Training({ id }: { id?: string }) {
  // The gym, faint under the page.
  useEffect(() => pushAmbience("gym", 0.5), []);
  const w = useWorld();
  const fid = id && w.career.fc[id] ? id : w.career.fighters[0];
  const f = w.fighters[fid];
  const fc = w.career.fc[fid];
  // The week that will run: the coach's from the focus, or the one written by hand; the day job's sessions lost.
  const runs = useMemo(() => {
    if (!f || !fc) return null;
    const p = currentWeek(w, f, fc.plan);
    return fc.dayJob ? { ...p, week: p.week.map((s, k) => (k >= 6 ? "rest" : s)) } : p;
  }, [w, f, fc, fc?.plan, fc?.dayJob, w.day, f?.fatigue, f?.injury]);
  const preview = useMemo(() => (f && runs ? planPreview(w, f, runs) : null), [w, f, runs]);
  if (!f || !fc || !runs) return <Empty title="No fighter to train">{w.career.mode === "manager" ? "Sign clients from Scouting to plan their training." : "There is no active fighter in this career."}</Empty>;
  const gym = w.gyms[f.gym];
  const custom = !!fc.plan.custom;
  const coachName = gym?.headCoach && !gym.garage ? gym.headCoach : "The head coach";
  const setSlot = (i: number, s: SessionId) => {
    fc.plan = { ...fc.plan, week: fc.plan.week.map((x, k) => (k === i ? s : x)), template: "custom", custom: true };
    changed();
  };
  const setTemplate = (t: string) => {
    const p = templatePlan(t);
    fc.plan = { ...fc.plan, week: p.week, intensity: p.intensity, template: "custom", custom: true };
    changed();
  };
  const setFocus = (v: TrainingFocus) => {
    fc.plan = { ...fc.plan, focus: v, custom: false };
    changed();
  };
  const writeIt = () => {
    // The coach's week as the start, the day job's days included.
    fc.plan = { ...fc.plan, week: [...currentWeek(w, f, fc.plan).week], template: "custom", custom: true };
    changed();
  };
  const coachIt = () => {
    fc.plan = { ...fc.plan, custom: false };
    changed();
  };
  const notes = custom && preview ? coachNotes(w, f, fc.plan, preview.fatigue) : [];
  const eased = !custom && runs.intensity !== fc.plan.intensity;
  const drillable = TECH_IDS.filter((t) => (f.tech[t] ?? 0) < 3);
  const progress = (fc as unknown as { drill?: Partial<Record<TechId, number>> }).drill ?? {};
  const counts = new Map<SessionId, number>();
  for (const s of runs.week) counts.set(s, (counts.get(s) ?? 0) + 1);
  const camp = fc.camp;
  const strengthDays = counts.get("strength") ?? 0;
  const neckText = [strengthDays ? "" : "Neck work is part of every strength session, and the one thing that builds a chin.", neckNote(f) ?? ""].filter(Boolean).join(" ");
  return (
    <div className="grid">
      <div className="c12">
        <div className="row">
          <FighterSwitch w={w} id={fid} base="/training" />
          <span className="muted">
            Training at <b>{gym?.name}</b>{gym?.headCoach ? `, head coach ${gym.headCoach}` : ""}. Coaches: striking {gym?.coaches.striking}, wrestling {gym?.coaches.wrestling}, grappling {gym?.coaches.grappling}, strength {gym?.coaches.sc}; facilities {gym?.facilities}.
          </span>
        </div>
      </div>
      {f.injury && f.injury.until > w.day && (
        <div className="c12">
          <InjuryCard w={w} f={f} />
        </div>
      )}
      {camp && (
        <div className="c12">
          <div className="notice row">
            <span>
              In camp for <b>{fullName(w.fighters[w.bouts[camp.bout]?.a === f.id ? w.bouts[camp.bout].b : w.bouts[camp.bout]?.a])}</b>.{" "}
              {custom ? "You're writing the weeks: hard sparring builds sharpness; taper in the last week so you arrive fresh." : "The coach runs the camp's weeks: sparring at its peak from six weeks out, one hard week more, then the taper in fight week."}
            </span>
            {custom && (
              <>
                <div style={{ flex: 1 }} />
                <button className="btn sm" onClick={() => setTemplate("camp")}>Use the camp week</button>
                <button className="btn sm" onClick={() => setTemplate("taper")}>Taper</button>
              </>
            )}
          </div>
        </div>
      )}
      <div className="c8 stack">
        <Panel
          title="The week"
          hint={custom ? "Written by hand" : `Built by ${coachName === "The head coach" ? "the head coach" : coachName}`}
          acts={
            custom ? (
              <>
                <select className="input" aria-label="Start from a set week" value="" onChange={(e) => e.target.value && setTemplate(e.target.value)}>
                  <option value="">Start from…</option>
                  {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <button className="btn sm" onClick={coachIt}>Let the coach build it</button>
              </>
            ) : (
              <button className="btn sm ghost" onClick={writeIt}>Write it yourself</button>
            )
          }
        >
          <div className="tw-controls">
            {!custom && (
              <div className="tw-ctl">
                <span className="k">Focus</span>
                <Seg value={fc.plan.focus ?? "balanced"} onChange={setFocus} options={FOCUS_IDS.map((x) => ({ v: x, label: x === "conditioning" ? "S&C" : FOCUS_NAMES[x] }))} />
              </div>
            )}
            <div className="tw-ctl">
              <span className="k">Intensity</span>
              <Seg value={fc.plan.intensity} onChange={(v) => { fc.plan = { ...fc.plan, intensity: v }; changed(); }} options={INTENSITY_NAMES.map((n, i) => ({ v: i as 0 | 1 | 2, label: n }))} />
            </div>
          </div>
          <div className={`tw-coach${custom && notes.length ? " warn" : ""}`}>
            <div className="tw-who">
              <span className="tw-av" aria-hidden="true">{coachName === "The head coach" ? "HC" : coachName.split(" ").map((x) => x[0]).slice(0, 2).join("")}</span>
              <span><b>{coachName}</b><span className="tiny dim">Head coach · {coachFor(w, f, "head", coachQuality)}</span></span>
            </div>
            {custom ? (
              notes.length ? <ul>{notes.map((n) => <li key={n}>{n}</li>)}</ul> : <p>"Your week. I can live with it."</p>
            ) : (
              <ul>
                {(runs.why ?? []).map((n) => <li key={n}>{n}</li>)}
                {eased && <li>This week runs at {INTENSITY_NAMES[runs.intensity].toLowerCase()} intensity; your {INTENSITY_NAMES[fc.plan.intensity].toLowerCase()} comes back after.</li>}
              </ul>
            )}
          </div>
          <ScrollRow className="week" label="The training week">
            <div />
            {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => <div key={d} className="hd">{d}</div>)}
            {[0, 1].map((half) => (
              <Fragment key={half}>
                <div className="lab">{half === 0 ? "Morning" : "Evening"}</div>
                {[0, 1, 2, 3, 4].map((day) => {
                  const i = day * 2 + half;
                  const off = fc.dayJob && i >= 6;
                  const s = off ? (custom ? fc.plan.week[i] : runs.week[i]) : runs.week[i];
                  return (
                    <div className="slot" key={i} title={SLOT_NAMES[i]}>
                      {custom ? (
                        <select aria-label={`${SLOT_NAMES[i]} session`} value={fc.plan.week[i]} disabled={off} onChange={(e) => setSlot(i, e.target.value as SessionId)} style={{ borderTopColor: off ? "var(--line)" : SESSIONS[s].color, opacity: off ? 0.45 : 1 }}>
                          {SESSION_IDS.map((x) => <option key={x} value={x}>{SESSIONS[x].name}</option>)}
                        </select>
                      ) : (
                        <span className={`slot-ro${off ? " off" : ""}`} style={{ borderTopColor: off ? "var(--line)" : SESSIONS[s].color }}>{off ? "Day job" : SESSIONS[s].name}</span>
                      )}
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </ScrollRow>
          {fc.dayJob && <p className="small warn" style={{ marginTop: 10 }}>The day job takes Thursday and Friday: those sessions are lost.</p>}
          <hr className="sep" />
          <div className="row">
            <span className="small dim">{custom ? "The coach builds a week from a focus you agree: the camp, the taper, the fatigue and injuries handled." : "Change the focus or the intensity and the coach rebuilds the week."}</span>
            <div style={{ flex: 1 }} />
            <label className="row small">
              <input type="checkbox" checked={fc.dayJob} onChange={(e) => { fc.dayJob = e.target.checked; changed(); }} /> Day job ($2,100 a month)
            </label>
          </div>
          {preview && (
            // What the week will do, where the week is chosen.
            <div className="week-forecast" aria-label="This week">
              <div><span className="k">Overall · 10 weeks</span><b className={gain(preview.ovr * 10) ? "good" : "dim"}>{gain(preview.ovr * 10) ?? "Holding"}</b></div>
              <div><span className="k">Fatigue after</span><b className={fatigueLabel(preview.fatigue).tone}>{Math.round(preview.fatigue)} · {fatigueLabel(preview.fatigue).text.toLowerCase()}</b></div>
              <div><span className="k">Growth</span><b className={preview.growthMul < 1 ? (preview.growthMul < 0.7 ? "bad" : "warn") : "good"}>{Math.round(preview.growthMul * 100)}%</b></div>
              <div><span className="k">Injury risk</span><b className={preview.risk > 0.03 ? "bad" : preview.risk > 0.018 ? "warn" : "good"}>{(preview.risk * 100).toFixed(1)}% a week</b></div>
            </div>
          )}
        </Panel>
        <StyleCoaching w={w} f={f} fc={fc} />
        <Panel title="Sessions" flush>
          <table className="tbl compact">
            <thead>
              <tr><th>Session</th><th className="c">This week</th><th>Coach</th><th>Trains</th><th className="r">Load</th></tr>
            </thead>
            <tbody>
              {SESSION_IDS.map((s) => {
                const d = SESSIONS[s];
                return (
                  <tr key={s}>
                    <td><span className="row tight"><span className="promo-dot" style={{ background: d.color }} /> <b>{d.name}</b></span></td>
                    <td className="c">{counts.get(s) ?? 0}</td>
                    <td>{d.area === "head" ? "Head coach" : d.area === "sc" ? "Strength coach" : `${d.area} coach`} <span className="dim">{coachFor(w, f, d.area, coachQuality)}{coachFor(w, f, d.area, coachQuality) > coachQuality(gym, d.area) ? " (yours)" : ""}</span></td>
                    <td className="small muted">{(Object.keys(d.attrs) as AttrKey[]).map((k) => `${ATTR_INFO[k].name}${d.how?.[k] ? ` (${d.how[k]})` : ""}`).join(", ") || (s === "drilling" ? "Polishes every technique" : "Recovery")}</td>
                    <td className="r">{d.load > 0 ? d.load : <span className="good">{d.load}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
        {/* A fighter's own team fills the side column, so the gym sits here; a manager has no such team. */}
        {w.career.mode === "fighter" && <GymPanel w={w} f={f} />}
      </div>
      <div className="c4 stack">
        <Panel title="Forecast" hint="ten weeks of this plan">
          {preview && (
            <div className="stack" style={{ gap: 8 }}>
              <div className="spread"><span className="dim">Overall</span><b className={gain(preview.ovr * 10) ? "good" : "dim"}>{gain(preview.ovr * 10) ?? "Holding"}</b></div>
              <div className="spread"><span className="dim">Fatigue after a week</span><b className={fatigueLabel(preview.fatigue).tone}>{Math.round(preview.fatigue)} · {fatigueLabel(preview.fatigue).text.toLowerCase()}</b></div>
              <div className="spread"><span className="dim">Injury risk</span><b className={preview.risk > 0.03 ? "bad" : preview.risk > 0.015 ? "warn" : "good"}>{(preview.risk * 100).toFixed(1)}% a week</b></div>
              <div className="small" style={{ marginTop: 4 }}>
                <div className="dim">Most improved:</div>
                {preview.top.filter(([, v]) => gain(v * 10)).map(([k, v]) => (
                  <div key={k} className="spread"><span>{ATTR_INFO[k].name}</span><span className="good">{gain(v * 10)}</span></div>
                ))}
                {!preview.top.some(([, v]) => gain(v * 10)) ? <div className="tiny dim">Little grows at this level and age: the week keeps what is there.</div> : null}
              </div>
              <div className="forecast-chin">
                <div className="spread small">
                  <span>Chin <span className="dim">· neck work</span></span>
                  {strengthDays ? <span className={gain(preview.chin * 10) ? "good" : "dim"}>{gain(preview.chin * 10) ?? "Holding"}</span> : <span className="dim">No strength session</span>}
                </div>
                {neckText && <p className="tiny dim">{neckText}</p>}
              </div>
              <p className="tiny dim" style={{ marginTop: 6 }}>Ten weeks of the same plan, at today's pace. Growth slows near the fighter's ceiling and with age. A normal week settles around 50 fatigue; over 55 growth slows, over 70 it drops by a third and the injuries come. Sparring is where most of them happen.</p>
            </div>
          )}
        </Panel>
        <LongevityPanel w={w} f={f} />
        {w.career.mode !== "fighter" && <GymPanel w={w} f={f} />}
        <StaffPanel w={w} f={f} />
        <WeightPanel w={w} f={f} />
        <Panel title="Techniques">
          <p className="small muted" style={{ marginTop: 0 }}>Techniques grow from the sessions that use them: boxing sharpens the punches, kickboxing and Muay Thai the kicks, knees and elbows, wrestling the takedowns, jiu-jitsu the submissions. Your styles' own moves grow fastest.</p>
          {preview && preview.techs.length > 0 ? (
            <div className="stack" style={{ gap: 8, margin: "8px 0 12px" }}>
              <div className="tiny dim">This week builds most</div>
              {preview.techs.slice(0, 6).map((x) => {
                const p = progress[x.tech] ?? 0;
                // Measured over real months (camps, tapers, fatigue, the odd light week) a week gives about half the set week's pace.
                const weeks = Math.max(1, Math.ceil((1 - p) / (x.progress * 0.5)));
                return (
                  <div key={x.tech} title={TECHNIQUES[x.tech].desc}>
                    <div className="spread small">
                      <span><b>{TECHNIQUES[x.tech].name}</b> <span className="dim">{MASTERY_NAMES[x.level].toLowerCase()}</span>{x.signature && <span className="mini-tag gold" style={{ marginLeft: 6 }}>Style move</span>}{x.focus && <span className="mini-tag good" style={{ marginLeft: 6 }}>Focus</span>}</span>
                      <span className="dim">{weeks > 52 ? "over a year" : `~${weeks} wk${weeks === 1 ? "" : "s"}`}</span>
                    </div>
                    <div className="bar thin"><i style={{ width: `${p * 100}%` }} /></div>
                  </div>
                );
              })}
            </div>
          ) : <p className="small dim">This week's sessions don't work on any technique.</p>}
          <div className="tiny dim" style={{ marginBottom: 4 }}>Extra focus (optional): the drilling sessions go to one move</div>
          <select className="input" aria-label="Technique to focus on" style={{ width: "100%" }} value={fc.plan.drill ?? ""} onChange={(e) => { fc.plan = { ...fc.plan, drill: (e.target.value || null) as TechId | null }; changed(); }}>
            <option value="">No extra focus</option>
            {drillable.map((t) => (
              <option key={t} value={t}>{TECHNIQUES[t].name} ({MASTERY_NAMES[f.tech[t] ?? 0].toLowerCase()})</option>
            ))}
          </select>
          {fc.plan.drill && (
            <div style={{ marginTop: 10 }}>
              <p className="small muted">{TECHNIQUES[fc.plan.drill].desc}</p>
              <div className="spread small"><span className="dim">To the next level</span><b>{Math.round((progress[fc.plan.drill] ?? 0) * 100)}%</b></div>
              <p className="tiny dim" style={{ marginTop: 6 }}>It still grows with the rest from the sessions that use it; the focus adds the drilling on top.</p>
            </div>
          )}
        </Panel>
        <Panel title="Fighter">
          <FighterLink w={w} id={f.id} rank />
          <div className="small dim" style={{ marginTop: 6 }}>Fatigue {f.fatigue} · Sharpness {f.sharp} · Professionalism {f.pers.professionalism}/20</div>
        </Panel>
      </div>
    </div>
  );
}

/** The body clock and what the fighter's life is doing to the prime. */
function LongevityPanel({ w, f }: { w: World; f: Fighter }) {
  const clock = CLOCKS[f.hid.aging] ?? CLOCKS.normal;
  const [from, to] = primeWindow(f);
  const age = Math.floor(ageAt(f.birth, w.day));
  const factors = longevityFactors(w, f);
  const total = factors.reduce((a, x) => a + x.years, 0);
  return (
    <Panel title="Longevity" hint={clock.name}>
      <p className="small muted" style={{ marginTop: 0 }}>{clock.desc}</p>
      <div className="spread small" style={{ marginTop: 8 }}>
        <span className="dim">Prime</span>
        <b>About {from} to {to}{age < from ? `, ${from - age} year${from - age === 1 ? "" : "s"} away` : age <= to ? ", now" : ", behind"}</b>
      </div>
      {factors.length > 0 ? (
        <div className="stack" style={{ gap: 4, marginTop: 10 }}>
          {factors.map((x) => (
            <div key={x.label} className="spread small"><span>{x.label}</span><span className={x.years < 0 ? "bad" : "good"}>{x.years > 0 ? "+" : ""}{x.years.toFixed(1)} y</span></div>
          ))}
          <div className="spread small" style={{ borderTop: "1px solid var(--line)", paddingTop: 6 }}>
            <span className="dim">The prime moves</span>
            <b className={total < 0 ? "bad" : total > 0 ? "good" : undefined}>{Math.abs(total) < 0.05 ? "Nowhere" : `${Math.abs(total).toFixed(1)} years ${total < 0 ? "earlier" : "later"}`}</b>
          </div>
        </div>
      ) : (
        <p className="tiny dim" style={{ marginTop: 10 }}>Nothing is moving the prime yet.</p>
      )}
      <p className="tiny dim" style={{ marginTop: 8 }}>Knockouts, brutal cuts and weeks overtrained bring the fade forward; a nutritionist, a strength coach and good habits push it back. Wars wear the body too: a hard career fades faster.</p>
    </Panel>
  );
}

/** Who builds each style: the gym's (or the fighter's own) coach for that side of the game. */
const KIND_COACH: Record<StyleKind, string> = { strike: "Striking coach", wrestle: "Wrestling coach", grapple: "Grappling coach" };

/** Mastery after some weeks of the same plan: each week's gain shrinks as the room left does. */
function masteryAhead(m: number, gain: number, weeks: number): number {
  const room0 = 1 - m / 125;
  let v = m;
  for (let k = 0; k < weeks && room0 > 0; k++) v = Math.min(99, v + (gain * (1 - v / 125)) / room0);
  return v;
}

/** Style coaching: the week's sessions build all three styles at once; each can be changed. */
function StyleCoaching({ w, f, fc }: { w: World; f: Fighter; fc: FighterCareer }) {
  const st = fightStyle(f);
  const gym = w.gyms[f.gym];
  const [picking, setPicking] = useState<StyleKind | null>(null);
  const week = useMemo(() => {
    const clone: Fighter = { ...f, attrs: { ...f.attrs }, style: { ...st } };
    // The day job takes Thursday and Friday, as it does in the real week.
    const plan = fc.dayJob ? { ...fc.plan, week: fc.plan.week.map((s, k) => (k >= 6 ? ("rest" as SessionId) : s)) } : fc.plan;
    return trainingWeek(w, clone, plan, new Rng(1), false).styled;
  }, [w, f, fc.plan, fc.dayJob, w.day, st.s, st.w, st.g, st.sm, st.wm, st.gm]);
  const choose = async (id: StyleId) => {
    const sd = FIGHT_STYLES[id];
    const back = st.known?.[id];
    const start = back ?? Math.round(Math.max(6, Math.min(30, 6 + styleFit(f.attrs, id) * 0.22)));
    const cur = slotOf(st, sd.kind);
    if (!(await confirmBox({ title: `Switch to ${sd.name}?`, body: `${back !== undefined ? `${f.surname} goes back to it at ${Math.round(back)}.` : `${f.surname} starts it at ${start}.`} ${FIGHT_STYLES[cur.id].name} (${Math.round(cur.m)}) is kept, in case you come back to it.`, ok: "Switch" }))) return;
    switchStyle(f, id);
    setPicking(null);
    changed();
  };
  const card = (kind: StyleKind) => {
    const { id, m } = slotOf(st, kind);
    const sd = FIGHT_STYLES[id];
    const best = Object.entries(styleSessions(id)).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)).slice(0, 2).map(([sid]) => SESSIONS[sid as SessionId].name.toLowerCase());
    const area = STYLE_COACH[kind];
    const q = coachFor(w, f, area, coachQuality);
    const own = q > coachQuality(gym, area);
    const sw = week.find((x) => x.kind === kind);
    const gain = sw ? sw.after - sw.before : 0;
    const ahead = masteryAhead(m, gain, 12);
    return (
      <div key={kind} className="style-coach">
        <div className="label">{KIND_NAMES[kind]} · from {sd.from}</div>
        <div className="style-name">{sd.name}</div>
        <div className="style-m">
          <div className="bar" role="img" aria-label={`Mastery ${Math.round(m)}, about ${Math.round(ahead)} in twelve weeks of this plan`}>
            <i style={{ width: `${ahead}%`, background: "var(--win)" }} />
            <i style={{ width: `${m}%`, background: "var(--ink)" }} />
          </div>
          <span><b className="num">{Math.round(m)}</b> {masteryName(m)}</span>
        </div>
        <p className="tiny" style={{ margin: "6px 0 0" }}>
          {gain > 0.005 ? <><b className="good">+{gain.toFixed(2)}</b> a week · about <b>{Math.round(ahead)}</b> in twelve weeks</> : <span className="warn">No session this week builds it.</span>}
        </p>
        <div className="coach-line">
          <span>{KIND_COACH[kind]}{own ? " (yours)" : ""}</span>
          <b className="num">{q}</b>
        </div>
        <p className="tiny dim" style={{ margin: "4px 0 0" }}>Built in {best.join(" and ")} sessions.</p>
        <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setPicking(picking === kind ? null : kind)} aria-expanded={picking === kind}>{picking === kind ? "Keep this style" : "Change style"}</button>
      </div>
    );
  };
  const options = picking ? KIND_STYLES[picking].map((x) => ({ x: FIGHT_STYLES[x], fit: styleFit(f.attrs, x) })).sort((a, b) => b.fit - a.fit) : [];
  const cur = picking ? slotOf(st, picking).id : null;
  return (
    <Panel title="Style coaching" hint="The week's sessions build all three styles at once, each with its own coach: boxing, kickboxing and Muay Thai the striking, wrestling the wrestling, jiu-jitsu the grappling. Fights teach them too, most of all the side of the game that won.">
      <div className="style-trio">{STYLE_KINDS.map(card)}</div>
      {picking && (
        <div style={{ marginTop: 14 }}>
          <div className="label" style={{ marginBottom: 6 }}>Pick a {KIND_NAMES[picking].toLowerCase()} style · fit with {f.surname}'s attributes</div>
          <div className="style-pick">
            {options.map(({ x, fit }) => {
              const on = cur === x.id;
              const back = st.known?.[x.id];
              return (
                <button key={x.id} className={`style-opt${on ? " on" : ""}`} disabled={on} onClick={() => choose(x.id)}>
                  <span className="n">{x.name} <span className="small dim">· {x.from}</span>{x.arts.includes(f.base) ? <span className="badge info" style={{ marginLeft: 6 }}>Background</span> : null}{back !== undefined ? <span className="badge" style={{ marginLeft: 6 }}>Known: {Math.round(back)}</span> : null}{on ? <span className="badge gold" style={{ marginLeft: 6 }}>Current</span> : null}</span>
                  <span className="fit">fit {fit}%</span>
                  <span className="d">{x.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}

/** The fighter's own people, in a line: who, what they cost, and the Team page for the rest. */
export function StaffPanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  if (!fc || w.career.mode !== "fighter") return null;
  const roles = STAFF_ROLES.filter((r) => fc.team?.[r.id]);
  const weekly = roles.reduce((a, r) => a + wageOf(fc.team?.[r.id] ?? 0, fc.staff?.[r.id]), 0);
  return (
    <Panel title="Your own team" hint={weekly ? `${money(weekly)} a week` : "On top of the gym's coaches"} acts={<button className="btn sm" onClick={() => go("/team")}>Team</button>}>
      <p className="small" style={{ margin: 0 }}>
        {roles.length
          ? roles.map((r) => { const p = fc.staff?.[r.id]; return `${r.name}${p ? `: ${p.first} ${p.last}` : ""}`; }).join(" · ")
          : "Nobody of your own: the gym's coaches run every session. Hire coaches, an S&C coach and a nutritionist on the Team page."}
      </p>
    </Panel>
  );
}