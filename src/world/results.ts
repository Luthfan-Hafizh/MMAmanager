// Fight night: weigh-ins, the fights, and everything a result changes —
// records, ratings, belts, rankings, suspensions, injuries, bonuses and news.

import { seriesAfter, storyAfterBout } from "./stories";
import { moveLine } from "./odds";
import type { Rng } from "../core/rng";
import { clamp, nth, plural } from "../core/util";
import { fmtDate, ymd } from "../core/time";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import { ovr, ovrOf } from "../model/attributes";
import type { Bout, BoutResult, Camp, Fighter, FighterCareer, MMAEvent, Reign, World } from "../model/types";
import { suggestPlan, type FightPlan } from "../engine/plan";
import { assists } from "../career/difficulty";
import { predictability, preparedPlan, sharpOf } from "../career/intel";
import { drillOver, sizeBack } from "../career/campmix";
import { reportMisread } from "../career/scout";
import { trustOf } from "../career/trust";
import { cornerOf } from "../career/staff";
import { simulate, methodPhrase, roundWords, type Condition, type FightInput, type FightOutcome, type FitSide, cleanFinish, endKind, hitsTheChin } from "../engine/sim";
import { addLegacy, addNews, beltsOf, beltsText, fullName, titleWeights, weightsText, isControlled, rankOf, ringRust, touch, touchRoster } from "./core";
import { fightStyle } from "./fightstyle";
import { saneFighter } from "./sane";
import { familiarity } from "./familiar";
import { farCard, farOff, quickEnabled } from "./faroff";
import { quickFight, quickHas } from "../engine/quick";
import { packRounds } from "./report";
import { eliminatorWon, eloUpdate, entryElo, nameContenders, rankingNews, rankScore, updateP4P, updateRankings, unrank, creditAtHome } from "./rankings";
import { markDone } from "./calendar";
import { guard } from "../core/faults";
import { cancelBout, orderCard, refreshCard, freeBout } from "./matchmaking";
import { afterFightCareer, payControlled } from "../career/afterfight";
import { followTheBelt, vacate } from "./titles";
import { mediaPrep } from "../career/fightweek";
import { checkRecords, legacyAfterFight } from "./legacy";
import { boutLimit, cutCheck, hydrationFail, noCut, noticeHurt, onNight, sizeGap, walkScale } from "../career/shortnotice";
import { fightInjuryDef, hurtOnNight, makeInjury, type InjuryDef } from "../data/injuries";
import { lc, playerInjured } from "../career/injury";
import { handleBmf, isBeltFight, refreshDivision } from "./belts";
import { notify } from "../career/inbox";
import { arrivalTitleShot, promiseTitle } from "../career/standing";
import { drain, type Steps } from "../core/steps";
import { rtuResults } from "./roadtoufc";
import { gpResults } from "./grandprix";
import { cutFactor, judgingLean } from "./history";
import { verdictAfterFight, walkoutAfter, walkoutPrep } from "../career/broadcast";
import { specialResults } from "./specialcards";
import { promoterAfterEvent } from "../career/modes";
import { champResults } from "./championships";
import { twistEdge, twistKnown, twistsAfterEvent } from "../career/twists";
import { lockerPrep } from "../career/lockerroom";
import { weatherEdge, weatherFor } from "../career/weather";
import { officialsFor } from "./officials";
import { boothAfterEvent } from "../career/booth";
import { weightChoice, weightMisses } from "../career/moves";
import { theirTrip } from "../career/trip";
import { seriesOf } from "../career/rivals";
import { ONE_SERIES } from "../data/series";
import { fridayContracts } from "./oneseries";
import { wonMainRoster } from "../career/onepath";

export { ringRust } from "./core";

/** Weight cut drain for a fighter without a camp of their own (the AI). */
function aiCut(f: Fighter, limit: number, rng: Rng): number {
  const pct = (f.walk - limit) / limit;
  return clamp((pct - 0.07) / 0.12 + rng.normal(0, 0.12), 0, 0.9) * 0.55;
}

export function conditionFor(w: World, f: Fighter, b: Bout, rng: Rng): Partial<Condition> {
  const ev = w.events[b.ev];
  const layoff = f.lastFight === null ? 0 : b.day - f.lastFight;
  // Only the fighter who stepped in had the short camp.
  const sub = !!b.shortNotice && b.sub === f.id;
  const c: Partial<Condition> = {
    rust: ringRust(layoff),
    home: !!ev && ev.country === f.country,
    shortNotice: sub,
    notice: sub ? b.notice : undefined,
  };
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  // Outside the usual division, walking light for it, or up on a frame short for it: the size gap tells.
  const gap = opp ? sizeGap(f, opp, b.div, boutLimit(b)) : undefined;
  if (gap !== undefined) c.size = gap;
  const fc = w.career.fc[f.id];
  const hurt = f.injury && f.injury.until > b.day ? f.injury : null;
  if (fc && fc.camp && fc.camp.bout === b.id) {
    // The player's camp decides the cut and the preparation (career/camp.ts).
    c.cut = fc.campCut ?? 0.15;
    c.prep = fc.campPrep ?? 0;
    // How the weight came off: a late water cut goes back on overnight, an early diet leaves a little of it behind.
    const back = sizeBack(fc.camp, (f.walk - boutLimit(b)) / f.walk);
    if (back) c.size = clamp((c.size ?? 0) + back, -1, 1);
    // A head coach of your own in the corner: their Motivation, and the trust between them, settle the mind between rounds.
    const hc = fc.team?.head ? fc.staff?.head : undefined;
    if (hc) c.lift = clamp((hc.n[2] - 10) / 10 + (trustOf(hc) - 50) / 100, -1, 1);
    // An S&C coach of your own in the corner: the minute's breathing and ice (their Recovery).
    const sc = cornerOf(w, f, b).crew.find((p) => p.role === "sc");
    if (sc) c.breath = clamp((sc.n[1] - 10) / 25, -0.4, 0.4);
    // Partners who fought like the opponent, unless the opponent changed.
    // A scout's report that got the kind of fighter wrong brought partners who fight like somebody else.
    const dr = drillOver(fc.camp);
    if (dr && !(b.shortNotice && b.sub && b.sub !== f.id) && !(opp && reportMisread(w, f, opp, b))) {
      c.drill = dr.k;
      // Brought in part of the way through the camp: that much less of it is learned.
      if (dr.share < 1) c.drilled = dr.share;
    }
    // Fighting on an injury: it hurts what that part of the body does.
    c.injury = hurt ? hurtOnNight(hurt, b.day) : 0;
    if (hurt) c.injuryArea = hurt.area;
  } else {
    c.cut = aiCut(f, boutLimit(b), rng);
    if (sub) {
      // A fast cut drains more.
      const risk = cutCheck(f, boutLimit(b), b.notice ?? 14).risk;
      c.cut = clamp(c.cut + (risk === "hard" ? 0.15 : risk === "normal" ? 0.05 : 0) + 0.05 * noticeHurt(b.notice), 0, 0.9);
    }
    c.prep = clamp(rng.normal(0, 0.3) - (sub ? 0.1 + 0.2 * noticeHurt(b.notice) : 0), -1, 0.6);
    // Against one of the player's, the opponent has a trip to make too, unless they live there (career/trip.ts).
    if (opp?.ctrl) c.prep = clamp(c.prep + (theirTrip(w, f, b)?.prep ?? 0), -1, 0.6);
    if (hurt) {
      c.injury = hurtOnNight(hurt, b.day);
      c.injuryArea = hurt.area;
    } else if (rng.chance(0.04)) {
      // Most fighters carry something into a fight.
      c.injury = 0.3;
      c.injuryArea = rng.pick(["hand", "knee", "body", "shoulder", "back"]);
    } else c.injury = 0;
  }
  // The fighter whose opponent changed prepared for somebody else.
  if (b.shortNotice && b.sub && b.sub !== f.id) c.prep = (c.prep ?? 0) - 0.08 * noticeHurt(b.notice);
  // A championship's later rounds: weighed in again this morning (no big cut), and
  // yesterday's fight still in the legs, more after three hard rounds.
  if (b.am) {
    c.cut = (c.cut ?? 0) * 0.6;
    if (b.am.round > 0) {
      for (let k = f.bouts.length - 1; k >= 0 && k >= f.bouts.length - 3; k--) {
        const prev = w.bouts[f.bouts[k]];
        if (!prev || prev.id === b.id || prev.am?.id !== b.am.id || !prev.res || b.day - prev.day > 3) continue;
        c.tired = clamp(0.06 * prev.res.round + (prev.res.method === "DEC" ? 0.08 : 0), 0, 0.35);
        break;
      }
    }
  }
  c.prep = clamp((c.prep ?? 0) + mediaPrep(b, b.a === f.id ? "a" : "b", f), -1, 1);
  if (c.cut) c.cut *= cutFactor(w, b.promo);
  c.prep = clamp((c.prep ?? 0) + walkoutPrep(b, f), -1, 1);
  // The unexpected (career/twists.ts): a sleepless night, a corner missing, an extra cut.
  const tw = twistEdge(w, b, f);
  if (tw.prep) c.prep = clamp((c.prep ?? 0) + tw.prep, -1, 1);
  if (tw.cut) c.cut = clamp((c.cut ?? 0) + tw.cut, 0, 0.9);
  // A teammate's result earlier on the card, and how it was taken (career/lockerroom.ts).
  const lk = lockerPrep(w, b, b.a === f.id ? "a" : "b");
  if (lk) c.prep = clamp((c.prep ?? 0) + lk, -1, 1);
  // An open-air night (career/weather.ts): the heat on the gas tank, the rain under the feet.
  const wx = weatherEdge(w, b, f);
  if (wx.heat) c.heat = wx.heat;
  if (wx.wet) c.wet = wx.wet;
  return c;
}

