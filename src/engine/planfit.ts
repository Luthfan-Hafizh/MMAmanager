// How well a game plan fits the opponent, and the habits ("tells") a camp can find on tape.
//
// A plan has always shaped a fight through the dials (engine/plan.ts dialsOf). On top of that,
// in fights a player is part of, each part of the plan is read against the opponent: shooting on
// a weak takedown defence lifts the wrestling, standing in the pocket with the better striker
// costs the defence, chopping the legs of a fighter who can't move works, and so on. Each tell
// an opponent has is a door a plan can walk through. The engine (sim.ts) turns the factors into
// multipliers on both fighters' attributes, scaled by the difficulty, by how sharp the camp got
// the plan, and down when the opponent saw it coming.
//
// Everything here is pure: the same plan against the same fighter always reads the same, so the
// fight page, the engine and the grade after the fight agree.

import type { AttrKey } from "../model/attributes";
import type { Attrs, Fighter } from "../model/types";
import { Rng } from "../core/rng";
import { clamp } from "../core/util";
import type { FightPlan } from "./plan";

export type Mods = Partial<Record<AttrKey, number>>;

export interface PlanFactor {
  id: string;
  /** Works for the plan, or against it. */
  good: boolean;
  /** What a coach would say, about the opponent as "him". */
  text: string;
  /** 0..1, how much it matters. */
  w: number;
  /** Changes to the planner's attributes and to the opponent's, as fractions (0.1 = 10%). */
  me: Mods;
  opp: Mods;
  /** A tell the plan walks through. */
  tell?: TellId;
}

const avg = (...v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const strikeScore = (a: Attrs) => avg(a.boxing, a.kicks, a.power, a.strikeDef, a.counters);
const groundScore = (a: Attrs) => avg(a.passing, a.subs, a.topControl, a.groundStrikes);
/** 0 at `from`, 1 at `from + span`. */
const ramp = (x: number, from: number, span = 4) => clamp((x - from) / span, 0, 1);
const scale = (m: Mods, w: number): Mods => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, (v as number) * w])) as Mods;

function f(id: string, good: boolean, w: number, text: string, me: Mods, opp: Mods = {}): PlanFactor | null {
  if (w <= 0.05) return null;
  return { id, good, text, w, me: scale(me, w), opp: scale(opp, w) };
}

