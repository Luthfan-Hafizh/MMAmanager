// The market, month by month: deals that end, releases after losing runs,
// promotions signing the best from the level below, amateurs turning pro,
// new prospects, and retirements.

import { hashString, type Rng } from "../core/rng";
import { clamp, plural } from "../core/util";
import { ageAt, ymd } from "../core/time";
import { countryOf, REGION_IDS, type RegionId } from "../data/countries";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../data/divisions";
import { PROMOTIONS, PROMO_IDS, TIER_RANK, levelOf, promoFor, promoWith, rosterTarget, type PromoId, the } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Fighter, FightRecord, World } from "../model/types";
import { addNews, freeAgents, fullName, isChampion, nextId, rankOf, rosterOf, stageFights, touch, touchRoster, namesInUse, isInterim } from "./core";
import { contractFor, pickGym } from "./create";
import { blankRecord, generateFighter, makeRecord, recordEdge } from "./generate";
import { entryElo, unrank } from "./rankings";
import { applyOvrChange, clockShift, yearlyDecline } from "./development";
import { signTo } from "./results";
import { vacate } from "./titles";
import { jobSecurity } from "./jobsecurity";
import { amRankOf, bestMedal } from "./amateur";
import { heldByChamp } from "./championships";
import { elitePedigree, prospectValue, rollPedigree, straightToRegional } from "./pedigree";
import { fridayLevel } from "./oneseries";
import { FRIDAY_SHARE } from "../data/series";

export function release(w: World, f: Fighter, why: string, text?: string): void {
  if (f.ctrl) return;
  const p = f.promo;
  if (!p) return;
  vacate(w, f, "vacated");
  if (f.booked) return; // let the booked fight happen first
  unrank(w, f, p);
  f.promo = null;
  f.freeSince = w.day;
  touchRoster(w, f);
  f.contract = null;
  if (text) addNews(w, { kind: "release", promo: p, fighters: [f.id], big: true, text });
  else if (p === "ufc" && (f.pop > 35 || f.reigns > 0)) addNews(w, { kind: "release", promo: p, fighters: [f.id], text: `${fullName(f)} has been released by the UFC (${why}).` });
  touch(w);
}

/** Out of a promotion, whatever the reason: the belts, the place in the rankings and the contract stay behind. */
export function leavePromotion(w: World, f: Fighter, why: "vacated" | "retired"): void {
  if (f.promo) {
    vacate(w, f, why);
    unrank(w, f, f.promo);
  }
  f.promo = null;
  f.contract = null;
  touchRoster(w, f);
}

/** A retired fighter's attributes no longer change: one decimal is enough, and the save is lighter for it. */
export function slimRetired(f: Fighter): void {
  for (const k of Object.keys(f.attrs) as (keyof typeof f.attrs)[]) f.attrs[k] = Math.round(f.attrs[k] * 10) / 10;
  delete f.plan;
  delete f.xw;
}

export function retireFighter(w: World, f: Fighter, why: string): void {
  retire(w, f, why);
}

function retire(w: World, f: Fighter, why: string): void {
  if (f.ctrl || f.booked) return;
  vacate(w, f, "retired");
  f.status = "retired";
  f.retired = w.day;
  slimRetired(f);
  const notable = f.reigns > 0 || f.pop > 45 || (f.promo === "ufc" && rankOf(w, f) !== null);
  if (notable) addNews(w, { kind: "retire", promo: f.promo ?? undefined, fighters: [f.id], big: f.reigns > 0, text: `${fullName(f)} retires from MMA at ${Math.floor(ageAt(f.birth, w.day))}, finishing ${f.rec.w}-${f.rec.l}${f.rec.d ? `-${f.rec.d}` : ""}${why ? ` (${why})` : ""}.` });
  if (f.promo) unrank(w, f, f.promo);
  f.promo = null;
  touchRoster(w, f);
  f.contract = null;
  touch(w);
}

/**
 * Now and then a retired fighter comes back: a few a year across the world, most often
 * the ones who still had something (a former champion, a big name, one who left young).
 * The years away aged them all the same, and the layoff tells in the first fight back.
 */
