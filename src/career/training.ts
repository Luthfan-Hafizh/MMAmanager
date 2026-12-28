// The training week: ten sessions (Monday to Friday, morning and evening),
// an intensity, and a technique to drill. Growth depends on the coach who runs
// each session, the facilities, age, how much room is left to the fighter's
// potential and their professionalism. Load builds fatigue; fatigue and hard
// sparring cause injuries; sparring keeps a fighter sharp. The strength
// sessions include neck work, the one thing that builds a chin.

import { reinventFactor, tripFactor } from "./arc";
import { coachFor, staffNum } from "./staff";
import { SPEC_FIT, specFits } from "./people";
import { ceilingOf, gymFit } from "./gymfit";
import { Rng } from "../core/rng";
import { clamp } from "../core/util";
import { ageAt } from "../core/time";
import { ATTRS, ovrOf, type AttrKey } from "../model/attributes";
import type { Fighter, Gym, SessionId, TrainingPlan, World } from "../model/types";
import { TECH_IDS, TECHNIQUES, type TechGroup, type TechId } from "../data/techniques";
import { earlyBy, earlyDeveloper, growthMonths, growthRate } from "../world/development";
import { defOf, trainingInjury } from "../data/injuries";
import { FIGHT_STYLES, STYLE_KINDS, setSlot, slotOf, styleFit, thinkingStyle, type StyleId, type StyleKind } from "../data/fightstyles";
import { fightStyle } from "../world/fightstyle";
import { knownLevels } from "../world/knowhow";
import { isInnate } from "../world/shape";
import { chinKOs } from "../world/traits";
import { levers } from "./difficulty";

export interface SessionDef {
  id: SessionId;
  name: string;
  short: string;
  area: "striking" | "grappling" | "wrestling" | "sc" | "head";
  attrs: Partial<Record<AttrKey, number>>;
  load: number;
  risk: number;
  sharp: number;
  color: string;
  /** How a session trains an attribute, when it isn't obvious (the strength session builds the chin through neck work). */
  how?: Partial<Record<AttrKey, string>>;
}

/**
 * What each session trains, the first the most. Every part of the game has a place in the week: until
 * version 5 nothing trained discipline or aggression and hardly anything the composure, the work rate
 * or the recovery, so six years of a good normal week made a fighter with a champion's hands and a
 * novice's head, whose fights ended early one way or the other. What a session gives in all is the same.
 */
export const SESSIONS: Record<SessionId, SessionDef> = {
  boxing: { id: "boxing", name: "Boxing", short: "BOX", area: "striking", attrs: { boxing: 0.85, strikeDef: 0.6, counters: 0.45, footwork: 0.35, power: 0.2, workRate: 0.2, speed: 0.15, discipline: 0.15 }, load: 6, risk: 1, sharp: 1, color: "var(--k-strike)" },
  kickboxing: { id: "kickboxing", name: "Kickboxing", short: "KBX", area: "striking", attrs: { kicks: 0.85, footwork: 0.4, boxing: 0.3, strikeDef: 0.25, power: 0.2, toughness: 0.15, workRate: 0.15, clinchStrikes: 0.1 }, load: 7, risk: 1.2, sharp: 1, color: "var(--k-strike)" },
  muaythai: { id: "muaythai", name: "Muay Thai & clinch", short: "MT", area: "striking", attrs: { clinchStrikes: 0.85, kicks: 0.5, clinchControl: 0.45, toughness: 0.2, aggression: 0.15, composure: 0.15 }, load: 7, risk: 1.3, sharp: 1, color: "var(--k-strike)" },
  wrestling: { id: "wrestling", name: "Wrestling", short: "WRS", area: "wrestling", attrs: { takedowns: 0.85, tdd: 0.8, topControl: 0.6, clinchControl: 0.5, scrambles: 0.3, strength: 0.2, groundStrikes: 0.2, cardio: 0.15, heart: 0.15 }, load: 8, risk: 1.4, sharp: 0.8, color: "var(--k-wrestle)" },
  bjj: { id: "bjj", name: "Jiu-jitsu", short: "BJJ", area: "grappling", attrs: { subs: 0.85, subDef: 0.8, bottomGame: 0.7, passing: 0.65, scrambles: 0.3, topControl: 0.25, composure: 0.15 }, load: 6, risk: 1.1, sharp: 0.6, color: "var(--k-grapple)" },
  sparring: { id: "sparring", name: "MMA sparring", short: "SPR", area: "head", attrs: { fightIQ: 0.55, composure: 0.55, groundStrikes: 0.35, discipline: 0.3, aggression: 0.25, workRate: 0.25, clinchStrikes: 0.2, scrambles: 0.15, tdd: 0.15, heart: 0.15 }, load: 9, risk: 2.4, sharp: 3, color: "var(--k-mix)" },
  drilling: { id: "drilling", name: "Technique drilling", short: "DRL", area: "head", attrs: { fightIQ: 0.15 }, load: 4, risk: 0.5, sharp: 0.5, color: "var(--k-drill)" },
  strength: { id: "strength", name: "Strength", short: "STR", area: "sc", attrs: { strength: 0.85, chin: 0.65, power: 0.45, toughness: 0.4 }, load: 7, risk: 0.9, sharp: 0, color: "var(--k-body)", how: { chin: "neck work" } },
  conditioning: { id: "conditioning", name: "Conditioning", short: "CON", area: "sc", attrs: { cardio: 0.85, recovery: 0.6, workRate: 0.4, speed: 0.15, heart: 0.1 }, load: 8, risk: 0.8, sharp: 0.5, color: "var(--k-body)" },
  film: { id: "film", name: "Film study", short: "FLM", area: "head", attrs: { fightIQ: 0.9, discipline: 0.4, counters: 0.25, composure: 0.25 }, load: 1, risk: 0, sharp: 0, color: "var(--k-mind)" },
  recovery: { id: "recovery", name: "Recovery", short: "REC", area: "sc", attrs: {}, load: -8, risk: -0.4, sharp: 0, color: "var(--k-rest)" },
  rest: { id: "rest", name: "Rest", short: "OFF", area: "head", attrs: {}, load: -12, risk: -0.8, sharp: -0.4, color: "var(--k-rest)" },
};

