// The game plan: how good it is as the answer, with the head coach's read beside it; a line that stays
// in sight with what 200 fights with this plan come to; and the instructions in two halves, on the
// feet and on the mat, each beside the battle it decides. Every instruction says what it does.
// The corner uses the same instructions between rounds (PlanEditor).

import { lowerStart } from "../../core/util";
import type { ReactNode } from "react";
import type { Fighter, World } from "../../model/types";
import { FIGHT_STYLES } from "../../data/fightstyles";
import { PROMOTIONS } from "../../data/promotions";
import {
  BOTTOM_TEXT, DEF_TEXT, PRESETS, SCALE_TEXT, STYLE_BOTTOM, STYLE_DESC, STYLE_NAMES, STYLE_TD, STYLE_TOP, TAKEDOWN_TEXT, TARGET_DESC, TARGET_TEXT, TOP_TEXT, preset, styleGround, suggestPlan,
  type BottomMode, type DefMode, type FightPlan, type PlanStyle, type Target, type TopMode,
} from "../../engine/plan";
import { fitScore, fitWord, planFactors, tellFactors, TELLS, tellsOf, type PlanFactor } from "../../engine/planfit";
import { bestRange, craftWords, edgesFor, planRange, rangeEdges, rangeSide, RANGE_NAMES } from "../../engine/range";
import { wordsFor } from "../../career/clientwords";
import { coachRead, goesAgainst, planOnRead, SURE_SAY } from "../../career/coachread";
import { assists, difficultyOf } from "../../career/difficulty";
import { habitWords, predictability, sharpOf, sharpWord } from "../../career/intel";
import { believedTells } from "../../career/scout";
import { headCoachOf } from "../../career/staff";
import { fightStyle, traitsOf } from "../../world/fightstyle";
import { changed } from "../../state/store";
import { Fig } from "../art";
import { Panel, Seg } from "../components";
import { aboutThem, forSex } from "../filmroom";
import { Flow } from "../flow";
import { GroundBattle } from "../ground";
import { GuideMark } from "../guide";
import { Icons } from "../icons";
import { RangeBattle } from "../range";
import { NextUp, Stage, type StageText } from "../stage";
import { StylePlan } from "../stylematch";
import { voiceOf } from "../voice";
import type { FightTabProps } from "./opponent";
import { FIGHTS, useFightRead, type FightRead } from "./read";

// ---------- the instructions ----------

type Scale = "tempo" | "risk" | "range" | "kicks" | "counter" | "clinch";

/** What each step of a scale does in the fight (engine/plan.ts dialsOf, engine/sim.ts RISK). */
const DOES: Record<Scale, string[]> = {
  tempo: ["About a quarter less thrown: fresh late, but the judges notice.", "A little less thrown, and breath kept for later.", "The usual pace.", "About an eighth more thrown. It costs breath.", "About a quarter more thrown, walking forward. It empties somebody's tank."],
  risk: ["About 7% less power, and 11% harder to hit.", "A little less power, a little harder to hit.", "Power when it's there.", "About 4% more power, and 5% easier to hit.", "About 7% more power, and 11% easier to hit: overhands, fewer jabs."],
  range: ["Kicking range: the jab, the teep, long arms.", "In and out, from the outside.", "Wherever the fight goes.", "Close: hooks and body shots.", "In the pocket: elbows and uppercuts, where long arms get jammed."],
  kicks: ["Hardly a kick thrown.", "About one strike in six is a kick.", "About one strike in four is a kick.", "More than a third are kicks.", "About half are kicks. A caught one can end up on the mat."],
  counter: ["Always first, never waiting.", "First, more often than not.", "Some of each.", "Waits for the mistakes.", "Only answers: quiet rounds, if nobody comes."],
  clinch: ["Stays out of it, and breaks at once.", "Breaks it when it comes.", "Takes it as it comes.", "Ties up when it's there.", "Goes looking for it: knees, elbows, the fence."],
};
const TD_DOES = [
  "Never means never: no shots, throws or sweeps off a caught kick, whatever the corner or instinct says. Only a call from the corner to take it down changes that.",
  "A shot now and then, when it's handed over.",
  "When the moment is there.",
  "About twice as many shots as “when open”. The stuffed ones cost breath.",
  "About three times as many as “when open”. The stuffed ones cost breath.",
];
const TOP_WHAT: Record<TopMode, string> = {
  gnp: "Sits up and hits: more damage, a looser hold.",
  balanced: "Takes what's there.",
  control: "Stays heavy: hard to get up from under, little damage.",
  subs: "Goes for the neck and the arms: more taps, and positions lost when they fail.",
};
const BOTTOM_WHAT: Record<BottomMode, string> = {
  getup: "Straight back up: nothing tried from underneath, the neck and the back looked after. It costs breath.",
  balanced: "Up when it's there, a submission when it's there.",
  guard: "Stays and works for submissions and sweeps, and spends longer underneath.",
};
const DEF_WHAT: Record<DefMode, string> = {
  normal: "Nothing special to guard against.",
  tdd: "Ready for the shot: harder to take down.",
  guard: "Hands high: about 16% fewer head shots land, a few more to the body.",
  move: "On the move: harder to hit, harder to pin on the fence.",
};

