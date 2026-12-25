// Twenty-nine attributes on the 1-20 scale management games use, in five groups. The
// fight on the floor has two halves, as analysts describe it: wrestling (getting it down
// and keeping it there) and grappling (passing and submissions). Belal Muhammad and
// Merab Dvalishvili are elite at the first and rarely look for the second.
//
// `topControl` is riding: keeping an opponent down. `passing` is getting past the
// guard to the dominant positions. The key keeps its old name so saves and data packs
// made before the split still read.

import { clamp } from "../core/util";

export const ATTR_GROUPS = {
  striking: ["boxing", "kicks", "clinchStrikes", "groundStrikes", "power", "counters", "strikeDef", "footwork"],
  wrestling: ["takedowns", "tdd", "clinchControl", "topControl", "scrambles"],
  grappling: ["passing", "bottomGame", "subs", "subDef"],
  physical: ["strength", "speed", "cardio", "chin", "recovery", "toughness"],
  mental: ["fightIQ", "composure", "aggression", "discipline", "heart", "workRate"],
} as const;

export type AttrGroup = keyof typeof ATTR_GROUPS;
export type AttrKey = (typeof ATTR_GROUPS)[AttrGroup][number];

export const ATTRS: AttrKey[] = [...ATTR_GROUPS.striking, ...ATTR_GROUPS.wrestling, ...ATTR_GROUPS.grappling, ...ATTR_GROUPS.physical, ...ATTR_GROUPS.mental];

/** The three fighting pillars: what a fighter does standing, getting it down, and on the mat. */
export type Pillar = "striking" | "wrestling" | "grappling";
export const PILLARS: Pillar[] = ["striking", "wrestling", "grappling"];

export const GROUP_NAMES: Record<AttrGroup, string> = {
  striking: "Striking",
  wrestling: "Wrestling",
  grappling: "Grappling",
  physical: "Physical",
  mental: "Mental",
};

export const ATTR_INFO: Record<AttrKey, { name: string; short: string; desc: string }> = {
  boxing: { name: "Boxing", short: "Box", desc: "Punching technique and accuracy: jabs, crosses, hooks, uppercuts." },
  kicks: { name: "Kicking", short: "Kck", desc: "Leg, calf, body and head kicks, and the spinning ones." },
  clinchStrikes: { name: "Clinch striking", short: "ClS", desc: "Knees, elbows and dirty boxing in the clinch." },
  groundStrikes: { name: "Ground and pound", short: "GnP", desc: "Punches and elbows from on top, and posture to land them." },
  power: { name: "Power", short: "Pow", desc: "How much each clean shot hurts. Knockout power." },
  counters: { name: "Counter striking", short: "Ctr", desc: "Timing to punish an opponent as they come in." },
  strikeDef: { name: "Striking defence", short: "SDf", desc: "Head movement, guard and parries: how many shots slip by." },
  footwork: { name: "Footwork", short: "Ftw", desc: "Range control, angles, cutting off the cage and staying off the fence." },
  takedowns: { name: "Takedowns", short: "TD", desc: "Shots, trips and throws: getting the fight to the floor." },
  tdd: { name: "Takedown defence", short: "TDD", desc: "Sprawls, underhooks and balance on the feet." },
  clinchControl: { name: "Clinch control", short: "ClC", desc: "Winning the hand fight, pinning on the fence, body locks." },
  topControl: { name: "Riding", short: "Rid", desc: "Keeping an opponent down: riding the hips, mat returns, flattening out every attempt to get up." },
  passing: { name: "Passing", short: "Pas", desc: "Getting past the guard on top: to half guard, side control, mount and the back." },
  bottomGame: { name: "Bottom game", short: "Bot", desc: "Guard work, sweeps, wall walks and getting back up." },
  subs: { name: "Submissions", short: "Sub", desc: "Chokes and joint locks, finding and finishing them." },
  subDef: { name: "Submission defence", short: "SbD", desc: "Defending chokes and locks and staying calm in them." },
  scrambles: { name: "Scrambling", short: "Scr", desc: "Winning the chaos between positions." },
  strength: { name: "Strength", short: "Str", desc: "Raw strength for the weight class: clinch, control and frames." },
  speed: { name: "Speed", short: "Spd", desc: "Hand speed and explosiveness: first to land, first to react." },
  cardio: { name: "Cardio", short: "Car", desc: "The gas tank: how long the pace can be held." },
  chin: { name: "Chin", short: "Chn", desc: "How well head shots are absorbed. Neck work in the strength sessions builds it slowly; knockouts and age wear it down, and a hard cut weakens it on the night." },
  recovery: { name: "Recovery", short: "Rec", desc: "Recovering when hurt, between rounds and between fights." },
  toughness: { name: "Toughness", short: "Tgh", desc: "Absorbing body and leg damage; resistance to injury." },
  fightIQ: { name: "Fight IQ", short: "IQ", desc: "Reading the fight, picking the right shot and the right moment." },
  composure: { name: "Composure", short: "Cmp", desc: "Staying calm when hurt, behind or in the biggest fights." },
  aggression: { name: "Aggression", short: "Agg", desc: "Willingness to engage and push forward." },
  discipline: { name: "Discipline", short: "Dis", desc: "Sticking to the game plan and to the corner's instructions." },
  heart: { name: "Heart", short: "Hrt", desc: "Fighting on when it is hard: comebacks and late rounds." },
  workRate: { name: "Work rate", short: "Wrk", desc: "Output: how much is thrown and attempted." },
};

