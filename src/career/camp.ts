// The fight camp: weeks to prepare, sparring partners who look like the
// opponent, a nutritionist for the cut, film study, and the game plan. On the
// day before the fight, the scale.

import { assists } from "./difficulty";
import { campMul } from "./grind";
import { campReport, planFromReport, reportPrep, scoutWeek } from "./scout";
import { nutritionOf, siteCostPerWeek, sitePrep, staffNum } from "./staff";
import type { Rng } from "../core/rng";
import { clamp } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import type { Bout, Camp, Drill, Fighter, World } from "../model/types";
import { STYLE_NAMES, stylePlan, suggestPlan, TAKEDOWN_TEXT } from "../engine/plan";
import { edgesFor } from "../engine/range";
import { fullName } from "../world/core";
import { fightStyle } from "../world/fightstyle";
import { ledger } from "./money";
import { awayText, boutLimit, cutCheck, hydrationFail, noCut, noticeHurt, walkScale } from "./shortnotice";
import { scaleDay, type ScaleResult } from "./weighin";
import { twistOppScale, twistScale } from "./twists";
import { coachRead, planOnRead } from "./coachread";

export const SPARRING_NAMES = ["Gym partners", "Brought-in partners", "Elite partners"];
export const NUTRITION_NAMES = ["Do it yourself", "Nutritionist", "Full cut team"];
export const CUT_NAMES: Record<Camp["cut"], string> = { early: "Diet down early", standard: "Standard water cut", late: "Big late cut" };

export function campCost(c: Pick<Camp, "sparring" | "nutrition" | "weeks" | "site" | "drill">, tier: string, mul = 1): number {
  const scale = tier === "major" || tier === "league" ? 1 : tier === "regional" || tier === "tryout" ? 0.55 : 0.3;
  const spar = [0, 900, 2600][c.sparring] * c.weeks * scale;
  const nut = [0, 1500, 4500][c.nutrition] * (scale < 0.5 ? 0.5 : 1);
  const away = siteCostPerWeek(c.site) * c.weeks * Math.max(0.6, scale);
  const drill = c.drill ? DRILL_WEEK * c.weeks * scale : 0;
  return Math.round(((spar + nut + away + drill) * mul) / 50) * 50;
}

/** Flying in partners who fight like the opponent, a week at the top level. */
export const DRILL_WEEK = 2000;

export const DRILL_NAMES: Record<Drill, string> = { strike: "striking", grapple: "wrestling and grappling" };

/**
 * What the camp's partners should copy: the opponent's grappling when his likely game
 * plan is to take the fight down often, his striking otherwise. Measured over paired
 * fights at the top level: against strikers and mixed fighters, copying the striking
 * adds about 3-4 points of win chance (the grappling 1-2); against wrestlers and
 * submission hunters, copying the grappling adds about 6 (the striking 1.5-4.5).
 */
export function drillFor(f: Fighter, opp: Fighter): { k: Drill; plan: string } {
  const p = suggestPlan(opp.attrs, f.attrs, opp.reach - f.reach, undefined, { me: fightStyle(opp), opp: fightStyle(f) });
  return { k: p.takedowns >= 3 ? "grapple" : "strike", plan: `${STYLE_NAMES[p.style]} game plan, takedowns ${TAKEDOWN_TEXT[p.takedowns].toLowerCase()}` };
}

