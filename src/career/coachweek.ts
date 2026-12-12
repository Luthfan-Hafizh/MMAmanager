// The head coach builds the week. The fighter agrees a focus, an intensity and a technique to
// drill; the coach turns them into ten sessions, and says why. He follows the camp (the base
// weeks, the fight-specific weeks with sparring at their peak, the last hard week and the taper),
// eases off when the fatigue is high, works round an injury, and a back from a fight is a light
// week. A good coach tailors more: the opponent's main threat, the sessions the fighter's styles
// are built in, and he says when one side of the game falls behind. The weeks start from the gym's set weeks
// (career/training.ts TEMPLATES), so a coach's week trains at the pace those were measured at.
// A week written by hand is the fighter's own: the coach only says what he thinks of it.

import { ageAt } from "../core/time";
import { FIGHT_STYLES, STYLE_KINDS, slotOf, type StyleKind } from "../data/fightstyles";
import { defOf } from "../data/injuries";
import { TECHNIQUES } from "../data/techniques";
import { groupScore } from "../model/attributes";
import type { Fighter, SessionId, TrainingFocus, TrainingPlan, World } from "../model/types";
import { fightStyle } from "../world/fightstyle";
import { drillFor } from "./camp";
import { coachFor } from "./staff";
import { coachQuality, SESSIONS, styleSessions, TEMPLATES } from "./training";
import { JOBS, jobOf } from "./grind";

export const FOCUS_IDS: TrainingFocus[] = ["balanced", "striking", "wrestling", "grappling", "conditioning"];

export const FOCUS_NAMES: Record<TrainingFocus, string> = {
  balanced: "Balanced",
  striking: "Striking",
  wrestling: "Wrestling",
  grappling: "Grappling",
  conditioning: "Strength and conditioning",
};

export const FOCUS_DESC: Record<TrainingFocus, string> = {
  balanced: "A bit of everything. The coach says when one side falls behind.",
  striking: "Hands, kicks and the clinch.",
  wrestling: "Shots, the fence and top control.",
  grappling: "Jiu-jitsu, scrambles and submissions.",
  conditioning: "The engine and the body.",
};

/** The gym's set week each focus starts from. */
const FOCUS_TEMPLATE: Record<TrainingFocus, string> = { balanced: "balanced", striking: "striking", wrestling: "wrestling", grappling: "grappling", conditioning: "conditioning" };

/** The focus an older save's set week stands for. */
export function focusOfTemplate(t: string): TrainingFocus {
  return (FOCUS_IDS as string[]).includes(t) ? (t as TrainingFocus) : "balanced";
}

export interface CoachWeek {
  week: SessionId[];
  intensity: 0 | 1 | 2;
  /** The set week it starts from: a focus, or the camp, the taper, a light week. */
  template: string;
  why: string[];
}

/** What an injured area keeps a fighter out of, on top of the sessions that cause the injury and any sparring. */
const AREA_AVOID: Record<string, SessionId[]> = {
  hand: ["boxing", "muaythai"],
  knee: ["wrestling", "kickboxing"],
  leg: ["kickboxing"],
  shoulder: ["bjj", "wrestling"],
  arm: ["bjj"],
  back: ["strength", "wrestling"],
  body: ["wrestling"],
  head: [],
};

function sname(s: SessionId): string {
  const n = SESSIONS[s].name;
  return n.startsWith("MMA") ? n : n.toLowerCase();
}