/** Weights for the overall rating. */
const W: Record<AttrKey, number> = {
  boxing: 1.3, kicks: 0.9, clinchStrikes: 0.6, groundStrikes: 0.6, power: 1.1, counters: 0.7, strikeDef: 1.2, footwork: 0.8,
  takedowns: 1.1, tdd: 1.2, clinchControl: 0.7, topControl: 0.45, scrambles: 0.6,
  passing: 0.35, bottomGame: 0.6, subs: 0.9, subDef: 0.8,
  strength: 0.7, speed: 0.9, cardio: 1.0, chin: 0.9, recovery: 0.5, toughness: 0.6,
  fightIQ: 1.0, composure: 0.7, aggression: 0.3, discipline: 0.5, heart: 0.5, workRate: 0.6,
};

/** How much each attribute counts in the overall: also the tie-break when screens rank them. */
export const ATTR_WEIGHT: Readonly<Record<AttrKey, number>> = W;

export function groupScore(a: Record<AttrKey, number>, g: AttrGroup): number {
  let s = 0;
  let w = 0;
  for (const k of ATTR_GROUPS[g]) {
    s += a[k] * W[k];
    w += W[k];
  }
  return s / w;
}

const weight = (keys: readonly AttrKey[]) => keys.reduce((s, k) => s + W[k], 0);
const ALL_W = weight(ATTRS);
const STRIKE_W = weight(ATTR_GROUPS.striking);
const FLOOR_W = weight([...ATTR_GROUPS.wrestling, ...ATTR_GROUPS.grappling]);

/** The whole fight on the floor, wrestling and grappling together. */
export function groundScore(a: Record<AttrKey, number>): number {
  return (a.takedowns * W.takedowns + a.tdd * W.tdd + a.clinchControl * W.clinchControl + a.topControl * W.topControl + a.scrambles * W.scrambles + a.passing * W.passing + a.bottomGame * W.bottomGame + a.subs * W.subs + a.subDef * W.subDef) / FLOOR_W;
}

/** One number for a whole set of attributes, different as soon as one of them moves: how the memos know nothing changed. */
export function attrSum(a: Record<AttrKey, number>): number {
  return a.boxing * 1.137000 + a.kicks * 1.755034 + a.clinchStrikes * 1.373068 + a.groundStrikes * 1.991102 + a.power * 1.609136 + a.counters * 1.227170 + a.strikeDef * 1.845204 + a.footwork * 1.463238 + a.takedowns * 1.081272 + a.tdd * 1.699306 + a.clinchControl * 1.317340 + a.topControl * 1.935374 + a.scrambles * 1.553408 + a.passing * 1.171442 + a.bottomGame * 1.789476 + a.subs * 1.407510 + a.subDef * 1.025544 + a.strength * 1.643578 + a.speed * 1.261612 + a.cardio * 1.879646 + a.chin * 1.497680 + a.recovery * 1.115714 + a.toughness * 1.733748 + a.fightIQ * 1.351782 + a.composure * 1.969816 + a.aggression * 1.587850 + a.discipline * 1.205884 + a.heart * 1.823918 + a.workRate * 1.441952;
}

/** A group as a rating on the overall's 1-100 scale: the number the hero and the Attributes panel both show. */
export function groupRating(a: Record<AttrKey, number>, g: AttrGroup): number {
  return clamp(Math.round(20 + groupScore(a, g) * 4), 1, 99);
}

/** A pillar as a rating on the overall's 1-100 scale. */
export function pillarRating(a: Record<AttrKey, number>, p: Pillar): number {
  return groupRating(a, p);
}