export const SESSION_IDS = Object.keys(SESSIONS) as SessionId[];
export const SLOT_NAMES = ["Mon AM", "Mon PM", "Tue AM", "Tue PM", "Wed AM", "Wed PM", "Thu AM", "Thu PM", "Fri AM", "Fri PM"];

const W = (s: string): SessionId[] => s.split(" ") as SessionId[];

export const TEMPLATES: { id: string; name: string; desc: string; week: SessionId[]; intensity: 0 | 1 | 2 }[] = [
  { id: "balanced", name: "Balanced week", desc: "A bit of everything, with one sparring day.", week: W("boxing wrestling kickboxing bjj sparring recovery boxing strength bjj conditioning"), intensity: 1 },
  { id: "striking", name: "Striking focus", desc: "Hands, kicks and the clinch, and sparring.", week: W("boxing kickboxing muaythai strength boxing sparring kickboxing conditioning film recovery"), intensity: 1 },
  { id: "wrestling", name: "Wrestling focus", desc: "Shots, the fence and top control.", week: W("wrestling strength wrestling bjj sparring conditioning wrestling boxing film recovery"), intensity: 1 },
  { id: "grappling", name: "Grappling focus", desc: "Jiu-jitsu, scrambles and submissions.", week: W("bjj wrestling bjj strength sparring recovery bjj conditioning drilling film"), intensity: 1 },
  { id: "camp", name: "Fight camp", desc: "Hard sparring, conditioning and the game plan.", week: W("sparring conditioning boxing wrestling sparring film bjj conditioning drilling recovery"), intensity: 2 },
  { id: "taper", name: "Fight week taper", desc: "Light drilling, film and rest before the fight.", week: W("drilling film boxing recovery drilling rest film recovery rest rest"), intensity: 0 },
  { id: "conditioning", name: "Strength and conditioning", desc: "Build the engine and the body.", week: W("strength conditioning strength conditioning boxing recovery strength conditioning wrestling rest"), intensity: 1 },
  { id: "light", name: "Light week", desc: "Stay ticking over, recover from knocks.", week: W("boxing recovery bjj rest film recovery drilling rest conditioning rest"), intensity: 0 },
];

export function templatePlan(id: string): TrainingPlan {
  const t = TEMPLATES.find((x) => x.id === id) ?? TEMPLATES[0];
  return { week: [...t.week], intensity: t.intensity, drill: null, template: t.id };
}

export function defaultTraining(f: Fighter): TrainingPlan {
  const a = f.attrs;
  const st = (a.boxing + a.kicks) / 2;
  const gr = (a.takedowns + a.tdd + a.subs + a.bottomGame + a.passing) / 5;
  // Train the weakness a little more than the strength.
  const p = templatePlan(st > gr + 2 ? "balanced" : gr > st + 2 ? "striking" : "balanced");
  return { ...p, focus: p.template === "striking" ? "striking" : "balanced" };
}

/** The week's name, as the pages put it. */
export function planName(p: TrainingPlan): string {
  if (p.custom || p.template === "custom") return "Custom week";
  return TEMPLATES.find((t) => t.id === p.template)?.name ?? "The coach's week";
}