export function fightInputFor(w: World, b: Bout, rng: Rng, seed: number, log: boolean): FightInput {
  const a = w.fighters[b.a];
  const bb = w.fighters[b.b];
  // A broken number on either fighter would leave both missing everything (world/sane.ts).
  saneFighter(a);
  saneFighter(bb);
  const tierRank = { amateur: 0, local: 1, regional: 2, tryout: 3, league: 4, major: 5 }[PROMOTIONS[b.promo].tier];
  const plans = planSetup(w, b, a, bb);
  const met = metBefore(w, b) + metOnMats(w, b);
  return {
    a: onNight(a, b),
    b: onNight(bb, b),
    planA: plans.planA,
    planB: plans.planB,
    fit: plans.fit,
    own: plans.own,
    condA: conditionFor(w, a, b, rng),
    condB: conditionFor(w, bb, b, rng),
    rounds: b.rounds,
    roundSec: b.roundSec,
    div: b.div,
    title: b.kind === "title" || b.kind === "vacant" || b.kind === "interim",
    seed,
    log,
    tier: tierRank,
    amateur: tierRank === 0,
    // A bracket (an amateur championship, Road to UFC): someone has to go through, so a draw goes to an extra round.
    overtime: !!b.am || !!b.rtu || !!b.gp,
    // The closing line, for the live chance to win.
    prior: b.odds,
    lean: judgingLean(w),
    met,
    fam: [familiarity(w, a, bb, b, met), familiarity(w, bb, a, b, met)],
    picks: [campPick(w, a, b), campPick(w, bb, b)],
    weather: skyOf(w, b),
    officials: officialsInput(w, b),
  };
}

/** The night's named referee and judges for the engine (world/officials.ts). */
function officialsInput(w: World, b: Bout): FightInput["officials"] {
  const o = officialsFor(w, b);
  return o ? { ref: { name: o.ref.name, stop: o.ref.stop, stand: o.ref.stand }, judges: o.judges.map((j) => ({ lean: j.lean, noise: j.noise, vol: j.vol, home: j.home })) } : undefined;
}

/** An open-air night's weather for the commentary (career/weather.ts). */
function skyOf(w: World, b: Bout): FightInput["weather"] {
  const x = weatherFor(w, w.events[b.ev]);
  return x ? { sky: x.sky, temp: x.temp } : undefined;
}

/**
 * A far-off fight's input for the quick model (engine/quick.ts): the fighters and their
 * condition on the night. The game plans are the ones each would make for the other
 * (engine/sim.ts, readFight). How well they know each other and where the judges lean aren't
 * read: the model was fitted on fights that had them, so its chances are the average over them.
 */
export function quickInputFor(w: World, b: Bout, rng: Rng, seed: number): FightInput {
  const a = w.fighters[b.a];
  const bb = w.fighters[b.b];
  saneFighter(a);
  saneFighter(bb);
  const tierRank = { amateur: 0, local: 1, regional: 2, tryout: 3, league: 4, major: 5 }[PROMOTIONS[b.promo].tier];
  return { a: onNight(a, b), b: onNight(bb, b), condA: conditionFor(w, a, b, rng), condB: conditionFor(w, bb, b, rng), rounds: b.rounds, roundSec: b.roundSec, div: b.div, seed, tier: tierRank, amateur: tierRank === 0 };
}

/** The style a camp picked for this fight, if any. */
function campPick(w: World, f: Fighter, b: Bout) {
  const camp = w.career.fc[f.id]?.camp;
  return camp?.bout === b.id ? camp.pick : undefined;
}

/** Met in another sport (a grappling match, career/xsport.ts): they know each other a little. */
function metOnMats(w: World, b: Bout): number {
  return (w.fighters[b.a]?.xrec ?? []).some((m) => m.oppId === b.b && m.day < b.day) ? 1 : 0;
}

/** How many times the two have fought before this bout (a rematch: the thinking fighter remembers). */
export function metBefore(w: World, b: Bout): number {
  const a = w.fighters[b.a];
  let n = 0;
  for (const id of a?.bouts ?? []) {
    const p = w.bouts[id];
    if (!p || p.id === b.id || !p.res || p.day > b.day) continue;
    if ((p.a === b.a && p.b === b.b) || (p.a === b.b && p.b === b.a)) n++;
  }
  return n;
}

/**
 * The game plans for a fight, and how much each counts (engine/planfit.ts). The world's own fights
 * leave both to the engine. In a fight with one of yours: your camp's plan, as sharp as the camp
 * drilled it, its edge taken off by how predictable you've been when the other camp studied you
 * (Very hard); the other camp's plan built for the opponent and, on Very hard, for your habits too.
 */
export function planSetup(w: World, b: Bout, a: Fighter, bb: Fighter): { planA?: FightPlan; planB?: FightPlan; fit?: [FitSide, FitSide]; own?: [boolean, boolean] } {
  const fcA = w.career.fc[a.id];
  const fcB = w.career.fc[bb.id];
  const campA = fcA?.camp?.bout === b.id ? fcA.camp : null;
  const campB = fcB?.camp?.bout === b.id ? fcB.camp : null;
  const mineA = w.career.fighters.includes(a.id);
  const mineB = w.career.fighters.includes(bb.id);
  if (!mineA && !mineB) return { planA: campA?.plan, planB: campB?.plan };
  const as = assists(w);
  const side = (me: Fighter, opp: Fighter, camp: Camp | null, mine: boolean, oppFc: FighterCareer | undefined): { plan?: FightPlan; fit: FitSide } => {
    if (mine) {
      // An opponent who knows the fighter's habits (an ex-teammate, an old training partner) takes more of the plan's edge.
      const known = !w.career.fighters.includes(opp.id) && twistKnown(w, b, me);
      const blunt = (as.aiPrep && !w.career.fighters.includes(opp.id) ? predictability(w.career.fc[me.id]?.planLog) * 0.5 : 0) + (known ? 0.2 : 0);
      return { plan: camp?.plan, fit: { k: as.impact * (0.55 + 0.45 * sharpOf(camp)), tells: true, blunt } };
    }
    // The other camp. On Very hard it studied the tape of your fights.
    const log = oppFc?.planLog;
    let plan = camp?.plan;
    const knows = twistKnown(w, b, opp);
    if (!plan && (as.aiPrep || knows) && log && log.length >= (knows ? 1 : 2)) {
      plan = preparedPlan(suggestPlan(me.attrs, opp.attrs, me.reach - opp.reach, undefined, { me: fightStyle(me), opp: fightStyle(opp) }), log);
    }
    return { plan, fit: { k: as.impact * 0.9, tells: as.aiPrep || knows } };
  };
  const A = side(a, bb, campA, mineA, fcB);
  const B = side(bb, a, campB, mineB, fcA);
  // A plan the player set is kept to the letter where it says "never" (engine/sim.ts, noShots).
  return { planA: A.plan, planB: B.plan, fit: [A.fit, B.fit], own: [mineA && !!campA?.plan, mineB && !!campB?.plan] };
}

