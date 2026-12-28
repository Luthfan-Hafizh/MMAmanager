// Techniques around the gym and the fight: what each level gives, how a move fits the
// fighter, the coach's pick for a camp, the moves worth drilling, and what a fight teaches.

import { TECH_IDS, techIs, TECHNIQUES, type TechGroup, type TechId } from "../data/techniques";
import { ATTR_INFO, type AttrKey } from "../model/attributes";
import type { Bout, Fact, Fighter, TrainingPlan, World } from "../model/types";
import { notify } from "./inbox";
import { attrRange, fogWidth } from "./intel";
import { techWeek } from "./training";
import { lowerStart, clamp, listText, plural } from "../core/util";

/** What each level gives in a fight. */
export const LEVEL_GIVES = ["Not in the game plan", "In the game plan: thrown when it fits", "Thrown more, and lands cleaner", "Second nature: thrown without thinking, the best it gets"];

/** How far each technique is toward its next level (0..1), kept on the fighter's career. */
export function techProgress(w: World, f: Fighter): Partial<Record<TechId, number>> {
  const fc = w.career.fc[f.id] as unknown as { drill?: Partial<Record<TechId, number>> } | undefined;
  return fc?.drill ?? {};
}

/** Adds progress to a technique; returns the new level when it moves up. */
export function bumpTech(w: World, f: Fighter, t: TechId, amount: number): number | null {
  const fc = w.career.fc[f.id] as unknown as ({ drill?: Partial<Record<TechId, number>>; plan?: TrainingPlan } | undefined);
  if (!fc || (f.tech[t] ?? 0) >= 3) return null;
  fc.drill = fc.drill ?? {};
  const cur = (fc.drill[t] ?? 0) + amount;
  if (cur < 1) {
    fc.drill[t] = Math.round(cur * 1000) / 1000;
    return null;
  }
  fc.drill[t] = 0;
  const lvl = Math.min(3, (f.tech[t] ?? 0) + 1);
  f.tech[t] = lvl;
  if (lvl >= 3 && fc.plan?.drill === t) fc.plan.drill = null;
  return lvl;
}

/**
 * How well the fighter's attributes suit a move, against the fighter's own level: the
 * attributes a move uses set how fast it grows, so the ones built on strengths come quicker.
 */
export function techFit(f: Fighter, t: TechId): { label: string; tone: "good" | "" | "warn"; uses: string } {
  const def = TECHNIQUES[t];
  const avg = def.uses.reduce((a, k) => a + f.attrs[k], 0) / def.uses.length;
  const vals = Object.values(f.attrs);
  const mean = vals.reduce((a, v) => a + v, 0) / vals.length;
  const uses = def.uses.map((k) => lowerStart(ATTR_INFO[k].name)).join(" and ");
  if (avg >= mean + 1.5) return { label: "Suits you: grows faster", tone: "good", uses };
  if (avg <= mean - 1.5) return { label: "Weaker fit: grows slower", tone: "warn", uses };
  return { label: "Fair fit", tone: "", uses };
}

/** Weeks to the next level at a week's pace (real months, with camps and light weeks, give about half the set week's pace). */
export function weeksTo(p: number, step: number): number {
  return step > 0 ? Math.max(1, Math.ceil((1 - p) / (step * 0.5))) : Infinity;
}

/** "Working in ~12 wks", or "Working: slow on this plan" when it is a long way off. */
export function nextText(level: string, weeks: number): string {
  return Number.isFinite(weeks) && weeks <= 52 ? `${level} in ~${weeks} wk${weeks === 1 ? "" : "s"}` : `${level}: ${Number.isFinite(weeks) ? "slow on this plan" : "not on this plan"}`;
}

/** "~12 wks", or an honest word when it is a long way off. */
export function weeksText(weeks: number): string {
  if (!Number.isFinite(weeks)) return "not this plan";
  if (weeks > 52) return "slow on this plan";
  return `~${weeks} wk${weeks === 1 ? "" : "s"}`;
}

const best = (f: Fighter, ids: TechId[], min = 1): TechId | null => {
  const known = ids.filter((t) => (f.tech[t] ?? 0) >= min && (f.tech[t] ?? 0) < 3);
  return known.sort((a, b) => (f.tech[b] ?? 0) - (f.tech[a] ?? 0))[0] ?? null;
};