export const INTENSITY_NAMES = ["Light", "Normal", "Hard"];
const INT_GROWTH = [0.6, 1, 1.3];
export const INT_LOAD = [0.65, 1, 1.4];
const INT_RISK = [0.5, 1, 1.75];

export function coachQuality(g: Gym | undefined, area: SessionDef["area"]): number {
  if (!g) return 45;
  if (area === "head") return g.coaches.head;
  return g.coaches[area];
}

/** How readily the body and the mind still take in new work. */
export function ageGrowth(age: number): number {
  if (age < 21) return 1.1;
  if (age < 24) return 1.05;
  if (age < 27) return 1;
  if (age < 29) return 0.95;
  if (age < 31) return 0.85;
  if (age < 33) return 0.7;
  if (age < 35) return 0.55;
  return 0.4;
}

/**
 * How much neck work still does for the chin, 0.25 to 1. A stronger neck takes
 * some of the snap out of a punch, but it can't undo the damage: every knockout
 * loss, and the wear of a long, hard career, leave less for it to build on.
 */
export function neckWork(f: Fighter): number {
  const kos = chinKOs(f) + f.am.koL;
  return clamp(1 - kos * 0.12 - Math.max(0, f.dmg - 80) / 400, 0.25, 1);
}

/** Why neck work does less than it would, or null when the chin is fresh. */
export function neckNote(f: Fighter): string | null {
  const n = neckWork(f);
  if (n >= 0.995) return null;
  const kos = chinKOs(f) + f.am.koL;
  const losses = `${kos} knockout loss${kos === 1 ? "" : "es"}`;
  const why = kos && f.dmg > 80 ? `${losses} and years of wear` : kos ? losses : "years of wear";
  return `After ${why}, neck work does ${Math.round(n * 100)}% of what it would for a fresh chin.`;
}

/**
 * Techniques grow from the sessions that use them, as in a real gym: boxing sharpens the punches,
 * kickboxing the kicks, Muay Thai the kicks, knees and elbows, wrestling the takedowns, jiu-jitsu
 * the submissions and the top game; sparring tests a little of everything and drilling polishes it.
 * How much each session gives each kind of technique.
 */
export const SESSION_TECH: Partial<Record<SessionId, Partial<Record<TechGroup, number>>>> = {
  boxing: { Boxing: 1, Defence: 0.3 },
  kickboxing: { Kicks: 1, Boxing: 0.45, Defence: 0.4 },
  muaythai: { Clinch: 1, Kicks: 0.8, Boxing: 0.2, Defence: 0.4 },
  wrestling: { Wrestling: 1, Defence: 0.5, "Top game": 0.3 },
  bjj: { Submissions: 1, "Top game": 0.7, Defence: 0.3 },
  sparring: { Boxing: 0.3, Kicks: 0.25, Clinch: 0.2, Wrestling: 0.3, "Top game": 0.15, Submissions: 0.15, Defence: 0.35 },
  drilling: { Boxing: 0.4, Kicks: 0.4, Clinch: 0.4, Wrestling: 0.4, "Top game": 0.4, Submissions: 0.4, Defence: 0.4 },
};
/** The defences are learned where they're needed: checking kicks where kicks come, the sprawl where shots come. */
const DEFENCE_IN: Partial<Record<TechId, SessionId[]>> = {
  checkKicks: ["kickboxing", "muaythai", "sparring", "drilling"],
  sprawl: ["wrestling", "sparring", "drilling"],
  wallWalk: ["wrestling", "bjj", "drilling"],
};
const TECH_COACH: Record<TechGroup, SessionDef["area"]> = { Boxing: "striking", Kicks: "striking", Clinch: "striking", Wrestling: "wrestling", "Top game": "grappling", Submissions: "grappling", Defence: "head" };
/**
 * The pace: a fighter on a balanced week moves up some five or six technique levels a year, the
 * style's own moves first, and more slowly the more there is to keep sharp (measured over real
 * careers, with camps, tapers and fatigue: about 27 levels after three years and 40 after seven, where
 * the best in the world know 30 to 45). It was once four times this, and three years in a fighter
 * knew more than any champion. The extra focus on one move is on top.
 */
const TECH_RATE = 0.058;
const KEEP_SHARP = 24;

export interface TechWeek {
  tech: TechId;
  level: number;
  progress: number;
  /** One of the fighter's styles' signature moves. */
  signature?: boolean;
  /** The extra focus picked on the Training page. */
  focus?: boolean;
}

