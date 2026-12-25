// Growth and aging. Fighters improve steadily through their twenties toward
// their potential, closing most of the gap by the end of the twenties; the prime
// then holds to about 32 (a little later for the heavier men and the women), and
// past it the body goes first (speed, cardio, recovery) while fight IQ holds.
// The top lightweights of the last decade won 72% of their fights at 30 to 32 and
// 71% at 32 to 34, then 49% from 34 (Poirier, Oliveira, Makhachev, Gaethje...);
// across the UFC the win rate falls from about 58% under 25 to 48% at 31 to 33,
// 43% at 34 to 36 and 38% at 37 and older. Personal body clocks (early burner,
// standard, late bloomer, built to last: world/bodyclock.ts) move it all.

import { hashString, type Rng } from "../core/rng";
import { clamp } from "../core/util";
import { ageAt } from "../core/time";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { ATTRS, ovrOf, type AttrKey } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { type Steps } from "../core/steps";
import { CLOCKS, clockWeight } from "./bodyclock";
import { thinkingStyle } from "../data/fightstyles";
import { knowHow, knownLevels, learnMoves } from "./knowhow";

// The lighter men run on speed and grow up sooner; the heavier keep their power, and their prime, into the mid-thirties.
// It sets when the growing is done, the body's age for retiring, and with PRIME_HOLD when the fade starts.
const WEIGHT_SHIFT: Record<DivisionId, number> = { FLY: -1, BW: -0.6, FW: -0.3, LW: 0, WW: 0.4, MW: 0.9, LHW: 1.4, HW: 2.2, WSW: 0.6, WFLY: 0.7, WBW: 0.9 };

/**
 * Years the prime holds once the growing is done, before the fade starts. An ordinary fighter's
 * fade starts at about 32 at every weight from flyweight to welterweight (the light men grow up
 * a little sooner, so they hold a little longer: their real rankings are no younger than the
 * lightweights'), later for the heavier men (about 33.5 at heavyweight) and the women (about 32.5).
 */
const PRIME_HOLD: Record<DivisionId, number> = { FLY: 3.3, BW: 3.0, FW: 2.8, LW: 2.6, WW: 2.4, MW: 2.2, LHW: 2.0, HW: 1.8, WSW: 2.3, WFLY: 2.3, WBW: 2.2 };

/** The ordinary fighter's personal peak, the middle of the made-up fighters' spread. */
const TYPICAL_PEAK = 29.3;

export function clockShift(f: Fighter): number {
  return WEIGHT_SHIFT[f.div] + (CLOCKS[f.hid.aging] ?? CLOCKS.normal).shift + (f.hid.lon ?? 0) + (f.ctrl ? f.ageShift ?? 0 : 0);
}

/** The age the growing is done (the development's timing; the prime holds after it). */
export function growthPeak(f: Fighter): number {
  return 0.5 * f.hid.peak + 0.5 * 29.5 + clockShift(f) + 0.5;
}

/**
 * The age the fade starts: the growing done, then the prime held. A real fighter's peak age
 * from the snapshot says nothing about the real career (it averages 29.5 at every age and gave
 * Poirier 24.4, though his best wins came at 30 to 32), so their fade starts where the ordinary
 * fighter's does, moved by the body clock.
 */
export function fadeStart(f: Fighter): number {
  const own = f.real ? TYPICAL_PEAK : f.hid.peak;
  const held = 0.5 * own + 0.5 * 29.5 + clockShift(f) + PRIME_HOLD[f.div];
  return Math.max(held, growthPeak(f) - 0.5);
}

/** How fast the body goes once the fade starts: overall points a year, and how much faster each year after. */
const FADE_FIRST = 0.4;
const FADE_STEEPER = 0.65;

/** Overall points lost per year at this age. */
export function yearlyDecline(f: Fighter, age: number): number {
  const t = age - fadeStart(f);
  if (t < 0) return 0;
  let d = FADE_FIRST + FADE_STEEPER * t;
  d *= (CLOCKS[f.hid.aging] ?? CLOCKS.normal).rate;
  // No extra ease for veterans (the clocks keep the late bloomers going; an ease for every
  // veteran kept forty-year-olds in the top fives), and past 39 each year takes a little more.
  if (age > 39) d *= 1 + (f.hid.aging === "durable" ? 0.04 : 0.08) * (age - 39);
  // Wear: a long, hard career ages a fighter faster.
  d *= 1 + clamp((f.dmg - 120) / 400, 0, 0.5);
  return d;
}

