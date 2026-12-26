// Making new fighters: name and country from the region, a martial arts
// background, a body for the weight class, attributes that fit the level, and
// the hidden things (potential, prime, how they age).

import { fitOvr, innateMean, isInnate } from "./shape";
import type { Rng } from "../core/rng";
import { clamp } from "../core/util";
import { countriesIn, countryOf, type RegionId } from "../data/countries";
import { DIVISIONS, typicalWalk, type DivisionId } from "../data/divisions";
import { makeName, makeNickname } from "../data/names";
import { ARTS, COUNTRY_ARTS, DEFAULT_ARTS, type BaseArt } from "../data/styles";
import { TECH_IDS, TECHNIQUES, type TechId } from "../data/techniques";
import { ATTRS, ovrOf, type AttrKey } from "../model/attributes";
import { bodyEffects, heavyWalk, type Build } from "../data/body";
import { grantStyleTech, pickStyles } from "./fightstyle";
import { learnMoves } from "./knowhow";
import { rollClock } from "./bodyclock";
import type { AgingType, Attrs, CareerTotals, Fighter, FightRecord, Hidden, Personality, Stance } from "../model/types";

export const blankRecord = (): FightRecord => ({ w: 0, l: 0, d: 0, nc: 0, koW: 0, subW: 0, decW: 0, koL: 0, subL: 0, decL: 0 });
export const blankTotals = (): CareerTotals => ({
  fights: 0, secs: 0, sigL: 0, sigA: 0, sigAbs: 0, sigAbsA: 0, head: 0, body: 0, leg: 0, dist: 0, clinch: 0, ground: 0,
  kd: 0, kdAbs: 0, tdL: 0, tdA: 0, tdAbs: 0, tdAbsA: 0, subA: 0, ctrl: 0,
});

export interface GenOptions {
  id: string;
  region?: RegionId;
  country?: string;
  div: DivisionId;
  /** Target overall rating. */
  ovr: number;
  /** A chosen body (a created fighter): inches, the walking weight in lb, and a build. */
  height?: number;
  reach?: number;
  walk?: number;
  build?: Build;
  age: number;
  day: number;
  art?: BaseArt;
  pot?: number;
  amateur?: boolean;
  /** Names already in use (world/core.ts namesInUse): a name on it is drawn again. */
  taken?: Set<string>;
  gym?: string;
}

export function pickCountry(rng: Rng, region: RegionId): string {
  const list = countriesIn(region);
  return rng.weighted(list, (c) => c.talent).code;
}

export function pickArt(rng: Rng, country: string): BaseArt {
  const table = COUNTRY_ARTS[country] ?? DEFAULT_ARTS;
  const r = rng.weighted(table, (x) => x[1]);
  return r[0];
}

function cultureFor(rng: Rng, country: string): string {
  const c = countryOf(country);
  if (c.alt && rng.chance(c.alt[1])) return c.alt[0];
  return c.culture;
}

/** Spread of a normal attribute around the fighter's level. */
const SPREAD = 1.7;

/** How attributes in each group tend to sit relative to the mean at a level. */
export const GROUP_BIAS: Partial<Record<AttrKey, number>> = {
  aggression: 0.6, heart: 0.8, workRate: 0, composure: -0.3, discipline: -0.2,
};

/**
 * The attributes `generateFighter` gives on average, without the dice: the level, the
 * background, the body and the age, hitting the same overall. New Career shows these as
 * "about" numbers: a created fighter's own roll lands a point or two either side.
 * Keep in step with the attribute block of generateFighter below.
 */
export function expectedAttrs(o: { div: DivisionId; ovr: number; art: BaseArt; age: number; height: number; walk: number; build?: Build }): Record<AttrKey, number> {
  const mean = (o.ovr - 20) / 4;
  const a = {} as Record<AttrKey, number>;
  // The inborn attributes (the chin, the frame) follow the level much less than the skills (world/shape.ts).
  for (const k of ATTRS) a[k] = (isInnate(k) ? innateMean(mean) : mean) + (ARTS[o.art].mods[k] ?? 0) * 0.85 + (GROUP_BIAS[k] ?? 0);
  for (const [k, v] of Object.entries(bodyEffects(o.div, o.height, o.walk, o.build)) as [AttrKey, number][]) a[k] += v;
  a.power += DIVISIONS[o.div].sex === "F" ? -0.6 : 0;
  const ageAdj = (o.age - 28) / 6;
  a.speed -= ageAdj * 0.8;
  a.recovery -= ageAdj * 0.6;
  a.fightIQ += ageAdj * 0.9;
  a.composure += ageAdj * 0.8;
  a.chin += 0.2;
  a.power -= 0.18;
  for (const k of ATTRS) a[k] = clamp(a[k], 1, 20);
  fitOvr(a, o.ovr);
  return a;
}