/** What a week of these sessions does for each technique. */
export function techWeek(w: World, f: Fighter, plan: TrainingPlan, mul: number): TechWeek[] {
  const st = fightStyle(f);
  const sig = new Set<TechId>(STYLE_KINDS.flatMap((k) => FIGHT_STYLES[slotOf(st, k).id]?.tech ?? []));
  // Everything already known has to be kept sharp too.
  const rate = TECH_RATE / (1 + knownLevels(f) / KEEP_SHARP);
  const out: TechWeek[] = [];
  for (const t of TECH_IDS) {
    const lvl = f.tech[t] ?? 0;
    if (lvl >= 3) continue;
    const def = TECHNIQUES[t];
    const focus = plan.drill === t;
    // The rare moves (the spinning ones, the flying knee) are only picked up through a style that uses them, or drilled on purpose.
    if (def.exclusive && lvl === 0 && !sig.has(t) && !focus) continue;
    let exposure = 0;
    for (const s of plan.week) {
      if (def.group === "Defence" && DEFENCE_IN[t] && !DEFENCE_IN[t]!.includes(s)) continue;
      exposure += SESSION_TECH[s]?.[def.group] ?? 0;
    }
    if (exposure <= 0 && !focus) continue;
    const uses = def.uses.reduce((a, k) => a + f.attrs[k], 0) / def.uses.length;
    const talent = 0.6 + uses / 25;
    const coach = 0.6 + coachFor(w, f, TECH_COACH[def.group], coachQuality) / 120;
    const interest = sig.has(t) ? 1.6 : lvl >= 1 ? 1 : 0.6;
    let step = (exposure * interest * talent * coach * rate * mul) / (def.weeks * (1 + lvl * 0.6));
    if (focus) {
      // The extra focus: the drilling sessions spent on this one, and a little from every fighting session.
      const n = plan.week.filter((s) => s === "drilling").length + plan.week.filter((s) => SESSIONS[s].area !== "sc" && s !== "film" && s !== "rest" && s !== "recovery").length * 0.15;
      step += ((n / 2) * talent * (0.6 + coachFor(w, f, "head", coachQuality) / 120)) / (def.weeks * (1 + lvl * 0.6));
    }
    if (step > 0.0005) out.push({ tech: t, level: lvl, progress: step, signature: sig.has(t) || undefined, focus: focus || undefined });
  }
  return out.sort((a, b) => b.progress - a.progress);
}

/** Converts the world's monthly growth rate into the training pace (over a real career, with camps, injuries and light weeks, a pace of 1 is worth about 1.4 overall a year). */
export const PACE_SCALE = 8.5;

export interface WeekResult {
  growth: Partial<Record<AttrKey, number>>;
  fatigue: number;
  sharp: number;
  injury?: { id: string; name: string; days: number; severity: number; area: string };
  /** Style coaching: each style the week's sessions built, its mastery before and after. */
  styled: StyleWeek[];
  load: number;
  /** The techniques the week's sessions worked on, and the share of a level each gained. */
  techs?: TechWeek[];
}

/** One style's week: the mastery before and after, how much of the week built it, and a signature move worked on. */
export interface StyleWeek {
  id: StyleId;
  kind: StyleKind;
  before: number;
  after: number;
  /** The week's sessions that build it, weighted (a week of its main session alone is 10). */
  rel: number;
}

/**
 * Mastery a style gains per weighted session, before the coach, the fit, the fight IQ, the
 * intensity and the room left. A balanced week builds each style by about an eighth of a
 * point at mastery 50, half that at 75: some six points a year at 50. The world's fighters
 * gain about three; at the old pace (0.1) one of yours was a master of all three at 26.
 */
const STYLE_RATE = 0.075;

/** The coach who teaches each kind of style. */
export const STYLE_COACH: Record<StyleKind, "striking" | "wrestling" | "grappling"> = { strike: "striking", wrestle: "wrestling", grapple: "grappling" };

