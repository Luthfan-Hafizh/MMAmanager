// The real fighters of the snapshot (the UFC, the PFL, and the regional scene: KSW and
// LFA), turned into the game's attributes. Records, physicals, rankings and the official
// statistics are sourced; the 1-20 attributes are derived from them and the snapshot's
// ratings and tendencies.

import { Rng, hashString } from "../core/rng";
import { clamp } from "../core/util";
import { dayOf } from "../core/time";
import { countryOf } from "../data/countries";
import { DIVISIONS, typicalWalk, type DivisionId } from "../data/divisions";
import { heavyEffects, heavyWalk } from "../data/body";
import HEAVYWEIGHTS from "../data/heavyweights.json";
import { levelOf, type PromoId } from "../data/promotions";
import { ARTS, type BaseArt } from "../data/styles";
import type { TechId } from "../data/techniques";
import { provenLevel, provenOf } from "../engine/ways";
import { ATTRS, ovrOf, type AttrKey } from "../model/attributes";
import type { AgingType, Attrs, Fighter, Gym, Stance } from "../model/types";
import { blankRecord, blankTotals, makeTechniques } from "./generate";
import { KNOWN_TITLES, startingLegacy } from "./legacy";
import { applyIqStyle, grantStyleTech, pickStyles, type RealSignals } from "./fightstyle";
import { realClock } from "./bodyclock";
import FIGHTER_FIXES from "../data/fighter-fixes.json";
import AMATEUR_REAL from "../data/amateur-real.json";
import REAL_STANCES from "../data/stances.json";
import type { FightRecord, Medal, Pedigree } from "../model/types";

const FAMILY_FIRST = new Set(Object.entries(FIGHTER_FIXES as Record<string, { fam?: boolean }>).filter(([, x]) => x?.fam).map(([id]) => id));

/** A real fighter whose name is written family name first (src/data/fighter-fixes.json "fam"). */
export function familyFirst(id: string): boolean {
  return FAMILY_FIRST.has(id);
}

/**
 * The regional promotions whose real rosters the game follows (scripts/build-regional.mjs). Most
 * of their fighters have no article to take a record and a height from, so the world fills the
 * rest of each division with its own (world/create.ts populate).
 */
export const REAL_REGIONAL = ["ksw", "cw", "lfa"] as const;
export type RealRegional = (typeof REAL_REGIONAL)[number];
export const isRealRegional = (p: string | null | undefined): p is RealRegional => (REAL_REGIONAL as readonly string[]).includes(p ?? "");

export interface RealFighter {
  id: string;
  n: string;
  k?: string;
  c: string;
  cn: string;
  h?: string;
  a: number;
  /** The exact birth date (YYYY-MM-DD), where the source's age was put right. */
  bd?: string;
  ht: number;
  rc: number;
  /** No published reach: the usual one for the height at the weight stands in (regional fighters). */
  er?: 1;
  /** Fought in the UFC before (regional fighters): no Contender Series for them. */
  al?: 1;
  b: string;
  /** The background the snapshot names: an art, or just "striker" / "grappler". */
  ba?: string;
  d: DivisionId;
  p: "ufc" | "pfl" | RealRegional;
  lg?: string;
  r: [number, number, number];
  m: [number, number, number, number, number, number];
  ws: number;
  ls: number;
  /** Best win streak. */
  bs?: number;
  /** Record on this stage (the UFC, the PFL league, or the regional promotion). */
  pr?: [number, number, number];
  rt: [number, number, number, number, number, number];
  t: number[];
  ps: number[];
  dv: [number, number, number];
  pot: number | null;
  pop: number;
  g?: string;
  td: number;
  tr: number;
  s?: number[];
  /** The last real fight before the world (YYYY-MM-DD), where it's known. */
  lf?: string;
  /** Released by the promotion since the source: a free agent when the world begins. */
  rel?: 1;
  /** Retired since the source. */
  ret?: 1;
}

export interface RealGym {
  id: string;
  n: string;
  c: string;
  city?: string;
  rep: number;
  fac: number;
  q: [number, number, number, number, number];
  /** The head coach, where the gym, Wikipedia or the MMA press names one. */
  hc?: string;
}