export function startCamp(w: World, f: Fighter, b: Bout): Camp {
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const weeks = clamp(Math.round((b.day - w.day) / 7), 1, 12);
  const tier = PROMOTIONS[b.promo].tier;
  // Easy and Normal: the camp builds the plan for this opponent. Hard: it starts from how you fight, and the rest is yours.
  // Easy and Normal: the coach turns it towards what the scout's first read says (career/scout.ts).
  // And on the head coach's own read of the fight, which can be wrong (career/coachread.ts).
  const read = coachRead(w, f, b);
  const plan = assists(w).autoPlan
    ? (() => {
        const p = planFromReport(suggestPlan(f.attrs, opp.attrs, f.reach - opp.reach, edgesFor(f, opp, tier === "amateur"), { me: fightStyle(f), opp: fightStyle(opp) }), campReport(w, f, opp, b, 0), f.attrs.takedowns >= 11);
        return read ? planOnRead(p, read.key) : p;
      })()
    : stylePlan(f.attrs, fightStyle(f));
  const camp: Camp = {
    bout: b.id,
    start: w.day,
    weeks,
    sparring: tier === "major" || tier === "league" ? 1 : 0,
    nutrition: tier === "amateur" || tier === "local" ? 0 : 1,
    cut: "standard",
    plan,
    study: 0,
    sharp: 0.35,
    cost: 0,
    paid: false,
    site: "home",
  };
  camp.cost = campCost(camp, tier, campMul(w, f, camp.site));
  const fc = w.career.fc[f.id];
  if (fc) {
    fc.camp = camp;
    fc.campBout = b.id;
    fc.weighed = undefined;
    fc.campCut = undefined;
    fc.campPrep = undefined;
  }
  return camp;
}

/** The weekly camp work: film study, and the bill for the camp at its start. */
export function campWeek(w: World, f: Fighter, filmSessions: number, sparSessions: number, intensity?: 0 | 1 | 2): void {
  const fc = w.career.fc[f.id];
  const camp = fc?.camp;
  if (!camp) return;
  const b = w.bouts[camp.bout];
  if (!b || b.status !== "booked") {
    fc!.camp = null;
    return;
  }
  // Partners who fight like him teach as much as the tape does.
  camp.study = clamp(camp.study + filmSessions * 0.09 + sparSessions * (0.03 * camp.sparring + (camp.drill ? 0.03 : 0)), 0, 1);
  // A week of drilling the plan: sparring rounds run it, the film sessions rehearse it.
  // The S&C coach's Peaking: the taper timed to the night.
  camp.sharp = clamp((camp.sharp ?? 0.35) + 0.12 + sparSessions * 0.015 + filmSessions * 0.02 + (staffNum(w, f, "sc", 2) - 10) * 0.004, 0, 1);
  // The scout: the fee, and each report as it comes.
  scoutWeek(w, f, camp, b);
  // The week as it went, for the camp's timeline (career/campline.ts).
  camp.log = [...(camp.log ?? []), { f: Math.round(f.fatigue), s: Math.round(f.sharp), sp: sparSessions, i: intensity }].slice(-14);
  if (!camp.paid && camp.cost > 0) {
    camp.paid = true;
    const opp = w.fighters[b.a === f.id ? b.b : b.a];
    const drill = camp.drill && opp ? `, partners for ${opp.surname}'s ${DRILL_NAMES[camp.drill]}` : "";
    if (w.career.mode === "fighter") ledger(w, { amount: -camp.cost, what: `Fight camp: ${SPARRING_NAMES[camp.sparring].toLowerCase()}, ${NUTRITION_NAMES[camp.nutrition].toLowerCase()}${drill}`, cat: "camp", fighter: f.id });
    else ledger(w, { amount: -Math.round(camp.cost * 0.35), what: `Share of ${fullName(f)}'s camp`, cat: "camp", fighter: f.id });
  }
}