export function comebacks(w: World, rng: Rng): void {
  const mine = new Set([...w.career.fighters, w.career.retiredFighter ?? ""]);
  for (const f of Object.values(w.fighters)) {
    if (f.status !== "retired" || f.ctrl || mine.has(f.id) || f.retired === undefined) continue;
    const away = w.day - f.retired;
    if (away < 240 || away > 4 * 365) continue;
    const age = ageAt(f.birth, w.day);
    if (age > 39) continue;
    const star = f.reigns > 0 || f.pop >= 55;
    if (!star && f.pop < 35 && ovrOf(f.attrs) < 70) continue;
    if (!rng.chance((star ? 0.012 : 0.004) * (age < 34 ? 1.5 : 1))) continue;
    comeBack(w, rng, f, away, star);
  }
}

function comeBack(w: World, rng: Rng, f: Fighter, away: number, star: boolean): void {
  const age = ageAt(f.birth, w.day);
  const loss = yearlyDecline(f, age) * (away / 365);
  if (loss > 0) applyOvrChange(f, -loss, rng);
  f.status = "active";
  f.retired = undefined;
  f.injury = null;
  f.fatigue = 0;
  f.sharp = 40;
  // A star goes back to the big stage that knew them; anyone else starts as a free agent.
  let last: PromoId | null = null;
  for (let k = f.bouts.length - 1; k >= 0 && !last; k--) {
    const b = w.bouts[f.bouts[k]];
    if (b?.status === "done") last = b.promo;
  }
  const back = star && (last === "ufc" || last === "pfl" || last === "one") && PROMOTIONS[last].divisions.includes(f.div) ? last : null;
  if (back) signTo(w, f, back, rng, { fights: 3 });
  else {
    f.promo = null;
    touchRoster(w, f);
  }
  addNews(w, {
    kind: "signing",
    promo: back ?? undefined,
    fighters: [f.id],
    big: f.reigns > 0,
    text: `${fullName(f)} comes out of retirement at ${Math.floor(age)}${back ? ` and is back with ${the(back)}` : ", a free agent looking for a fight"}, ${plural(Math.round(away / 30), "month")} after walking away.`,
  });
  touch(w);
}

/** Retirement odds a month, on the body's age rather than the calendar's. */
export function retireOdds(w: World, f: Fighter): number {
  const age = ageAt(f.birth, w.day) - clockShift(f);
  let yearly: number;
  if (age < 30) yearly = 0.005;
  else if (age < 33) yearly = 0.02 + (age - 30) * 0.01;
  else if (age < 36) yearly = 0.05 + (age - 33) * 0.02;
  else yearly = 0.11 + (age - 36) * 0.08;
  if (f.streak <= -3) yearly *= 2.2;
  else if (f.streak <= -2) yearly *= 1.5;
  if (!f.promo) yearly *= 2;
  if (rankOf(w, f) !== null && f.streak >= 1) yearly *= 0.4;
  if (isChampion(w, f)) yearly *= 0.3;
  yearly *= 1 + clamp((f.dmg - 150) / 200, 0, 1.5);
  return clamp(yearly / 12, 0, 0.5);
}

/**
 * A new world's first month. The real fighters' losing runs, layoffs and ages are the real ones
 * on the day it begins, and the first of the month comes the next day (30 November, then 1
 * December): until a full month has been played, nobody real retires or is let go.
 */
export function firstMonth(w: World): boolean {
  return w.day - w.start < 28;
}