/** Which sessions build a style, and how much each counts. */
export function styleSessions(id: StyleId): Partial<Record<SessionId, number>> {
  switch (id) {
    case "outBoxer": case "pressure": case "counter": case "slugger": case "peekaboo": case "boxerPuncher": return { boxing: 1, sparring: 0.6, kickboxing: 0.3, drilling: 0.5, film: 0.3 };
    case "dutch": case "k1": return { kickboxing: 1, boxing: 0.6, muaythai: 0.4, sparring: 0.6, drilling: 0.5 };
    case "sniper": return { kickboxing: 1, muaythai: 0.5, sparring: 0.5, drilling: 0.6, film: 0.3 };
    case "kyokushin": return { kickboxing: 1, boxing: 0.5, sparring: 0.7, conditioning: 0.3, drilling: 0.4 };
    case "sanda": return { kickboxing: 1, wrestling: 0.5, sparring: 0.6, drilling: 0.5 };
    case "point": case "flash": return { kickboxing: 1, sparring: 0.6, boxing: 0.3, drilling: 0.6, film: 0.3 };
    case "khao": case "femur": case "tae": case "mat": case "sok": case "bouk": case "lak": case "nakmuay": return { muaythai: 1, kickboxing: 0.5, sparring: 0.6, drilling: 0.5 };
    case "volume": return { boxing: 0.7, kickboxing: 0.7, sparring: 0.8, conditioning: 0.3, drilling: 0.4 };
    case "brawler": return { sparring: 1, boxing: 0.6, drilling: 0.3 };
    case "basic": return { boxing: 0.6, sparring: 0.8, drilling: 0.4 };
    case "rangePocket": return { kickboxing: 0.9, boxing: 0.8, sparring: 0.6, drilling: 0.5 };
    case "unorthodox": return { kickboxing: 0.8, boxing: 0.6, muaythai: 0.4, sparring: 0.8, drilling: 0.4 };
    case "rhythm": return { boxing: 0.8, kickboxing: 0.6, sparring: 0.6, drilling: 0.6, film: 0.3 };
    case "showman": return { boxing: 1, sparring: 0.8, drilling: 0.4 };
    case "straight": return { boxing: 1, sparring: 0.5, drilling: 0.8, film: 0.3 };
    case "powerCounter": return { boxing: 0.9, sparring: 0.6, drilling: 0.5, film: 0.6 };
    case "calfPressure": return { kickboxing: 1, muaythai: 0.4, sparring: 0.6, conditioning: 0.4, drilling: 0.4 };
    case "fastStart": return { boxing: 0.7, kickboxing: 0.5, sparring: 0.8, drilling: 0.5 };
    case "finisher": return { boxing: 0.8, sparring: 0.8, wrestling: 0.3, drilling: 0.4 };
    case "feint": return { boxing: 0.8, wrestling: 0.5, sparring: 0.7, drilling: 0.5, film: 0.3 };
    case "late": return { conditioning: 0.8, boxing: 0.6, sparring: 0.7, film: 0.4 };
    case "bodySnatcher": return { boxing: 1, kickboxing: 0.4, sparring: 0.6, conditioning: 0.3, drilling: 0.5 };
    case "shell": return { boxing: 1, sparring: 0.7, drilling: 0.6, film: 0.4 };
    // The thinking styles: built in the film room as much as in sparring.
    case "adaptive": return { boxing: 1, sparring: 0.7, film: 0.8, drilling: 0.4 };
    case "longShort": return { kickboxing: 0.9, boxing: 0.7, sparring: 0.6, film: 0.7 };
    case "distance": return { kickboxing: 0.9, sparring: 0.6, drilling: 0.5, film: 0.7 };
    case "timing": return { wrestling: 0.9, boxing: 0.5, sparring: 0.6, film: 0.7 };
    case "grips": return { wrestling: 0.9, bjj: 0.4, drilling: 0.6, film: 0.6 };
    case "strategic": return { bjj: 1, wrestling: 0.5, sparring: 0.4, film: 0.7 };
    case "chain": case "blast": case "grinder": case "pounder": case "rider": case "wrestleBoxer": case "clincher": return { wrestling: 1, sparring: 0.5, bjj: 0.3, drilling: 0.5 };
    case "scrambler": return { wrestling: 0.8, bjj: 0.8, sparring: 0.5, drilling: 0.4 };
    case "thrower": return { wrestling: 0.8, bjj: 0.5, sparring: 0.4, drilling: 0.5 };
    case "functional": return { wrestling: 0.9, sparring: 0.7, bjj: 0.3, drilling: 0.4 };
    case "sprawl": return { wrestling: 0.8, sparring: 0.6, drilling: 0.3 };
    case "kneeShot": return { muaythai: 0.8, wrestling: 0.7, sparring: 0.6, drilling: 0.4 };
    case "slam": return { wrestling: 1, conditioning: 0.4, sparring: 0.5, drilling: 0.4 };
    case "bodyLock": return { wrestling: 1, muaythai: 0.3, sparring: 0.5, drilling: 0.5 };
    case "escape": return { wrestling: 1, conditioning: 0.3, sparring: 0.5, drilling: 0.4 };
    case "standup": return { bjj: 1, sparring: 0.5, drilling: 0.6 };
    case "smother": return { bjj: 0.9, wrestling: 0.7, strength: 0.3, sparring: 0.4, drilling: 0.4 };
    case "judoFinisher": return { wrestling: 0.7, bjj: 0.9, sparring: 0.4, drilling: 0.5 };
    case "guardPuller": return { bjj: 1, sparring: 0.5, drilling: 0.5 };
    case "crucifix": return { wrestling: 0.6, bjj: 0.8, sparring: 0.5, drilling: 0.4 };
    case "guardStriker": return { bjj: 0.8, boxing: 0.4, sparring: 0.5, drilling: 0.5 };
    case "frontHead": return { wrestling: 0.9, bjj: 0.6, sparring: 0.4, drilling: 0.5 };
    case "pacePusher": return { wrestling: 1, conditioning: 0.6, sparring: 0.5, drilling: 0.3 };
    case "catchWrestler": return { wrestling: 0.7, bjj: 0.8, sparring: 0.4, drilling: 0.5 };
    case "passer": case "guard": case "backTaker": case "legLocker": case "subHunter": return { bjj: 1, wrestling: 0.3, sparring: 0.4, drilling: 0.5 };
    case "positional": return { bjj: 0.9, wrestling: 0.6, sparring: 0.4, drilling: 0.4 };
    case "getup": return { bjj: 0.7, wrestling: 0.6, sparring: 0.6, drilling: 0.3 };
    case "sweeper": return { bjj: 1, wrestling: 0.4, sparring: 0.4, drilling: 0.5 };
    case "guillotine": return { bjj: 1, wrestling: 0.4, sparring: 0.4, drilling: 0.5 };
    case "elbows": return { wrestling: 0.7, bjj: 0.5, sparring: 0.5, drilling: 0.5 };
  }
}