/** The allowance over the limit: a pound, none in a title fight. */
/** A decision the fans call a robbery: the loser landed clearly more and wasn't out-wrestled, or a split the strikes don't support. */
function robbery(b: Bout): boolean {
  const r = b.res;
  if (!r || r.method !== "DEC" || !r.winner || !r.stats) return false;
  const wi = r.winner === "a" ? 0 : 1;
  const ws = r.stats[wi].sigL;
  const ls = r.stats[1 - wi].sigL;
  return (ls >= ws * 1.18 + 6 && (r.stats[wi].tdL ?? 0) <= 2) || (r.verdict === "split" && ls > ws);
}

export function weightAllowance(b: Bout): number {
  return b.kind === "title" || b.kind === "vacant" || b.kind === "interim" ? 0 : 1;
}

/**
 * One AI fighter on the scale: a few percent miss, more for big cutters and late replacements.
 * For a belt they come in far better prepared: a champion who misses (Charles Oliveira in 2022)
 * is once in years, not once a season. Someone walking inside the limit (nearly every heavyweight)
 * has nothing to cut: the scale says what they weigh, and they don't miss.
 */
export function aiScale(rng: Rng, b: Bout, f: Fighter): { weight: number; miss: boolean } {
  const limit = boutLimit(b);
  const allow = weightAllowance(b);
  const pct = (f.walk - limit) / limit;
  const sub = b.shortNotice && b.sub === f.id;
  const risk = sub ? cutCheck(f, limit, b.notice ?? 14).risk : "normal";
  const title = allow === 0;
  const bare = noCut(f, limit);
  const p = bare ? 0 : clamp((0.012 + Math.max(0, pct - 0.1) * 0.35 + (DIVISIONS[b.div].sex === "F" ? 0.008 : 0)) * (title ? 0.3 : 1) + (sub ? (risk === "hard" ? 0.12 : risk === "normal" ? 0.04 : 0.01) : 0), 0, 0.3);
  // At ONE the hydration test comes first: a fail rehydrates, and comes in over.
  if (b.promo === "one" && rng.chance(bare ? 0 : hydrationFail(Math.max(0, (f.walk - limit) / f.walk), 1, f.pers.professionalism) * (title ? 0.5 : 1))) {
    return { weight: Math.round((limit + allow + 1 + f.walk * (0.012 + rng.next() * 0.02)) * 10) / 10, miss: true };
  }
  if (rng.chance(p)) return { weight: Math.round((limit + allow + 0.3 + rng.next() * rng.next() * 5) * 10) / 10, miss: true };
  return { weight: bare ? walkScale(f, rng.next()) : Math.round((limit - rng.next() * 0.8 + allow * 0.4) * 10) / 10, miss: false };
}

/**
 * A champion who misses weight is stripped on the scale; the fight goes ahead
 * and only the opponent can win the belt (the title is vacant). So is an interim
 * champion, of the interim belt, in whichever belt fight it happens.
 */
export function stripAtScale(w: World, b: Bout, f: Fighter): boolean {
  const ps = w.promos[b.promo];
  const d = b.div;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const ev = w.events[b.ev];
  const belt = `${PROMOTIONS[b.promo].short} ${DIVISIONS[d].name.toLowerCase()} title`;
  const end = (interim: boolean) => {
    const r = [...ps.reigns].reverse().find((x) => x.fighter === f.id && x.div === d && x.lost === undefined && !!x.interim === interim);
    if (r) {
      r.lost = w.day;
      r.ended = "stripped";
    }
  };
  if (b.kind === "title" && ps.champs[d] === f.id) {
    end(false);
    ps.champs[d] = null;
    b.kind = "vacant";
    b.stake = undefined;
  } else if (b.kind === "interim" && ps.interim[d] === f.id) {
    end(true);
    ps.interim[d] = null;
    b.stake = undefined;
  } else if ((b.kind === "title" || b.kind === "vacant") && ps.interim[d] === f.id) {
    end(true);
    ps.interim[d] = null;
    addNews(w, { kind: "title", promo: b.promo, ev: b.ev, fighters: [f.id, opp.id], big: bigStage(b.promo), text: `${fullName(f)} misses weight and is stripped of the interim ${belt}: only ${fullName(opp)} can leave ${ev ? ev.name : "the night"} with the belt.` });
    return true;
  } else return false;
  addNews(w, { kind: "title", promo: b.promo, ev: b.ev, fighters: [f.id, opp.id], big: bigStage(b.promo), text: `${fullName(f)} misses weight and is stripped of the ${b.kind === "interim" ? "interim " : ""}${belt}. Only ${fullName(opp)} can win it${ev ? ` at ${ev.name}` : ""}.` });
  return true;
}

/** Weigh-ins for the AI: a few percent miss, more for big cutters. */
export function weighIns(w: World, rng: Rng, ev: MMAEvent): void {
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (b.status !== "booked" || b.weighIn) continue;
    const limit = boutLimit(b);
    const allow = weightAllowance(b);
    const out: NonNullable<Bout["weighIn"]> = { a: limit + allow * 0.5, b: limit + allow * 0.5 };
    for (const side of ["a", "b"] as const) {
      const f = w.fighters[b[side]];
      if (f.ctrl && w.career.fc[f.id]?.weighed !== undefined && w.career.fc[f.id]?.campBout === b.id) {
        const wt = w.career.fc[f.id].weighed!;
        out[side] = wt;
        if (wt > limit + allow) out[side === "a" ? "missA" : "missB"] = true;
        continue;
      }
      const r = aiScale(rng, b, f);
      out[side] = r.weight;
      if (r.miss) out[side === "a" ? "missA" : "missB"] = true;
    }
    b.weighIn = out;
    // Amateurs fight unpaid: no fine and no catchweight, so a miss calls the bout off (career/weighin.ts).
    if ((out.missA || out.missB) && PROMOTIONS[b.promo].tier === "amateur") {
      const f = w.fighters[out.missA ? b.a : b.b];
      cancelBout(w, b, `${fullName(f)} missed weight: no catchweight in the amateurs`);
      continue;
    }
    if (out.missA || out.missB) {
      const f = w.fighters[out.missA ? b.a : b.b];
      b.catchweight = Math.ceil(Math.max(out.a, out.b));
      if (!stripAtScale(w, b, f) && (ev.promo === "ufc" || ev.promo === "pfl" || ev.promo === "one" || f.ctrl)) {
        addNews(w, { kind: "booking", promo: ev.promo, ev: ev.id, fighters: [f.id], text: `${fullName(f)} missed weight for ${ev.name} (${(out.missA ? out.a : out.b).toFixed(1)} lb) and forfeits part of the purse. The fight goes ahead at a catchweight.` });
      }
    }
  }
}

export function toResult(o: FightOutcome, keep: boolean): BoutResult {
  const r: BoutResult = {
    winner: o.winner,
    method: o.method,
    detail: o.detail,
    round: o.round,
    time: o.time,
    cards: o.cards,
    verdict: o.verdict,
    perf: o.perf,
  };
  if (o.ot) r.ot = true;
  if (o.jt) r.jt = o.jt;
  if (o.shape) r.shape = o.shape;
  if (keep) {
    r.stats = o.stats;
    r.rounds = o.rounds;
    r.rcards = o.rcards;
    r.log = o.log;
  } else {
    // Every fight keeps its round-by-round numbers in compact form (small shows for six months).
    if (o.rounds?.length) r.rx = packRounds(o.rounds);
    if (o.rcards?.length) r.rcards = o.rcards;
  }
  (r as BoutResult & { exc?: number }).exc = Math.round(o.excitement * 10) / 10;
  return r;
}