export function monthlyMarket(w: World, rng: Rng): void {
  // Deals done, releases, retirements: a new world's real fighters wait for its first full month.
  const early = firstMonth(w);
  for (const f of Object.values(w.fighters)) {
    if (f.status !== "active" || f.ctrl || (early && f.real)) continue;
    const age = ageAt(f.birth, w.day);
    if (!f.booked && (rng.chance(retireOdds(w, f)) || age > 44)) {
      retire(w, f, f.streak <= -3 ? "after a run of losses" : "");
      continue;
    }
    if (!f.promo) {
      // Free agents fade away if nobody calls.
      if (f.lastFight !== null && w.day - f.lastFight > 900 && rng.chance(0.25)) retire(w, f, "");
      continue;
    }
    const p = PROMOTIONS[f.promo];
    if (p.tier === "amateur") continue;
    const c = f.contract;
    if (c && (c.left <= 0 || w.day > c.end) && !f.booked) {
      // A champion's deal is almost always renewed: walking out as champion (Francis
      // Ngannou in 2023) is rare, and a top contender (Gegard Mousasi in 2017) or a star
      // seldom leaves, where one in ten others moves on when a deal is done.
      const champ = isChampion(w, f);
      const rank = rankOf(w, f);
      const name = (p.tier === "major" || p.tier === "league") && ((rank !== null && rank <= 10 && f.streak > -2) || (f.pop >= 60 && f.streak > -4));
      const keep = f.streak >= -1 || champ || rank !== null || name;
      if (keep && rng.chance(champ ? 0.99 : name ? 0.97 : 0.9)) {
        const nc = contractFor(f.promo, f, w.day, rng, { rank, fights: p.tier === "major" ? rng.int(4, 6) : rng.int(3, 4) });
        nc.show = Math.max(nc.show, Math.round(c.show * (f.streak > 0 ? 1.15 : 0.95)));
        nc.win = rank === 0 && (f.promo === "ufc" || f.promo === "pfl" || f.promo === "one") ? 0 : nc.show;
        f.contract = nc;
      } else {
        if (champ) release(w, f, "", `${fullName(f)} walks out on ${the(f.promo)} as champion: no new deal was agreed, and the title is vacated.`);
        else if (name) release(w, f, "", `${fullName(f)}${rank ? `, ranked number ${rank},` : ""} leaves ${the(f.promo)} for free agency: no new deal was agreed.`);
        else release(w, f, "contract not renewed");
      }
      continue;
    }
    // A year and a half fit and unbooked: the promotion lets the fighter go, to fight
    // elsewhere. Champions, the UFC's and the PFL's ranked fighters and its big names
    // are kept on (a star can sit out for years and stay under contract).
    const idle = w.day - (f.lastFight ?? f.joined ?? w.day);
    const kept = isChampion(w, f) || isInterim(w, f) || ((f.promo === "ufc" || f.promo === "pfl" || f.promo === "one") && (rankOf(w, f) !== null || f.pop >= 50));
    if (!f.booked && !kept && idle > 540 && !(f.injury && f.injury.until > w.day) && f.susp <= w.day) {
      release(w, f, "a year and a half without a fight");
      continue;
    }
    // Losing runs. Nobody signed on one is let go before a first fight here.
    if (isChampion(w, f) || f.booked || (f.joined > w.start && (f.lastFight ?? 0) < f.joined)) continue;
    const top = f.promo === "ufc" || f.promo === "pfl" || f.promo === "one";
    // Fights on this stage, counting a real fighter's before the world began: a
    // ten-fight UFC veteran on a two-fight skid is not a newcomer who started 0-2.
    const fightsHere = stageFights(w, f, f.promo);
    // Job security (world/jobsecurity.ts), the same score the player's fighters get: a
    // last chance on a losing run is usually the end, a warning on a long one sometimes.
    let pCut = 0;
    if (f.streak <= -2) {
      const js = jobSecurity(w, f);
      if (js?.level === "last") pCut = top ? 0.6 : 0.3;
      else if (js?.level === "warned" && (f.streak <= -3 || fightsHere <= 4 || age >= 35)) pCut = top ? 0.25 : 0.12;
    }
    if (pCut && rng.chance(pCut)) release(w, f, `${-f.streak} losses in a row`);
  }
  touch(w);
  signings(w, rng);
  prospects(w, rng);
  touch(w);
}


function candidateScore(w: World, f: Fighter): number {
  // Scouts look at the record as well as the tape.
  const record = clamp((f.rec.w - f.rec.l * 2) * 0.25, -3, 3);
  // An amateur's medals, ranking and background: the professional shows sign from the
  // top of the amateur rankings and the medal tables first.
  let am = 0;
  if (f.amateur) {
    const r = amRankOf(w, f);
    am = prospectValue(f, ymd(w.day).y) * 12 + (r ? (11 - r.rank) * 0.5 : 0);
  }
  return ovrOf(f.attrs) + Math.max(0, f.streak) * 1.2 + (isChampion(w, f) ? 4 : 0) - (f.streak < 0 ? 3 : 0) + record + am;
}