export interface RosterFile {
  date: string;
  sources: string[];
  fighters: RealFighter[];
  gyms: RealGym[];
  ufc: { ranks: Partial<Record<DivisionId, { c: string | null; e: string[] }>>; p4p: string[] };
  pfl: { champs: Partial<Record<DivisionId, string>>; interim: Partial<Record<DivisionId, string>>; ranks: Partial<Record<DivisionId, string[]>> };
  /**
   * The regional promotions' belts and rankings, the fighters in the game only: `vacant` are the
   * belts nobody holds; a belt in neither list has a real holder who isn't in the game.
   */
  regional?: Partial<Record<RealRegional, { champs: Partial<Record<DivisionId, string>>; interim: Partial<Record<DivisionId, string>>; vacant: DivisionId[]; ranks: Partial<Record<DivisionId, string[]>> }>>;
  /**
   * Champions' real reigns: the date the belt was won, defences before the world, 1 for an
   * interim belt, and how it began (from the champions lists: "won", "vacant", "promoted",
   * "inaugural", "awarded" or "interim").
   */
  titles?: Record<string, [string, number, number, string?]>;
}

/** The game's day number for an ISO date (day 0 is 5 October 2026). */
export function dayOfIso(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return dayOf(y, (m || 1) - 1, d || 1);
}

/**
 * A new world's first day: the Monday on or after the roster's snapshot date (the game's
 * weeks run Monday to Sunday). The 1 October 2026 snapshot began on day 0, 5 October.
 */
export function startDayOf(roster: Pick<RosterFile, "date">): number {
  let d = roster.date ? dayOfIso(roster.date) : 0;
  while (((d % 7) + 7) % 7 !== 0) d++;
  return d;
}

const SOUTHPAWS = new Set(["ufc-islam-makhachev", "ufc-leon-edwards", "ufc-valentina-shevchenko", "ufc-magomed-ankalaev", "ufc-dustin-poirier", "ufc-brandon-royval"]);
const SWITCH = new Set(["ufc-sean-omalley", "ufc-israel-adesanya", "ufc-petr-yan", "ufc-dricus-du-plessis"]);

/** A real fighter's stance from the Wikipedia infobox (scripts/build-stance.mjs), or the hand-made lists, or none known. */
export function realStance(id: string): Stance | null {
  const s = (REAL_STANCES as Record<string, string>)[id];
  if (s) return s === "s" ? "southpaw" : s === "w" ? "switch" : "orthodox";
  return SOUTHPAWS.has(id) ? "southpaw" : SWITCH.has(id) ? "switch" : null;
}

const A = (r: number) => clamp(1 + ((r - 30) * 19) / 68, 1, 20);

// Tendency indexes in the compact file.
const T = { pressure: 0, counter: 1, range: 2, pocket: 3, kicking: 4, clinch: 5, tdEntry: 6, top: 7, subHunt: 8, scramble: 9, pace: 10, starter: 11, risk: 12, finish: 13, chin: 14, lkd: 15 };

function guessArt(rf: RealFighter): BaseArt {
  const [S, , W, U] = rf.rt;
  const t = rf.t;
  const c = rf.c;
  const caucasus = ["RU", "KZ", "KG", "TJ", "UZ", "AZ"].includes(c);
  // The snapshot names the background for many: that beats any guess.
  const ARTS_OK = ["wrestling", "greco", "sambo", "judo", "bjj", "boxing", "kickboxing", "muaythai", "karate", "taekwondo", "mma", "brawler"];
  if (rf.ba && ARTS_OK.includes(rf.ba)) return rf.ba as BaseArt;
  if (rf.ba === "striker") {
    if (c === "TH" || (t[T.clinch] > 0.5 && t[T.kicking] > 0.55)) return "muaythai";
    if (t[T.kicking] > 0.55) return c === "KR" ? "taekwondo" : t[T.range] > 0.65 ? "karate" : "kickboxing";
    return "boxing";
  }
  if (rf.ba === "grappler") return U > W ? (c === "JP" ? "judo" : "bjj") : caucasus ? "sambo" : "wrestling";
  if (W > S + 4 && W >= U) return caucasus ? "sambo" : c === "GE" || c === "AM" ? "wrestling" : "wrestling";
  if (U > S + 4 && U > W) return c === "JP" ? "judo" : "bjj";
  if (S > W + 4 && S > U) {
    if (c === "TH" || (t[T.clinch] > 0.5 && t[T.kicking] > 0.55)) return "muaythai";
    if (t[T.kicking] > 0.58) return c === "KR" ? "taekwondo" : t[T.range] > 0.65 ? "karate" : "kickboxing";
    return "boxing";
  }
  return "mma";
}

/** What a scout reads from a fighter's record and standing. */
export interface ScoutView {
  age: number;
  w: number;
  l: number;
  d: number;
  /** Wins by knockout or submission. */
  finishes: number;
  pop: number;
  /** 0 is the champion. */
  rank: number | null;
  /** On the UFC or the PFL's main roster: the top level. */
  top: boolean;
  /** How fast the fighter develops, from the snapshot (1 is usual). */
  growth?: number;
}