/** Run a card. Fights involving the player's fighters are held for fight night. */
export function runEvent(w: World, rng: Rng, ev: MMAEvent): { awaiting: Bout[] } {
  return drain(runEventSteps(w, rng, ev));
}

/** The event, a fight at a step. */
export function* runEventSteps(w: World, rng: Rng, ev: MMAEvent): Steps<{ awaiting: Bout[] }> {
  // What each fight is for, as the belts stand tonight.
  refreshCard(w, ev);
  weighIns(w, rng, ev);
  // The closing lines, as the fighters stand on the night.
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (b) moveLine(w, b);
  }
  const awaiting: Bout[] = [];
  // Early prelims first, main event last. The card stops at the player's fight: what comes after
  // it (the co-main, the main event) is fought after it, not in the results while it waits.
  const order = [...ev.bouts].reverse();
  let held = false;
  // Far from the player's career: the quick model for the fights nobody is looking at (world/faroff.ts).
  const quick = quickEnabled() && farCard(w, ev);
  for (const id of order) {
    const b = w.bouts[id];
    if (b.status !== "booked") continue;
    if (b.pending) {
      // An offer nobody answered: the fight never happened.
      b.status = "cancelled";
      b.why = "Not agreed";
      for (const fid of [b.a, b.b]) if (w.fighters[fid]?.booked === b.id) w.fighters[fid].booked = null;
      continue;
    }
    if (isControlled(w, b.a) || isControlled(w, b.b)) {
      b.awaiting = true;
      awaiting.push(b);
      held = true;
      continue;
    }
    if (held) continue;
    const seed = rng.int(1, 2 ** 31 - 1);
    const what = `a fight on ${ev.name}`;
    const out = guard(w, what, () => (quick && quickHas(b.rounds, b.roundSec) && farOff(w, b) && quickFight(quickInputFor(w, b, rng, seed))) || simulate(fightInputFor(w, b, rng, seed, false)));
    // A fight the engine can't finish comes off the card; the rest of the night goes on.
    if (!out) cancelBout(w, b, "Called off on the night");
    else if (guard(w, `the result of ${what}`, () => (applyResult(w, rng, b, out), true)) === undefined) {
      b.status = "done";
      freeBout(w, b);
    }
    yield;
  }
  if (!awaiting.length) finishEvent(w, rng, ev);
  return { awaiting };
}

function rec(f: Fighter, b: Bout) {
  return PROMOTIONS[b.promo].tier === "amateur" ? f.am : f.rec;
}

const SUSPENSION = { KO: [90, 120], TKO: [45, 60], SUB: [7, 21], DEC: [7, 14] } as const;

