// The fight camp: weeks to prepare, sparring partners who look like the
// opponent, a nutritionist for the cut, film study, and the game plan. On the
// day before the fight, the scale.

import { assists } from "./difficulty";
import { campMul } from "./grind";
import { campReport, planFromReport, reportPrep, scoutWeek } from "./scout";
import { earlyOver, mixOf, mixWeek, partnersOver, siteOver, sizeBack, weeksToCome } from "./campmix";
import { notify } from "./inbox";
import { nutritionOf, siteCostPerWeek, SITE_NAMES, staffNum, topGymFor } from "./staff";
import type { Rng } from "../core/rng";
import { fmtDate } from "../core/time";
import { clamp, money, plural } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import type { Bout, Camp, CampSite, Drill, Fighter, World } from "../model/types";
import { STYLE_NAMES, stylePlan, suggestPlan, TAKEDOWN_TEXT } from "../engine/plan";
import { edgesFor } from "../engine/range";
import { fullName } from "../world/core";
import { fightStyle } from "../world/fightstyle";
import { ledger } from "./money";
import { awayText, boutLimit, cutCheck, hydrationFail, noCut, noticeHurt, walkScale } from "./shortnotice";
import { scaleDay, type ScaleResult } from "./weighin";
import { twistOppScale, twistScale } from "./twists";
import { flyText, planTrip, tripNight, tripOf } from "./trip";
import { coachRead, planOnRead } from "./coachread";
import { cantPay } from "./bank";
import { youOr } from "./clientwords";

export const SPARRING_NAMES = ["Gym partners", "Brought-in partners", "Elite partners"];
export const NUTRITION_NAMES = ["Do it yourself", "Nutritionist", "Full cut team"];
/** The same in a list of what a camp has. */
export const CUT_WITH = ["no help with the cut", "a nutritionist", "a full cut team"];
export const CUT_NAMES: Record<Camp["cut"], string> = { early: "Diet down early", standard: "Standard water cut", late: "Big late cut" };

/** What each choice costs at the top level: the partners by the week, the cut support once. */
const SPAR_WEEK = [0, 900, 2600];
const CUT_HELP = [0, 1500, 4500];

/** A smaller promotion's camp costs less. */
export function campScale(tier: string): number {
  return tier === "major" || tier === "league" ? 1 : tier === "regional" || tier === "tryout" ? 0.55 : 0.3;
}

export function campCost(c: Pick<Camp, "sparring" | "nutrition" | "weeks" | "site" | "drill">, tier: string, mul = 1): number {
  const scale = campScale(tier);
  const spar = SPAR_WEEK[c.sparring] * c.weeks * scale;
  const nut = CUT_HELP[c.nutrition] * (scale < 0.5 ? 0.5 : 1);
  const away = siteCostPerWeek(c.site) * c.weeks * Math.max(0.6, scale);
  const drill = c.drill ? DRILL_WEEK * c.weeks * scale : 0;
  return Math.round(((spar + nut + away + drill) * mul) / 50) * 50;
}

/** Flying in partners who fight like the opponent, a week at the top level. */
export const DRILL_WEEK = 2000;

export const DRILL_NAMES: Record<Drill, string> = { strike: "striking", grapple: "wrestling and grappling" };

/** One choice about the camp. */
export type CampPick =
  | { k: "sparring"; v: Camp["sparring"] }
  | { k: "nutrition"; v: Camp["nutrition"] }
  | { k: "site"; v: CampSite }
  | { k: "drill"; v: Drill | undefined }
  | { k: "cut"; v: Camp["cut"] };

function rateOf(p: CampPick): number {
  return p.k === "sparring" ? SPAR_WEEK[p.v] : p.k === "nutrition" ? CUT_HELP[p.v] : p.k === "site" ? siteCostPerWeek(p.v) : p.k === "drill" && p.v ? DRILL_WEEK : 0;
}

/** The dearest choice paid for in each part of the camp (an older save's camp: what it has). */
function hadOf(c: Camp): NonNullable<Camp["had"]> {
  return c.had ?? { sparring: SPAR_WEEK[c.sparring], nutrition: CUT_HELP[c.nutrition], site: siteCostPerWeek(c.site), drill: c.drill ? DRILL_WEEK : 0 };
}

/**
 * What a change costs once the camp is paid for: the difference for the weeks left (the cut support
 * has one price), nothing back for a cheaper choice, and nothing again for one already paid for.
 * In an agency, the agency's share of it.
 */