/** A record a big promotion signs: enough wins, and far more of them than losses. */
function signable(f: Fighter, wins: number, ratio: number): boolean {
  return f.rec.w >= wins && f.rec.w >= f.rec.l * ratio;
}

/** The overall the UFC signs from. */
const UFC_LEVEL = 65;

/**
 * The regional shows the game doesn't run. Each region's regional promotion
 * stands for dozens of real ones, and the UFC signs over a hundred fighters a
 * year from all of them; the eight here can't raise that many from their own
 * local shows, and without help the top of the regional scene (and with it the
 * Contender Series and the UFC's signings) ran dry within two years. So a
 * regional division keeps about a quarter of its roster at UFC level (65 and
 * up, 33 or younger), about as many as when the world began, more at the
 * weights where the UFC carries more fighters (four lightweights, two
 * flyweights): with fewer, it fills an opening with one, from its local show
 * or free agency if anyone that good is there, otherwise a proven fighter from
 * a show the game doesn't run.
 */
const CONTENDER_SHARE = 0.25;

function isContender(w: World, f: Fighter): boolean {
  return ovrOf(f.attrs) >= UFC_LEVEL && ageAt(f.birth, w.day) <= 33;
}

/** The UFC's roster at this weight against the average of its divisions for the same sex. */
function ufcWeight(d: DivisionId): number {
  const same = DIVISION_IDS.filter((x) => DIVISIONS[x].sex === DIVISIONS[d].sex);
  return (DIVISIONS[d].ufc * same.length) / same.reduce((a, x) => a + DIVISIONS[x].ufc, 0);
}

function shortOfContenders(w: World, promo: PromoId, d: DivisionId, want: number): boolean {
  const keep = Math.round(want * CONTENDER_SHARE * ufcWeight(d));
  return rosterOf(w, promo, d).filter((f) => isContender(w, f)).length < keep;
}

/** A proven fighter from elsewhere: drawn like the promotion's roster at the start, from the part at UFC level. */
function fromElsewhere(w: World, rng: Rng, promo: PromoId, d: DivisionId): Fighter {
  const [mean, sd] = levelOf(promo)!;
  let o = rng.normal(mean, sd);
  for (let k = 0; k < 40 && o < UFC_LEVEL; k++) o = rng.normal(mean, sd);
  o = clamp(o, UFC_LEVEL, 80);
  const age = Math.round(clamp(rng.normal(27, 3.2), 21, 33));
  return newcomer(w, rng, promo, d, o, age, false);
}

/** A fighter from a show the game doesn't run, signed to a regional promotion. */
function newcomer(w: World, rng: Rng, promo: PromoId, d: DivisionId, o: number, age: number, prospect: boolean): Fighter {
  const p = PROMOTIONS[promo];
  const f = generateFighter(rng, { id: nextId(w, "f"), region: p.region as RegionId, div: d, ovr: o, age, day: w.day, taken: namesInUse(w) });
  f.gym = pickGym(w, rng, f.country, o).id;
  f.rec = prospect ? prospectRecord(rng) : makeRecord(rng, o, age, 2, false);
  f.am = makeRecord(rng, o, Math.min(age, 22), 0, true);
  f.promo = promo;
  f.contract = contractFor(promo, f, w.day, rng);
  f.elo = entryElo(promo, ovrOf(f.attrs), 1500) + recordEdge(f.rec);
  f.lastFight = w.day - rng.int(prospect ? 60 : 30, 150);
  f.streak = prospect ? rng.int(2, 5) : rng.chance(0.6) ? rng.int(1, 3) : -rng.int(1, 2);
  f.pop = Math.round(clamp((o - 40) * 0.6 + rng.normal(0, 5), 1, 40));
  f.joined = w.day;
  w.fighters[f.id] = f;
  touchRoster(w, f);
  touch(w);
  return f;
}