/**
 * Room left to grow for a real fighter. The snapshot's own potential sits
 * barely above today's level, which froze every young fighter where they stood
 * while the world's generated prospects grew past them. Real fighters on the
 * big stages are the ones who made it, so they get more room than anyone their
 * age, plus what scouts look for in a prospect: an unbeaten record, finishes, a
 * ranking already, the hype, and a fast rise (few fights for the level). Elite
 * fighters keep improving into their early thirties, so the signals count until
 * then; there is less to add close to the top of the sport, and nothing is left
 * to find at 34.
 */
export function prospectRoom(v: ScoutView, cur: number, noise: number): number {
  const youth = clamp((28 - v.age) / 8, 0, 1.25);
  const fights = v.w + v.l + v.d;
  let s = 0;
  if (v.l === 0 && v.w >= 4) s += 2.5 + Math.min(v.w - 4, 10) * 0.2;
  else if (v.l === 1 && v.w >= 8) s += 1.5;
  else s += clamp((v.w / Math.max(1, fights) - 0.75) * 6, -1.5, 0.9);
  s += clamp((v.finishes / Math.max(1, v.w) - 0.5) * 3, -0.9, 1.2);
  if (v.rank !== null) s += v.rank === 0 ? 3 : v.rank <= 5 ? 2.4 : 1.6;
  s += clamp((v.pop - 24) / 8, 0, 2);
  s += clamp((13 - fights) / 3, 0, v.top ? 2 : 1.2);
  let room = 4 + youth * 10 + clamp(s, -2, 6) * clamp((32 - v.age) / 6, 0, 1);
  room += clamp(noise, -2, 2) * (1 + 1.5 * youth);
  room *= 0.75 + 0.25 * clamp(v.growth ?? 1, 0.4, 1.8);
  room *= clamp((94 - cur) / 20, 0.15, 1);
  room *= clamp((34 - v.age) / 3, 0, 1);
  return Math.max(0, room);
}

/**
 * The current streak: the one the real fights show (scripts/records.mjs). Where only some of them
 * are known, the record says more: an unbeaten fighter's every win counts, and so do the wins of a
 * fighter still unbeaten on this stage.
 */
export function currentStreak(rf: RealFighter): number {
  if (rf.ls > 0) return -rf.ls;
  if (rf.r[1] === 0 && !rf.r[2]) return rf.r[0];
  return Math.max(rf.ws, rf.pr && rf.pr[1] === 0 && !rf.pr[2] ? rf.pr[0] : 0);
}

/** The scout's margin of error for one fighter in one world: the same on every load. */
export function potentialNoise(id: string, seed: number): number {
  return new Rng(hashString(`${id}:pot`) ^ seed).normal(0, 1);
}

export interface RealContext {
  rankOf: (id: string) => number | null; // 0 champion
  /** An interim champion on the regional scene (counted as number one, and a little more). */
  interim?: (id: string) => boolean;
  p4p: (id: string) => number | null;
  day: number;
  /** How the PFL's ratings lean against the UFC's, by attribute (leagueBalance). */
  balance?: Partial<Record<AttrKey, number>>;
}

/** Where everyone stood as the world began, and what the level is set by: the one reading of the roster's lists. */
export function rosterContext(roster: RosterFile): RealContext {
  const at = new Map<string, number>();
  const interim = new Set<string>();
  for (const r of Object.values(roster.ufc.ranks)) {
    if (!r) continue;
    if (r.c) at.set(r.c, 0);
    r.e.forEach((id, i) => at.set(id, i + 1));
  }
  for (const id of Object.values(roster.pfl.champs)) if (id) at.set(id, 0);
  for (const list of Object.values(roster.pfl.ranks)) list?.forEach((id, i) => at.set(id, i + 1));
  for (const x of Object.values(roster.regional ?? {})) {
    for (const list of Object.values(x.ranks)) list?.forEach((id, i) => at.set(id, i + 1));
    for (const id of Object.values(x.champs)) if (id) at.set(id, 0);
    for (const id of Object.values(x.interim)) {
      if (!id) continue;
      at.set(id, 1);
      interim.add(id);
    }
  }
  const p4p = new Map(roster.ufc.p4p.map((id, i) => [id, i + 1] as const));
  return {
    rankOf: (id) => at.get(id) ?? null,
    interim: (id) => interim.has(id),
    p4p: (id) => p4p.get(id) ?? null,
    day: startDayOf(roster),
    balance: leagueBalance(roster.fighters),
  };
}