export function swapCost(w: World, f: Fighter, b: Bout, camp: Camp, p: CampPick): number {
  if (!camp.paid || p.k === "cut") return 0;
  const scale = campScale(PROMOTIONS[b.promo].tier);
  const more = Math.max(0, rateOf(p) - hadOf(camp)[p.k]);
  const by = p.k === "nutrition" ? (scale < 0.5 ? 0.5 : 1) : weeksToCome(w.day, b.day) * (p.k === "site" ? Math.max(0.6, scale) : scale);
  const share = w.career.mode === "fighter" ? 1 : 0.35;
  return Math.round((more * by * campMul(w, f, p.k === "site" ? p.v : camp.site) * share) / 50) * 50;
}

/** A choice in words, inside a sentence: "elite partners", "the camp at altitude". */
export function pickText(w: World, f: Fighter, opp: Fighter | undefined, p: CampPick): string {
  if (p.k === "sparring") return SPARRING_NAMES[p.v].toLowerCase();
  if (p.k === "nutrition") return ["the cut on your own", "a nutritionist for the cut", "a full cut team"][p.v];
  if (p.k === "site") return p.v === "altitude" ? "the camp at altitude" : p.v === "topgym" ? `the camp at ${topGymFor(w, f)?.name ?? "a top gym"}` : "the camp at the home gym";
  if (p.k === "drill") return p.v ? `partners who copy ${opp ? `${opp.surname}'s ` : "the "}${DRILL_NAMES[p.v]}` : "no partners copying the opponent";
  return CUT_NAMES[p.v].toLowerCase();
}

/**
 * A change to the camp, any time before the fight: free until the camp is paid for, the difference
 * for the weeks left after that. It counts for those weeks: the ones behind stay as they went.
 */
export function changeCamp(w: World, f: Fighter, b: Bout, camp: Camp, p: CampPick): string {
  const cost = swapCost(w, f, b, camp, p);
  const no = cantPay(w, cost);
  if (no) return no;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const left = weeksToCome(w.day, b.day);
  if (camp.paid) {
    camp.mix = mixOf(camp);
    if (p.k !== "cut") {
      const had = hadOf(camp);
      camp.had = { ...had, [p.k]: Math.max(had[p.k], rateOf(p)) };
    }
    const what = pickText(w, f, opp, p);
    if (cost > 0) ledger(w, { amount: -cost, what: `Fight camp, changed: ${what}`, cat: "camp", fighter: f.id });
  }
  if (p.k === "sparring") camp.sparring = p.v;
  else if (p.k === "nutrition") camp.nutrition = p.v;
  else if (p.k === "drill") camp.drill = p.v;
  else if (p.k === "cut") camp.cut = p.v;
  else {
    camp.site = p.v;
    camp.guest = p.v === "topgym" ? topGymFor(w, f)?.id : undefined;
  }
  if (!camp.paid) {
    camp.cost = campCost(camp, PROMOTIONS[b.promo].tier, campMul(w, f, camp.site));
    return "";
  }
  const word = pickText(w, f, opp, p);
  const named = `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  return `${named}${p.k === "nutrition" || p.k === "cut" ? "" : ` for the ${plural(left, "week")} left`}${cost > 0 ? `: ${money(cost)} paid.` : "."}`;
}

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
    planTrip(w, f, b);
  }
  return camp;
}

/**
 * A camp the bank won't pay for goes ahead with what it will: the trip and the copied opponent go
 * first, then the flown-in partners, then the cut team, down to the gym's own people for nothing.
 */
function affordCamp(w: World, f: Fighter, b: Bout, camp: Camp): void {
  const mine = () => Math.round(camp.cost * (w.career.mode === "fighter" ? 1 : 0.35));
  if (!cantPay(w, mine())) return;
  const was = camp.cost;
  const gone: string[] = [];
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const price = () => (camp.cost = campCost(camp, PROMOTIONS[b.promo].tier, campMul(w, f, camp.site)));
  const steps: [boolean, () => void][] = [
    [(camp.site ?? "home") !== "home", () => { gone.push(pickText(w, f, opp, { k: "site", v: camp.site ?? "home" })); camp.site = "home"; camp.guest = undefined; }],
    [!!camp.drill, () => { gone.push(pickText(w, f, opp, { k: "drill", v: camp.drill })); camp.drill = undefined; }],
    [camp.sparring > 0, () => { gone.push(pickText(w, f, opp, { k: "sparring", v: camp.sparring })); camp.sparring = 0; }],
    [camp.nutrition > 0, () => { gone.push(pickText(w, f, opp, { k: "nutrition", v: camp.nutrition })); camp.nutrition = 0; }],
  ];
  for (const [there, drop] of steps) {
    if (!there || !cantPay(w, mine())) continue;
    drop();
    price();
  }
  if (!gone.length) return;
  notify(w, {
    kind: "camp",
    fighter: f.id,
    ref: b.id,
    from: "The bank",
    subject: "The bank won't pay for the whole camp",
    body: `The camp ${w.career.mode === "manager" ? `${f.surname} planned` : "you planned"} costs ${money(was)}, more than the account can go to. It goes ahead without ${gone.join(", ")}${camp.cost ? `, for ${money(camp.cost)}` : ", on the gym's own people"}. When there's money again, the camp can still be changed.`,
    facts: [{ k: "Planned", v: money(was) }, { k: "Now", v: camp.cost ? money(camp.cost) : "Nothing" }, { k: "Without", v: gone.join(", "), tone: "warn" }],
  });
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
  // What this week's choices are worth on the night (career/campmix.ts).
  mixWeek(camp);
  // The week as it went, for the camp's timeline (career/campline.ts).
  camp.log = [...(camp.log ?? []), { f: Math.round(f.fatigue), s: Math.round(f.sharp), sp: sparSessions, i: intensity }].slice(-14);
  if (!camp.paid) {
    affordCamp(w, f, b, camp);
    camp.had = hadOf(camp);
    camp.paid = true;
    if (camp.cost <= 0) return;
    const opp = w.fighters[b.a === f.id ? b.b : b.a];
    const drill = camp.drill && opp ? `, partners for ${opp.surname}'s ${DRILL_NAMES[camp.drill]}` : "";
    if (w.career.mode === "fighter") ledger(w, { amount: -camp.cost, what: `Fight camp: ${SPARRING_NAMES[camp.sparring].toLowerCase()}, ${CUT_WITH[camp.nutrition]}${drill}`, cat: "camp", fighter: f.id });
    else ledger(w, { amount: -Math.round(camp.cost * 0.35), what: `Share of ${fullName(f)}'s camp`, cat: "camp", fighter: f.id });
  }
}