/** The plan read against the opponent's attributes: what it attacks well, and where it walks into his strength. */
export function planFactors(p: FightPlan, me: Attrs, opp: Attrs): PlanFactor[] {
  const out: (PlanFactor | null)[] = [];
  const shoots = p.takedowns >= 3;
  const stands = p.takedowns <= 1;
  // The wrestling.
  const wrestle = avg(me.takedowns, me.takedowns, me.clinchControl) - opp.tdd;
  if (shoots) {
    out.push(f("td-good", true, ramp(wrestle, 1), "Takedowns against a takedown defence that can't hold them", { takedowns: 0.14, topControl: 0.06 }));
    out.push(f("td-bad", false, ramp(-wrestle, 1), "Shooting on a better wrestler: the shots get stuffed and the gas tank pays", { takedowns: -0.15, cardio: -0.06 }));
  }
  // Keeping it standing against the better grappler.
  const grap = groundScore(opp) - groundScore(me) + (opp.takedowns - me.tdd) / 2;
  if (stands && (p.defense === "tdd" || p.bottom === "getup")) out.push(f("stand-good", true, ramp(grap, 1.5), "Keeping it standing against the better grappler", { tdd: 0.12, scrambles: 0.08 }));
  if (!stands && p.bottom === "guard") out.push(f("guard-bad", false, ramp(grap + (opp.passing - me.bottomGame) / 2, 2), "Happy to fight off the back against a better grappler", { bottomGame: -0.1, subDef: -0.06 }));
  // The striking: where the plan wants the exchanges.
  const strike = strikeScore(me) - strikeScore(opp);
  if (stands && (p.range >= 1 || p.risk >= 1)) {
    out.push(f("pocket-good", true, ramp(strike, 1), "Winning the exchanges in the pocket: the better striker up close", { boxing: 0.08, power: 0.06 }));
    out.push(f("pocket-bad", false, ramp(-strike, 1), "Standing in the pocket with the better striker", { strikeDef: -0.12, chin: -0.05 }));
  }
  if (p.range <= -1) {
    const feet = me.footwork - opp.footwork;
    out.push(f("long-good", true, ramp(feet, 1.5), "Long range, on quicker feet than his", { footwork: 0.1, strikeDef: 0.06 }));
    out.push(f("long-bad", false, ramp(-feet, 1.5), "Trying to stay long against feet that cut the cage off", { footwork: -0.1 }));
  }
  // The target.
  if (p.target === "legs") {
    const legDef = avg(opp.footwork, opp.toughness);
    out.push(f("legs-good", true, ramp(12.5 - legDef, 0, 4), "Chopping the legs of a fighter who can't move off them", { kicks: 0.12 }, { footwork: -0.06 }));
    out.push(f("legs-bad", false, ramp(legDef - 14.5, 0, 3), "Kicking the legs of a fighter who checks and counters them", { kicks: -0.08 }));
  } else if (p.target === "body") {
    out.push(f("body-good", true, ramp(12.5 - opp.cardio, 0, 4), "Body work on a short gas tank", { boxing: 0.04 }, { cardio: -0.1 }));
    out.push(f("body-bad", false, ramp(opp.cardio - 15.5, 0, 3), "Body work on a gas tank that doesn't empty", { boxing: -0.04 }));
  } else if (p.target === "head") {
    out.push(f("head-good", true, ramp(11.5 - opp.chin, 0, 4), "Head hunting against a chin that has gone before", { power: 0.1 }));
    out.push(f("head-bad", false, ramp(avg(opp.chin, opp.strikeDef) - 15, 0, 3), "Head hunting a granite chin behind a tight guard", { power: -0.07, cardio: -0.03 }));
  }
  // The pace.
  if (p.tempo >= 1) {
    const gas = me.cardio - opp.cardio;
    out.push(f("pace-good", true, ramp(gas, 1), "A pace he can't keep up with", { workRate: 0.06 }, { cardio: -0.1 }));
    out.push(f("pace-bad", false, ramp(-gas, 1), "A pace your own gas tank can't keep up with", { cardio: -0.1 }));
  }
  // Waiting to counter.
  if (p.counter >= 1) {
    out.push(f("counter-good", true, ramp(me.counters - opp.boxing, 0, 4) * ramp(opp.aggression, 10, 4), "Countering a fighter who comes forward into the shots", { counters: 0.12 }));
    out.push(f("counter-bad", false, ramp(10.5 - opp.aggression, 0, 4), "Waiting to counter a fighter who won't lead: the rounds go by", { workRate: -0.08 }));
  }
  // The defence.
  if (p.defense === "tdd") out.push(f("tdd-good", true, ramp(opp.takedowns - me.tdd, 0, 4) * ramp(opp.takedowns, 11, 4), "The takedown defence ready for his shot", { tdd: 0.1 }));
  if (p.defense === "guard") out.push(f("guard-good", true, ramp(avg(opp.power, opp.boxing), 13, 4), "A high guard against his power", { strikeDef: 0.08, chin: 0.05 }));
  if (p.defense === "move") out.push(f("move-good", true, ramp(opp.aggression, 12, 4) * ramp(me.footwork, 11, 4), "Moving and angling off his pressure", { footwork: 0.08, strikeDef: 0.05 }));
  // On top.
  if (!stands) {
    if (p.top === "subs") {
      const d = me.subs - opp.subDef;
      out.push(f("subs-good", true, ramp(d, 1), "Hunting submissions on a fighter who can't defend them", { subs: 0.14 }));
      out.push(f("subs-bad", false, ramp(-d, 1), "Hunting submissions on a fighter who defends them and takes the position", { subs: -0.1, topControl: -0.06 }));
    } else if (p.top === "gnp") out.push(f("gnp-good", true, ramp(me.groundStrikes - opp.bottomGame, 1), "Ground and pound on a fighter who can't tie you up", { groundStrikes: 0.12 }));
    else if (p.top === "control") out.push(f("ride-good", true, ramp(me.topControl - opp.scrambles, 1), "Holding him down: he can't scramble out", { topControl: 0.12 }));
  }
  // The clinch.
  if (p.clinch >= 1) {
    const c = avg(me.clinchControl, me.clinchStrikes) - avg(opp.clinchControl, opp.clinchStrikes);
    out.push(f("clinch-good", true, ramp(c, 1), "The clinch, where you're the stronger one", { clinchControl: 0.1, clinchStrikes: 0.08 }));
    out.push(f("clinch-bad", false, ramp(-c, 1), "Tying up with a fighter who's better in the clinch", { clinchControl: -0.1 }));
  }
  return out.filter((x): x is PlanFactor => !!x).sort((a, b) => b.w - a.w);
}

// ---------- tells ----------