/** The attributes the snapshot's ratings, tendencies, record and statistics point to, before the level is set. */
function rawAttrs(rf: RealFighter, n: () => number): Attrs {
  const [S, G, W, U, Cd, D] = rf.rt.map(A);
  const t = rf.t;
  const s = rf.s;
  const slpm = s?.[0] ?? 3.5;
  const sapm = s?.[1] ?? 3.5;
  const acc = s?.[2] ?? 47;
  const def = s?.[3] ?? 54;
  const td = s?.[4] ?? 1.5;
  const tdDef = s?.[5] ?? 66;
  const sub = s?.[6] ?? 0.5;
  const kd = s?.[7] ?? 0.5;
  const legShare = s?.[10] ?? 15;
  const bodyShare = s?.[9] ?? 21;
  const clinchShare = s?.[12] ?? 11;
  const groundShare = s?.[13] ?? 13;
  const [koW, subW, decW, koL, subL] = rf.m;
  const wins = Math.max(1, koW + subW + decW);
  const fights = rf.r[0] + rf.r[1] + rf.r[2];
  const exp = clamp((fights - 14) / 12, -1, 1.5);
  const a = {} as Attrs;
  const skill = (S + G + W + U) / 4;
  a.boxing = S - 1.6 + (t[T.pocket] - 0.5) * 2.2 + clamp((acc - 47) / 7, -1.4, 1.4) + n();
  a.kicks = S - 1.7 + (t[T.kicking] - 0.42) * 6 + clamp((legShare + bodyShare - 36) / 10, -1.2, 1.5) + n();
  a.clinchStrikes = S - 1 + (t[T.clinch] - 0.4) * 4.5 + clamp((clinchShare - 11) / 6, -1, 1.5) + n();
  a.groundStrikes = (W + G) / 2 - 0.4 + (t[T.top] - 0.4) * 3 + clamp((groundShare - 13) / 8, -1.2, 2) + n();
  a.power = S - 0.7 + clamp((kd - 0.6) / 0.35, -2, 2.4) + clamp((koW / wins - 0.4) * 4, -1.6, 2) + n();
  a.counters = S - 1 + (t[T.counter] - 0.4) * 5 + n();
  a.strikeDef = S - 0.7 + clamp((def - 54) / 4.5, -2.2, 2.4) + clamp((3.8 - sapm) / 2.2, -1.5, 1.2) + n();
  a.footwork = S - 0.5 + (t[T.range] - 0.5) * 4 + clamp((def - 54) / 8, -1, 1.2) + n();
  a.takedowns = W + (t[T.tdEntry] - 0.3) * 4 + clamp((td - 1.6) / 1.1, -2, 2.4) + n();
  a.tdd = W - 0.5 + clamp((tdDef - 66) / 7, -2.4, 2.4) + n();
  a.clinchControl = (W + G) / 2 + (t[T.clinch] - 0.4) * 3 + n();
  // Riding (topControl) is wrestling: keeping them down. Passing is jiu-jitsu: getting past the
  // guard to the dominant positions, where the submissions are.
  a.topControl = W * 0.65 + G * 0.35 + (t[T.top] - 0.4) * 4 + n();
  a.passing = G * 0.55 + U * 0.25 + W * 0.2 + (t[T.top] - 0.4) * 2.5 + clamp((sub - 0.5) / 0.6, -1, 1.2) * 0.8 + n();
  a.bottomGame = (G + U) / 2 - 0.5 + (t[T.scramble] - 0.5) * 2 + n();
  a.subs = U + (t[T.subHunt] - 0.3) * 3 + clamp((sub - 0.5) / 0.4, -1.5, 2.2) + clamp((subW / wins - 0.25) * 4, -1, 1.6) + n();
  a.subDef = (G + U) / 2 + 0.1 - subL * 0.3 + n();
  a.scrambles = G - 0.5 + (t[T.scramble] - 0.5) * 4 + n();
  const build = rf.b;
  a.strength = (W + D) / 2 + (build === "stocky" ? 1.6 : build === "compact" ? 1 : build === "rangy" || build === "long" ? -1.2 : 0) + n();
  a.speed = (S + Cd) / 2 - 0.5 + (t[T.starter] - 0.5) * 2 - (rf.a - 29) * 0.12 + n();
  a.cardio = Cd - 0.6 + (t[T.pace] - 0.6) * 2 + n();
  a.chin = D + 0.9 + (t[T.chin] - 0.6) * 2 - Math.max(0, koL - 1) * 0.5 + n();
  a.recovery = (Cd + D) / 2 + 0.1 - (rf.a - 30) * 0.15 + n();
  a.toughness = D + 0.4 + n();
  a.fightIQ = skill - 0.6 + exp * 1.1 + n();
  a.composure = skill - 1 + (rf.ps[0] - 50) / 15 + exp * 0.8 + n();
  a.aggression = skill - 0.3 + (t[T.pressure] - 0.45) * 7 + (t[T.finish] - 0.5) * 3 + (t[T.risk] - 0.5) * 2 + n();
  a.discipline = skill - 0.6 + (rf.ps[0] - 50) / 12 + n();
  a.heart = D + 0.4 + (rf.ps[4] - 50) / 20 + n();
  a.workRate = skill - 0.2 + (t[T.pace] - 0.6) * 6 + clamp((slpm - 3.8) / 1.2, -1.5, 2.2) + n();
  return a;
}