/** A prospect's record: five to eleven wins, the finishes a scout notices, and no more than two losses. */
function prospectRecord(rng: Rng): FightRecord {
  const r = blankRecord();
  const wins = rng.int(5, 11);
  const losses = rng.chance(0.3) ? 0 : rng.int(1, 2);
  for (let k = 0; k < wins; k++) {
    r.w++;
    const m = rng.next();
    if (m < 0.42) r.koW++;
    else if (m < 0.68) r.subW++;
    else r.decW++;
  }
  for (let k = 0; k < losses; k++) {
    r.l++;
    const m = rng.next();
    if (m < 0.33) r.koL++;
    else if (m < 0.58) r.subL++;
    else r.decL++;
  }
  return r;
}

/** Where Contender Series hopefuls come from: the Americas most, then Europe, then the rest. */
const TRYOUT_REGIONS: Record<RegionId, number> = { na: 4, sa: 2.5, we: 1.2, ee: 1.5, ea: 0.6, af: 0.5, wa: 0.5, oc: 0.6 };

/**
 * A prospect for the Contender Series from a show the game doesn't run (the real
 * one scouts the whole world, not eight regional promotions): 21 to 31, at the
 * level of a UFC newcomer, on a run. Signed to the regional promotion of the
 * region, so whatever happens on the night there is a career to go back to.
 */
export function tryoutProspect(w: World, rng: Rng, d: DivisionId): Fighter {
  const regions = REGION_IDS.filter((r) => promoFor(r, "regional")?.divisions.includes(d));
  const region = rng.weighted(regions, (r) => TRYOUT_REGIONS[r]);
  const o = clamp(rng.normal(65.5, 1.8), 64, 70);
  const age = Math.round(clamp(rng.normal(26, 2.4), 21, 31));
  return newcomer(w, rng, promoFor(region, "regional")!.id, d, o, age, true);
}

/** A prospect from Asia or Oceania for Road to UFC, when the shows the game runs are short of them at the weight. */
export function asiaProspect(w: World, rng: Rng, d: DivisionId, only?: RegionId): Fighter {
  const region: RegionId = only ?? (rng.chance(0.8) ? "ea" : "oc");
  const promo = [promoFor(region, "regional"), promoFor(region, "local"), promoFor("ea", "regional")].find((p) => p?.divisions.includes(d)) ?? promoFor("ea", "regional")!;
  const o = clamp(rng.normal(64, 2.4), 59, 70);
  const age = Math.round(clamp(rng.normal(25, 2.2), 21, 30));
  return newcomer(w, rng, promo.id, d, o, age, true);
}

/**
 * A free agent with a name the small shows can't have yet: for eight months they hold out for a
 * league that can pay them. A long losing run ends the wait.
 */
function holdsOut(w: World, f: Fighter): boolean {
  if (f.promo || f.freeSince === undefined || w.day - f.freeSince >= 240) return false;
  const o = ovrOf(f.attrs);
  return f.streak > -3 && ageAt(f.birth, w.day) <= 38 && (o >= 74 || (o >= 68 && f.pop >= 50));
}

/** The PFL and ONE make room for a name on the open market whether the division needs one or not (a star, however full it is), one a month at most. */
function signName(w: World, rng: Rng, promo: PromoId): void {
  const p = PROMOTIONS[promo];
  const value = (f: Fighter) => f.pop + ovrOf(f.attrs);
  const room = (f: Fighter) => f.pop >= 60 || ovrOf(f.attrs) >= 80 || rosterOf(w, promo, f.div).length < rosterTarget(promo, f.div) + 3;
  const pick = freeAgents(w)
    .filter((f) => !f.ctrl && f.status === "active" && !f.booked && p.divisions.includes(f.div) && holdsOut(w, f) && callsFrom(promo, f))
    // Not the one who has just left: somewhere new.
    .filter((f) => (w.bouts[f.bouts[f.bouts.length - 1]]?.promo ?? f.prior?.promo) !== promo && room(f))
    .sort((a, b) => value(b) - value(a))[0];
  if (!pick || !rng.chance(0.6)) return;
  signTo(w, pick, promo, rng);
  pick.contract = contractFor(promo, pick, w.day, rng, { rank: 5, fights: rng.int(2, 4) });
  pick.elo = entryElo(promo, ovrOf(pick.attrs), pick.elo);
  addNews(w, { kind: "signing", promo, fighters: [pick.id], text: `${p.short} signs ${fullName(pick)} (${pick.rec.w}-${pick.rec.l}${pick.rec.d ? `-${pick.rec.d}` : ""}) from free agency.` });
}