function list(xs: string[], or = false): string {
  return xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${or ? "or" : "and"} ${xs[xs.length - 1]}`;
}

/** Swap the first `from` in the week (one of them) for `to`; false if there's none. */
function swap(week: SessionId[], from: SessionId[], to: SessionId): SessionId | null {
  for (const s of from) {
    const i = week.indexOf(s);
    if (i >= 0) {
      week[i] = to;
      return s;
    }
  }
  return null;
}

/** The session the week has most of, sparring, recovery and rest aside: the one to give up. */
function spare(week: SessionId[], keep: Set<SessionId>): SessionId | null {
  const n = new Map<SessionId, number>();
  for (const s of week) if (!keep.has(s) && s !== "recovery" && s !== "rest" && s !== "sparring") n.set(s, (n.get(s) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** The bout a camp is for, and the days to it from today. */
function campBout(w: World, f: Fighter) {
  const camp = w.career.fc[f.id]?.camp;
  const b = camp ? w.bouts[camp.bout] : undefined;
  if (!camp || !b || b.status !== "booked") return null;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  return { camp, b, opp, days: b.day - w.day };
}

export function coachWeek(w: World, f: Fighter, plan: TrainingPlan): CoachWeek {
  const fc = w.career.fc[f.id];
  const focus = plan.focus ?? focusOfTemplate(plan.template);
  const head = coachFor(w, f, "head", coachQuality);
  const he = f.sex === "F" ? "she" : "he";
  const why: string[] = [];
  let intensity = plan.intensity;
  const cb = campBout(w, f);
  const injured = f.injury && f.injury.until > w.day ? f.injury : null;
  const fresh = f.lastFight !== null && w.day - f.lastFight <= 9;

  // The phase sets the week the coach starts from.
  let base: string = FOCUS_TEMPLATE[focus];
  let phase: "taper" | "sharpen" | "camp" | "base" | "after" | "plain" = "plain";
  if (cb && cb.days <= 8) {
    base = "taper";
    phase = "taper";
    intensity = 0;
    why.push(`Fight week: light drilling, film and rest, so ${he} arrives fresh.`);
  } else if (cb && cb.days <= 15) {
    base = "camp";
    phase = "sharpen";
    intensity = Math.min(intensity, 1) as 0 | 1;
    why.push("The last hard week of the camp: one sparring session, then the game plan drilled.");
  } else if (cb && cb.days <= 42) {
    base = "camp";
    phase = "camp";
    why.push(`Fight camp, ${Math.round(cb.days / 7)} weeks out: sparring twice, conditioning twice, the game plan in the film room.`);
  } else if (fresh) {
    base = "light";
    phase = "after";
    intensity = 0;
    why.push("Back from the fight: a light week while the knocks heal.");
  } else if (cb) {
    phase = "base";
    why.push(`The camp's base, ${Math.round(cb.days / 7)} weeks out: the ${FOCUS_NAMES[focus].toLowerCase()} work goes on, the fight-specific work starts six weeks out.`);
  }
  let week = [...(TEMPLATES.find((t) => t.id === base) ?? TEMPLATES[0]).week];
  if (phase === "sharpen") {
    const i = week.lastIndexOf("sparring");
    if (i >= 0) week[i] = "drilling";
  }

  // The fatigue: a light week past 70, a session eased off past 58.
  if (phase !== "taper" && phase !== "after") {
    if (f.fatigue >= 70) {
      base = "light";
      week = [...TEMPLATES.find((t) => t.id === "light")!.week];
      intensity = 0;
      why.push(`Fatigue at ${f.fatigue}: a light week before something breaks. Past 70 the growth drops by a third.`);
    } else if (f.fatigue >= 58) {
      const gone = swap(week, ["sparring", "conditioning", "wrestling", "kickboxing"], "recovery");
      if (intensity === 2) intensity = 1;
      if (gone) why.push(`Fatigue at ${f.fatigue}: one ${sname(gone)} session becomes recovery${plan.intensity === 2 ? ", at normal intensity" : ""}.`);
    }
  }

  // An injury: nothing that loads it, and no sparring, until it heals.
  if (injured) {
    const def = defOf(injured);
    const avoid = new Set<SessionId>(["sparring", ...(def.sessions ?? []), ...(AREA_AVOID[def.area] ?? [])]);
    const alts = (["drilling", "film", "conditioning", "strength", "recovery"] as SessionId[]).filter((s) => !avoid.has(s));
    const out: SessionId[] = [];
    let k = 0;
    week = week.map((s) => {
      if (!avoid.has(s)) return s;
      if (!out.includes(s)) out.push(s);
      return alts[k++ % alts.length] ?? "recovery";
    });
    if (out.length) why.push(`The ${injured.name.toLowerCase()}: no ${list(out.map(sname), true)} until it heals; ${list([...new Set(week.filter((s) => alts.includes(s)))].map(sname))} instead.`);
  }

  // A good coach tailors the week. Not in a taper, a light week or round an injury.
  const tailor = !injured && base !== "light" && base !== "taper";
  // The weaker side of the game, on a balanced week: said, not forced. Swapping a session to it was
  // measured to cost 0.6 to 0.8 of a year's overall growth (a tenth or more of it: the weak side's
  // session is a heavier one and takes from what the fighter grows fastest in), so the coach names
  // it and the focus stays the fighter's call.
  if (tailor && head >= 58 && focus === "balanced" && phase === "plain") {
    const sides = (["striking", "wrestling", "grappling"] as const).map((k) => ({ k, v: groupScore(f.attrs, k) })).sort((a, b) => a.v - b.v);
    const weak = sides[0];
    if (sides[2].v - weak.v >= 2) why.push(`${weak.k[0].toUpperCase()}${weak.k.slice(1)} is well behind the rest: a ${weak.k} focus for a while would close the gap.`);
  }
  // The opponent's main threat, in the fight-specific weeks.
  if (tailor && head >= 58 && (phase === "camp" || phase === "sharpen") && cb?.opp) {
    const threat = drillFor(f, cb.opp).k;
    const wantsDown = (cb.camp.plan?.takedowns ?? 0) >= 3;
    if (threat === "grapple" && swap(week, ["boxing"], "wrestling")) why.push(`${cb.opp.surname} will look for takedowns: an extra wrestling session for the defence.`);
    else if (threat === "strike" && !wantsDown && swap(week, ["bjj"], "boxing")) why.push(`${cb.opp.surname} wants a striking fight: an extra boxing session, one less jiu-jitsu.`);
  }
  // The sessions the styles are built in: a very good coach makes sure each has one.
  if (tailor && head >= 70) {
    const st = fightStyle(f);
    const kinds = [...STYLE_KINDS].sort((a: StyleKind, b: StyleKind) => slotOf(st, a).m - slotOf(st, b).m);
    for (const kind of kinds) {
      const id = slotOf(st, kind).id;
      const ws = styleSessions(id);
      const main = (Object.entries(ws) as [SessionId, number][]).filter(([s]) => s !== "sparring" && s !== "drilling" && s !== "film" && s !== "conditioning").sort((a, b) => b[1] - a[1])[0]?.[0];
      if (!main || week.includes(main)) continue;
      const area = SESSIONS[main].area;
      const from = week.filter((s) => SESSIONS[s].area === area && s !== main);
      const gone = from.length ? swap(week, [from[from.length - 1]], main) : null;
      if (gone) {
        why.push(`${FIGHT_STYLES[id].name} is built in ${sname(main)}: one ${sname(gone)} session becomes ${sname(main)}.`);
        break;
      }
    }
  }
  // The technique to drill: one session of it.
  if (plan.drill && !week.includes("drilling") && base !== "light") {
    const keep = new Set<SessionId>(week.filter((s) => s === "sparring"));
    const gone = spare(week, keep);
    if (gone) {
      week[week.indexOf(gone)] = "drilling";
      why.push(`One technique session for the ${TECHNIQUES[plan.drill].name.toLowerCase()}, in place of a ${sname(gone)} session.`);
    }
  }

  // A job takes its sessions (career/grind.ts): the key sessions go to the days that are free.
  const job = JOBS[jobOf(fc)];
  if (job.slots.length) {
    const rank = (s: SessionId) => (s === "rest" ? 0 : s === "recovery" ? 1 : s === "film" ? 2 : s === "sparring" && cb ? 9 : SESSIONS[s].area === "sc" ? 4 : 6);
    const sorted = week.map((s, i) => ({ s, i })).sort((a, b) => rank(b.s) - rank(a.s) || a.i - b.i).map((x) => x.s);
    const free = week.map((_, i) => i).filter((i) => !job.slots.includes(i));
    const out = [...week];
    let n = 0;
    for (const i of free) out[i] = sorted[n++];
    for (const i of job.slots) out[i] = sorted[n++];
    week = out;
    why.push(`${job.name}: ${job.note.replace(/.$/, "")}. The key sessions go to the days that are free.`);
  }

  // A plain week, said plainly.
  if (!why.length) why.push(`A ${FOCUS_NAMES[focus].toLowerCase()} week, as agreed.`);
  // A weaker coach runs the gym's set week and little else.
  if (head < 58 && phase !== "taper" && !injured && f.fatigue < 58) why.push(`A coach of ${head} runs the set week: a better one would tailor it.`);
  return { week, intensity, template: base, why };
}