/** A weight cut before the dice are thrown: what its size, the days, the diet and the help come to. */
export interface CutRead {
  /** Walking inside the limit: nothing to cut. */
  bare: boolean;
  /** The chance of missing the weight, 0..1. */
  miss: number;
  /** What a cut that makes the weight takes out of the fighter on the night, 0..0.75. */
  drain: number;
  /** ONE's hydration test: the chance of failing it. */
  hyd: number;
  /** How much bigger (or smaller) the way of cutting makes them on the night, -1..1 (career/campmix.ts sizeBack). */
  size: number;
}

/**
 * The cut as it stands: on the morning of the weigh-in, or with weeks to go (left), and with the
 * help and the diet the camp has or others being weighed up (as). The scale (weighInPlayer) throws
 * its dice on exactly this, so what the camp page says of a choice is what the choice does.
 */
export function cutRead(w: World, f: Fighter, b: Bout, left = 0, as: Partial<Pick<Camp, "nutrition" | "cut">> = {}): CutRead {
  const has = w.career.fc[f.id]?.camp;
  const camp = has ? { ...has, ...as } : undefined;
  const limit = boutLimit(b);
  const over = (f.walk - limit) / limit; // how far the walking weight is above the limit
  // Walking inside the limit (a heavyweight, a spot a division up) there's nothing to cut: the
  // scale says what the fighter weighs, nobody misses, and nothing is drained.
  const bare = noCut(f, limit);
  const weeks = camp ? (b.day - camp.start) / 7 : 2;
  const nut = nutritionOf(w, f, as.nutrition);
  const style = camp?.cut ?? "standard";
  // Dieting down early counts by the weeks it was done; a big late cut is the last week's doing.
  const early = camp ? earlyOver(camp, left) : 0;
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
  let difficulty = over * 10 - (nut * 0.5) - Math.min(weeks, 10) * 0.07 + rush + (style === "late" ? 0.25 : 0) - 0.2 * early;
  // The nutritionist's Cutting: the same weight, taken off with less damage.
  difficulty -= (staffNum(w, f, "nutrition", 0) - 10) * 0.03;
  difficulty = clamp(difficulty, -1, 4);
  // The nutritionist's Communication: a fighter who understands the plan sticks to it.
  const pMiss = clamp(0.015 + Math.max(0, difficulty - 0.6) * 0.09, 0.005, 0.6) * (1 - f.pers.professionalism / 60) * (1 - (staffNum(w, f, "nutrition", 2) - 10) * 0.03);
  const cut = Math.max(0, (f.walk - limit) / f.walk);
  return {
    bare,
    miss: bare ? 0 : pMiss,
    // Drain on fight night: a hard late cut costs cardio and the chin.
    drain: bare ? 0 : clamp(0.08 + difficulty * 0.12 + (style === "late" ? 0.06 : 0) - 0.04 * early - nut * 0.05, 0, 0.75),
    hyd: b.promo === "one" && !bare ? hydrationFail(cut, nut, f.pers.professionalism) : 0,
    size: camp && !bare ? sizeBack(camp, cut, left) : 0,
  };
}