/** What a style does on top and underneath, for the notes. */
const TOP_DOES: Record<TopMode, string> = { gnp: "grounds and pounds", balanced: "mixes it up", control: "holds position", subs: "hunts submissions" };
const BOTTOM_DOES: Record<BottomMode, string> = { getup: "gets straight up", balanced: "mixes it up", guard: "works the guard" };

/**
 * The fighter's own way on the mat: the takedowns the wrestling style looks for, and what the
 * grappling style does on top and underneath (a rider holds, a ground-and-pounder hits, a submission
 * hunter with raw submissions mixes it up until they're sharper). Each comes with the style that decides it.
 */
function styleWay(me: Fighter) {
  const st = fightStyle(me);
  const g = styleGround(st, me.attrs);
  const topBy = (g.top === "gnp" && st.w === "pounder") || (g.top === "control" && st.w === "rider" && STYLE_TOP[st.g] !== "control") ? st.w : st.g;
  const raw = STYLE_TOP[st.g] === "subs" && g.top !== "subs" && topBy === st.g;
  return {
    td: Math.floor(STYLE_TD[st.w]),
    tdBy: FIGHT_STYLES[st.w].name,
    top: g.top,
    topText: `${FIGHT_STYLES[topBy].name} ${TOP_DOES[g.top]}${raw ? " until the submissions are sharper" : ""}`,
    bottom: g.bottom,
    bottomText: `${FIGHT_STYLES[g.bottom !== STYLE_BOTTOM[st.g] ? st.w : st.g].name} ${BOTTOM_DOES[g.bottom]}`,
  };
}

/** The style's own choice under an instruction: quiet when the plan follows it or only leans another way, a warning when it goes the opposite way. */
function WayNote({ text, ok }: { text: string; ok: boolean }) {
  return (
    <span className={`plan-way${ok ? "" : " off"}`} title={ok ? "What the fighter's style would choose" : "The plan's call still goes, but the style's habits pull the other way"}>
      <i aria-hidden="true" />
      {text}{ok ? "" : ": against the style"}
    </span>
  );
}

/** One instruction: its name, the choices, what the chosen one does, and the style's own way. */
function Order({ name, does, way, children }: { name: string; does: ReactNode; way?: ReactNode; children: ReactNode }) {
  return (
    <div className="gp-o">
      <span className="gp-n">{name}</span>
      {children}
      <p><span>{does}</span>{way}</p>
    </div>
  );
}

const STEPS = [-2, -1, 0, 1, 2];

interface EditProps { plan: FightPlan; onChange: (p: FightPlan) => void; me?: Fighter }

const scaleOrder = (name: string, key: Scale, plan: FightPlan, set: (p: FightPlan) => void) => (
  <Order key={key} name={name} does={DOES[key][plan[key] + 2]}>
    <Seg className="steps5" value={plan[key]} onChange={(v) => set({ ...plan, [key]: v })} options={STEPS.map((v) => ({ v, label: SCALE_TEXT[key][v + 2] }))} />
  </Order>
);