/** The week that will run: the coach's, or the one written by hand. */
export function currentWeek(w: World, f: Fighter, plan: TrainingPlan): TrainingPlan {
  if (plan.custom) return plan;
  const c = coachWeek(w, f, plan);
  return { ...plan, week: c.week, intensity: c.intensity, template: c.template, why: c.why };
}

/** What the head coach thinks of a week written by hand, in his words, a line each; empty when he can live with it. */
export function coachNotes(w: World, f: Fighter, plan: TrainingPlan, fatigueAfter: number): string[] {
  const out: string[] = [];
  const cb = campBout(w, f);
  const injured = f.injury && f.injury.until > w.day ? f.injury : null;
  // The hard sessions: the ones that tire (sparring, wrestling, the conditioning and the rest at 7 and up).
  const hard = plan.week.filter((s) => SESSIONS[s].load >= 7).length;
  if (cb && cb.days <= 8) {
    // Fight week: freshness on the night (over 45 fatigue costs the preparation) and no injury now.
    if (plan.week.includes("sparring")) out.push(`"Sparring in fight week? One cut or a tweaked knee and the fight's off."`);
    if (fatigueAfter > 45) out.push(`"This has you at ${Math.round(fatigueAfter)} fatigue on the night. Over 45 you walk out flat."`);
    else if (hard >= 2 || plan.intensity === 2) out.push(`"It's fight week. I want you fresh on the night, not tired."`);
  } else if (cb && cb.days <= 42 && !plan.week.includes("sparring")) out.push(`"No sparring in a camp? You'll be flat on the night."`);
  else if (!cb || cb.days > 42) {
    const since = f.lastFight !== null ? w.day - f.lastFight : 99;
    if (since <= 9 && (hard >= 3 || plan.intensity === 2)) out.push(`"You fought ${since === 0 ? "tonight" : since === 1 ? "yesterday" : `${since} days ago`}. A light week first, while the knocks heal."`);
  }
  if (injured) {
    const def = defOf(injured);
    const avoid = new Set<SessionId>(["sparring", ...(def.sessions ?? []), ...(AREA_AVOID[def.area] ?? [])]);
    const risky = [...new Set(plan.week.filter((s) => avoid.has(s)))];
    if (risky.length) out.push(`"${list(risky.map(sname)).replace(/^./, (c) => c.toUpperCase())} with a ${injured.name.toLowerCase()}? I'd keep you off it until it heals."`);
  }
  // (In fight week the fatigue on the night is said above.)
  if (fatigueAfter > 70 && !(cb && cb.days <= 8)) out.push(`"This runs you past 70 fatigue. The growth drops and the injuries come."`);
  if (ageAt(f.birth, w.day) >= 33 && plan.intensity === 2) out.push(`"Hard weeks at ${Math.floor(ageAt(f.birth, w.day))} cost more than they give."`);
  return out;
}