/** ONE builds from Asia; the PFL from everywhere else first. */
function callsFrom(promo: PromoId, f: Fighter): boolean {
  const asia = ["ea", "oc", "wa"].includes(countryOf(f.country).region);
  return (promo === "one") === asia || rng0(f) <= 0.25;
}

/** Promotions fill their divisions from the level below and from free agents. */
function signings(w: World, rng: Rng): void {
  const order: PromoId[] = ["ufc", "pfl", "one", ...PROMO_IDS.filter((id) => PROMOTIONS[id].tier === "regional"), ...PROMO_IDS.filter((id) => PROMOTIONS[id].tier === "local")];
  for (const promo of order) {
    const p = PROMOTIONS[promo];
    if (promo === "pfl" || promo === "one") signName(w, rng, promo);
    for (const d of p.divisions) {
      const have = rosterOf(w, promo, d).length;
      const want = rosterTarget(promo, d);
      let need = Math.min(want - have, want - have > 6 ? 3 : 2);
      if (need <= 0) continue;
      // ONE keeps Friday Fights full of newcomers: with too few on it, they're who it signs first.
      const friday = promo === "one" && rosterOf(w, promo, d).filter((f) => f.contract?.friday).length < Math.round(want * FRIDAY_SHARE);
      const cands = candidatesFor(w, promo, d, friday);
      cands.sort((a, b) => (friday ? Number(fridayLevel(b)) - Number(fridayLevel(a)) : 0) || candidateScore(w, b) - candidateScore(w, a));
      if (p.tier === "regional" && shortOfContenders(w, promo, d, want)) {
        // A contender already on hand (from its local show, or a free agent) first, then one from elsewhere.
        const own = cands.find((f) => isContender(w, f));
        if (own) cands.unshift(...cands.splice(cands.indexOf(own), 1));
        else {
          fromElsewhere(w, rng, promo, d);
          need--;
        }
      }
      for (const f of cands) {
        if (need <= 0) break;
        if (f.booked) continue;
        const old = f.promo;
        vacate(w, f, "moved");
        signTo(w, f, promo, rng);
        f.contract = contractFor(promo, f, w.day, rng, { rank: null, fights: promo === "ufc" ? 4 : rng.int(2, 4) });
        if (promo === "ufc") f.contract.show = f.contract.win = 12000 + Math.round(Math.max(0, ovrOf(f.attrs) - 72) * 1500 / 1000) * 1000;
        f.elo = entryElo(promo, ovrOf(f.attrs), f.elo);
        need--;
        if (promo === "ufc" || ((promo === "pfl" || promo === "one") && f.pop > 25)) {
          addNews(w, { kind: "signing", promo, fighters: [f.id], text: `${p.short} signs ${fullName(f)} (${f.rec.w}-${f.rec.l}${f.rec.d ? `-${f.rec.d}` : ""})${old ? ` from ${the(old)}` : ""}.` });
        } else if (old && PROMOTIONS[old].tier === "amateur") {
          // A medallist or an elite athlete turning pro is news on the scene.
          const m = bestMedal(f);
          const gold = m && m.color === "gold" && (m.kind === "worlds" || m.kind === "gamma");
          if (gold || elitePedigree(f.pedigree)) {
            const why = gold ? `the ${m!.year} ${m!.kind === "gamma" ? "GAMMA" : "IMMAF"} world champion` : "an athlete from the top of another combat sport";
            addNews(w, { kind: "signing", promo, fighters: [f.id], text: `${fullName(f)}, ${why}, turns pro with ${p.short} (amateur record ${f.am.w}-${f.am.l}).` });
          }
        }
      }
      // A regional division never runs dry (its rankings with it): with nobody to sign
      // from its local show or free agency, someone from a show the game doesn't run.
      if (p.tier === "regional") {
        while (need > 0 && rosterOf(w, promo, d).length < want - 1) {
          fromTheScene(w, rng, promo, d);
          need--;
        }
      }
    }
  }
}