export function applyResult(w: World, rng: Rng, b: Bout, o: FightOutcome): void {
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  const keep = !!(A.ctrl || B.ctrl);
  b.res = toResult(o, keep);
  b.status = "done";
  delete b.awaiting;
  const winner = o.winner === "a" ? A : o.winner === "b" ? B : null;
  const loser = winner === A ? B : winner === B ? A : null;
  b.rankA = rankOf(w, A);
  b.rankB = rankOf(w, B);
  for (const f of [A, B]) {
    f.booked = null;
    f.lastFight = b.day;
    if (!f.bouts.includes(b.id)) f.bouts.push(b.id);
  }
  const m = o.method;
  if (winner && loser) {
    const rw = rec(winner, b);
    const rl = rec(loser, b);
    rw.w++;
    rl.l++;
    if (m === "KO" || m === "TKO") {
      rw.koW++;
      rl.koL++;
      if (rl === loser.rec && !hitsTheChin(m, o.detail)) loser.softKo = (loser.softKo ?? 0) + 1;
    } else if (m === "SUB") {
      rw.subW++;
      rl.subL++;
    } else if (m === "DEC") {
      rw.decW++;
      rl.decL++;
    }
    winner.streak = winner.streak > 0 ? winner.streak + 1 : 1;
    loser.streak = loser.streak < 0 ? loser.streak - 1 : -1;
  } else {
    if (m === "NC") {
      rec(A, b).nc++;
      rec(B, b).nc++;
    } else {
      rec(A, b).d++;
      rec(B, b).d++;
      A.streak = 0;
      B.streak = 0;
    }
  }
  // A fight at another weight counts in that division's rankings too (world/rankings.ts):
  // the winner takes the place the beaten fighter held there before the fight.
  const cross = m !== "NC" && PROMOTIONS[b.promo].rankSize > 0 && (A.div !== b.div || B.div !== b.div);
  const before = cross ? { a: rankScore(w, A), b: rankScore(w, B) } : null;
  if (m !== "NC") eloUpdate(w, b, winner, A, B);
  // The first fight after a move of weight (career/moves.ts).
  if (m !== "NC") for (const f of [A, B]) if (f.moved && f.moved.promo === b.promo && b.div === f.div) firstAtWeight(w, f, b, winner);
  if (before) {
    if (A.div !== b.div) crossWeight(w, A, b, winner === A ? { id: B.id, score: before.b } : null, !!winner && winner !== A);
    if (B.div !== b.div) crossWeight(w, B, b, winner === B ? { id: A.id, score: before.a } : null, !!winner && winner !== B);
    if (winner && loser) creditAtHome(w, winner, b, loser);
  }

  // Contracts count the fight; a win lifts the next purse.
  for (const f of [A, B]) {
    const c = f.contract;
    if (c && c.promo === b.promo && PROMOTIONS[b.promo].tier !== "amateur") {
      c.left = Math.max(0, c.left - 1);
      if (f === winner && c.win > 0) {
        c.show += c.escal;
        c.win += c.escal;
      }
    }
  }

  // Popularity.
  const tierPop = { amateur: 0.4, local: 0.7, regional: 1, tryout: 1.4, league: 1.5, major: 2 }[PROMOTIONS[b.promo].tier];
  const title = b.kind === "title" || b.kind === "vacant" || b.kind === "interim";
  if (winner && loser) {
    const finish = cleanFinish(m, o.detail);
    // Winning on short notice makes a name; losing on it costs little.
    const snWin = b.shortNotice && b.sub === winner.id ? 1.5 : 1;
    const snLoss = b.shortNotice && b.sub === loser.id ? 0.4 : 1;
    // A showman's win plays bigger: the crowd remembers the taunts.
    const show = fightStyle(winner).s === "showman" ? 1.35 : 1;
    // Which of ONE's five series it was on: a numbered card is seen by more people than Friday Fights.
    const series = w.events[b.ev]?.series;
    const seen = tierPop * (series ? ONE_SERIES[series].stage : 1);
    winner.pop = clamp(winner.pop + seen * (finish ? 2.6 : 1.3) * (title ? 2 : 1) * snWin * show * (1 - winner.pop / 130), 0, 100);
    loser.pop = clamp(loser.pop - tierPop * 0.9 * snLoss, 0, 100);
  }

  // Career numbers.
  for (const [f, mine, theirs] of [
    [A, o.stats[0], o.stats[1]],
    [B, o.stats[1], o.stats[0]],
  ] as const) {
    const s = f.stats;
    s.fights++;
    s.secs += (o.round - 1) * b.roundSec + o.time;
    s.sigL += mine.sigL;
    s.sigA += mine.sigA;
    s.sigAbs += theirs.sigL;
    s.sigAbsA += theirs.sigA;
    s.head += mine.head;
    s.body += mine.body;
    s.leg += mine.leg;
    s.dist += mine.dist;
    s.clinch += mine.clinch;
    s.ground += mine.ground;
    s.kd += mine.kd;
    s.kdAbs += theirs.kd;
    s.tdL += mine.tdL;
    s.tdA += mine.tdA;
    s.tdAbs += theirs.tdL;
    s.tdAbsA += theirs.tdA;
    s.subA += mine.subA;
    s.ctrl += Math.round(mine.ctrl);
    // A fight teaches a style: the striking always, the wrestling when there was some, the
    // grappling when it went to the mat, and the side of the game that won it most of all:
    // the hands for a knockout, the mat for a submission, the takedowns and the control, or
    // the striking, for a decision.
    const st = fightStyle(f);
    const wrestled = mine.tdA + theirs.tdA > 0 || mine.ctrl > 30;
    const grappled = mine.subA + theirs.subA > 0 || mine.ctrl + theirs.ctrl > 60;
    const wonBy: "s" | "w" | "g" | null = f !== winner ? null : m === "SUB" ? "g" : (m === "KO" || m === "TKO") && endKind(m, o.detail) !== "injury" ? (mine.ground > mine.dist + mine.clinch ? "w" : "s") : mine.ctrl > 150 || mine.tdL >= 2 ? "w" : "s";
    const deepen = (v: number, won: boolean) => Math.min(95, Math.round((v + (won ? 0.9 : 0.35) * (1 - v / 110)) * 10) / 10);
    st.sm = deepen(st.sm, wonBy === "s");
    if (wrestled || wonBy === "w") st.wm = deepen(st.wm, wonBy === "w");
    if (grappled || wonBy === "g") st.gm = deepen(st.gm, wonBy === "g");
  }

  // Damage, wear, suspensions and injuries. The chin before, for the player's report.
  const chinBefore: Record<string, number> = { [A.id]: A.attrs.chin, [B.id]: B.attrs.chin };
  const sides = o.sides;
  const hurtNow: [Fighter, InjuryDef][] = [];
  const worse: [Fighter, string, number][] = [];
  for (const [f, side] of [
    [A, sides[0]],
    [B, sides[1]],
  ] as const) {
    const taken = 100 - side.head;
    f.dmg += taken * 0.18 + (100 - side.body) * 0.04;
    let susp = 7 + rng.int(0, 7);
    if (f === loser && (m === "KO" || m === "TKO")) {
      // What stopped it: the head takes the long suspension and the wear; the body, the legs, a cut, the corner and an injury don't touch the chin.
      const end = endKind(m, o.detail);
      if (end === "doctor") susp = 45;
      else if (end === "corner" || end === "legs" || end === "body" || end === "injury") susp = 30;
      else if (m === "KO") {
        f.dmg += 14;
        f.attrs.chin = clamp(f.attrs.chin - rng.range(0.1, 0.25), 1, 20);
        susp = rng.int(SUSPENSION.KO[0], SUSPENSION.KO[1]);
      } else {
        f.attrs.chin = clamp(f.attrs.chin - rng.range(0.03, 0.1), 1, 20);
        susp = rng.int(SUSPENSION.TKO[0], SUSPENSION.TKO[1]);
        f.dmg += 6;
      }
    } else if (side.kd >= 2 || side.head < 40) susp = Math.max(susp, 30);
    else if (f === loser && m === "SUB") susp = rng.int(7, 21);
    f.susp = Math.max(f.susp, b.day + susp);
    if (f.susp === b.day + susp) f.suspWhy = undefined;
    // Fought on an injury: it can come out worse.
    const carried = f.injury && f.injury.until > b.day ? f.injury : null;
    if (carried && rng.chance(0.4)) {
      const extra = Math.round((carried.until - (carried.start ?? carried.until - 28)) * 0.5 + 14);
      carried.until += extra;
      carried.aggravated = true;
      if (f.ctrl) worse.push([f, carried.name, extra]);
    }
    // New injuries, from what happened in the fight.
    const def = fightInjuryDef(rng, side, f === loser && endKind(m, o.detail) !== "head" ? o.detail : null);
    if (def && !(carried && carried.until > b.day + def.weeks[1] * 7)) {
      if (f.ctrl) hurtNow.push([f, def]);
      else f.injury = makeInjury(rng, def, b.day, "fight");
    }
  }

  // Belts, and what the result does for a legacy.
  const champBefore = w.promos[b.promo].champs[b.div] ?? null;
  // A belt fight is told once, as a title story (world/belts.ts for the BMF).
  let told = handleTitle(w, rng, b, winner, loser);
  // A title eliminator's winner is next for the belt (made weight, or it doesn't count).
  if (b.kind === "eliminator" && winner && loser && !((b.weighIn?.missA && winner.id === b.a) || (b.weighIn?.missB && winner.id === b.b))) eliminatorWon(w, b, winner);
  storyAfterBout(w, rng, b);
  if (b.kind === "bmf") told = handleBmf(w, b, winner, loser) || told;
  // A champion of two weights who lost the belt at their own (tonight, or on the scale) fights where the other is.
  for (const f of [A, B]) followTheBelt(w, f, b.promo);
  // Fights already booked in the division are for whatever the belts are now.
  if (isBeltFight(b)) refreshDivision(w, b.promo, b.div);
  const champAfter = w.promos[b.promo].champs[b.div] ?? null;
  // The player's injuries are reported once the belt is settled (a champion may have a decision to make).
  for (const [f, def] of hurtNow) playerInjured(w, rng, f, def, "fight", "in the fight");
  for (const [f, name, extra] of worse) {
    notify(w, { kind: "injury", fighter: f.id, from: "Team doctor", subject: `Made worse: ${lc(name)}`, body: `Fighting on the ${lc(name)} made it worse: another ${plural(Math.round(extra / 7), "week")} before you're fight-ready.`, facts: [{ k: "Injury", v: `${name} (made worse)` }, { k: "Extra time out", v: `${plural(Math.round(extra / 7), "week")}`, tone: "bad" }, { k: "Fight-ready", v: f.injury ? fmtDate(f.injury.until) : "now" }] });
  }
  if (winner && loser) {
    const rankLoser = loser === A ? b.rankA ?? null : b.rankB ?? null;
    legacyAfterFight(w, b, winner, loser, rankLoser, champAfter === winner.id && champBefore !== winner.id, champBefore === winner.id && b.kind === "title");
  }

  for (const f of [A, B]) {
    const o2 = ovr(f.attrs);
    if (o2 > f.best) f.best = o2;
  }

  // News for the fights people talk about.
  const ev = w.events[b.ev];
  const big = PROMOTIONS[b.promo].tier === "major" || PROMOTIONS[b.promo].tier === "league" || title;
  // A rematch or a trilogy settled (or not): how the series stands now.
  const series = ev && (big || A.ctrl || B.ctrl) ? seriesAfter(w, b) : null;
  if (series) {
    // A belt fight is told once: the series goes into the title story.
    const titleStory = told ? w.news.find((n) => n.kind === "title" && n.ev === b.ev && n.fighters?.includes(A.id) && n.fighters?.includes(B.id)) : undefined;
    if (titleStory) titleStory.text = `${titleStory.text} ${series.replace(/: a trilogy is the obvious next fight.$/, ".")}`;
    else if (!told) addNews(w, { kind: "result", promo: b.promo, ev: b.ev, fighters: [A.id, B.id], big: bigStage(b.promo) && b.order <= 1, text: `${series} (${ev!.name})` });
  }
  if (!told && ev && winner && loser && (title || (big && b.order === 0) || keep)) {
    const how = methodPhrase(m, o.detail);
    const where = m === "DEC" ? "" : ` in ${roundWords(o)}`;
    addNews(w, {
      kind: "result",
      promo: b.promo,
      ev: ev.id,
      fighters: [winner.id, loser.id],
      big: bigStage(b.promo) && (title || b.order === 0),
      text: `${fullName(winner)} beat ${fullName(loser)} by ${how}${where} at ${ev.name}.`,
    });
  }
  if (ev && winner && loser && big && !title && b.odds !== undefined) {
    const p = winner === A ? b.odds : 1 - b.odds;
    if (p < 0.28) addNews(w, { kind: "upset", promo: b.promo, ev: ev.id, fighters: [winner.id, loser.id], text: `Upset at ${ev.name}: ${fullName(winner)} beat the favourite ${fullName(loser)}.` });
  }
  walkoutAfter(w, b, o);
  if (keep || b.order <= 2) verdictAfterFight(w, b, o);
  if (keep) guard(w, "the days after your fight", () => afterFightCareer(w, rng, b, o, chinBefore));
  touch(w);
}