/** On the feet: the pace, the distance, what's thrown and at what, and what's guarded. */
export function FeetOrders({ plan, onChange: set }: EditProps) {
  return (
    <div className="gp-list">
      {scaleOrder("Tempo", "tempo", plan, set)}
      {scaleOrder("Range", "range", plan, set)}
      {scaleOrder("Risk", "risk", plan, set)}
      {scaleOrder("Kicks", "kicks", plan, set)}
      {scaleOrder("Lead or counter", "counter", plan, set)}
      <Order name="Target" does={TARGET_DESC[plan.target]}>
        <Seg<Target> className="six" value={plan.target} onChange={(v) => set({ ...plan, target: v })} options={(Object.keys(TARGET_TEXT) as Target[]).map((k) => ({ v: k, label: TARGET_TEXT[k] }))} />
      </Order>
      <Order name="Defence" does={DEF_WHAT[plan.defense]}>
        <Seg<DefMode> value={plan.defense} onChange={(v) => set({ ...plan, defense: v })} options={(Object.keys(DEF_TEXT) as DefMode[]).map((k) => ({ v: k, label: DEF_TEXT[k] }))} />
      </Order>
      <Order name="When they're hurt" does={plan.finish ? "Goes for the finish: swarms, and spends what's left." : "Stays with the plan: picks the shots, keeps the breath."}>
        <Seg value={plan.finish} onChange={(v) => set({ ...plan, finish: v })} options={[{ v: true, label: "Go for the finish" }, { v: false, label: "Stay patient" }]} />
      </Order>
    </div>
  );
}

/** The clinch and the ground: getting it there, and what to do in it. */
export function MatOrders({ plan, onChange: set, me }: EditProps) {
  const way = me ? styleWay(me) : null;
  return (
    <div className="gp-list">
      <Order name="Takedowns" does={TD_DOES[plan.takedowns]} way={way && <WayNote text={`${way.tdBy}: ${TAKEDOWN_TEXT[way.td].toLowerCase()}`} ok={Math.abs(plan.takedowns - way.td) <= 1} />}>
        <Seg className="steps5" value={plan.takedowns} onChange={(v) => set({ ...plan, takedowns: v })} options={TAKEDOWN_TEXT.map((label, v) => ({ v, label }))} mark={way?.td} markTitle={way ? `${way.tdBy}'s own way` : undefined} />
      </Order>
      {scaleOrder("Clinch", "clinch", plan, set)}
      <Order name="The fence" does={plan.cage ? "Walks them onto it, and works there." : "Fights in the open."}>
        <Seg value={plan.cage} onChange={(v) => set({ ...plan, cage: v })} options={[{ v: true, label: "Press them against it" }, { v: false, label: "Stay off it" }]} />
      </Order>
      <Order name="On top" does={TOP_WHAT[plan.top]} way={way && <WayNote text={way.topText} ok={plan.top === way.top || plan.top === "balanced" || way.top === "balanced"} />}>
        <Seg<TopMode> value={plan.top} onChange={(v) => set({ ...plan, top: v })} options={(Object.keys(TOP_TEXT) as TopMode[]).map((k) => ({ v: k, label: TOP_TEXT[k] }))} mark={way?.top} markTitle={way?.topText} />
      </Order>
      <Order name="On the bottom" does={BOTTOM_WHAT[plan.bottom]} way={way && <WayNote text={way.bottomText} ok={plan.bottom === way.bottom || plan.bottom === "balanced" || way.bottom === "balanced"} />}>
        <Seg<BottomMode> value={plan.bottom} onChange={(v) => set({ ...plan, bottom: v })} options={(Object.keys(BOTTOM_TEXT) as BottomMode[]).map((k) => ({ v: k, label: BOTTOM_TEXT[k] }))} mark={way?.bottom} markTitle={way?.bottomText} />
      </Order>
    </div>
  );
}