/** The coach's pick for the camp: one move for this opponent, and why. */
export function campAdvice(w: World, f: Fighter): { tech: TechId; why: string; opp: Fighter } | null {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  if (!b || b.status !== "booked") return null;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  if (!opp) return null;
  const me = f.attrs;
  // Read from what you can see: on Very hard, the middle of his ranges until he's studied.
  const fog = fogWidth(w, opp);
  const o = fog ? (Object.fromEntries(Object.keys(opp.attrs).map((k) => [k, attrRange(w, opp, k as AttrKey, fog).reduce((a, v) => a + v / 2, 0)])) as typeof opp.attrs) : opp.attrs;
  const n = opp.surname;
  const open = (t: TechId) => (f.tech[t] ?? 0) < 3;
  // A real weapon: high, and the best thing in that side of the game (not a striker's stray number).
  const shooter = o.takedowns >= 14 && o.takedowns >= Math.max(o.boxing, o.kicks);
  const kicker = o.kicks >= 14 && o.kicks >= Math.max(o.boxing, o.takedowns);
  const rules: [boolean, TechId, string, number][] = [
    [shooter && me.subs >= 11, "guillotine", `Takedowns are ${n}'s main weapon: a guillotine makes every lazy shot cost something.`, o.takedowns + 1],
    [shooter, "sprawl", `Takedowns are ${n}'s main weapon: hips back, heavy, and make every shot cost.`, o.takedowns],
    [o.tdd <= 9 && me.takedowns >= 11, me.scrambles > me.strength ? "singleLeg" : "doubleLeg", `${n}'s takedown defence is a weak spot: chain the takedowns and the fight goes where you want it.`, 22 - o.tdd],
    [o.bottomGame <= 9 && me.topControl >= 11, "gnp", `${n} is poor off the back: get on top and punish.`, 21 - o.bottomGame],
    [o.subDef <= 9 && me.subs >= 11, o.bottomGame <= 10 ? "rnc" : "armTriangle", `${n}'s submission defence is a weak spot: the chances will come.`, 21 - o.subDef],
    [(opp.tech.checkKicks ?? 0) === 0 && o.footwork <= 11 && me.kicks >= 10, "calfKick", `${n} doesn't check kicks: the calf kick takes the stance away.`, 18 - o.footwork],
    [kicker, "checkKicks", `Kicks are ${n}'s main weapon: lift the shin and they hurt the kicker.`, o.kicks],
    [o.strikeDef <= 9 && me.boxing >= 11, "jab", `${n}'s striking defence is a weak spot: a sharp jab finds the range for everything behind it.`, 20 - o.strikeDef],
    [o.cardio <= 9 && me.kicks >= 10, "bodyKick", `${n}'s gas tank is a weak spot: body kicks bring the fade forward.`, 20 - o.cardio],
  ];
  const pick = rules.filter(([ok, t]) => ok && open(t)).sort((a, b) => b[3] - a[3])[0];
  return pick ? { tech: pick[1], why: pick[2], opp } : null;
}

export interface DrillOption {
  tech: TechId;
  level: number;
  p: number;
  /** Weeks to the next level with the focus on it, and without. */
  with: number;
  without: number;
  signature: boolean;
  advised: boolean;
}

/** The moves worth drilling, best first: the coach's pick, the style's moves, the ones close to a level, the ones that suit the body. */
export function drillOptions(w: World, f: Fighter, plan: TrainingPlan, mul: number, n = 6): DrillOption[] {
  const prog = techProgress(w, f);
  const base = new Map(techWeek(w, f, { ...plan, drill: null }, mul).map((x) => [x.tech, x] as const));
  const advice = campAdvice(w, f);
  const out: (DrillOption & { score: number })[] = [];
  for (const t of TECH_IDS) {
    const lvl = f.tech[t] ?? 0;
    if (lvl >= 3) continue;
    const b = base.get(t);
    const sig = !!b?.signature;
    if (TECHNIQUES[t].exclusive && lvl === 0 && !sig) continue;
    const p = prog[t] ?? 0;
    const fit = TECHNIQUES[t].uses.reduce((a, k) => a + f.attrs[k], 0) / TECHNIQUES[t].uses.length;
    const advised = advice?.tech === t;
    const score = (advised ? 6 : 0) + (sig ? 3 : 0) + p * 3 + (lvl >= 1 ? 1 : 0) + (fit - 10) / 4;
    out.push({ tech: t, level: lvl, p, with: 0, without: weeksTo(p, b?.progress ?? 0), signature: sig, advised, score });
  }
  const top = out.sort((a, b) => b.score - a.score).slice(0, n);
  for (const o of top) {
    const step = techWeek(w, f, { ...plan, drill: o.tech }, mul).find((x) => x.tech === o.tech)?.progress ?? 0;
    o.with = weeksTo(o.p, step);
  }
  return top.map(({ score: _s, ...o }) => o);
}