function endReign(w: World, f: Fighter, b: Bout, how: Reign["ended"]): void {
  const ps = w.promos[b.promo];
  const r = [...ps.reigns].reverse().find((x) => x.fighter === f.id && x.div === b.div && x.lost === undefined);
  if (r) {
    r.lost = b.day;
    r.ended = how;
  }
}

function startReign(w: World, f: Fighter, b: Bout, how: string, interim = false): void {
  const ps = w.promos[b.promo];
  ps.reigns.push({ fighter: f.id, promo: b.promo, div: b.div, won: b.day, defenses: 0, how, interim });
  if (!interim && (PROMOTIONS[b.promo].tier === "major" || PROMOTIONS[b.promo].tier === "league")) f.reigns++;
  followTheBelt(w, f, b.promo, b.div);
}

/** How a fight ended, for a news story: "by TKO (punches) in round 4", "by unanimous decision". */
function endedBy(b: Bout): string {
  const r = b.res;
  if (!r) return "";
  const how = methodPhrase(r.method, r.detail);
  return r.method === "DEC" ? `by ${how}` : `by ${how} in ${roundWords(r)}`;
}

/**
 * The rematch a belt fight earned goes first; the contender it puts back a place, named before it,
 * is next after it (world/rankings.ts), not dropped. The player's fighter is told.
 */
function runItBack(w: World, b: Bout, d: DivisionId, id: string | null): void {
  const ps = w.promos[b.promo];
  const was = ps.contender[d];
  if (was && id && was !== id) {
    (ps.next ??= {})[d] = was;
    const f = w.fighters[was];
    const r = w.fighters[id];
    if (f?.ctrl && r) {
      const p = PROMOTIONS[b.promo];
      const belt = `${p.short} ${DIVISIONS[d].name.toLowerCase()} title`;
      notify(w, {
        kind: "title",
        fighter: f.id,
        from: `${p.short} matchmaker`,
        subject: "The rematch goes first",
        body: `${fullName(r)} gets the ${belt} fight straight back. You're next after it: no short-notice calls meanwhile, and a fight in between is yours to take or turn down, but a loss costs the place.`,
        facts: [
          { k: "Belt", v: belt },
          { k: "First", v: fullName(r) },
          { k: "Then", v: fullName(f), tone: "good" },
        ],
      });
    }
  }
  ps.contender[d] = id;
}

/**
 * The belts after a title fight, and one story for it in the news: a defence reads
 * as a defence (with the count), a new champion as a new champion. Returns true
 * when the story was written, so the plain result isn't told a second time.
 */
function handleTitle(w: World, rng: Rng, b: Bout, winner: Fighter | null, loser: Fighter | null): boolean {
  if (b.kind !== "title" && b.kind !== "vacant" && b.kind !== "interim") return false;
  const ps = w.promos[b.promo];
  const d = b.div;
  const p = PROMOTIONS[b.promo];
  const champId = ps.champs[d] ?? null;
  const missed = (f: Fighter) => (b.weighIn?.missA && f.id === b.a) || (b.weighIn?.missB && f.id === b.b);
  const ev = w.events[b.ev];
  const at = ev ? ` at ${ev.name}` : "";
  const by = endedBy(b);
  const belt = `${p.short} ${DIVISIONS[d].name.toLowerCase()} title`;
  const big = bigStage(b.promo);
  const story = (text: string, fighters: string[]) => addNews(w, { kind: "title", promo: b.promo, ev: b.ev, fighters, big, text });
  // What the fight did to each side's belts, for the records.
  const note = (f: Fighter, text: string) => {
    if (b.res) b.res.belt = { ...(b.res.belt ?? {}), [b.a === f.id ? "a" : "b"]: text };
  };
  const reignOf = (id: string, interim: boolean) => [...ps.reigns].reverse().find((x) => x.fighter === id && x.div === d && x.lost === undefined && !!x.interim === interim);
  if (b.kind === "interim") {
    const holder = ps.interim[d] ?? null;
    // With an interim champion who isn't in this fight, it can't be for the interim belt.
    if (holder && b.a !== holder && b.b !== holder) return false;
    if (winner && loser && holder === winner.id) {
      // An interim champion defending the interim belt.
      const r = reignOf(winner.id, true);
      if (r) r.defenses++;
      note(winner, "Defended the interim title");
      story(`${fullName(winner)} defends the interim ${belt}, beating ${fullName(loser)} ${by}${at}.`, [winner.id, loser.id]);
      return true;
    }
    if (winner && loser && !missed(winner)) {
      if (holder && holder === loser.id) {
        endReign(w, loser, b, "lost");
        note(loser, "Lost the interim title");
      }
      ps.interim[d] = winner.id;
      startReign(w, winner, b, "interim", true);
      note(winner, "Won the interim title");
      story(`${fullName(winner)} beats ${fullName(loser)} ${by} for the interim ${belt}${at}.`, [winner.id, loser.id]);
      return true;
    }
    if (winner && loser) {
      note(winner, "Missed weight: not eligible for the belt");
      story(`${fullName(winner)} beats ${fullName(loser)} ${by}${at}, but missed weight: the interim ${belt} can't be won over the limit.`, [winner.id, loser.id]);
      return true;
    }
    return false;
  }
  if (b.kind === "vacant") {
    if (winner && loser && !missed(winner)) {
      ps.champs[d] = winner.id;
      if (ps.interim[d] === winner.id) {
        ps.interim[d] = null;
        endReign(w, winner, b, "unified");
      }
      startReign(w, winner, b, "vacant");
      note(winner, "Won the vacant title");
      story(`NEW CHAMPION: ${fullName(winner)} wins the vacant ${belt}, beating ${fullName(loser)} ${by}${at}.`, [winner.id, loser.id]);
      doubleChamp(w, b, winner, story);
    } else if (winner && loser) {
      note(winner, "Missed weight: not eligible for the belt");
      story(`${fullName(winner)} beats ${fullName(loser)} ${by}${at}, but missed weight: the ${belt} stays vacant.`, [winner.id, loser.id]);
    }
    updateRankings(w, b.promo, [d]);
    return !!(winner && loser);
  }
  // A title defence (or a unification).
  if (!winner || !loser) {
    const r = champId ? reignOf(champId, false) : undefined;
    if (r) r.defenses++;
    if (champId) {
      const other = w.fighters[champId === b.a ? b.b : b.a];
      note(w.fighters[champId], b.res?.method === "NC" ? "Kept the title (no contest)" : "Kept the title (draw)");
      runItBack(w, b, d, other?.id ?? null); // a draw: run it back
      if (other) story(`${fullName(w.fighters[champId])} keeps the ${belt}: ${b.res ? methodPhrase(b.res.method, b.res.detail) : "no result"} with ${fullName(other)}${at}.`, [champId, other.id]);
      return !!other;
    }
    return false;
  }
  if (winner.id === champId) {
    const r = reignOf(champId, false);
    if (r) r.defenses++;
    if (ps.interim[d] === loser.id) {
      ps.interim[d] = null;
      endReign(w, loser, b, "unified");
      note(winner, "Unified the titles");
      note(loser, "Lost the interim title");
      story(`${fullName(winner)} unifies the ${belt}, beating the interim champion ${fullName(loser)} ${by}${at}.`, [winner.id, loser.id]);
    } else {
      note(winner, `Defended the title${r && r.defenses > 1 ? ` (${r.defenses})` : ""}`);
      note(loser, "Lost the title shot");
      const n = r?.defenses ?? 0;
      story(`${fullName(winner)} defends the ${belt}, beating ${fullName(loser)} ${by}${at}${n ? ` (${nth(n)} defence)` : ""}.`, [winner.id, loser.id]);
    }
    // A challenger who came up short gets straight back in only for a robbery, a coin-flip split, or a decider at one win each.
    const ls = seriesOf(w, loser.id, winner.id);
    if (robbery(b) || (rng.chance(0.25) && b.res?.verdict === "split") || (ls.w === 1 && ls.l === 1 && rng.chance(0.6))) runItBack(w, b, d, loser.id);
    return true;
  }
  if (missed(winner)) {
    note(winner, "Missed weight: not eligible for the belt");
    story(`${fullName(winner)} beats the champion ${fullName(loser)} ${by}${at}, but missed weight: ${loser.surname} keeps the ${belt}.`, [winner.id, loser.id]);
    return true; // cannot win the belt on the scale
  }
  if (champId) {
    const old = w.fighters[champId];
    endReign(w, old, b, "lost");
    note(old, "Lost the title");
    const r = [...ps.reigns].reverse().find((x) => x.fighter === champId && x.div === d);
    // The immediate rematch is earned by the reign: two defences, or one and a close loss. Without
    // a defence it takes more: a decision the fans call a robbery, a star the promotion can sell
    // twice, or a series now at one win each (the trilogy). A rematch clause makes it certain.
    const defs = r?.defenses ?? 0;
    const close = b.res?.verdict === "split" || b.res?.verdict === "majority";
    const robbed = robbery(b);
    const star = old.pop >= 80;
    const s = seriesOf(w, champId, winner.id);
    const trilogy = s.w === 1 && s.l === 1;
    // A champion at another weight too has that belt to defend: no rematch at this one.
    const elsewhere = beltsOf(w, old).some((x) => x !== d);
    if (!elsewhere) {
      if (b.res && (defs >= 2 || (defs >= 1 && close) || robbed || star || trilogy || old.contract?.rematch)) runItBack(w, b, d, champId);
      if (old.contract?.rematch) note(old, "Lost the title: the rematch clause holds");
    }
  }
  ps.champs[d] = winner.id;
  const wasInterim = ps.interim[d] === winner.id;
  if (wasInterim) {
    ps.interim[d] = null;
    endReign(w, winner, b, "unified");
  }
  startReign(w, winner, b, "won");
  note(winner, wasInterim ? "Unified the titles" : "Won the title");
  story(
    wasInterim
      ? `NEW CHAMPION: ${fullName(winner)}, the interim champion, beats ${fullName(loser)} ${by} to unify the ${belt}${at}.`
      : `NEW CHAMPION: ${fullName(winner)} beats ${fullName(loser)} ${by} for the ${belt}${at}.`,
    [winner.id, loser.id],
  );
  doubleChamp(w, b, winner, story);
  return true;
}