export type TellId = "dropsHand" | "fadesLate" | "shootsOffFence" | "panicsBottom" | "noChecks" | "overcommits" | "slowStarter" | "chinUp" | "shellsUp" | "leansClinch" | "givesBack";

export interface TellDef {
  /** What the tape shows, about "him". */
  text: string;
  /** Who has it: only fighters whose game allows it. */
  has: (a: Attrs) => boolean;
  /** The plan that walks through it. */
  beats: (p: FightPlan) => boolean;
  /** The plan, in words. */
  plan: string;
  me: Mods;
  opp: Mods;
  /** The commentary when it happens. */
  line: string;
}

export const TELLS: Record<TellId, TellDef> = {
  dropsHand: { text: "drops the right hand after he jabs", has: (a) => a.strikeDef < 14.5, beats: (p) => p.counter >= 1 && p.takedowns <= 2, plan: "wait for the jab and counter over it", me: { counters: 0.16, power: 0.06 }, opp: { strikeDef: -0.1 }, line: "He drops the hand after the jab again, and the counter is right there." },
  fadesLate: { text: "fades badly after the second round", has: (a) => a.cardio < 13.5, beats: (p) => p.tempo >= 1 || p.target === "body", plan: "a high pace or body work", me: {}, opp: { cardio: -0.16, strikeDef: -0.05 }, line: "He's slowing down badly: the pace is getting to him." },
  shootsOffFence: { text: "shoots for a takedown whenever he's backed onto the fence", has: (a) => a.takedowns >= 11, beats: (p) => p.defense === "tdd" || (p.cage && p.takedowns <= 1), plan: "takedown defence ready on the fence", me: { tdd: 0.12 }, opp: { takedowns: -0.16 }, line: "Backed onto the fence, he shoots as he always does, and it's read: sprawl." },
  panicsBottom: { text: "panics when he's on his back", has: (a) => a.bottomGame < 13.5, beats: (p) => p.takedowns >= 2 && (p.top === "gnp" || p.top === "control"), plan: "take him down and stay there", me: { topControl: 0.1, groundStrikes: 0.1 }, opp: { bottomGame: -0.14, scrambles: -0.1 }, line: "He's on his back and panicking, giving up position." },
  noChecks: { text: "doesn't check the low kick", has: (a) => a.footwork < 14.5, beats: (p) => p.target === "legs" || p.kicks >= 1, plan: "kick the legs", me: { kicks: 0.16 }, opp: { footwork: -0.06 }, line: "Another low kick lands and he still won't lift the shin." },
  overcommits: { text: "overcommits on his power shots", has: (a) => a.power >= 12 && a.discipline < 14, beats: (p) => p.defense === "move" || (p.counter >= 1 && p.risk <= 0), plan: "move and angle off, or a patient counter game", me: { counters: 0.14, strikeDef: 0.08 }, opp: { strikeDef: -0.06 }, line: "He loads up, misses big and pays for it." },
  slowStarter: { text: "starts slowly", has: (a) => a.workRate < 14, beats: (p) => p.tempo >= 2, plan: "a relentless pace from the first bell", me: { boxing: 0.07 }, opp: { strikeDef: -0.08 }, line: "He's slow out of the blocks again and getting caught cold." },
  chinUp: { text: "leaves the chin up when he kicks", has: (a) => a.kicks >= 12, beats: (p) => p.range >= 1 && p.kicks <= 0 && p.takedowns <= 2, plan: "walk him down, inside the kick, hands only", me: { power: 0.1, boxing: 0.05 }, opp: { strikeDef: -0.06 }, line: "He kicks with the chin up, and he's punished for it." },
  shellsUp: { text: "shells up and stops punching back when he's hurt", has: (a) => a.composure < 13, beats: (p) => p.finish && p.risk >= 1, plan: "go for the finish when he's hurt", me: { power: 0.08, groundStrikes: 0.06 }, opp: { strikeDef: -0.08 }, line: "He's hurt and he shells up. Nothing is coming back!" },
  leansClinch: { text: "leans on you in the clinch with his head down", has: (a) => a.clinchControl >= 11, beats: (p) => p.clinch >= 1, plan: "seek the clinch and knee up the middle", me: { clinchStrikes: 0.16 }, opp: { clinchControl: -0.08, strikeDef: -0.04 }, line: "He leans in the clinch with the head down: knees up the middle." },
  givesBack: { text: "gives up his back in the scrambles", has: (a) => a.scrambles < 13.5, beats: (p) => p.takedowns >= 3 && (p.top === "subs" || p.top === "balanced"), plan: "wrestle him and hunt the back", me: { subs: 0.14, topControl: 0.06 }, opp: { subDef: -0.1, scrambles: -0.06 }, line: "He turns away in the scramble and gives up the back." },
};