/** Exposure of each attribute in a week: how much of the week trains it. */
export function exposure(plan: TrainingPlan): Partial<Record<AttrKey, number>> {
  const out: Partial<Record<AttrKey, number>> = {};
  for (const s of plan.week) {
    for (const [k, v] of Object.entries(SESSIONS[s].attrs) as [AttrKey, number][]) out[k] = (out[k] ?? 0) + v;
  }
  return out;
}

export function weekLoad(plan: TrainingPlan): number {
  return plan.week.reduce((a, s) => a + SESSIONS[s].load, 0) * INT_LOAD[plan.intensity];
}

/**
 * What fatigue does to the week's growth, and what to call it. A normal week of
 * any of the built-in plans settles around 45 to 55 (fatigue settles at about
 * the week's load); a hard week climbs past 70, where growth drops by a third and
 * the injuries come.
 */
export function fatigueGrowth(fatigue: number): number {
  return fatigue > 70 ? 0.65 : fatigue > 55 ? 0.85 : 1;
}

/** The chance of getting hurt in a week, in a word. */
export function riskLabel(risk: number): { text: string; tone: "good" | "warn" | "bad" } {
  return risk > 0.03 ? { text: "high", tone: "bad" } : risk > 0.018 ? { text: "raised", tone: "warn" } : { text: "low", tone: "good" };
}

export function fatigueLabel(fatigue: number): { text: string; tone: "good" | "warn" | "bad" | undefined } {
  if (fatigue >= 80) return { text: "Overtrained", tone: "bad" };
  if (fatigue > 70) return { text: "Overreaching", tone: "bad" };
  if (fatigue > 55) return { text: "Tired", tone: "warn" };
  if (fatigue >= 35) return { text: "Working hard", tone: undefined };
  return { text: "Fresh", tone: "good" };
}

/** Load settles as fatigue: about one point of fatigue per point of weekly load (0.45 of last week's carries over). */
const LOAD_TO_FATIGUE = 0.53;

export function weekRisk(f: Fighter, plan: TrainingPlan, age: number): number {
  const r = plan.week.reduce((a, s) => a + Math.max(0, SESSIONS[s].risk), 0) * INT_RISK[plan.intensity];
  const fat = 1 + Math.max(0, f.fatigue - 40) / 45;
  const ageF = age > 32 ? 1 + (age - 32) * 0.08 : 1;
  // About 0.8 training injuries a year on a normal week (most of them minor), two or three in a year of hard weeks.
  return clamp(0.0009 * r * (f.hid.injuryProne / 9) * fat * fat * ageF, 0, 0.25);
}