export function generateFighter(rng: Rng, o: GenOptions): Fighter {
  const region = o.region ?? countryOf(o.country ?? "US").region;
  const country = o.country ?? pickCountry(rng, region);
  const def = DIVISIONS[o.div];
  const sex = def.sex;
  const culture = cultureFor(rng, country);
  let { first, last } = makeName(rng, culture, sex);
  for (let k = 0; k < 24 && o.taken?.has(`${first} ${last}`); k++) ({ first, last } = makeName(rng, culture, sex));
  o.taken?.add(`${first} ${last}`);
  const art = o.art ?? pickArt(rng, country);
  const artDef = ARTS[art];

  // Body: height and reach around the division's real averages, or the ones chosen
  // for a created fighter (the same draws either way, so the world doesn't change).
  // Reach runs from five inches under the height to nine over, as on the real
  // rosters (Jon Jones is 6'4" with an 84.5" reach).
  const rolled = Math.round(clamp(def.height + rng.normal(0, 2), def.height - 6, def.height + 6));
  const ape = rng.normal(1.5, 1.6);
  const height = o.height ?? rolled;
  const reach = o.reach ?? Math.round(clamp(height + ape, height - 5, height + 9));
  const stance: Stance = rng.chance(0.07) ? "switch" : rng.chance(0.22) ? "southpaw" : "orthodox";
  const drawn = rng.normal(0, def.limit * 0.025);
  const rolledWalk = o.div === "HW" ? heavyWalk(height, drawn / (def.limit * 0.025)) : Math.round(typicalWalk(o.div) + drawn);
  const walk = o.walk ?? rolledWalk;

  // Attributes: level, background, a personal profile, and the body.
  const mean = (o.ovr - 20) / 4;
  const a = {} as Attrs;
  const talentStrike = rng.normal(0, 1.1);
  const talentGrapple = rng.normal(0, 1.1);
  for (const k of ATTRS) {
    let v = (isInnate(k) ? innateMean(mean) : mean) + rng.normal(0, SPREAD) + (artDef.mods[k] ?? 0) * 0.85 + (GROUP_BIAS[k] ?? 0);
    if (["boxing", "kicks", "clinchStrikes", "power", "counters", "strikeDef", "footwork"].includes(k)) v += talentStrike;
    if (["takedowns", "tdd", "clinchControl", "topControl", "passing", "bottomGame", "subs", "subDef", "scrambles"].includes(k)) v += talentGrapple;
    a[k] = v;
  }
  // Body effects (data/body.ts): taller is footwork, shorter and heavier is
  // strength, and a chosen build moves its own points. The overall is set below,
  // so the body changes the shape of a fighter, not the level.
  for (const [k, v] of Object.entries(bodyEffects(o.div, height, walk, o.build)) as [AttrKey, number][]) a[k] += v;
  a.power += sex === "F" ? -0.6 : 0;
  // Age: young fighters are faster and fitter, older ones wiser.
  const ageAdj = (o.age - 28) / 6;
  a.speed -= ageAdj * 0.8;
  a.recovery -= ageAdj * 0.6;
  a.fightIQ += ageAdj * 0.9;
  a.composure += ageAdj * 0.8;
  // The real roster's shape: a chin about half a point above the power. Built without
  // it the world's own fighters hit harder than they took it, and as they replaced the
  // real ones knockouts crept up (the PFL from 29% to the high thirties in eight years).
  a.chin += 0.2;
  a.power -= 0.18;
  for (const k of ATTRS) a[k] = clamp(a[k], 1, 20);
  // Hit the target overall: the skills move, the inborn attributes stay as drawn.
  fitOvr(a, o.ovr);
  for (const k of ATTRS) a[k] = Math.round(a[k] * 10) / 10;

  const cur = ovrOf(a);
  const hid = makeHidden(rng, o.age, cur, o.pot);
  const pers = makePersonality(rng);
  const tech = makeTechniques(rng, art, a, o.ovr);

  const f: Fighter = {
    id: o.id,
    first,
    surname: last,
    nick: rng.chance(o.ovr > 70 ? 0.45 : 0.18) ? makeNickname(rng) : undefined,
    sex,
    country,
    hometown: rng.pick(countryOf(country).cities),
    birth: Math.round(o.day - o.age * 365.25 - rng.int(0, 364)),
    div: o.div,
    height,
    reach,
    stance,
    walk,
    attrs: a,
    hid,
    pers,
    base: art,
    tech,
    rec: blankRecord(),
    am: blankRecord(),
    amateur: !!o.amateur,
    promo: null,
    contract: null,
    gym: o.gym ?? "",
    pop: 0,
    elo: 1000 + (cur - 50) * 16,
    bouts: [],
    lastFight: null,
    streak: 0,
    injury: null,
    susp: 0,
    booked: null,
    status: "active",
    reigns: 0,
    dmg: 0,
    stats: blankTotals(),
    fatigue: 10,
    sharp: 60,
    morale: 60,
    joined: 0,
    best: Math.round(cur),
  };
  f.style = pickStyles(f, rng, null, cur);
  grantStyleTech(f);
  learnMoves(f);
  // The body clock leans on the way they fight (a fixed draw: the world's random numbers are untouched).
  f.hid.aging = rollClock(f);
  return f;
}