/** Weight on the morning of the weigh-in, and how hard the cut was. */
export function weighInPlayer(w: World, rng: Rng, f: Fighter, b: Bout): ScaleResult {
  const limit = boutLimit(b);
  const title = b.kind === "title" || b.kind === "interim" || b.kind === "vacant";
  const allow = title ? 0 : 1;
  const read = cutRead(w, f, b);
  const bare = read.bare;
  const who = youOr(w, f);
  // ONE's hydration test comes first: nobody steps on the scale until it passes. A fighter who
  // fails rehydrates to pass, and comes in over: the same end as a miss.
  if (b.promo === "one") {
    const cut = Math.max(0, (f.walk - limit) / f.walk);
    if (rng.chance(read.hyd)) {
      const weight = Math.round((limit + allow + 1 + f.walk * (0.012 + rng.next() * 0.02)) * 10) / 10;
      const drain = clamp(0.06 + Math.max(0, cut - 0.03) * 2, 0, 0.4);
      return {
        weight, made: false, drain, hyd: true,
        text: `${who} failed ONE's hydration test: the reading was over 1.0250, and nobody steps on the scale until it passes. Rehydrated to pass, ${youOr(w, f, false)} came in at ${weight.toFixed(1)} lb, ${(weight - limit - allow).toFixed(1)} lb over.`,
      };
    }
  }
  const miss = rng.chance(read.miss);
  const weight = bare ? walkScale(f, rng.next()) : miss ? Math.round((limit + allow + 0.2 + rng.next() * rng.next() * 4) * 10) / 10 : Math.round((limit - rng.next() * 0.6 + allow * 0.3) * 10) / 10;
  const drain = miss ? read.drain * 0.7 : read.drain;
  const away = b.limit ? "" : awayText(f, b.div);
  const text = miss
    ? `${who} came in at ${weight.toFixed(1)} lb, ${(weight - limit - allow).toFixed(1)} lb over the ${title ? "title " : ""}limit. ${title ? "Only the opponent can win the belt now. " : ""}The fight goes ahead at a catchweight; part of the purse goes to the opponent.`
    : bare
    ? `${who} weighed in at ${weight.toFixed(1)} lb${away ? ` for a fight at ${DIVISIONS[b.div].name.toLowerCase()} (${limit} lb), ${away}` : `, inside the ${limit} lb limit`}: nothing to cut, and fresh for fight night.`
    : `${who} made weight at ${weight.toFixed(1)} lb.${drain > 0.35 ? " It was a hard cut: expect the gas tank to suffer." : drain < 0.12 ? " An easy cut: fresh for fight night." : ""}`;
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
  /** A fight abroad or up in thin air: the body clock and the lungs, by when the team flies (career/trip.ts). */
  trip: number;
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
  const left = weeksToCome(w.day, b.day);
  return {
    length: -0.45 + full * 0.55,
    sharp: (((at?.sharp ?? f.sharp) - 50) / 100) * 0.5,
    fresh: freshOf(at?.fatigue ?? f.fatigue),
    partners: camp ? partnersOver(camp, left) : 0,
    film: camp ? (at?.study ?? camp.study) * 0.25 : 0,
    read: opp ? reportPrep(w, f, opp, b, !!believed, believed?.stage ?? 2) : 0,
    site: camp ? siteOver(camp, left) : 0,
    trip: tripNight(w, f, b),
  };
}