/**
 * A belt won while holding one at another weight: a double champion, the rarest thing in the
 * sport. The news leads with it, the fame jumps, and the legacy counts it on top of the belt.
 */
function doubleChamp(w: World, b: Bout, f: Fighter, story: (text: string, fighters: string[]) => void): void {
  // A champion at a new weight: the first reign at this one, with a belt won at another before.
  const divs = titleWeights(w, f, b.promo);
  const firstHere = w.promos[b.promo].reigns.filter((r) => r.fighter === f.id && !r.interim && r.div === b.div).length === 1;
  if (divs.length < 2 || !firstHere) return;
  const p = PROMOTIONS[b.promo];
  const both = beltsOf(w, f).length >= 2;
  const others = weightsText(divs.filter((d) => d !== b.div));
  story(
    both
      ? `DOUBLE CHAMPION: ${fullName(f)} holds the ${p.short} ${beltsText(w, f)} at the same time${divs.length > 2 ? ", a champion at three weights" : ""}.`
      : `DOUBLE CHAMPION: ${fullName(f)} is a ${divs.length > 2 ? "three" : "two"}-division ${p.short} champion, the ${DIVISIONS[b.div].name.toLowerCase()} title after the ${others} belt${divs.length > 2 ? "s" : ""}.`,
    [f.id],
  );
  f.pop = clamp(f.pop + 6, 0, 100);
  addLegacy(f, { double: p.tier === "major" ? 12 : p.tier === "league" ? 6 : 2 });
}

/** The UFC's bonuses: the fight of the night and the two best finishes. */
function nightBonuses(w: World, rng: Rng, done: Bout[]): void {
  const exc = (b: Bout) => (b.res as BoutResult & { exc?: number }).exc ?? 0;
  const fotn = done.slice().sort((x, y) => exc(y) - exc(x))[0];
  fotn.res!.bonus = ["fotn"];
  const finishes = done
    .filter((b) => b.res!.winner && cleanFinish(b.res!.method, b.res!.detail) && b !== fotn)
    .map((b) => ({ b, s: (b.res!.method === "KO" ? 3 : b.res!.method === "SUB" ? 2.6 : 2) + (4 - b.res!.round) * 0.6 + b.res!.perf[b.res!.winner === "a" ? 0 : 1] * 0.3 + rng.next() }))
    .sort((x, y) => y.s - x.s)
    .slice(0, 2);
  for (const { b } of finishes) {
    b.res!.bonus = [...(b.res!.bonus ?? []), b.res!.winner === "a" ? "potn-a" : "potn-b"];
  }
  // A night's bonus counts toward the winner's legacy (it was looked for before the bonuses were
  // given out, so it never did).
  for (const b of done) if (b.res!.bonus?.length && b.res!.winner) addLegacy(w.fighters[b.res!.winner === "a" ? b.a : b.b], { bonus: 0.5 });
}

/** The all-time book: a record passed makes the news, and the player hears of their own. */
function nightRecords(w: World, ev: MMAEvent, done: Bout[]): void {
  checkRecords(w, ev.promo, (f, what, _v, was) => {
    if (!isControlled(w, f.id)) return;
    notify(w, {
      kind: "news",
      fighter: f.id,
      from: `${PROMOTIONS[ev.promo].short} record book`,
      subject: "A record of your own",
      body: `${w.career.mode === "manager" ? `${fullName(f)} holds` : "You hold"} ${what}, passing ${was.name}. It goes in the book under ${w.career.mode === "manager" ? "that" : "your"} name, and it counts toward the legacy (+5).`,
    });
  }, false, done);
}

/** The card's divisions, ranked again on the night's results. */
function nightRankings(w: World, ev: MMAEvent, done: Bout[]): void {
  const divs = [...new Set(done.map((b) => b.div))];
  updateRankings(w, ev.promo, divs);
  nameContenders(w, ev.promo);
  // A player's win at another weight that lands in the top ten there: stay, or go back?
  weightChoice(w, ev);
  for (const d of divs) rankingNews(w, ev.promo, d);
}

const ranked = (ev: MMAEvent) => !!PROMOTIONS[ev.promo].rankSize;

/** What follows a card, in order: each part is named for when something goes wrong in it (core/faults.ts), and the next goes on without it. */
const AFTER: [name: string, work: (w: World, rng: Rng, ev: MMAEvent, done: Bout[]) => void][] = [
  ["the night's bonuses", (w, rng, ev, done) => { if (ev.promo === "ufc" && done.length) nightBonuses(w, rng, done); }],
  // The player's fighters are paid now the bonuses are known.
  ["the night's purses", (w, _rng, _ev, done) => { for (const b of done) if (isControlled(w, b.a) || isControlled(w, b.b)) payControlled(w, b); }],
  // Missed weight too far, or too often: a move up.
  ["missed weights", (w, _rng, ev) => weightMisses(w, ev)],
  ["the unexpected after the fight", (w, _rng, ev) => twistsAfterEvent(w, ev)],
  ["the broadcast booth", (w, _rng, ev) => boothAfterEvent(w, ev)],
  ["the Contender Series' contracts", (w, rng, ev) => { if (ev.promo === "dwcs") dwcsContracts(w, rng, ev); }],
  ["Road to UFC's brackets", rtuResults],
  ["the Grand Prix's brackets", (w, _rng, ev) => gpResults(w, ev)],
  ["the special card", (w, _rng, ev) => specialResults(w, ev)],
  ["your promotion's night", (w, _rng, ev) => promoterAfterEvent(w, ev)],
  ["the championship's brackets", champResults],
  ["ONE's main-roster contracts", (w, _rng, ev, done) => fridayContracts(w, ev, done, (b) => cleanFinish(b.res!.method, b.res!.detail), (f, b) => wonMainRoster(w, f, b, ev))],
  ["closing the card", (w, _rng, ev) => markDone(w, ev)],
  // No rankings at the local shows, but a run of wins still earns the next title shot.
  ["the next contenders", (w, _rng, ev) => { if (!ranked(ev) && PROMOTIONS[ev.promo].tier === "local") nameContenders(w, ev.promo); }],
  ["the rankings after the card", (w, _rng, ev, done) => { if (ranked(ev)) nightRankings(w, ev, done); }],
  ["the record book", (w, _rng, ev, done) => { if (ranked(ev)) nightRecords(w, ev, done); }],
  ["pound for pound", (w, _rng, ev) => { if (ev.promo === "ufc") updateP4P(w); }],
  ["the order of the card", (w, _rng, ev) => orderCard(w, ev)],
];