/** Weight on the morning of the weigh-in, and how hard the cut was. */
export function weighInPlayer(w: World, rng: Rng, f: Fighter, b: Bout): ScaleResult {
  const fc = w.career.fc[f.id];
  const camp = fc?.camp;
  const limit = boutLimit(b);
  const title = b.kind === "title" || b.kind === "interim" || b.kind === "vacant";
  const allow = title ? 0 : 1;
  const over = (f.walk - limit) / limit; // how far the walking weight is above the limit
  // Walking inside the limit (a heavyweight, a spot a division up) there's nothing to cut: the
  // scale says what the fighter weighs, nobody misses, and nothing is drained.
  const bare = noCut(f, limit);
  const weeks = camp ? (b.day - camp.start) / 7 : 2;
  const nut = nutritionOf(w, f);
  const style = camp?.cut ?? "standard";
  // On short notice the clock matters most: what can come off in the days there were.
  const sub = !!b.shortNotice && b.sub === f.id;
  // So does any fight taken inside three weeks: 174 lb to 155 in four days is no easier for
  // having been offered rather than called in as a replacement (the coach's warning counts the
  // same days, career/advisor.ts).
  const daysHad = Math.max(1, b.notice ?? Math.round(weeks * 7));
  const RUSH = { none: -0.4, easy: 0, normal: 0.5, hard: 1.3, "too much": 2.4 };
  const risk = cutCheck(f, limit, daysHad).risk;
  const rush = sub ? RUSH[risk] + 0.4 * noticeHurt(b.notice) : daysHad < 21 ? Math.max(0, RUSH[risk]) : 0;
  // The bigger the cut, the shorter the camp and the worse the support, the harder it is.
  let difficulty = over * 10 - (nut * 0.5) - Math.min(weeks, 10) * 0.07 + rush + (style === "late" ? 0.25 : style === "early" ? -0.2 : 0);
  // The nutritionist's Cutting: the same weight, taken off with less damage.
  difficulty -= (staffNum(w, f, "nutrition", 0) - 10) * 0.03;
  difficulty = clamp(difficulty, -1, 4);
  // ONE's hydration test comes first: nobody steps on the scale until it passes. A fighter who
  // fails rehydrates to pass, and comes in over: the same end as a miss.
  if (b.promo === "one") {
    const cut = Math.max(0, (f.walk - limit) / f.walk);
    if (rng.chance(bare ? 0 : hydrationFail(cut, nut, f.pers.professionalism))) {
      const weight = Math.round((limit + allow + 1 + f.walk * (0.012 + rng.next() * 0.02)) * 10) / 10;
      const drain = clamp(0.06 + Math.max(0, cut - 0.03) * 2, 0, 0.4);
      return {
        weight, made: false, drain, hyd: true,
        text: `${fullName(f)} failed ONE's hydration test: the reading was over 1.0250, and nobody steps on the scale until it passes. Rehydrated to pass, ${f.surname} came in at ${weight.toFixed(1)} lb, ${(weight - limit - allow).toFixed(1)} lb over.`,
      };
    }
  }
  // The nutritionist's Communication: a fighter who understands the plan sticks to it.
  const pMiss = clamp(0.015 + Math.max(0, difficulty - 0.6) * 0.09, 0.005, 0.6) * (1 - f.pers.professionalism / 60) * (1 - (staffNum(w, f, "nutrition", 2) - 10) * 0.03);
  const miss = rng.chance(bare ? 0 : pMiss);
  const weight = bare ? walkScale(f, rng.next()) : miss ? Math.round((limit + allow + 0.2 + rng.next() * rng.next() * 4) * 10) / 10 : Math.round((limit - rng.next() * 0.6 + allow * 0.3) * 10) / 10;
  // Drain on fight night: a hard late cut costs cardio and the chin.
  let drain = bare ? 0 : clamp(0.08 + difficulty * 0.12 + (style === "late" ? 0.06 : style === "early" ? -0.04 : 0) - nut * 0.05, 0, 0.75);
  if (miss) drain *= 0.7;
  const away = b.limit ? "" : awayText(f, b.div);
  const text = miss
    ? `${fullName(f)} came in at ${weight.toFixed(1)} lb, ${(weight - limit - allow).toFixed(1)} lb over the ${title ? "title " : ""}limit. ${title ? "Only the opponent can win the belt now. " : ""}The fight goes ahead at a catchweight; part of the purse goes to the opponent.`
    : bare
    ? `${fullName(f)} weighed in at ${weight.toFixed(1)} lb${away ? ` for a fight at ${DIVISIONS[b.div].name.toLowerCase()} (${limit} lb), ${away}` : `, inside the ${limit} lb limit`}: nothing to cut, and fresh for fight night.`
    : `${fullName(f)} made weight at ${weight.toFixed(1)} lb.${drain > 0.35 ? " It was a hard cut: expect the gas tank to suffer." : drain < 0.12 ? " An easy cut: fresh for fight night." : ""}`;
  return { weight, made: !miss, drain, text };
}

/** The parts of the preparation on fight night, each as it adds to it (career/campline.ts shows them). */
export interface PrepParts {
  /** Eight weeks is a full camp. */
  length: number;
  sharp: number;
  fresh: number;
  partners: number;
  film: number;
  /** The scout's report, right or wrong (career/scout.ts). */
  read: number;
  site: number;
}