export function makeHidden(rng: Rng, age: number, ovr: number, pot?: number): Hidden {
  // Most fighters have a little room left; some young ones a lot.
  const youth = clamp((27 - age) / 8, 0, 1.2);
  let room = Math.max(0, rng.normal(3 + youth * 9, 3 + youth * 4.5));
  // Now and then a generational talent: young, already decent, and with a ceiling
  // among the very best (growth closes about two thirds of the gap by the prime, so
  // the ceiling sits well above where they end up). Without them the stars of the
  // real roster retire and nobody replaces them.
  if (pot === undefined && age <= 25 && ovr >= 50 && rng.chance(0.09)) room = Math.max(room, rng.range(90, 96) - ovr);
  const r = rng.next();
  const aging: AgingType = r < 0.25 ? "early" : r > 0.875 ? "late" : "normal";
  return {
    pot: Math.round(clamp(pot ?? ovr + room, ovr, 96)),
    peak: Math.round(clamp(rng.normal(29.3, 1.8), 25, 34) * 10) / 10,
    aging,
    consistency: Math.round(clamp(rng.normal(12, 3.5), 1, 20)),
    injuryProne: Math.round(clamp(rng.normal(8, 3.5), 1, 20)),
    bigFight: Math.round(clamp(rng.normal(11, 3.5), 1, 20)),
  };
}

export function makePersonality(rng: Rng): Personality {
  const v = (m = 11, sd = 3.8) => Math.round(clamp(rng.normal(m, sd), 1, 20));
  return { professionalism: v(12), ambition: v(13), loyalty: v(11), temperament: v(11), controversy: v(8, 4.5), greed: v(10) };
}

/**
 * How often a made-up fighter picks up a submission, against any other technique: as the sport uses
 * them (the UFC's wins since 2014: 41% rear-naked chokes, 18% guillotines, 10% arm-triangles, 7%
 * d'Arces and anacondas, 7% armbars, 4% triangles). With each as likely as the next, one in seven
 * knew a guillotine where two in five real fighters do, and as made-up fighters took over the
 * rosters the choke left the sport.
 */
const COMMON: Partial<Record<TechId, number>> = { rnc: 1.6, guillotine: 3, armTriangle: 1.8, darce: 1.6, armbar: 0.7, triangle: 0.7, kimura: 0.8 };

/** The base art's techniques and a few more. A real fighter's (`real`) are drawn evenly: the record decides after that (real.ts). */
export function makeTechniques(rng: Rng, art: BaseArt, a: Attrs, ovr: number, real = false): Partial<Record<TechId, number>> {
  const tech: Partial<Record<TechId, number>> = {};
  for (const [id, lvl] of Object.entries(ARTS[art].tech) as [TechId, number][]) {
    tech[id] = clamp(lvl + (ovr > 72 && rng.chance(0.4) ? 1 : 0) - (ovr < 50 && rng.chance(0.5) ? 1 : 0), 1, 3);
  }
  // A few more picked up along the way, more for better fighters.
  const extra = Math.round(clamp(rng.normal((ovr - 45) / 9, 1.2), 0, 6));
  for (let k = 0; k < extra; k++) {
    const id = rng.weighted(TECH_IDS, (t) => {
      const d = TECHNIQUES[t];
      const fit = d.uses.reduce((s, u) => s + a[u], 0) / d.uses.length;
      return Math.pow(Math.max(0, fit - 8), 2) * (d.exclusive ? 0.3 : 1) * (real ? 1 : COMMON[t] ?? 1);
    });
    if (!tech[id]) tech[id] = 1;
    else if (tech[id]! < 3 && rng.chance(0.35)) tech[id] = tech[id]! + 1;
  }
  return tech;
}