/** The end of a card: bonuses, rankings, contenders, the pound-for-pound list. */
export function finishEvent(w: World, rng: Rng, ev: MMAEvent): void {
  if (ev.status === "done") return;
  const done = ev.bouts.map((id) => w.bouts[id]).filter((b) => b.status === "done" && b.res);
  for (const [name, work] of AFTER) guard(w, name, () => work(w, rng, ev, done));
  touch(w);
}

/**
 * A result at another weight, kept for that division's rankings: who was beaten
 * there and the place it earned (just above them, as they stood before the
 * fight), the losses there, and when.
 */
function crossWeight(w: World, f: Fighter, b: Bout, beat: { id: string; score: number } | null, lost: boolean): void {
  const list = (f.xw ??= []);
  let x = list.find((e) => e.promo === b.promo && e.div === b.div);
  if (!x) {
    x = { promo: b.promo, div: b.div, beat: [], lost: 0, last: b.day };
    list.push(x);
  }
  if (beat) {
    x.beat = [...x.beat.filter((id) => id !== beat.id), beat.id].slice(-4);
    x.score = Math.max(x.score ?? -1e9, beat.score + 4);
  }
  if (lost) {
    x.lost++;
    x.score = (x.score ?? rankScore(w, f)) - 40;
  }
  x.last = b.day;
}

/** Contender Series: the boss hands out contracts to the winners who impressed. */
function dwcsContracts(w: World, rng: Rng, ev: MMAEvent): void {
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    // Everyone who fought on the Contender Series is an alumnus: first on the UFC's list for a late replacement.
    if (b.status === "done") for (const fid of [b.a, b.b]) {
      const x = w.fighters[fid];
      if (x && !x.tags?.includes("dwcs-alum")) x.tags = [...(x.tags ?? []), "dwcs-alum"];
    }
    if (b.status !== "done" || !b.res?.winner) continue;
    const f = w.fighters[b.res.winner === "a" ? b.a : b.b];
    const perf = b.res.perf[b.res.winner === "a" ? 0 : 1];
    // Most winners who impress get the call, as in recent seasons: about 30 contracts from 50 fights.
    const finished = cleanFinish(b.res.method, b.res.detail);
    const p = finished ? 0.9 : perf >= 7.2 ? 0.7 : 0.35;
    if (!rng.chance(p)) {
      if (f.ctrl) {
        // What he wanted to see, and the way back: two more wins and the invitation comes again.
        const need = finished ? "dominance" : "finish";
        const fc = w.career.fc[f.id];
        if (fc) fc.dwcsNote = { season: ymd(ev.day).y - 2016, need, wins: f.rec.w };
        notify(w, {
          kind: "contract",
          fighter: f.id,
          from: "Dana White's Contender Series",
          subject: "A win, but no contract yet",
          body: `You won, but Dana White wants to see more before handing out a UFC contract: ${need === "finish" ? "\"I needed to see a finish.\" A decision on the Contender Series has to be dominant" : "\"It wasn't dominant enough.\" A win has to leave no doubt"}. Back to the regional scene: two more wins and the invitation comes again next summer.`,
          facts: [
            { k: "What was wanted", v: need === "finish" ? "A finish" : "A dominant performance" },
            { k: "The way back", v: `Two more wins (to ${f.rec.w + 2}), then next summer's invitation`, tone: "good" },
          ],
        });
      }
      continue;
    }
    f.tags = [...(f.tags ?? []), "dwcs"];
    if (f.ctrl) {
      // The player's fighter gets the offer in the inbox (career/offers.ts).
      w.career.pendingUfcOffer = f.id;
      continue;
    }
    signTo(w, f, "ufc", rng);
    addNews(w, { kind: "signing", promo: "ufc", fighters: [f.id], text: `${fullName(f)} earns a UFC contract on the Contender Series.` });
  }
}

/** A story big enough to lead: the regional promotions and up, not an amateur or local show. */
function bigStage(promo: string): boolean {
  const t = PROMOTIONS[promo as keyof typeof PROMOTIONS].tier;
  return t !== "amateur" && t !== "local";
}

/**
 * The first fight at a new weight: a win puts the fighter into the rankings there at the
 * level of the one beaten (no higher on the rating brought along), a loss keeps them out
 * until a win, a draw counts as a start.
 */
function firstAtWeight(w: World, f: Fighter, b: Bout, winner: Fighter | null): void {
  const mv = f.moved!;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  if (winner && winner !== f) {
    mv.lost = true;
    return;
  }
  f.moved = undefined;
  if (!winner || !opp) return;
  if (!mv.star && !mv.earned) f.elo = Math.min(f.elo, opp.elo + 5);
  const or = b.a === f.id ? b.rankB : b.rankA;
  if (mv.rank !== null || mv.champ || f.pop > 25) {
    addNews(w, { kind: "other", promo: b.promo, fighters: [f.id, opp.id], text: `${fullName(f)} wins first time out at ${DIVISIONS[b.div].name.toLowerCase()}, beating ${or ? `the #${or}, ` : ""}${fullName(opp)}.` });
  }
}

export function signTo(w: World, f: Fighter, promo: "ufc" | "pfl" | string, rng: Rng, opts: { fights?: number; show?: number } = {}): void {
  const id = promo as keyof typeof PROMOTIONS;
  const p = PROMOTIONS[id];
  if (f.promo && f.promo !== id) {
    vacate(w, f, "moved");
    unrank(w, f, f.promo);
  }
  f.promo = id;
  touchRoster(w, f);
  // Signing with a pro promotion makes a pro (a short-notice debut, a signing from the level below),
  // with a pro's run from 0: amateur wins aren't a pro streak.
  const wasAmateur = !!f.amateur;
  f.amateur = p.tier === "amateur";
  if (wasAmateur && !f.amateur) f.streak = 0;
  f.joined = w.day;
  f.elo = entryElo(id, ovrOf(f.attrs), f.elo);
  // A champion from a bigger stage goes straight to a title fight here.
  const shot = arrivalTitleShot(w, f, id);
  if (shot) promiseTitle(w, f, id, shot);
  const show = opts.show ?? (id === "ufc" ? 12000 : id === "pfl" ? Math.round(clamp(15000 + (ovrOf(f.attrs) - 66) * 2500, 12000, 80000)) : Math.round(p.showLow + (p.showHigh - p.showLow) * 0.15));
  f.contract = {
    promo: id,
    fights: opts.fights ?? (id === "ufc" ? 4 : 3),
    left: opts.fights ?? (id === "ufc" ? 4 : 3),
    show,
    win: show,
    escal: id === "ufc" ? 2000 : Math.round(show * 0.1),
    start: w.day,
    end: w.day + 365 * 2,
    champClause: p.tier === "major" || p.tier === "league",
    signBonus: 0,
  };
  if (id === "ufc") f.tags = [...new Set([...(f.tags ?? []), "ufc-alum"])];
  void rng;
  touch(w);
}

export { orderCard };