/** A fighter at the promotion's usual level from a show the game doesn't run. */
function fromTheScene(w: World, rng: Rng, promo: PromoId, d: DivisionId): Fighter {
  const [mean, sd] = levelOf(promo)!;
  const o = clamp(rng.normal(mean, sd), 48, UFC_LEVEL + 3);
  const age = Math.round(clamp(rng.normal(27, 3.6), 21, 34));
  return newcomer(w, rng, promo, d, o, age, false);
}

/**
 * How readily a champion answers a bigger show's call, a month one comes (1: at once). The LFA is
 * the UFC's doorstep; KSW pays its own stars, and its champions stay for years. The local shows'
 * champions, not listed, move up more readily still.
 */
const CHAMPION_LEAVES: Partial<Record<PromoId, number>> = { lfa: 0.3, cw: 0.3, eternal: 0.3, jungle: 0.25, brave: 0.25, efc: 0.25, pancrase: 0.25, ksw: 0.08 };

/**
 * A champion who stays with the belt this month: one answer for every show that calls. Most defend
 * it once before they go (the LFA's leave as soon as the UFC asks). `when`: what the answer holds
 * for, this month unless it's said (the Contender Series asks once a season).
 */
export function stays(w: World, f: Fighter, when = String(w.day)): boolean {
  if (!f.promo || !(isChampion(w, f) || isInterim(w, f))) return false;
  const reign = w.promos[f.promo].reigns.find((r) => r.fighter === f.id && r.lost === undefined);
  // An amateur circuit's champion defends the belt before turning pro: no signing in the first eight
  // months of a reign without a defence (they left within two months, and the belts sat empty).
  if (PROMOTIONS[f.promo].tier === "amateur") return !!reign && !reign.defenses && w.day - reign.won < 240;
  let leaves = CHAMPION_LEAVES[f.promo] ?? 0.5;
  if (f.promo !== "lfa" && reign && !reign.defenses && w.day - reign.won < 200) leaves *= 0.35;
  return (hashString(`${f.id}:${when}`) % 1000) / 1000 >= leaves;
}