export const TELL_IDS = Object.keys(TELLS) as TellId[];

/**
 * A fighter's habits: one to three, from what his game allows, the same every time. The smartest
 * fighters have fewer; a fighter who has changed (new attributes) can lose a habit or find one.
 */
export function tellsOf(fi: Fighter): TellId[] {
  const a = fi.attrs;
  const rng = new Rng(`tells:${fi.id}`);
  const fit = TELL_IDS.filter((t) => TELLS[t].has(a));
  for (let i = fit.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [fit[i], fit[j]] = [fit[j], fit[i]];
  }
  const n = a.fightIQ >= 17 ? 1 : a.fightIQ < 10 ? 3 : 2;
  return fit.slice(0, n);
}

/** The tells a plan walks through. */
export function tellFactors(p: FightPlan, tells: TellId[]): PlanFactor[] {
  return tells.filter((t) => TELLS[t].beats(p)).map((t) => ({ id: `tell:${t}`, good: true, text: `He ${TELLS[t].text}: the plan is built for it`, w: 1, me: { ...TELLS[t].me }, opp: { ...TELLS[t].opp }, tell: t }));
}

/** Everything a plan does against one opponent. */
export function fitOf(p: FightPlan, me: Fighter, opp: Fighter, tells = true): PlanFactor[] {
  // A smart fighter makes more of a habit on the night: fight IQ 6 takes three quarters of it, 18 a quarter more.
  const k = 0.75 + 0.5 * Math.min(1, Math.max(0, (me.attrs.fightIQ - 6) / 12));
  const tf = tells ? tellFactors(p, tellsOf(opp)).map((x) => ({ ...x, me: scale(x.me, k), opp: scale(x.opp, k) })) : [];
  return [...tf, ...planFactors(p, me.attrs, opp.attrs)];
}

/** One number for a plan, -1 (walks into everything) .. 1 (built for him). */
export function fitScore(fs: PlanFactor[]): number {
  const s = fs.reduce((a, x) => a + (x.good ? 1 : -1) * x.w, 0);
  return clamp(s / 3, -1, 1);
}

export function fitWord(s: number): string {
  if (s >= 0.6) return "Built for him";
  if (s >= 0.25) return "A good plan";
  if (s > -0.1) return "Middling";
  if (s > -0.4) return "Risky";
  return "Plays into his hands";
}

/** How hard the factors bite, and the most any one attribute moves (tuned in the lab against fights). */
export let FIT_GAIN = 2.5;
export let FIT_CAP = 0.45;
/**
 * A good plan wins rounds more than it ends fights: it puts a fighter where the opponent is weak,
 * but the power, the chin and the choke are what they were. On these attributes the factors count
 * less (with the full effect, both camps' plans took six points off the decisions in every fight of yours).
 */
export let FIT_FINISH = 0.4;
const FINISHERS = new Set<AttrKey>(["power", "chin", "recovery", "subs", "subDef", "groundStrikes", "strikeDef"]);
/** The strikes themselves, in between: one habit found on tape once made a flyweight's knees half as good again, and half his fights knockouts. */
export let FIT_STRIKE = 0.55;
const STRIKERS = new Set<AttrKey>(["boxing", "kicks", "clinchStrikes", "counters"]);
/**
 * The multipliers on each side's attributes. `k` scales everything (the difficulty and how
 * sharp the camp got the plan); `blunt` takes some of the good away (he prepared for it).
 */
export function fitMods(fs: PlanFactor[], k: number, blunt = 0): { me: Mods; opp: Mods } {
  k *= FIT_GAIN;
  const me: Mods = {};
  const opp: Mods = {};
  for (const x of fs) {
    const g = x.good ? k * (1 - blunt) : k;
    for (const [a, v] of Object.entries(x.me)) me[a as AttrKey] = (me[a as AttrKey] ?? 0) + (v as number) * g;
    for (const [a, v] of Object.entries(x.opp)) opp[a as AttrKey] = (opp[a as AttrKey] ?? 0) + (v as number) * g;
  }
  for (const m of [me, opp]) for (const a of Object.keys(m) as AttrKey[]) m[a] = clamp(m[a]!, -FIT_CAP, FIT_CAP) * (FINISHERS.has(a) ? FIT_FINISH : STRIKERS.has(a) ? FIT_STRIKE : 1);
  return { me, opp };
}