export function trainingWeek(w: World, f: Fighter, plan: TrainingPlan, rng: Rng, apply: boolean, mul = 1): WeekResult {
  const age = ageAt(f.birth, w.day);
  const gym = w.gyms[f.gym];
  const cur = ovrOf(f.attrs);
  // The pace of development: the room to the potential spread over the years to
  // the peak (and a year past it, for what training still teaches), as for the
  // world's fighters but without their late slow-down: a fighter who keeps doing
  // the work can reach the ceiling. Good weeks, coaches and habits beat the pace.
  // The ceiling is the talent plus what the coaching and the room add (career/gymfit.ts).
  const fit = gymFit(w, f);
  // An early developer's young years can carry more: the cap on a week's pace is higher until about 25
  // (a prodigy's higher still, until about 23).
  const capPace = earlyDeveloper(f) && age < earlyBy(f) ? (f.hid.prodigy ? 5.6 : 4.6) : 2.8;
  const room = clamp((ceilingOf(w, f, fit) - cur) * growthRate(growthMonths(f, age) + 12, age, false) * PACE_SCALE, 0.05, capPace);
  const pro = 0.75 + f.pers.professionalism / 40;
  // Morale: a happy fighter puts in a little more, an unhappy one a little less (career/trust.ts).
  const mood = 1 + (clamp(f.morale, 0, 100) - 60) * 0.001;
  const fatPenalty = fatigueGrowth(f.fatigue);
  const injured = f.injury && f.injury.until > w.day;
  // While it heals, only what the injury allows still counts.
  const hurtTrain = injured ? defOf(f.injury!).train : 1;
  const growth: Partial<Record<AttrKey, number>> = {};
  // The facilities, and the room: partners at the level and the chemistry with the gym.
  const fac = (gym ? 0.8 + gym.facilities / 250 : 0.9) * fit.speed;
  // Weak attributes improve faster than strong ones; the pace sets the overall rate.
  const topOf = (k: AttrKey) => clamp((20.6 - f.attrs[k]) / 8, 0.05, 1.3);
  let tw = 0;
  let tv = 0;
  for (const s of plan.week) for (const [k, v] of Object.entries(SESSIONS[s].attrs) as [AttrKey, number][]) {
    tw += v * topOf(k);
    tv += v;
  }
  const meanTop = tv > 0 ? Math.max(0.2, tw / tv) : 1;
  const neck = neckWork(f);
  // A fighter with a thinking style gets more out of the film room; and the mind keeps growing into the thirties while the body slows.
  const fst = fightStyle(f);
  const thinker = STYLE_KINDS.some((k) => thinkingStyle(slotOf(fst, k).id));
  const mindAge = Math.max(ageGrowth(age), age < 35 ? 0.9 : 0.6);
  for (const s of plan.week) {
    const sd = SESSIONS[s];
    const q = 0.55 + coachFor(w, f, sd.area, coachQuality) / 110;
    // The coach's Motivation: a fighter works harder for a coach who gets the best out of them.
    const mot = sd.area === "striking" || sd.area === "wrestling" || sd.area === "grappling" ? 1 + (staffNum(w, f, sd.area, 2) - 10) * 0.006 : 1;
    for (const [k, v] of Object.entries(sd.attrs) as [AttrKey, number][]) {
      const top = topOf(k) / meanTop;
      // 0.0068: the pace a sensible week now gives. (Until the fatigue fix the built-in weeks all ran
      // overtrained, at two thirds of 0.0105; the careers measured then are the ones kept.)
      const g = 0.0068 * mul * v * q * fac * INT_GROWTH[plan.intensity] * ageGrowth(age) * room * pro * fatPenalty * top * hurtTrain * (k === "chin" ? neck : 1)
        * (k === "fightIQ" || k === "composure" ? mindAge / ageGrowth(age) : 1) * (k === "fightIQ" && s === "film" && thinker ? 1.3 : 1);
      growth[k] = (growth[k] ?? 0) + g * mot * mood * reinventFactor(w, f, k) * tripFactor(w, f, k);
    }
  }
  spreadWork(f, growth);
  const load = weekLoad(plan);
  // The S&C coach's Recovery: the week's work settles as less fatigue.
  const recover = 1 - (staffNum(w, f, "sc", 1) - 10) * 0.012;
  const fatigue = clamp(f.fatigue * 0.45 + Math.max(0, load) * LOAD_TO_FATIGUE * recover + Math.min(0, load) * 0.5, 0, 100);
  const sharpGain = plan.week.reduce((a, s) => a + SESSIONS[s].sharp, 0) * (plan.intensity === 2 ? 1.2 : plan.intensity === 0 ? 0.7 : 1);
  const sharp = clamp(f.sharp * 0.93 + sharpGain * 0.9, 0, 100);
  let injury: WeekResult["injury"];
  // The difficulty moves the injuries of a camp (career/difficulty.ts).
  const campMul = f.ctrl && w.career.fc[f.id]?.camp ? levers(w).campInjury : 1;
  if (!injured && rng.chance(weekRisk(f, plan, age) * campMul)) {
    const pick = trainingInjury(rng, new Set(plan.week));
    injury = { id: pick.id, name: pick.name, days: Math.round(((pick.weeks[0] + pick.weeks[1]) / 2) * 7), severity: pick.sev, area: pick.area };
  }
  const techs = techWeek(w, f, plan, INT_GROWTH[plan.intensity] * hurtTrain * fatPenalty);
  // Style coaching: the week's sessions build all three styles at once, each by its own coach.
  // Boxing, kickboxing and Muay Thai build the striking style, wrestling the wrestling style,
  // jiu-jitsu the grappling style; sparring and drilling a little of each.
  const styled: StyleWeek[] = [];
  const st = fightStyle(f);
  for (const kind of STYLE_KINDS) {
    const { id, m: cur } = slotOf(st, kind);
    const weights = styleSessions(id);
    const rel = plan.week.reduce((a, s) => a + (weights[s] ?? 0), 0);
    if (rel <= 0) continue;
    // A thinking style is taught by the head coach as much as by the striking or wrestling coach: a smart head coach teaches it faster.
    const area = coachFor(w, f, STYLE_COACH[kind], coachQuality);
    const coach = thinkingStyle(id) ? 0.4 * area + 0.6 * coachFor(w, f, "head", coachQuality) : area;
    // Your own coach for this side of the game, a specialist in this very style: it's taught faster.
    const spec = specFits(w.career.fc[f.id]?.staff?.[STYLE_COACH[kind]]?.spec, id) ? SPEC_FIT : 1;
    const step = spec * rel * STYLE_RATE * (0.5 + styleFit(f.attrs, id) / 100) * (0.55 + coach / 110) * (0.75 + f.attrs.fightIQ / 40) * INT_GROWTH[plan.intensity] * (1 - cur / 125) * hurtTrain * fatPenalty;
    styled.push({ id, kind, before: cur, after: clamp(cur + step, 0, 99), rel });
  }
  // The signature moves now grow with every technique the sessions use (techWeek above).
  if (apply) for (const x of styled) setSlot(st, x.kind, x.id, Math.round(x.after * 10) / 10);
  if (apply) {
    for (const k of ATTRS) if (growth[k]) f.attrs[k] = clamp(Math.round((f.attrs[k] + growth[k]!) * 1000) / 1000, 1, 20);
    f.fatigue = Math.round(fatigue);
    f.sharp = Math.round(sharp);
  }
  return { growth, fatigue, sharp, injury, styled, load, techs };
}