/** Months a fighter keeps developing: until the growing is done, at the end of the twenties for most. */
export function monthsToPeak(f: Fighter, age: number): number {
  return (growthPeak(f) - age) * 12;
}

/** The young learn fastest: up to half again the pace at 20, tapering to the usual by 25. */
export function youngBoost(age: number): number {
  return 1 + 0.6 * clamp((25 - age) / 5, 0, 1);
}

/** Early and late developers: a personal pace, 0.82 to 1.18. */
export function devPace(f: Fighter): number {
  return 0.82 + ((hashString(`${f.id}:dev`) % 1000) / 1000) * 0.36;
}

/**
 * The share of the room left that a fighter closes in a month, before coaching,
 * habits and personal pace. The room is spread over the months to the peak, so
 * a prospect improves a few points a year rather than in one jump; the young
 * learn fastest, and in the last two and a half years before the peak the gains
 * slow down (UFC fighters win most often in their early-to-mid twenties, while
 * they are still improving, and break even by about 30).
 */
export function growthRate(months: number, age: number, taper = true): number {
  if (months <= 0) return 0;
  return (0.85 / Math.max(12, months)) * (taper ? clamp(months / 30, 0.35, 1) : 1) * youngBoost(age);
}

/** The share of the room a fighter can expect to fill in the months left to develop. */
export function reachable(months: number, age: number, taper = true): number {
  let left = 1;
  let a = age;
  for (let m = Math.floor(months); m > 0; m--, a += 1 / 12) left *= 1 - growthRate(m, a, taper);
  return 1 - left;
}

/**
 * The rare early developer: a top prospect who gets good years ahead of the usual (Ian Garry
 * near the top at 26, Navajo Stirling with a dozen fights). Most of the room is filled by about
 * 25; after that the usual slow climb to the peak, and the usual fade. About one in four of the
 * world's made-up fighters with a ceiling of 84 or more, fixed by the fighter (no save change).
 */
export const EARLY_BY = 25;
/** A created prodigy (the Development pick): most of the room filled by about 23, as Jon Jones was champion at 23. */
export const PRODIGY_BY = 23;
/** The age an early developer has most of the growing done by. */
export function earlyBy(f: Fighter): number {
  return f.hid.prodigy ? PRODIGY_BY : EARLY_BY;
}
export function earlyDeveloper(f: Fighter): boolean {
  if (f.hid.early) return true;
  if (f.real || f.ctrl || f.hid.pot < 84) return false;
  return hashString(`${f.id}:early-dev`) % 100 < 25;
}

/** The months the growth is spread over: to the peak, or for an early developer to about 25. */
export function growthMonths(f: Fighter, age: number): number {
  const m = monthsToPeak(f, age);
  const by = earlyBy(f);
  return earlyDeveloper(f) && age < by ? Math.min(m, Math.max(12, (by - age) * 12)) : m;
}

/** Monthly growth toward the potential for the fighters the world develops. */
export function monthlyGrowth(f: Fighter, age: number, gymRep: number): number {
  const room = f.hid.pot - ovrOf(f.attrs);
  if (room <= 0) return 0;
  const coach = 0.8 + gymRep / 250;
  const pro = 0.75 + f.pers.professionalism / 40;
  return room * growthRate(growthMonths(f, age), age) * coach * pro * devPace(f);
}

/**
 * How the years take each attribute. The body goes first; attack and defence fade at
 * about the same pace, and the chin no faster than the power: weighted any other way,
 * the world's fighters drift year by year into worse defenders than attackers and
 * knockouts creep up (UFC 34% to 40% over ten simulated years).
 */