/** The technique a finish was made with, by its detail ("Head kick", "Rear-naked choke", "Leg kicks"). */
function finishTech(f: Fighter, detail: string, ground: boolean): TechId | null {
  const d = detail.toLowerCase();
  if (/injury|stoppage/.test(d)) return null;
  const pairs: [RegExp, TechId][] = [
    [/rear-naked|neck crank/, "rnc"], [/guillotine/, "guillotine"], [/d'arce|anaconda|necktie/, "darce"], [/arm-triangle|north-south|ezekiel|von flue/, "armTriangle"], [/triangle/, "triangle"],
    [/armbar/, "armbar"], [/kimura|americana/, "kimura"], [/heel hook|kneebar|ankle lock|slicer/, "heelHook"], [/twister/, "backTake"],
    [/wheel kick|spinning back kick/, "spinningBackKick"], [/slam/, (f.tech.bodyLock ?? 0) > (f.tech.doubleLeg ?? 0) ? "bodyLock" : "doubleLeg"],
    [/head kick/, (f.tech.questionMark ?? 0) > (f.tech.headKick ?? 0) ? "questionMark" : "headKick"], [/flying knee/, "flyingKnee"], [/knee/, "plumKnees"],
    [/backfist|back elbow/, "spinningBackfist"], [/superman/, "superman"], [/body kick/, "bodyKick"], [/to the body/, "liverShot"],
    [/leg kicks/, (f.tech.calfKick ?? 0) >= (f.tech.legKick ?? 0) ? "calfKick" : "legKick"],
  ];
  for (const [re, t] of pairs) if (re.test(d)) return t;
  if (/elbow/.test(d)) return ground ? "gnp" : "elbows";
  if (/punch/.test(d)) return ground ? "gnp" : best(f, ["overhand", "counterRight", "uppercut", "checkHook", "jab"], 0) ?? "overhand";
  return null;
}

/**
 * What the cage teaches the head, that no gym can: staying calm, sticking to the plan, reading an
 * opponent, and finding something when it's hard. A long fight teaches more than a quick one, a belt
 * or a main event more than an undercard, and each lesson less the more of them there have been.
 */
export function mindAfterFight(w: World, f: Fighter, b: Bout): { k: AttrKey; d: number }[] {
  const r = b.res;
  if (!r) return [];
  const minutes = ((r.round - 1) * b.roundSec + r.time) / 60;
  const long = clamp(minutes / 12, 0.25, 1.25);
  const stage = b.kind === "title" || b.kind === "vacant" || b.kind === "interim" ? 1.6 : b.rounds >= 5 ? 1.3 : 1;
  const lost = r.winner !== null && r.winner !== (b.a === f.id ? "a" : "b");
  const lessons: [AttrKey, number][] = [["composure", 0.14], ["discipline", 0.13], ["fightIQ", 0.08], ["heart", minutes > 8 || lost ? 0.08 : 0.02]];
  const out: { k: AttrKey; d: number }[] = [];
  for (const [k, base] of lessons) {
    const d = Math.round(base * long * stage * clamp((19.5 - f.attrs[k]) / 9, 0, 1.2) * 1000) / 1000;
    if (d < 0.005) continue;
    f.attrs[k] = clamp(Math.round((f.attrs[k] + d) * 1000) / 1000, 1, 20);
    out.push({ k, d });
  }
  return out;
}

const GROUP_IDS = (g: TechGroup) => TECH_IDS.filter((t) => TECHNIQUES[t].group === g);

/**
 * What a fight teaches: the move that finished it grows most, and the moves the fight was
 * fought with (the takedowns landed, the leg kicks, the time on top) a little. Only moves
 * already in the game; a loss still teaches, a little less. Said in one message.
 */
/**
 * What the fight taught. A move that went up a level is a message of its own; the rest is a line on
 * the coach's word about the fight (career/afterfight.ts), and comes back from here.
 */
export function techAfterFight(w: World, f: Fighter, b: Bout): Fact[] {
  const r = b.res;
  if (!r || !w.career.fc[f.id] || (r.method !== "KO" && r.method !== "TKO" && r.method !== "SUB" && r.method !== "DEC")) return [];
  const mind = mindAfterFight(w, f, b);
  const i = b.a === f.id ? 0 : 1;
  const me = r.stats?.[i];
  const them = r.stats?.[1 - i];
  const won = r.winner === (i === 0 ? "a" : "b");
  const k = won ? 1 : 0.7;
  const gains = new Map<TechId, { amt: number; why: string }>();
  const add = (t: TechId | null, amt: number, why: string) => {
    if (!t || (f.tech[t] ?? 0) >= 3 || gains.has(t)) return;
    gains.set(t, { amt: amt * k, why });
  };
  if (won && r.method !== "DEC") {
    const ground = !!me && me.ground > me.dist + me.clinch;
    const ft = finishTech(f, r.detail, ground);
    // "Punches": the fighter's best punch takes the credit, as the hands that did it.
    const generic = /^punch/i.test(r.detail) && !ground;
    add(ft, ft && (f.tech[ft] ?? 0) >= 1 ? 0.5 : 0.35, generic ? "the punches that finished the fight" : "finished the fight with it");
  }
  if (me) {
    if (me.tdL >= 2) add(best(f, ["doubleLeg", "singleLeg", "bodyLock", "trip", "judoThrow", "cageWrestling"]), 0.15, `${plural(me.tdL, "takedown")} landed`);
    if (me.ctrl >= 120) add(best(f, GROUP_IDS("Top game")), 0.15, `${Math.round(me.ctrl / 60)} minutes on top`);
    if (me.leg >= 8) add(best(f, ["calfKick", "legKick"]), 0.12, `${me.leg} leg kicks landed`);
    if (me.body >= 10) add(best(f, ["bodyKick", "liverShot"]), 0.12, `${me.body} to the body`);
    if (me.head >= 20) add(best(f, ["jab", "overhand", "counterRight", "checkHook", "uppercut"]), 0.12, `${me.head} to the head`);
    if (me.subA >= 2) add(best(f, GROUP_IDS("Submissions")), 0.12, `${me.subA} submission attempts`);
  }
  if (them && them.tdA >= 4 && them.tdL <= 1) add(best(f, ["sprawl"]), 0.15, `${them.tdA - them.tdL} of ${plural(them.tdA, "takedown")} stopped`);
  if (!gains.size && !mind.length) return [];
  const facts: { k: string; v: string; tone?: "good" }[] = [];
  const ups: string[] = [];
  for (const [t, g] of gains) {
    const lvl = bumpTech(w, f, t, g.amt);
    const name = TECHNIQUES[t].name;
    if (lvl) {
      ups.push(`${name} ${techIs(t)} now ${["", "working", "sharp", "second nature"][lvl]}`);
      facts.push({ k: name, v: `Now ${["", "working", "sharp", "second nature"][lvl]}: ${g.why}`, tone: "good" });
    } else facts.push({ k: name, v: `+${Math.round(g.amt * 100)}% to the next level: ${g.why}` });
  }
  // The head: said once it adds up to something.
  const head = mind.filter((x) => x.d >= 0.05);
  if (head.length) facts.push({ k: "The head", v: `${listText(head.map((x) => `${lowerStart(ATTR_INFO[x.k].name)} +${x.d.toFixed(1)}`))}: what only the cage teaches`, tone: "good" });
  if (!facts.length) return [];
  if (!ups.length) return [{ k: "Learned", v: facts.map((x) => (x.k === "The head" ? x.v.split(":")[0] : `${x.k} ${x.v.split(" ")[0]}`)).join(", "), tone: "good" }];
  notify(w, {
    kind: "training",
    fighter: f.id,
    from: "Head coach",
    subject: `${ups[0]}, from the fight`,
    body: `You learned in there: a move that works under the lights grows faster than any drill. ${ups.length > 1 ? `${ups.join("; ")}. ` : ""}It shows in the gym from this week.`,
    facts,
  });
  return [];
}
