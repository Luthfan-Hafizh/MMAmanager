import { InjuryCard } from "../advice";
import { Fragment, useEffect, useMemo, useState } from "react";
import { pushAmbience } from "../../state/sound";
import { ATTR_INFO, type AttrKey } from "../../model/attributes";
import type { Fighter, FighterCareer, SessionId, World } from "../../model/types";
import { INTENSITY_NAMES, SESSIONS, SESSION_IDS, SLOT_NAMES, STYLE_COACH, TEMPLATES, coachQuality, fatigueLabel, neckNote, planPreview, styleSessions, templatePlan, trainingWeek } from "../../career/training";
import { FIGHT_STYLES, KIND_NAMES, KIND_STYLES, STYLE_KINDS, masteryName, slotOf, styleFit, type StyleId, type StyleKind } from "../../data/fightstyles";
import { fightStyle, switchStyle } from "../../world/fightstyle";
import { Rng } from "../../core/rng";
import { MASTERY_NAMES, TECHNIQUES, TECH_IDS, type TechId } from "../../data/techniques";
import { changed, useWorld, toast } from "../../state/store";
import { go } from "../router";
import { confirmBox, Empty, FighterLink, Panel, ScrollRow, Seg } from "../components";
import { fullName } from "../../world/core";
import { GymPanel, WeightPanel } from "./Moves";
import { STAFF_ROLES, STAFF_TIERS, wageOf, hireStaff, fireStaff, coachFor } from "../../career/staff";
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
  const preview = useMemo(() => (f && fc ? planPreview(w, f, fc.plan) : null), [w, f, fc, fc?.plan, w.day]);
  if (!f || !fc) return <Empty title="No fighter to train">{w.career.mode === "manager" ? "Sign clients from Scouting to plan their training." : "There is no active fighter in this career."}</Empty>;
  const gym = w.gyms[f.gym];
  const setSlot = (i: number, s: SessionId) => {
    fc.plan = { ...fc.plan, week: fc.plan.week.map((x, k) => (k === i ? s : x)), template: "custom" };
    changed();
  };
  const setTemplate = (t: string) => {
    const p = templatePlan(t);
    fc.plan = { ...p, drill: fc.plan.drill, style: fc.plan.style };
    changed();
  };
  const drillable = TECH_IDS.filter((t) => (f.tech[t] ?? 0) < 3);
  const progress = (fc as unknown as { drill?: Partial<Record<TechId, number>> }).drill ?? {};
  const counts = new Map<SessionId, number>();
  for (const s of fc.plan.week) counts.set(s, (counts.get(s) ?? 0) + 1);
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
            <span>In camp for <b>{fullName(w.fighters[w.bouts[camp.bout]?.a === f.id ? w.bouts[camp.bout].b : w.bouts[camp.bout]?.a])}</b>. Hard sparring builds sharpness; taper in the last week so you arrive fresh.</span>
            <div style={{ flex: 1 }} />
            <button className="btn sm" onClick={() => setTemplate("camp")}>Use the camp week</button>
            <button className="btn sm" onClick={() => setTemplate("taper")}>Taper</button>
          </div>
        </div>
      )}
      <div className="c8 stack">
        <Panel
          title="The week"
          hint="Ten sessions, Monday to Friday"
          acts={
            <select className="input" aria-label="Training week template" value={TEMPLATES.some((t) => t.id === fc.plan.template) ? fc.plan.template : ""} onChange={(e) => e.target.value && setTemplate(e.target.value)}>
              <option value="">Custom week</option>
              {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          }
        >
          <ScrollRow className="week" label="The training week">
            <div />
            {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => <div key={d} className="hd">{d}</div>)}
            {[0, 1].map((half) => (
              <Fragment key={half}>
                <div className="lab">{half === 0 ? "Morning" : "Evening"}</div>
                {[0, 1, 2, 3, 4].map((day) => {
                  const i = day * 2 + half;
                  const s = fc.plan.week[i];
                  const off = fc.dayJob && i >= 6;
                  return (
                    <div className="slot" key={i} title={SLOT_NAMES[i]}>
                      <select aria-label={`${SLOT_NAMES[i]} session`} value={s} disabled={off} onChange={(e) => setSlot(i, e.target.value as SessionId)} style={{ borderTopColor: off ? "var(--line)" : SESSIONS[s].color, opacity: off ? 0.45 : 1 }}>
                        {SESSION_IDS.map((x) => <option key={x} value={x}>{SESSIONS[x].name}</option>)}
                      </select>
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </ScrollRow>
          {fc.dayJob && <p className="small warn" style={{ marginTop: 10 }}>The day job takes Thursday and Friday: those sessions are lost.</p>}
          <hr className="sep" />
          <div className="row">
            <span className="small dim">Intensity</span>
            <Seg value={fc.plan.intensity} onChange={(v) => { fc.plan = { ...fc.plan, intensity: v }; changed(); }} options={INTENSITY_NAMES.map((n, i) => ({ v: i as 0 | 1 | 2, label: n }))} />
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
                    <td className="small muted">{(Object.keys(d.attrs) as AttrKey[]).map((k) => `${ATTR_INFO[k].name}${d.how?.[k] ? ` (${d.how[k]})` : ""}`).join(", ") || (s === "drilling" ? "The technique you drill" : "Recovery")}</td>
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
        <Panel title="Technique to drill">
          <select className="input" aria-label="Technique to drill" style={{ width: "100%" }} value={fc.plan.drill ?? ""} onChange={(e) => { fc.plan = { ...fc.plan, drill: (e.target.value || null) as TechId | null }; changed(); }}>
            <option value="">Nothing in particular</option>
            {drillable.map((t) => (
              <option key={t} value={t}>{TECHNIQUES[t].name} ({MASTERY_NAMES[f.tech[t] ?? 0].toLowerCase()})</option>
            ))}
          </select>
          {fc.plan.drill && (
            <div style={{ marginTop: 10 }}>
              <p className="small muted">{TECHNIQUES[fc.plan.drill].desc}</p>
              <div className="spread small"><span className="dim">To the next level</span><b>{Math.round((progress[fc.plan.drill] ?? 0) * 100)}%</b></div>
              <div className="bar thin"><i style={{ width: `${(progress[fc.plan.drill] ?? 0) * 100}%` }} /></div>
              <p className="tiny dim" style={{ marginTop: 6 }}>Drilling sessions do most of the work; every fighting session adds a little. Typical: {TECHNIQUES[fc.plan.drill].weeks} weeks a level with two drilling sessions.</p>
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

/** The fighter's own coaches and nutritionist, paid by the week. */
export function StaffPanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  if (!fc || w.career.mode !== "fighter") return null;
  const team = fc.team ?? {};
  const weekly = Object.values(team).reduce((a, q) => a + wageOf(q ?? 0), 0);
  return (
    <Panel title="Your own team" hint={weekly ? `${money(weekly)} a week` : "On top of the gym's coaches"}>
      <table className="tbl compact staff">
        <tbody>
          {STAFF_ROLES.map((r) => {
            const q = team[r.id];
            const gymQ = r.id === "nutrition" ? null : coachQuality(w.gyms[f.gym], r.id);
            return (
              <tr key={r.id}>
                <td>
                  <b>{r.name}</b>
                  <div className="tiny dim">{r.what}{gymQ !== null ? ` · the gym's: ${gymQ}` : ""}</div>
                </td>
                <td className="r">
                  {q ? (
                    <span className="row tight" style={{ justifyContent: "flex-end" }}>
                      <span className="small">{STAFF_TIERS.find((t) => t.q === q)?.name} ({q}) · {money(wageOf(q))}/wk</span>
                      <button className="btn sm ghost" onClick={() => { toast(fireStaff(w, f, r.id)); changed(); }}>Let go</button>
                    </span>
                  ) : (
                    <select className="input" value="" aria-label={`Hire a ${r.name.toLowerCase()}`} onChange={(e) => { if (e.target.value) { toast(hireStaff(w, f, r.id, Number(e.target.value)), "good"); changed(); } }}>
                      <option value="">Hire…</option>
                      {STAFF_TIERS.map((t) => <option key={t.q} value={t.q}>{t.name} ({t.q}), {money(t.wage)} a week</option>)}
                    </select>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}