/**
 * The PFL's fighters come without the official statistics the UFC's have, and the
 * source rates their striking, submissions and cardio well below the UFC's but their
 * durability and wrestling close to it. Built as they were, PFL fights went to the mat
 * and ended in knockouts about a third less often than real PFL fights do (about 20%
 * of matched fights, against 26-36% a season). This is the gap, attribute by attribute,
 * between the shape of the average UFC fighter and the average PFL fighter, each
 * against its own mean; a PFL fighter is moved by it before the level is set, so the
 * league is the UFC's shape a level lower and every fighter keeps their own leanings.
 */
export function leagueBalance(fighters: RealFighter[]): Partial<Record<AttrKey, number>> {
  const zero = () => 0;
  const profile = (list: RealFighter[]) => {
    const mean = Object.fromEntries(ATTRS.map((k) => [k, 0])) as Record<AttrKey, number>;
    for (const rf of list) {
      const a = rawAttrs(rf, zero);
      for (const k of ATTRS) mean[k] += a[k] / list.length;
    }
    const all = ATTRS.reduce((x, k) => x + mean[k], 0) / ATTRS.length;
    return { mean, all };
  };
  const ufc = fighters.filter((f) => f.p === "ufc");
  const pfl = fighters.filter((f) => f.p === "pfl");
  if (!ufc.length || !pfl.length) return {};
  const u = profile(ufc);
  const p = profile(pfl);
  const out: Partial<Record<AttrKey, number>> = {};
  for (const k of ATTRS) out[k] = Math.round((u.mean[k] - u.all - (p.mean[k] - p.all)) * 100) / 100;
  return out;
}

/** How far the ranked stand above or below the promotion's usual fighter, from number one to number ten. */
const REGIONAL_STEPS = [5.8, 4.3, 3.2, 2.2, 1.4, 0.6, -0.1, -0.8, -1.6, -2.4];

/**
 * A real fighter's level on the regional scene. Nobody publishes ratings for it, so it goes by
 * where they stand there, on the scale of the promotion's made-up fighters (data/promotions.ts
 * levelOf: the usual KSW fighter about 63, the best of thirteen about 71). The champion is the
 * best of the division, up to three points more for a long reign (Phil De Fries and his
 * fourteen defences); an interim champion is just under; then the rankings in their real
 * order. The unranked go by the record and the run they're on.
 */
function regionalLevel(rf: RealFighter, rank: number | null, interim: boolean): number {
  const usual = levelOf(rf.p as PromoId)?.[0] ?? 62;
  const reign = Math.min(3, rf.td * 0.4);
  if (rank === 0) return usual + 8.3 + reign;
  if (interim) return usual + 7 + reign / 2;
  if (rank !== null) return usual + (REGIONAL_STEPS[rank - 1] ?? -3);
  const [won, lost] = rf.r;
  return usual - 1.7 + clamp((won / Math.max(1, won + lost) - 0.65) * 10, -2.5, 2.5) + clamp(currentStreak(rf), -2, 3) * 0.5;
}

/**
 * The techniques a real record proves (its finishes, engine/ways.ts), at the level the wins by
 * them show. They take the place of the drawn ones, the weakest first, so knowing their own
 * doesn't make a fighter better than the rating says; the art's own techniques stay.
 */
function withProven(drawn: Partial<Record<TechId, number>>, proven: Partial<Record<TechId, number>>, art: BaseArt): Partial<Record<TechId, number>> {
  const tech = { ...drawn };
  let over = 0;
  for (const [id, wins] of Object.entries(proven) as [TechId, number][]) {
    const lvl = Math.max(tech[id] ?? 0, provenLevel(wins));
    over += lvl - (tech[id] ?? 0);
    tech[id] = lvl;
  }
  const room = (Object.keys(tech) as TechId[]).filter((t) => !proven[t] && !ARTS[art].tech[t]).sort((x, y) => tech[x]! - tech[y]!);
  for (const t of room) {
    while (over > 0 && tech[t]! > 0) {
      tech[t] = tech[t]! - 1;
      over--;
    }
    if (!tech[t]) delete tech[t];
  }
  return tech;
}