const DECLINE_W: Partial<Record<AttrKey, number>> = {
  speed: 1.7, cardio: 1.4, recovery: 1.5, chin: 0.7, strength: 0.55, toughness: 0.8,
  footwork: 0.75, power: 0.85, workRate: 1.0, scrambles: 0.9, takedowns: 0.75, tdd: 0.8,
  boxing: 0.6, kicks: 0.6, clinchStrikes: 0.35, groundStrikes: 0.35, counters: 0.45, strikeDef: 0.55,
  clinchControl: 0.35, topControl: 0.3, passing: 0.3, bottomGame: 0.35, subs: 0.2, subDef: 0.3,
  fightIQ: -0.25, composure: -0.1, aggression: 0.3, discipline: -0.1, heart: 0.2,
};

/** Spread a change in overall across the attributes. */
export function applyOvrChange(f: Fighter, delta: number, rng: Rng): void {
  if (Math.abs(delta) < 1e-4) return;
  const perAttr = (delta / 4) * ATTRS.length;
  const weights: Partial<Record<AttrKey, number>> = {};
  let sum = 0;
  for (const k of ATTRS) {
    let wgt: number;
    if (delta > 0) wgt = Math.pow(Math.max(0.2, 20.4 - f.attrs[k]), 1.1) * (0.6 + rng.next() * 0.8);
    else wgt = (DECLINE_W[k] ?? 0.5) * clockWeight(f, k) * (0.7 + rng.next() * 0.6);
    weights[k] = wgt;
    if (wgt > 0) sum += wgt;
  }
  if (sum <= 0) return;
  for (const k of ATTRS) {
    const share = (weights[k] ?? 0) / sum;
    f.attrs[k] = clamp(Math.round((f.attrs[k] + perAttr * share) * 1000) / 1000, 1, 20);
  }
}

/** The month's development, a few hundred fighters at a step. */
export function* monthlyDevelopmentSteps(w: World, rng: Rng): Steps<void> {
  let n = 0;
  for (const f of Object.values(w.fighters)) {
    if (f.status !== "active") continue;
    if (++n % 300 === 0) yield;
    const age = ageAt(f.birth, w.day);
    const decline = yearlyDecline(f, age) / 12;
    // The player's fighters grow from their training week, not from this catch-up.
    const growth = f.ctrl ? 0 : monthlyGrowth(f, age, w.gyms[f.gym]?.rep ?? 40);
    const injured = f.injury && f.injury.until > w.day ? 0.4 : 1;
    const delta = growth * injured - decline;
    if (delta !== 0) applyOvrChange(f, delta, rng);
    if (decline > 0 && growth > 0) {
      // Old fighters still learn the game while the body goes.
      f.attrs.fightIQ = clamp(f.attrs.fightIQ + 0.01, 1, 20);
    }
    // Fight IQ keeps growing into the thirties while the speed goes; a thinking style grows it faster.
    if (!f.ctrl && age >= 27 && age < 35) {
      const st = f.style;
      const think = st && (thinkingStyle(st.s) || thinkingStyle(st.w) || thinkingStyle(st.g));
      f.attrs.fightIQ = clamp(f.attrs.fightIQ + (think ? 0.01 : 0.005), 1, 20);
    }
    // Late bloomers keep getting smarter through their early thirties: it is why they peak late.
    if ((f.hid.aging === "late" || f.hid.aging === "durable") && age >= 28 && age < growthPeak(f) + 0.5) {
      f.attrs.fightIQ = clamp(f.attrs.fightIQ + 0.012, 1, 20);
      f.attrs.composure = clamp(f.attrs.composure + 0.008, 1, 20);
    }
    // Ratings drift with how good a fighter really is now.
    const o = ovrOf(f.attrs);
    if (o > f.best) f.best = Math.round(o);
    // Training fatigue and sharpness drift for the world's fighters.
    if (!f.ctrl) {
      f.sharp = clamp(f.sharp + (f.booked ? 6 : -4), 30, 85);
      // They go on learning: a move at a time, all at once for somebody new to the world (world/knowhow.ts).
      const gap = knowHow(f) - knownLevels(f);
      if (gap > 0) learnMoves(f, gap > 4 ? gap : 1);
      // They grow into their styles with the years in the gym, as far as their fight IQ takes them.
      const st = f.style;
      if (st) {
        // Slowly: at the old pace (twice this, to 45 + 2.6 x fight IQ) the world's
        // fighters grew from the real roster's mastery of about 52 to 67 in eight
        // years, and the styles' extra power and accuracy pushed knockouts up with it.
        const learn = age < 30 ? 0.25 : age < 34 ? 0.15 : 0.06;
        const cap = 40 + f.attrs.fightIQ * 2.2;
        if (st.sm < cap) st.sm = Math.min(cap, Math.round((st.sm + learn) * 10) / 10);
        if (st.wm < cap) st.wm = Math.min(cap, Math.round((st.wm + learn * 0.8) * 10) / 10);
        if (st.gm < cap) st.gm = Math.min(cap, Math.round((st.gm + learn * 0.8) * 10) / 10);
      }
    }
  }
}

