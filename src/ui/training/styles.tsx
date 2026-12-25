// Styles and moves: the three styles the week's sessions build, each with its own coach and where
// twelve weeks of this plan leave it; changing one, with the same picker the career started with; and
// the moves: what grows this week, the one the drilling goes to, and all that are in the game plan.

import { useEffect, useMemo, useRef, useState } from "react";
import { wordsFor } from "../../career/clientwords";
import { lostSlots } from "../../career/grind";
import { coachFor } from "../../career/staff";
import { coachQuality, SESSIONS, STYLE_COACH, styleSessions, trainingWeek } from "../../career/training";
import { campAdvice } from "../../career/techniques";
import { Rng } from "../../core/rng";
import { listText, lowerStart } from "../../core/util";
import { FIGHT_STYLES, KIND_NAMES, masteryName, slotOf, STYLE_KINDS, styleFit, type StyleId, type StyleKind } from "../../data/fightstyles";
import { TECHNIQUES } from "../../data/techniques";
import type { Fighter, SessionId } from "../../model/types";
import { changed, toast } from "../../state/store";
import { fightStyle, switchStyle } from "../../world/fightstyle";
import { Fig } from "../art";
import { Panel } from "../components";
import { mainStyle } from "../fighter/words";
import { NextUp, type StageText } from "../stage";
import { StylePicker } from "../stylepicker";
import { TechniquesPanel } from "../techpanel";
import type { Trained } from "./week";

/** Who builds each style: the gym's (or the fighter's own) coach for that side of the game. */
const KIND_COACH: Record<StyleKind, string> = { strike: "Striking coach", wrestle: "Wrestling coach", grapple: "Grappling coach" };

/** Mastery after some weeks of the same plan: each week's gain shrinks as the room left does. */
function masteryAhead(m: number, gain: number, weeks: number): number {
  const room0 = 1 - m / 125;
  let v = m;
  for (let k = 0; k < weeks && room0 > 0; k++) v = Math.min(99, v + (gain * (1 - v / 125)) / room0);
  return v;
}

interface Built {
  kind: StyleKind;
  id: StyleId;
  m: number;
  /** What a week of this plan adds, and where twelve of them leave it. */
  gain: number;
  ahead: number;
}

/** What this week's sessions add to each of the three styles. */
export function builtWeek({ w, f, fc }: Pick<Trained, "w" | "f" | "fc">): Built[] {
  const st = fightStyle(f);
  const clone: Fighter = { ...f, attrs: { ...f.attrs }, style: { ...st } };
  // The day job takes its sessions, as it does in the real week.
  const lost = lostSlots(w, f);
  const plan = lost.length ? { ...fc.plan, week: fc.plan.week.map((s, k) => (lost.includes(k) ? ("rest" as SessionId) : s)) } : fc.plan;
  const week = trainingWeek(w, clone, plan, new Rng(1), false).styled;
  return STYLE_KINDS.map((kind) => {
    const { id, m } = slotOf(st, kind);
    const sw = week.find((x) => x.kind === kind);
    const gain = sw ? sw.after - sw.before : 0;
    return { kind, id, m, gain, ahead: masteryAhead(m, gain, 12) };
  });
}

export function stylesStage(p: Trained, built: Built[]): StageText {
  const main = FIGHT_STYLES[mainStyle(p.f)];
  const most = built.slice().sort((a, b) => b.gain - a.gain)[0];
  const idle = built.filter((x) => x.gain <= 0.005);
  const advice = campAdvice(p.w, p.f);
  const drilling = !!advice && p.fc.plan.drill === advice.tech;
  const name = (x: Built) => `the ${lowerStart(FIGHT_STYLES[x.id].name)}`;
  return {
    eyebrow: <><span>{main.from}</span><span>{KIND_NAMES[main.kind]} is the best side of the game</span></>,
    title: main.name,
    who: "On this week's plan",
    say: most.gain > 0.005
      ? `${name(most).replace(/^t/, "T")} grows fastest: ${Math.round(most.m)} now, about ${Math.round(most.ahead)} in twelve weeks.${idle.length ? ` No session builds ${listText(idle.map(name))}.` : ""}`
      : "No session this week builds a style: the boxing, wrestling and jiu-jitsu sessions do.",
    figs: built.map((x) => <Fig key={x.kind} n={Math.round(x.m)} k={<>{KIND_NAMES[x.kind]}: {FIGHT_STYLES[x.id].name}</>} tone={x.id === main.id ? "red" : undefined} />),
    right: advice ? (
      <NextUp
        k={`The coach, for the ${advice.opp.surname} camp`}
        title={drilling ? `Drilling the ${lowerStart(TECHNIQUES[advice.tech].name)}` : `Drill the ${lowerStart(TECHNIQUES[advice.tech].name)}`}
        acts={drilling ? <span className="mini-tag good">The drilling sessions go to it</span> : <button type="button" className="btn sm primary" onClick={() => { p.fc.plan = { ...p.fc.plan, drill: advice.tech }; changed(); }}>Drill it</button>}
      >
        <p>{wordsFor(p.w, p.f)(advice.why)}</p>
      </NextUp>
    ) : (
      <NextUp k="How it's fought"><ul>{main.how.map((x) => <li key={x}>{x}</li>)}</ul></NextUp>
    ),
  };
}