/**
 * Part of a week's work makes the whole fighter: a fifth of it goes where no session points, the
 * weakest parts first, as everyone else in the world grows (world/development.ts). And the body a
 * fighter was born with moves slowly: half of what the week gives the power, the strength, the speed,
 * the toughness and the heart goes to the skills instead. The chin is left out: only the neck work
 * builds one.
 */
const WHOLE = 0.2;
const BODY_PACE = 0.5;
function spreadWork(f: Fighter, growth: Partial<Record<AttrKey, number>>): void {
  let pot = 0;
  let room = 0;
  const w = {} as Record<AttrKey, number>;
  for (const k of ATTRS) {
    if (k === "chin") continue;
    const keep = (1 - WHOLE) * (isInnate(k) ? BODY_PACE : 1);
    const g = growth[k] ?? 0;
    growth[k] = g * keep;
    pot += g * (1 - keep);
    w[k] = Math.pow(Math.max(0.2, 20.4 - f.attrs[k]), 1.1) * (isInnate(k) ? 0.35 : 1);
    room += w[k];
  }
  if (pot <= 0) return;
  for (const k of ATTRS) if (k !== "chin") growth[k] = growth[k]! + (pot * w[k]) / room;
}

/** Rough weekly overall change this plan would give. */
export function planPreview(w: World, f: Fighter, plan: TrainingPlan): { ovr: number; fatigue: number; risk: number; top: [AttrKey, number][]; chin: number; growthMul: number; techs: TechWeek[] } {
  const clone: Fighter = { ...f, attrs: { ...f.attrs }, style: f.style ? { ...f.style } : undefined };
  const r = trainingWeek(w, clone, plan, new Rng(1), true);
  // The chin has its own line on the training page.
  const top = (Object.entries(r.growth) as [AttrKey, number][]).filter(([k]) => k !== "chin").sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { ovr: ovrOf(clone.attrs) - ovrOf(f.attrs), fatigue: r.fatigue, risk: weekRisk(f, plan, ageAt(f.birth, w.day)), top, chin: r.growth.chin ?? 0, growthMul: fatigueGrowth(r.fatigue), techs: r.techs ?? [] };
}