/**
 * The growth a fighter can still expect: the room to the potential, times the
 * share of it left to fill before the peak (the player's fighters keep learning
 * from their training about a year longer).
 */
export function outlookRoom(f: Fighter, day: number): number {
  const age = ageAt(f.birth, day);
  const months = growthMonths(f, age) + (f.ctrl ? 12 : 0);
  return Math.max(0, f.hid.pot - ovrOf(f.attrs)) * reachable(months, age, !f.ctrl);
}

export function potentialText(f: Fighter, day: number, scouted = 0.7): string {
  const room = outlookRoom(f, day);
  const fuzz = Math.round((1 - scouted) * 6);
  if (earlyDeveloper(f) && ageAt(f.birth, day) < earlyBy(f) + 2 && room > 2) return "Developing fast";
  if (room > 11) return fuzz > 2 ? "Huge potential" : "Could be special";
  if (room > 6) return "Plenty of room to grow";
  if (room > 2) return "Still improving";
  return monthsToPeak(f, ageAt(f.birth, day)) <= 0 ? "Fully developed" : "At or near the ceiling";
}

/** The ages of the prime, about: from three years before the growing is done to the start of the fade (27 to 32 for an ordinary lightweight). */
export function primeWindow(f: Fighter): [number, number] {
  return [Math.round(growthPeak(f) - 3), Math.round(fadeStart(f))];
}

export function primeText(f: Fighter, day: number): string {
  const age = ageAt(f.birth, day);
  const grown = growthPeak(f);
  const fs = fadeStart(f);
  if (age < grown - 4.5) return "Developing";
  if (age < grown - 0.5) return "Entering the prime";
  if (age < fs + 0.5) return "In the prime";
  if (age < fs + 3) return "Past the prime";
  return "Veteran";
}

export { DIVISIONS };

/**
 * A career's shape, age by age, on a scale where the peak is 100: the growth (an early developer
 * does most of it by 25), the prime held level, then the fade year by year. For the chart on the fighter page.
 */
export function careerCurve(f: Fighter, from = 18, to = 42): { age: number; v: number }[] {
  const fs = fadeStart(f);
  const peak = growthPeak(f);
  const growEnd = earlyDeveloper(f) ? Math.min(peak, earlyBy(f) + 1) : peak;
  const out: { age: number; v: number }[] = [];
  let lost = 0;
  for (let age = from; age <= to; age += 0.5) {
    let v: number;
    if (age < growEnd) {
      const t = clamp((age - from) / Math.max(1, growEnd - from), 0, 1);
      v = 100 - 22 * (1 - t) * (1 - t);
    } else {
      if (age > fs) lost += yearlyDecline(f, age) * 0.5;
      v = 100 - lost;
    }
    out.push({ age, v: Math.max(40, v) });
  }
  return out;
}

/** The same shape for an ordinary fighter of the division: no body clock, no early growth, no wear. */
export function divisionCurve(div: DivisionId, from = 18, to = 42): { age: number; v: number }[] {
  const typical = { id: `typical:${div}`, div, real: true, ctrl: false, dmg: 0, hid: { peak: TYPICAL_PEAK, aging: "normal", lon: 0, pot: 70 } } as unknown as Fighter;
  return careerCurve(typical, from, to);
}