/**
 * Overall rating 1-100. A weighted average of all attributes, then a lift for
 * real specialists: a world-class striker with a hole on the mat is still a
 * dangerous fighter.
 */
export function ovrOf(a: Record<AttrKey, number>): number {
  // Written out, in the groups' own order: it's read for every fighter many times a day, and a walk
  // over the names takes several times as long. The sums are the same ones groupScore makes.
  const strike = a.boxing * W.boxing + a.kicks * W.kicks + a.clinchStrikes * W.clinchStrikes + a.groundStrikes * W.groundStrikes + a.power * W.power + a.counters * W.counters + a.strikeDef * W.strikeDef + a.footwork * W.footwork;
  const avg = (strike + a.takedowns * W.takedowns + a.tdd * W.tdd + a.clinchControl * W.clinchControl + a.topControl * W.topControl + a.scrambles * W.scrambles + a.passing * W.passing + a.bottomGame * W.bottomGame + a.subs * W.subs + a.subDef * W.subDef + a.strength * W.strength + a.speed * W.speed + a.cardio * W.cardio + a.chin * W.chin + a.recovery * W.recovery + a.toughness * W.toughness + a.fightIQ * W.fightIQ + a.composure * W.composure + a.aggression * W.aggression + a.discipline * W.discipline + a.heart * W.heart + a.workRate * W.workRate) / ALL_W;
  const st = strike / STRIKE_W;
  const gr = groundScore(a);
  const spec = Math.max(0, Math.max(st, gr) - avg) * 0.35;
  return clamp(Math.round((20 + (avg + spec) * 4) * 10) / 10, 1, 99);
}

export function ovr(a: Record<AttrKey, number>): number {
  return Math.round(ovrOf(a));
}

/** Attribute colour band, as management games show them. */
export function attrBand(v: number): "poor" | "weak" | "fair" | "good" | "great" | "elite" {
  if (v < 6) return "poor";
  if (v < 10) return "weak";
  if (v < 13) return "fair";
  if (v < 15.5) return "good";
  if (v < 17.5) return "great";
  return "elite";
}

export function ovrBand(o: number): string {
  if (o >= 88) return "World class";
  if (o >= 82) return "Elite";
  if (o >= 76) return "Top level";
  if (o >= 70) return "Major league";
  if (o >= 64) return "Regional standout";
  if (o >= 57) return "Regional";
  if (o >= 50) return "Local";
  return "Novice";
}

export function stars(o: number): number {
  // half stars from 0.5 to 5
  return clamp(Math.round(((o - 40) / 55) * 10) / 2, 0.5, 5);
}

export type StyleTag =
  | "Boxer"
  | "Kickboxer"
  | "Muay Thai"
  | "Pressure striker"
  | "Counter striker"
  | "Wrestler"
  | "Wrestle-boxer"
  | "Grappler"
  | "Submission specialist"
  | "All-rounder"
  | "Brawler";

/**
 * The one-word tag, from the three pillars. On the floor: a Wrestler's wrestling is well
 * ahead of the grappling (Belal Muhammad, Merab Dvalishvili), a Grappler has both
 * (Islam Makhachev, Khamzat Chimaev), a Submission specialist leads with the grappling
 * (Charles Oliveira).
 */
export function styleOf(a: Record<AttrKey, number>): StyleTag {
  const st = groupScore(a, "striking");
  const gr = groundScore(a);
  const wrest = groupScore(a, "wrestling");
  const bjj = groupScore(a, "grappling");
  if (Math.abs(st - gr) < 1.1 && st > 12) {
    return wrest > bjj + 1 && a.boxing > a.kicks ? "Wrestle-boxer" : "All-rounder";
  }
  if (st > gr) {
    if (a.power > 15 && a.strikeDef < 11 && a.aggression > 13) return "Brawler";
    if (a.counters > a.aggression + 2 && a.counters > 13) return "Counter striker";
    if (a.clinchStrikes > a.boxing && a.kicks > a.boxing - 1) return "Muay Thai";
    if (a.kicks > a.boxing + 1) return "Kickboxer";
    if (a.aggression > 14 && a.workRate > 14) return "Pressure striker";
    return gr > st - 2.5 && wrest > 12 ? "Wrestle-boxer" : "Boxer";
  }
  if (bjj > wrest + 1.2) return a.subs > 15 ? "Submission specialist" : "Grappler";
  if (st > gr - 2.2) return "Wrestle-boxer";
  return bjj > wrest - 1.2 && a.subs > 14 ? "Grappler" : "Wrestler";
}