/** Twelve ways to start: one sets every instruction, and they're all yours to change after. */
export function Presets({ plan, onChange, small }: { plan: FightPlan; onChange: (p: FightPlan) => void; small?: boolean }) {
  return small ? (
    <label className="gp-start">
      <span className="gp-n">Start from</span>
      <select className="input" value={plan.style} onChange={(e) => onChange(preset(e.target.value as PlanStyle))}>
        {(Object.keys(PRESETS) as PlanStyle[]).map((s) => <option key={s} value={s}>{STYLE_NAMES[s]}</option>)}
      </select>
      <span>{STYLE_DESC[plan.style]}</span>
    </label>
  ) : (
    <ul className="gp-pre">
      {(Object.keys(PRESETS) as PlanStyle[]).map((s) => (
        <li key={s}>
          <button type="button" className={plan.style === s ? "on" : undefined} aria-pressed={plan.style === s} onClick={() => onChange(preset(s))}>
            <b>{STYLE_NAMES[s]}</b>
            <span>{STYLE_DESC[s]}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A plan read back in one breath: its name, what it means, and every order that isn't the ordinary one. */
export function PlanShort({ plan }: { plan: FightPlan }) {
  const dial = (key: Scale, k: string) => (plan[key] ? [[k, SCALE_TEXT[key][plan[key] + 2]] as const] : []);
  const set: (readonly [string, string])[] = [
    ...dial("tempo", "Tempo"),
    ...dial("range", "Range"),
    ...dial("risk", "Risk"),
    ...dial("kicks", "Kicks"),
    ...dial("counter", "Lead or counter"),
    ["Target", TARGET_TEXT[plan.target]],
    ["Takedowns", TAKEDOWN_TEXT[plan.takedowns]],
    ...dial("clinch", "Clinch"),
    ...(plan.defense !== "normal" ? [["Defence", DEF_TEXT[plan.defense]] as const] : []),
    ...(plan.top !== "balanced" ? [["On top", TOP_TEXT[plan.top]] as const] : []),
    ...(plan.bottom !== "balanced" ? [["On the bottom", BOTTOM_TEXT[plan.bottom]] as const] : []),
  ];
  return (
    <>
      <p><b>{STYLE_NAMES[plan.style]}.</b> {STYLE_DESC[plan.style]}</p>
      <dl className="gp-short">{set.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </>
  );
}

/** The whole plan in one panel: the corner's, between rounds. */
export function PlanEditor({ plan, onChange, suggest, me }: { plan: FightPlan; onChange: (p: FightPlan) => void; suggest?: () => FightPlan; me?: Fighter }) {
  return (
    <Panel title="Game plan" acts={suggest && <button className="btn sm" onClick={() => onChange(suggest())}>Coach's suggestion</button>}>
      <Presets plan={plan} onChange={onChange} small />
      <div className="gp-two">
        <FeetOrders plan={plan} onChange={onChange} me={me} />
        <MatOrders plan={plan} onChange={onChange} me={me} />
      </div>
    </Panel>
  );
}

// ---------- what the coaches say ----------

interface Note { t: string; good: boolean; /** The factors that already say it (engine/planfit.ts). */ like?: string }

/** What the coaches see in the plan beyond its fit: the numbers behind the shot, the distance, the pace, the reader of patterns. */
function advice(w: World, plan: FightPlan, me: Fighter, opp: Fighter): Note[] {
  const out: Note[] = [];
  const wrestle = (me.attrs.takedowns + me.attrs.clinchControl) / 2 - opp.attrs.tdd;
  if (plan.takedowns >= 3 && wrestle < -2) out.push({ t: `${opp.surname}'s takedown defence (${Math.round(opp.attrs.tdd)}) will stuff a lot of shots.`, good: false, like: "td" });
  if (plan.takedowns >= 3 && wrestle > 2) out.push({ t: `Your wrestling is well ahead of ${opp.surname}'s defence: the shot is there.`, good: true, like: "td" });
  if (plan.range >= 1 && opp.attrs.power > 15 && opp.attrs.boxing > 13) out.push({ t: `In the pocket with a puncher like ${opp.surname} is dangerous.`, good: false, like: "pocket" });
  // The range battle: where the plan takes the fight, against where the edge is.
  const edge = rangeEdges(rangeSide(me), rangeSide(opp));
  const best = bestRange(edge);
  const at = planRange(plan.range, me.reach - opp.reach, !!plan.inside);
  const where = (r: "long" | "mid" | "inside") => (r === "inside" ? "inside" : r === "mid" ? "at boxing range" : "at long range");
  if (at === best && edge[at] >= 0.05) {
    const tools = craftWords(me, at);
    out.push({ t: `The plan fights ${where(at)}, where the edge is yours: +${Math.round(edge[at] * 100)}%${tools.length ? ` (${tools.join(" and ")})` : me.reach - opp.reach >= 2 && at === "long" ? ` (${me.reach - opp.reach}" more reach)` : ""}.`, good: true });
  } else if (at !== best && edge[at] <= -0.03) {
    out.push({ t: `${where(at).replace(/^./, (c) => c.toUpperCase())} is ${opp.surname}'s range (${Math.round(-edge[at] * 100)}% less accurate there): ${RANGE_NAMES[best].toLowerCase()} suits you better.`, good: false });
  }
  if (plan.tempo >= 1 && me.attrs.cardio < 11) out.push({ t: "A high pace with your cardio could empty the tank by round three.", good: false, like: "pace-bad" });
  if (plan.tempo >= 1 && opp.attrs.cardio < 10 && me.attrs.cardio > 13) out.push({ t: `${opp.surname} fades: pace will break them late.`, good: true, like: "pace-good" });
  if (plan.target === "legs" && opp.tech.checkKicks) out.push({ t: `${opp.surname} checks kicks: the legs are a hard target.`, good: false, like: "legs-bad" });
  // How the opponent defends: a fighter who reads patterns punishes a one-target plan.
  const reads = opp.attrs.fightIQ >= 15 || traitsOf(opp).read > 0.3;
  if (reads && (plan.target === "legs" || plan.target === "body" || plan.target === "head"))
    out.push({ t: `${opp.surname} reads patterns quickly (${lowerStart(FIGHT_STYLES[fightStyle(opp).s].name)}, fight IQ ${Math.round(opp.attrs.fightIQ)}): one target all night will get covered. Mix it up or find the opening.`, good: false });
  if ((plan.target === "mix" || plan.target === "opening") && reads) out.push({ t: `Good against ${opp.surname}: a defence that adapts has to keep guessing.`, good: true });
  if (plan.target === "legs" && opp.attrs.toughness < 11 && !opp.tech.checkKicks) out.push({ t: `${opp.surname} doesn't check kicks and the legs aren't durable: chop them early, before the guard comes down to them.`, good: true, like: "legs-good" });
  if (plan.target === "body" && opp.attrs.cardio < 11) out.push({ t: `${opp.surname}'s gas tank is the weak point: body shots will empty it.`, good: true, like: "body-good" });
  if (plan.top === "subs" && me.attrs.subs < 11) out.push({ t: "Hunting submissions without the skills gives up position.", good: false, like: "subs-bad" });
  if (plan.bottom === "guard" && opp.attrs.groundStrikes > 15) out.push({ t: `On your back under ${opp.surname}'s ground and pound is a bad place to be.`, good: false, like: "guard-bad" });
  if (plan.risk >= 1 && opp.attrs.counters > 15) out.push({ t: `${opp.surname} counters well: big swings get punished.`, good: false });
  if (plan.risk >= 1 && opp.attrs.chin < 10) out.push({ t: `${opp.surname}'s chin has cracked before: power shots could end it.`, good: true, like: "head-good" });
  const say = wordsFor(w, me);
  return out.map((n) => ({ ...n, t: say(n.t) }));
}

/** For the plan and against it, once each: the fit's reasons as the camp believes them, then what the numbers add. */
function Coaches({ w, f, opp, plan, factors }: { w: World; f: Fighter; opp: Fighter; plan: FightPlan; factors: PlanFactor[] }) {
  const d = difficultyOf(w);
  const list = d !== "veryhard" ? [...factors.filter((x) => x.good).slice(0, 4), ...factors.filter((x) => !x.good).slice(0, 4)] : [];
  const more = assists(w).suggest ? advice(w, plan, f, opp).filter((n) => !n.like || !list.some((x) => x.id.startsWith(n.like!))) : [];
  const all = [...list.map((x) => ({ good: x.good, t: aboutThem(w, f, opp, x.text) })), ...more];
  const col = (good: boolean, empty: string) => {
    const xs = all.filter((x) => x.good === good);
    return (
      <div>
        <h4 className={good ? "good" : "bad"}>{good ? "For it" : "Against it"}</h4>
        {xs.length ? <ul className="op-say">{xs.map((x) => <li key={x.t} className={good ? "good" : "warn"}>{good ? <Icons.check /> : <Icons.alert />}<span>{x.t}</span></li>)}</ul> : <p className="dim">{empty}</p>}
      </div>
    );
  };
  return (
    <Panel title={forSex("The plan against him", opp)} hint={d === "easy" || d === "normal" ? "The coaches' read, with all they know" : d === "hard" ? "The coaches' read, from what you've found" : "A feeling: on Very hard the numbers are yours to read"}>
      {d === "veryhard" ? null : <div className="gp-say">{col(true, "Nothing in it goes after a weakness yet.")}{col(false, "No big concerns.")}</div>}
      <p className="tiny dim">A plan built for the opponent wins fights a style alone won't. The camp drills it week by week; a big change (another style, the wrestling turned round, a new target) costs much of that, most of all in fight week.</p>
    </Panel>
  );
}

/** What the other camp can see on your tape: how readable the plans have been, and the habits. */
function YourTape({ w, f, opp }: { w: World; f: Fighter; opp: Fighter }) {
  if (!assists(w).aiPrep) return null;
  const fc = w.career.fc[f.id];
  const pred = predictability(fc?.planLog);
  const seen = tellsOf(f);
  return (
    <Panel title={wordsFor(w, f)("What they see on your tape")} hint={`${opp.surname}'s camp watches too`}>
      <p><b className={pred >= 0.6 ? "bad" : pred >= 0.4 ? "warn" : ""}>{fc?.planLog?.length ? `${Math.round(pred * 100)}% predictable` : "No fights on tape"}</b>. {habitWords(fc?.planLog)}{pred >= 0.45 ? ` ${opp.surname}'s camp has watched it and is preparing for it: change things up.` : ""}</p>
      {seen.length > 0 && <p>What they can find on {f.surname}: {forSex(seen.map((t) => TELLS[t].text).join("; "), f)}.</p>}
    </Panel>
  );
}

// ---------- the line that stays ----------

const pc = (n: number, of: number) => `${Math.round((n / Math.max(1, of)) * 100)}%`;

/** 200 fights with this plan in one bar: the wins by how they came, then the losses. */
function Outlook({ f, opp, fit, tone, read, busy, odds }: { f: Fighter; opp: Fighter; fit: string; tone: string; read: FightRead | null; busy: boolean; odds: boolean }) {
  const parts = read
    ? ([
        ["a ko", read.me.ko, `${f.surname} by KO or TKO`, "KO"],
        ["a sub", read.me.sub, `${f.surname} by submission`, "Sub"],
        ["a dec", read.me.dec, `${f.surname} by decision`, "Dec"],
        ["b dec", read.opp.dec, `${opp.surname} by decision`, "Dec"],
        ["b sub", read.opp.sub, `${opp.surname} by submission`, "Sub"],
        ["b ko", read.opp.ko, `${opp.surname} by KO or TKO`, "KO"],
      ] as [string, number, string, string][])
    : [];
  return (
    <section className={`gp-out${busy ? " counting" : ""}`} aria-live="polite" aria-busy={busy}>
      <div className="wrap">
        <p className="gp-fit"><b className={tone}>{fit}</b></p>
        {odds && (
          <>
            <p className="gp-win"><b>{read ? pc(read.me.win, read.n) : "…"}</b><span>to win</span></p>
            <div className="gp-bar" role="img" aria-label={parts.map(([, n, t]) => `${t}: ${pc(n, read!.n)}`).join("; ")}>
              {parts.map(([c, n, t, s]) => n > 0 && <i key={c} className={c} style={{ flexGrow: n }} title={`${t}: ${pc(n, read!.n)}`}><span>{s} <b>{pc(n, read!.n)}</b></span></i>)}
            </div>
            <p className="gp-note">{busy ? (read ? "Playing it again…" : `Playing it ${FIGHTS} times…`) : `${FIGHTS} fights played with this plan`}</p>
          </>
        )}
      </div>
    </section>
  );
}

// ---------- the page ----------

function planStage({ w, f, opp, b, camp, onPlan, first, lead }: FightTabProps): StageText {
  const say = wordsFor(w, f);
  const r = coachRead(w, f, b);
  const hc = headCoachOf(w, f);
  const fc = w.career.fc[f.id];
  const rec = hc.own ? hc.own.reads : fc?.gymReads && fc.gymReads.gym === f.gym ? fc.gymReads : undefined;
  const against = r ? goesAgainst(camp.plan, r.key) : false;
  // Already built on it: planning around it again would change nothing.
  const built = r ? JSON.stringify(planOnRead(camp.plan, r.key)) === JSON.stringify(camp.plan) : false;
  const sharp = sharpOf(camp);
  const pick = camp.pick ? FIGHT_STYLES[camp.pick].name : null;
  const coach = w.career.mode === "manager" ? "The head coach" : voiceOf(w, "Head coach").name;
  return {
    eyebrow: (
      <>
        {lead}
        <span>The plan against {opp.surname}</span>
        {pick && <span className="tag">Back to {pick} for this one</span>}
      </>
    ),
    title: STYLE_NAMES[camp.plan.style],
    say: STYLE_DESC[camp.plan.style],
    figs: (
      <>
        <Fig n={sharpWord(sharp)} k={`${Math.round(sharp * 100)}% drilled`} />
        <Fig n={TAKEDOWN_TEXT[camp.plan.takedowns]} k="Takedowns" />
        <Fig n={TARGET_TEXT[camp.plan.target]} k="Target" />
      </>
    ),
    right:
      first ??
      (r ? (
        <NextUp
          k={<><b>{coach}</b> reads the fight{rec && rec.right + rec.wrong > 0 ? ` · ${rec.right} right, ${rec.wrong} wrong so far` : ""}</>}
          acts={
            <GuideMark at="plan" value={camp.plan}>
              <button className="btn primary" disabled={built} onClick={() => onPlan(planOnRead(camp.plan, r.key))}>{built ? "The plan is built on it" : "Plan around it"}</button>
            </GuideMark>
          }
        >
          <p className="cp-say">{SURE_SAY[r.sure]}: {forSex(r.says, opp)}</p>
          <p className={against ? "warn" : undefined}>{against ? say(`Your plan goes against it: ${r.short}.`) : "Coaches misread fights too: the better the coach's Tactics, the less often."}</p>
        </NextUp>
      ) : undefined),
  };
}

export function PlanTab(p: FightTabProps) {
  const { w, f, opp, b, camp, onPlan } = p;
  const am = PROMOTIONS[b.promo].tier === "amateur";
  const odds = assists(w).odds;
  const { read, busy } = useFightRead(w, b, f);
  // The habits as the camp believes them (the report's, true or not): the fit on screen is the camp's read, the fight the truth.
  const factors: PlanFactor[] = [...tellFactors(camp.plan, believedTells(w, f, opp, b)), ...planFactors(camp.plan, f.attrs, opp.attrs)];
  const s = fitScore(factors);
  const fit = forSex(fitWord(s), opp);
  const tone = s >= 0.25 ? "good" : s <= -0.1 ? "bad" : "";
  const suggest = assists(w).suggest ? () => suggestPlan(f.attrs, opp.attrs, f.reach - opp.reach, edgesFor(f, opp, am), { me: fightStyle(f), opp: fightStyle(opp) }) : undefined;
  return (
    <>
      <Stage size="sm" {...planStage(p)} />
      <Outlook f={f} opp={opp} fit={fit} tone={tone} read={read} busy={busy} odds={odds} />
      <div className="wrap page-body stack">
        <Panel title="Start from" hint="A style sets every instruction below; change any of them after" acts={suggest && <button className="btn sm" onClick={() => onPlan(suggest())}>Coach's suggestion</button>}>
          <Presets plan={camp.plan} onChange={onPlan} />
        </Panel>
        <section className="gp-half">
          <Panel title="On the feet"><FeetOrders plan={camp.plan} onChange={onPlan} me={f} /></Panel>
          <div className="stack">
            <Panel title="The range battle" hint="Where each one is at their best, and the edge there"><RangeBattle me={f} opp={opp} plan={camp.plan} onPlan={onPlan} am={am} /></Panel>
            <StylePlan me={f} opp={opp} plan={camp.plan} onPlan={onPlan} pick={camp.pick} onPick={(id) => { camp.pick = id; changed(); }} />
          </div>
        </section>
        <section className="gp-half">
          <Panel title="The clinch and the ground"><MatOrders plan={camp.plan} onChange={onPlan} me={f} /></Panel>
          <Panel title="The ground battle" hint={`Takedowns, top time and submissions over ${FIGHTS} fights with this plan`}><GroundBattle me={f} opp={opp} plan={camp.plan} read={read} busy={busy} /></Panel>
        </section>
        <Flow min={420} max={2}>
          <Coaches w={w} f={f} opp={opp} plan={camp.plan} factors={factors} />
          <YourTape w={w} f={f} opp={opp} />
        </Flow>
      </div>
    </>
  );
}