/**
 * What a real heavyweight walks at: from the last weigh-in where it's known (the scale reads a
 * little under the walking weight, and whoever comes in at the limit has a few pounds to cut to
 * be there), else a draw of its own, a little over the world's usual. The same every time.
 */
export function realHeavyWalk(rf: Pick<RealFighter, "id" | "ht">, seed: number): number {
  const rng = new Rng(hashString(`${rf.id}:lb`) ^ seed);
  const at = (HEAVYWEIGHTS as Record<string, number>)[rf.id];
  if (at === undefined) return heavyWalk(rf.ht, rng.normal(0, 1), 247, 11);
  return at >= 264 ? at + rng.int(3, 9) : Math.round(at * 1.006);
}

/** How much of what the pounds do (data/body.ts) is on top of a real heavyweight's own numbers, which show some of it already. */
export const REAL_HEAVY = 0.7;

export function realFighter(rf: RealFighter, ctx: RealContext, seed: number): Fighter {
  const rng = new Rng(hashString(rf.id) ^ seed);
  const s = rf.s;
  const slpm = s?.[0] ?? 3.5;
  const sapm = s?.[1] ?? 3.5;
  const acc = s?.[2] ?? 47;
  const def = s?.[3] ?? 54;
  const td = s?.[4] ?? 1.5;
  const tdDef = s?.[5] ?? 66;
  const sub = s?.[6] ?? 0.5;
  const kd = s?.[7] ?? 0.5;
  const [koW, subW, , koL] = rf.m;
  const fights = rf.r[0] + rf.r[1] + rf.r[2];
  const build = rf.b;
  // The PFL's fighters take the UFC's shape before the level is set (leagueBalance).
  const a = rawAttrs(rf, () => rng.normal(0, 0.55));
  if (rf.p === "pfl" && ctx.balance) for (const k of ATTRS) a[k] += ctx.balance[k] ?? 0;
  const heavy = rf.d === "HW" ? realHeavyWalk(rf, seed) : 0;
  if (heavy) for (const [k, v] of Object.entries(heavyEffects(heavy - typicalWalk("HW"))) as [AttrKey, number][]) a[k] += v * REAL_HEAVY;
  for (const k of ATTRS) a[k] = clamp(a[k], 1, 20);

  // Quality on the day of the snapshot, from where the fighter stands.
  const derived = ovrOf(a);
  const regional = isRealRegional(rf.p);
  const rank = ctx.rankOf(rf.id);
  const p4p = ctx.p4p(rf.id);
  let target: number;
  if (rf.p === "ufc") {
    if (rank === 0) target = 88.5 + (p4p !== null ? Math.max(0, (10 - p4p) * 0.25) : 0);
    else if (rank !== null) target = 86.5 - (rank - 1) * 0.5 + (p4p !== null ? 0.8 : 0);
    // The unranked where the snapshot puts them; below 66 squeezed toward it rather than cut
    // at it, which stood four in ten of the roster on the same 66.0.
    else target = derived >= 66 ? Math.min(derived, 79) : clamp(66 - (66 - derived) * 0.5, 62, 66);
    if (rank !== null) target = 0.3 * clamp(derived, target - 6, target + 6) + 0.7 * target;
  } else if (regional) {
    target = regionalLevel(rf, rank, ctx.interim?.(rf.id) ?? false);
  } else {
    const main = rf.lg !== "africa" && rf.lg !== "mena";
    if (rank === 0) target = main ? 84 : 72;
    else if (rank !== null) target = (main ? 80 : 68) - (rank - 1) * 0.6;
    else target = main ? clamp(derived - 4, 61, 75) : clamp(derived - 10, 53, 66);
    if (rank !== null) target = 0.3 * clamp(derived, target - 6, target + 6) + 0.7 * target;
  }
  for (let pass = 0; pass < 3; pass++) {
    const shift = (target - ovrOf(a)) / 4;
    for (const k of ATTRS) a[k] = clamp(a[k] + shift, 1, 20);
  }
  for (const k of ATTRS) a[k] = Math.round(a[k] * 10) / 10;
  const cur = ovrOf(a);

  const parts = rf.n.trim().split(/\s+/);
  // Written family name first (Song Yadong, as the UFC writes its Chinese fighters): the family name is the first word.
  const fam = parts.length > 1 && familyFirst(rf.id);
  const first = parts.length > 1 ? (fam ? parts.slice(1).join(" ") : parts[0]) : "";
  const surname = parts.length > 1 ? (fam ? parts[0] : parts.slice(1).join(" ")) : parts[0];
  const def0 = DIVISIONS[rf.d];
  // The same draws as ever (none for the hand-made lists), so the rest of the fighter comes out
  // the same; the real stance wins where it's known.
  const listed = SOUTHPAWS.has(rf.id) || SWITCH.has(rf.id);
  const rolled: Stance | null = listed ? null : rng.chance(0.06) ? "switch" : rng.chance(0.21) ? "southpaw" : "orthodox";
  const stance: Stance = realStance(rf.id) ?? rolled ?? "orthodox";
  const decline = rf.dv[2];
  const aging: AgingType = realClock(rf.a, rank, decline);
  const view: ScoutView = { age: rf.a, w: rf.r[0], l: rf.r[1], d: rf.r[2], finishes: koW + subW, pop: rf.pop, rank, top: rf.p === "ufc" || (rf.p === "pfl" && rf.lg !== "africa" && rf.lg !== "mena"), growth: rf.dv[1] };
  // The snapshot's own estimate is the floor.
  const pot = Math.round(clamp(Math.max(cur + prospectRoom(view, cur, potentialNoise(rf.id, seed)), rf.pot ?? 0), cur, 94));
  const ps = rf.ps;
  const art = guessArt(rf);
  const rec = blankRecord();
  rec.w = rf.r[0];
  rec.l = rf.r[1];
  rec.d = rf.r[2];
  [rec.koW, rec.subW, rec.decW, rec.koL, rec.subL, rec.decL] = rf.m;
  const country = countryOf(rf.c);
  const f: Fighter = {
    id: rf.id,
    first,
    surname,
    ...(fam ? { fam: true } : {}),
    nick: rf.k,
    sex: def0.sex,
    country: rf.c,
    hometown: rf.h || rng.pick(country.cities),
    birth: birthOf(rf, ctx.day, rng.int(0, 364)),
    div: rf.d,
    height: rf.ht,
    reach: rf.rc || rf.ht,
    ...(rf.er ? { reachGuess: true } : {}),
    stance,
    // Drawn at heavyweight too, so the rest of the fighter comes out as it always has.
    walk: ((drawn) => heavy || Math.round(typicalWalk(rf.d) + drawn + (build === "stocky" ? 3 : 0)))(rng.normal(0, def0.limit * 0.02)),
    attrs: a,
    hid: {
      pot,
      peak: clamp(rf.dv[0], 25, 34),
      aging,
      consistency: Math.round(clamp(8 + (rf.ps[0] - 30) / 6 + rng.normal(0, 2), 1, 20)),
      injuryProne: Math.round(clamp(rng.normal(8, 3), 1, 20)),
      bigFight: Math.round(clamp(9 + (rank !== null ? 3 : 0) + rng.normal(0, 2.5), 1, 20)),
    },
    pers: {
      professionalism: Math.round(clamp(ps[0] / 5, 1, 20)),
      ambition: Math.round(clamp(ps[4] / 5, 1, 20)),
      loyalty: Math.round(clamp(ps[6] / 5, 1, 20)),
      temperament: Math.round(clamp(20 - ps[1] / 5.5, 1, 20)),
      controversy: Math.round(clamp((ps[2] + ps[3]) / 10 - 3, 1, 20)),
      greed: Math.round(clamp(ps[5] / 5, 1, 20)),
    },
    base: art,
    tech: withProven(makeTechniques(rng, art, a, cur, true), provenOf(rf.id), art),
    rec,
    am: realAmateur(rf.id).am ?? blankRecord(),
    amateur: false,
    promo: rf.p as PromoId,
    contract: null,
    gym: rf.g ?? "",
    pop: rf.pop,
    elo: 1500,
    bouts: [],
    lastFight: null,
    streak: currentStreak(rf),
    injury: null,
    susp: 0,
    booked: null,
    status: "active",
    // Titles at the UFC, the PFL and ONE are what this counts; a regional belt is on the promotion's own list.
    reigns: regional ? 0 : rf.tr,
    dmg: clamp(koL * 10 + fights * 1.2 + Math.max(0, rf.a - 30) * 2, 0, 130),
    stats: blankTotals(),
    official: s ? { slpm, sapm, acc, def, td, tdDef, sub, kd, head: s[8], body: s[9], leg: s[10], stand: s[11], clinch: s[12], ground: s[13] } : undefined,
    real: true,
    fatigue: 10,
    sharp: 70,
    morale: 65,
    joined: 0,
    best: Math.round(cur),
    prior: rf.pr ? { promo: rf.p as PromoId, n: rf.pr[0] + rf.pr[1] + rf.pr[2] } : undefined,
  };
  const known = KNOWN_TITLES[rf.id];
  if (known) f.reigns = Math.max(f.reigns, known[0]);
  f.legacy = startingLegacy(f, known ? known[1] : rf.td, regional ? rf.tr : undefined);
  if (f.legacy) f.legacyBy = { past: f.legacy };
  if (rf.al) f.tags = ["ufc-alum"];
  f.bestStreak = Math.max(rf.bs ?? 0, f.streak, 0);
  // How they really fight: the styles come from the tendencies and the official numbers.
  f.style = pickStyles(f, rng, realSignals(rf), cur);
  applyIqStyle(f);
  grantStyleTech(f);
  return f;
}