/** `friday`: ONE is looking for newcomers for Friday Fights, a level lower and from the local shows too. */
function candidatesFor(w: World, promo: PromoId, d: DivisionId, friday = false): Fighter[] {
  const p = PROMOTIONS[promo];
  const out: Fighter[] = [];
  const consider = (f: Fighter) => {
    if (f.ctrl || f.status !== "active" || f.div !== d || f.booked || stays(w, f)) return;
    // Named for an amateur championship: nobody signs them until it's over (only amateurs can go).
    if (f.amateur && heldByChamp(w, f)) return;
    const age = ageAt(f.birth, w.day);
    // Nobody turns professional before 18, whoever calls.
    if (f.amateur && age < 18) return;
    const o = ovrOf(f.attrs);
    if (promo === "ufc") {
      if (o < UFC_LEVEL || age > 34) return;
      if (f.promo && PROMOTIONS[f.promo].tier === "league" && f.contract && f.contract.left > 0) return;
      // From the regional scene: a champion, a fighter on a run, or a proven record and the talent.
      if (f.promo && PROMOTIONS[f.promo].tier === "regional" && !(isChampion(w, f) || (f.streak >= 2 && signable(f, 5, 1.5)) || (f.streak >= 0 && signable(f, 7, 2.5) && o >= 66))) return;
      // Free agents: a winning record, or a proven veteran of real quality.
      if (!f.promo && !((o >= 68 && signable(f, 6, 2)) || (o >= 72 && signable(f, 5, 1.3)))) return;
    } else if (promo === "pfl" || promo === "one") {
      if (o < (friday ? 56 : 62) || age > (friday && o < 62 ? 31 : 36)) return;
      if (!callsFrom(promo, f)) return;
      if (f.promo === "pfl" || f.promo === "one") return;
      if (f.promo === "ufc") return;
      if (f.promo && (friday || PROMOTIONS[f.promo].tier === "regional") && !(isChampion(w, f) || (f.streak >= (friday ? 1 : 3) && signable(f, 4, 1.3)))) return;
      if (!f.promo && !signable(f, friday ? 4 : 5, friday ? 1.3 : 1.5)) return;
    } else if (p.tier === "regional") {
      if (o < 55 || age > 36 || holdsOut(w, f)) return;
      if (f.promo && TIER_RANK[PROMOTIONS[f.promo].tier] >= TIER_RANK.regional) return;
      if (countryOf(f.country).region !== p.region && rng0(f) > 0.15 && promoWith(countryOf(f.country).region, "regional", d)?.id !== promo) return;
      if (f.promo && PROMOTIONS[f.promo].tier === "local" && !(isChampion(w, f) || f.streak >= 2 || f.rec.w >= 6)) return;
    } else if (p.tier === "local") {
      if (age > 37 || holdsOut(w, f)) return;
      if (f.promo && TIER_RANK[PROMOTIONS[f.promo].tier] >= TIER_RANK.local) return;
      if (countryOf(f.country).region !== p.region) return;
      if (f.promo && PROMOTIONS[f.promo].tier === "amateur" && f.am.w < 3) return;
    }
    out.push(f);
  };
  for (const f of freeAgents(w)) consider(f);
  if (promo === "ufc") {
    for (const id of PROMO_IDS) if (PROMOTIONS[id].tier === "regional" || id === "pfl" || id === "one") for (const f of rosterOf(w, id, d)) consider(f);
  } else if (promo === "pfl" || promo === "one") {
    for (const id of PROMO_IDS) if (PROMOTIONS[id].tier === "regional" || (friday && PROMOTIONS[id].tier === "local")) for (const f of rosterOf(w, id, d)) consider(f);
  } else if (p.tier === "regional") {
    const local = promoFor(p.region as RegionId, "local");
    if (local) for (const f of rosterOf(w, local.id, d)) consider(f);
    // The medal tables: a world medallist, a circuit champion or an elite background goes straight to the regional show.
    const am = promoFor(p.region as RegionId, "amateur");
    if (am) for (const f of rosterOf(w, am.id, d)) if (straightToRegional(f, ymd(w.day).y, ageAt(f.birth, w.day))) consider(f);
    // A weight no local show runs: the amateurs of the regions around turn pro here.
    for (const r of REGION_IDS) if (promoWith(r, "local", d)?.id === promo) for (const f of rosterOf(w, promoFor(r, "amateur")!.id, d)) if (f.am.w >= 4) consider(f);
  } else if (p.tier === "local") {
    const am = promoFor(p.region as RegionId, "amateur");
    if (am) for (const f of rosterOf(w, am.id, d)) consider(f);
  }
  return out;
}

function rng0(f: Fighter): number {
  return (f.id.charCodeAt(f.id.length - 1) % 10) / 10;
}

/** New fighters: amateur hopefuls every month, and debutants for the local shows. */
function prospects(w: World, rng: Rng): void {
  for (const region of REGION_IDS) {
    const am = promoFor(region, "amateur");
    const local = promoFor(region, "local");
    for (const promo of [am, local]) {
      if (!promo) continue;
      for (const d of promo.divisions) {
        const have = rosterOf(w, promo.id, d).length;
        const want = rosterTarget(promo.id, d);
        const n = Math.min(2, want - have);
        for (let k = 0; k < n; k++) {
          const amateur = promo.tier === "amateur";
          const age = amateur ? rng.int(17, 22) : rng.int(19, 26);
          const o = clamp(rng.normal(amateur ? 45 : 52, 4.5), 33, 66);
          const f = generateFighter(rng, { id: nextId(w, "f"), region, div: d, ovr: o, age, day: w.day, amateur, taken: namesInUse(w) });
          // Now and then an amateur arrives from the top of another sport.
          if (amateur) {
            const ped = rollPedigree(rng, f);
            if (ped) f.pedigree = ped;
          }
          f.gym = pickGym(w, rng, f.country, o).id;
          if (!amateur) f.am = makeRecord(rng, o, Math.min(age, 22), 0, true);
          f.promo = promo.id;
          f.contract = contractFor(promo.id, f, w.day, rng, { fights: amateur ? 99 : 3 });
          f.elo = entryElo(promo.id, o, 1100);
          f.lastFight = null;
          f.joined = w.day;
          f.pop = 1;
          w.fighters[f.id] = f;
          touchRoster(w, f);
        }
      }
    }
  }
  touch(w);
}

export { retire };