export function StylesTab({ built, ...p }: Trained & { built: Built[] }) {
  const { w, f, fc, runs, preview } = p;
  const st = fightStyle(f);
  const [picking, setPicking] = useState<StyleKind | null>(null);
  const [pick, setPick] = useState<StyleId | null>(null);
  const say = wordsFor(w, f);
  const start = (id: StyleId) => Math.round(st.known?.[id] ?? Math.max(6, Math.min(30, 6 + styleFit(f.attrs, id) * 0.22)));
  // The picker opens under the three cards: on a small screen that is below the fold.
  const picker = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (picking) picker.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [picking]);
  const open = (kind: StyleKind) => {
    setPicking(picking === kind ? null : kind);
    setPick(null);
  };
  const cur = picking ? slotOf(st, picking) : null;
  const known = useMemo(() => Object.fromEntries(Object.entries(st.known ?? {}).map(([k, v]) => [k, Math.round(v as number)])) as Partial<Record<StyleId, number>>, [st.known, w.day]);
  return (
    <div className="stack">
      <Panel title="Style coaching" hint="The week's sessions build all three at once, each with its own coach; fights teach them too">
        <div className="sty">
          {built.map((x) => {
            const sd = FIGHT_STYLES[x.id];
            const best = Object.entries(styleSessions(x.id)).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)).slice(0, 2).map(([s]) => lowerStart(SESSIONS[s as SessionId].name, "Muay"));
            const area = STYLE_COACH[x.kind];
            const q = coachFor(w, f, area, coachQuality);
            return (
              <article key={x.kind} className={picking === x.kind ? "on" : undefined}>
                <p className="sty-k">{KIND_NAMES[x.kind]}, from {sd.from}</p>
                <h4>{sd.name}</h4>
                <div className="fp-master">
                  <b>{Math.round(x.m)}</b>
                  <i role="img" aria-label={`Mastery ${Math.round(x.m)}, about ${Math.round(x.ahead)} in twelve weeks of this plan`}><em className="ahead" style={{ width: `${x.ahead}%` }} /><em style={{ width: `${x.m}%` }} /></i>
                  <span>{masteryName(x.m)}</span>
                </div>
                <p>{x.gain > 0.005 ? <><b className="good">+{x.gain.toFixed(2)}</b> a week: about <b>{Math.round(x.ahead)}</b> in twelve weeks.</> : <span className="warn">No session this week builds it.</span>}</p>
                <p className="muted">{KIND_COACH[x.kind]} <b>{q}</b>{q > coachQuality(w.gyms[f.gym], area) ? ", yours" : ""}. Built in {best.join(" and ")} sessions.</p>
                <button type="button" className="btn sm" onClick={() => open(x.kind)} aria-expanded={picking === x.kind}>{picking === x.kind ? "Keep this style" : "Change style"}</button>
              </article>
            );
          })}
        </div>
        {picking && cur && (
          <div className="sty-pick" ref={picker}>
            <StylePicker kind={picking} art={f.base} value={pick ?? cur.id} attrs={f.attrs} expect={f.attrs} known={known} now={cur.id} onChange={setPick} label={`Pick a ${KIND_NAMES[picking].toLowerCase()} style`} />
            <div className="sty-go">
              {pick && pick !== cur.id ? (
                <>
                  <p>
                    {known[pick] !== undefined ? say(`You go back to the ${lowerStart(FIGHT_STYLES[pick].name)} at ${known[pick]}.`) : say(`You start the ${lowerStart(FIGHT_STYLES[pick].name)} at ${start(pick)}.`)}{" "}
                    The {lowerStart(FIGHT_STYLES[cur.id].name)} ({Math.round(cur.m)}) is kept, in case you come back to it.
                  </p>
                  <button
                    type="button" className="btn primary"
                    onClick={() => {
                      switchStyle(f, pick);
                      toast(`${FIGHT_STYLES[pick].name} from this week on`, "good");
                      setPicking(null);
                      setPick(null);
                      changed();
                    }}
                  >
                    Switch to {FIGHT_STYLES[pick].name}
                  </button>
                </>
              ) : (
                <p>{FIGHT_STYLES[cur.id].name} now, mastery {Math.round(cur.m)}. Pick another to see what it brings and where it would start.</p>
              )}
            </div>
          </div>
        )}
      </Panel>
      <TechniquesPanel w={w} f={f} fc={fc} plan={runs} techs={preview.techs} growthMul={preview.growthMul} />
    </div>
  );
}