/** Arriving fresh: fatigue under 45, better under 25. */
export function freshOf(fatigue: number): number {
  return fatigue > 60 ? -0.35 : fatigue > 45 ? -0.15 : fatigue < 25 ? 0.1 : 0;
}

/**
 * The preparation's parts: today's, or (at) as they'd stand on the night. The fight reads the
 * report as it is; the camp's screens read it as the camp believes it (believed), at a stage.
 */
export function prepParts(w: World, f: Fighter, b: Bout, at?: { fatigue: number; sharp: number; study: number }, believed?: { stage: 0 | 1 | 2 }): PrepParts {
  const camp = w.career.fc[f.id]?.camp;
  const weeks = camp ? (b.day - camp.start) / 7 : 1;
  const full = clamp(Math.sqrt(weeks / 8), 0, 1);
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  return {
    length: -0.45 + full * 0.55,
    sharp: (((at?.sharp ?? f.sharp) - 50) / 100) * 0.5,
    fresh: freshOf(at?.fatigue ?? f.fatigue),
    partners: camp ? [0, 0.12, 0.22][camp.sparring] : 0,
    film: camp ? (at?.study ?? camp.study) * 0.25 : 0,
    read: opp ? reportPrep(w, f, opp, b, !!believed, believed?.stage ?? 2) : 0,
    site: sitePrep(camp),
  };
}

export function prepSum(p: PrepParts): number {
  return clamp(p.length + p.sharp + p.fresh + p.partners + p.film + p.read + p.site, -1, 1);
}

/** Preparation on fight night, -1..1: camp length, sharpness, freshness, partners, film, the report. */
export function campPrep(w: World, f: Fighter, b: Bout): number {
  return prepSum(prepParts(w, f, b));
}

/** Day before the fight: both fighters on the scale, the final numbers for the engine, then a decision. */
export function fightEve(w: World, rng: Rng, b: Bout): void {
  if (b.weighIn) return;
  const mine: Partial<Record<"a" | "b", ScaleResult>> = {};
  for (const side of ["a", "b"] as const) {
    const id = b[side];
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f?.ctrl || !fc) continue;
    if (!fc.camp || fc.camp.bout !== b.id) startCamp(w, f, b);
    const r = onBrokenScale(f, b, side, weighInPlayer(w, rng, f, b));
    fc.weighed = r.weight;
    fc.campCut = r.drain;
    fc.campPrep = campPrep(w, f, b);
    fc.campBout = b.id;
    mine[side] = r;
  }
  // An opponent on a broken scale, or one who couldn't make the weight (career/twists.ts).
  const force: Partial<Record<"a" | "b", { weight: number; miss: boolean }>> = {};
  for (const side of ["a", "b"] as const) {
    if (mine[side]) continue;
    const t = twistOppScale(w, rng, b, side);
    if (t) force[side] = t;
  }
  if (mine.a || mine.b) scaleDay(w, rng, b, mine, force);
}

/** The commission's backup scale reads heavy (career/twists.ts): the reading, and maybe the miss, change. */
function onBrokenScale(f: Fighter, b: Bout, side: "a" | "b", r: ScaleResult): ScaleResult {
  const add = twistScale(b, side).add;
  if (!add) return r;
  const title = b.kind === "title" || b.kind === "interim" || b.kind === "vacant";
  const top = boutLimit(b) + (title ? 0 : 1);
  const weight = Math.round((r.weight + add) * 10) / 10;
  if (weight <= top) return { ...r, weight, text: `${fullName(f)} made weight at ${weight.toFixed(1)} lb on the commission's backup scale.` };
  return { ...r, weight, made: false, drain: r.drain * 0.85, text: `${fullName(f)} came in at ${weight.toFixed(1)} lb on the commission's backup scale, ${(weight - top).toFixed(1)} lb over the ${title ? "title " : ""}limit. The scale reads heavy, but the scale is the scale.` };
}

export function prepText(p: number): string {
  if (p > 0.45) return "Peaking";
  if (p > 0.15) return "Well prepared";
  if (p > -0.15) return "Ready";
  if (p > -0.45) return "Underprepared";
  return "Badly underprepared";
}