export function prepSum(p: PrepParts): number {
  return clamp(p.length + p.sharp + p.fresh + p.partners + p.film + p.read + p.site + p.trip, -1, 1);
}

/** Preparation on fight night, -1..1: camp length, sharpness, freshness, partners, film, the report. */
export function campPrep(w: World, f: Fighter, b: Bout): number {
  return prepSum(prepParts(w, f, b));
}

/** The camp as it's set, in facts: who helps, where, and the cut. */
export function campFacts(w: World, f: Fighter, b: Bout, camp: Camp): { k: string; v: string }[] {
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const bare = noCut(f, boutLimit(b));
  const trip = tripOf(w, f, b);
  return [
    { k: "Sparring partners", v: SPARRING_NAMES[camp.sparring] },
    { k: "Where", v: camp.site === "topgym" ? (w.gyms[camp.guest ?? ""]?.name ?? SITE_NAMES.topgym) : SITE_NAMES[camp.site ?? "home"] },
    { k: `Partners like ${opp?.surname ?? "the opponent"}`, v: camp.drill ? `Copying the ${DRILL_NAMES[camp.drill]}` : "None" },
    { k: "The cut", v: bare ? "Nothing to cut" : `${CUT_NAMES[camp.cut]}, ${["on your own", "with a nutritionist", "with a full cut team"][camp.nutrition]}` },
    ...(trip ? [{ k: `The trip to ${trip.to.city}`, v: flyText(camp, trip, b) }] : []),
  ];
}

/**
 * The camp proper begins six weeks out, when the coach turns the training to the fight. For a fight
 * signed long before, this says so, with the camp as it's set: Continue stops for it, so a camp
 * never goes by unseen. (A fight signed inside seven weeks says it at the signing: career/offers.ts.)
 */
export function campDaily(w: World): void {
  if (w.career.mode !== "fighter") return;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const camp = w.career.fc[id]?.camp;
    const b = f?.booked ? w.bouts[f.booked] : undefined;
    if (!f || !camp || camp.opened || !b || b.status !== "booked" || b.pending || camp.bout !== b.id) continue;
    const days = b.day - w.day;
    if (days > 42) continue;
    camp.opened = true;
    if (days < 28 || b.day - camp.start <= 49) continue;
    const opp = w.fighters[b.a === f.id ? b.b : b.a];
    const ev = w.events[b.ev];
    notify(w, {
      kind: "camp",
      fighter: f.id,
      ref: b.id,
      from: "Head coach",
      stop: true,
      subject: `Fight camp starts: ${fullName(opp)}, ${plural(Math.round(days / 7), "week")} out`,
      body: `This is the camp now: ${plural(Math.round(days / 7), "week")} to ${fullName(opp)} at ${ev?.name ?? "the fight"}, ${fmtDate(b.day)}. Hard sparring and the game plan first, then one last hard week, then the taper. ${w.career.fc[id]?.plan.custom ? "Your training week is written by hand, so switch it to a fight camp yourself. " : ""}Below is how it's set. Change any of it on the camp page when you like${camp.paid ? ": you pay the difference for the weeks left, and it counts for those weeks" : ""}.`,
      facts: campFacts(w, f, b, camp),
    });
  }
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
    const r = onBrokenScale(w, f, b, side, weighInPlayer(w, rng, f, b));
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
function onBrokenScale(w: World, f: Fighter, b: Bout, side: "a" | "b", r: ScaleResult): ScaleResult {
  const add = twistScale(b, side).add;
  if (!add) return r;
  const title = b.kind === "title" || b.kind === "interim" || b.kind === "vacant";
  const top = boutLimit(b) + (title ? 0 : 1);
  const weight = Math.round((r.weight + add) * 10) / 10;
  if (weight <= top) return { ...r, weight, text: `${youOr(w, f)} made weight at ${weight.toFixed(1)} lb on the commission's backup scale.` };
  return { ...r, weight, made: false, drain: r.drain * 0.85, text: `${youOr(w, f)} came in at ${weight.toFixed(1)} lb on the commission's backup scale, ${(weight - top).toFixed(1)} lb over the ${title ? "title " : ""}limit. The scale reads heavy, but the scale is the scale.` };
}

export function prepText(p: number): string {
  if (p > 0.45) return "Peaking";
  if (p > 0.15) return "Well prepared";
  if (p > -0.15) return "Ready";
  if (p > -0.45) return "Underprepared";
  return "Badly underprepared";
}