/** The snapshot's tendencies and official statistics, for picking a real fighter's styles. */
/**
 * What a real career was worth on the world's first day, from the roster alone: the sum
 * realFighter makes (the record, the belts and defences before the world), for an older save's
 * legacy by reason (world/legacy.ts estimateLegacy).
 */
export function realStartLegacy(rf: RealFighter): number {
  const known = KNOWN_TITLES[rf.id];
  const regional = isRealRegional(rf.p);
  const reigns = Math.max(regional ? 0 : rf.tr, known ? known[0] : 0);
  const start = { promo: rf.p, reigns, rec: { w: rf.r[0], koW: rf.m[0], subW: rf.m[1] } } as unknown as Fighter;
  return startingLegacy(start, known ? known[1] : rf.td, regional ? rf.tr : undefined);
}

export function realSignals(rf: RealFighter): RealSignals {
  const t = rf.t;
  const s = rf.s;
  return {
    pressure: t[T.pressure], counter: t[T.counter], range: t[T.range], pocket: t[T.pocket], kicking: t[T.kicking], clinch: t[T.clinch],
    tdEntry: t[T.tdEntry], top: t[T.top], subHunt: t[T.subHunt], scramble: t[T.scramble], pace: t[T.pace], risk: t[T.risk], finish: t[T.finish],
    slpm: s?.[0] ?? 3.5, sapm: s?.[1] ?? 3.5, acc: s?.[2] ?? 47, def: s?.[3] ?? 54, td: s?.[4] ?? 1.5, tdDef: s?.[5] ?? 66, sub: s?.[6] ?? 0.5, kd: s?.[7] ?? 0.4,
    body: s?.[9] ?? 18, leg: s?.[10] ?? 16, clinchShare: s?.[12] ?? 11, groundShare: s?.[13] ?? 13,
  };
}