/**
 * The fights behind a made-up professional on a local show (1), a regional one (2) and in a league (3),
 * as on the real rosters of December 2026: the UFC's and the PFL's fighters have won 78% of theirs and
 * KSW's 74%, almost nobody less than half, with about 8 fights at 22, 18 at 31 and 26 at 37. A local
 * show still has its 3-5s; a league has none.
 */
const PRO_RECORD: Record<number, { busy: number; from: number; won: number; least: number; level: number }> = {
  1: { busy: 0.6, from: 0, won: 0.65, least: 0.35, level: 54 },
  2: { busy: 0.85, from: 4, won: 0.73, least: 0.5, level: 61 },
  3: { busy: 1, from: 7, won: 0.77, least: 0.56, level: 66 },
};

/** A win or a loss added to a record, ended as fights end: knockouts 41%, submissions 25% of wins; 33% and 21% of losses. */
function addResult(rng: Rng, r: FightRecord, won: boolean): void {
  const m = rng.next();
  if (won) {
    r.w++;
    if (m < 0.41) r.koW++;
    else if (m < 0.66) r.subW++;
    else r.decW++;
  } else {
    r.l++;
    if (m < 0.33) r.koL++;
    else if (m < 0.54) r.subL++;
    else r.decL++;
  }
}

/** Losses past `most` taken off a record, the decisions first. */
function cutLosses(r: FightRecord, most: number): void {
  for (const k of ["decL", "koL", "subL"] as const) {
    const off = Math.min(r[k], r.l - most);
    if (off <= 0) continue;
    r[k] -= off;
    r.l -= off;
  }
}

/** A pre-world record that fits a fighter's level, age and stage. */
export function makeRecord(rng: Rng, ovr: number, age: number, tierLevel: number, amateur: boolean): FightRecord {
  const r = blankRecord();
  const pro = amateur ? null : PRO_RECORD[tierLevel] ?? PRO_RECORD[1];
  const fights = pro
    ? Math.round(clamp(rng.normal((8 + (age - 22) + Math.max(0, age - 29) * 0.4) * pro.busy, 3), pro.from, 40))
    : Math.round(clamp(rng.normal(3 + Math.max(0, age - 17) * 1.2, 3), 0, 14));
  const winRate = pro
    ? clamp(pro.won + (ovr - pro.level) * 0.007 + rng.normal(0, 0.05), pro.least, 0.96)
    : clamp(0.45 + (ovr - 40) * 0.022 + rng.normal(0, 0.08), 0.2, 0.95);
  for (let k = 0; k < fights; k++) {
    const u = rng.next();
    if (u < winRate) addResult(rng, r, true);
    else if (u < winRate + 0.012) r.d++;
    else addResult(rng, r, false);
  }
  // Below the least a stage signs: the losses that would have kept the fighter off it never happened.
  if (pro && r.w < (r.w + r.l + r.d) * pro.least) {
    while (r.w < pro.from * pro.least) addResult(rng, r, true);
    cutLosses(r, Math.floor((r.w * (1 - pro.least)) / pro.least));
  }
  return r;
}

/** A made-up champion's record: a belt isn't held on three fights, nor with more than one loss for every three wins. */
export function championRecord(rng: Rng, r: FightRecord, tierLevel: number): void {
  const want = [0, 6, 8, 11][tierLevel] + rng.int(0, 3);
  while (r.w < want) addResult(rng, r, true);
  cutLosses(r, Math.max(1, Math.floor(r.w / 3)));
}

/** What a record adds to a rating: nothing for a regional show's usual one, more for a long winning one. */
export const recordEdge = (r: FightRecord): number => clamp((r.w - r.l * 2.7) * 5, -70, 70);

export function nameOf(f: { first: string; surname: string }): string {
  return `${f.first} ${f.surname}`;
}