export function realGym(g: RealGym): Gym {
  return {
    id: g.id,
    name: g.n,
    country: g.c,
    // No city where no source gives one (the country alone shows), and no head coach named
    // where none is on record: the source made its gyms' staff up.
    city: g.city ?? "",
    rep: g.rep,
    facilities: g.fac,
    coaches: { head: g.q[0], striking: g.q[1], grappling: g.q[2], wrestling: g.q[3], sc: g.q[4] },
    headCoach: g.hc || "",
    fee: g.rep >= 80 ? 15 : g.rep >= 70 ? 12 : 10,
    real: true,
  };
}

/** The birth day: the exact date where the roster has one, else the age less a random part of the year. */
function birthOf(rf: RealFighter, day: number, within: number): number {
  if (rf.bd) {
    const [y, m, d] = rf.bd.split("-").map(Number);
    return dayOf(y, m - 1, d);
  }
  return Math.round(day - rf.a * 365.25 - within);
}

type AmateurEntry = { am?: [number, number, number]; medals?: Medal[]; ped?: Pedigree };

/**
 * A real fighter's amateur record, amateur MMA medals and pedigree in another combat sport,
 * from their Wikipedia article (scripts/build-amateur.mjs). Nothing for a fighter it doesn't list.
 */
export function realAmateur(id: string): { am?: FightRecord; medals?: Medal[]; ped?: Pedigree } {
  const e = (AMATEUR_REAL.f as unknown as Record<string, AmateurEntry>)[id];
  if (!e) return {};
  const am = e.am ? { ...blankRecord(), w: e.am[0], l: e.am[1], d: e.am[2] } : undefined;
  return { am, medals: e.medals?.map((m) => ({ ...m, real: true })), ped: e.ped };
}

/** Put a real fighter's amateur medals and pedigree on them (a new world, or an old save). */
export function applyRealAmateur(f: Fighter): void {
  if (!f.real) return;
  const r = realAmateur(f.id);
  if (r.medals?.length && !(f.medals ?? []).some((m) => m.real)) f.medals = [...r.medals, ...(f.medals ?? [])];
  if (r.ped && !f.pedigree) f.pedigree = r.ped;
  if (r.am && f.am.w + f.am.l + f.am.d === 0) f.am = r.am;
}
