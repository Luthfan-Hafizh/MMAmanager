// Picking a fighter's styles, and what those styles add up to in the cage.
// Real fighters get theirs from how they actually fight (their tendencies and
// official statistics); everyone else from their background and attributes.
//
// Three slots: striking, wrestling (getting it down and keeping it there) and
// grappling (what they do on the mat). The attributes say how good a fighter is;
// the styles say what they go for, and how often: Belal Muhammad's submissions
// are decent, but his grappling style says he almost never goes for one.

import { Rng, hashString } from "../core/rng";
import { clamp } from "../core/util";
import { ovrOf, pillarRating, type AttrKey } from "../model/attributes";
import type { Fighter } from "../model/types";
import { COUNTERS, type Counter } from "../data/matchups";
import { IQ_STYLES } from "../data/iqstyles";
import {
  FIGHT_STYLES, GRAPPLE_STYLES, STRIKE_STYLES, WRESTLE_STYLES, STYLE_KINDS, fitMul, setSlot, slotOf, styleFit, styleTraits, thinkingStyle,
  type FighterStyle, type GrappleStyle, type StrikeStyle, type StyleGroup, type StyleId, type StyleKind, type TraitKey, type Traits, type WrestleStyle,
} from "../data/fightstyles";

/** Tendencies from the real-fighter snapshot, 0..1, and official numbers. */
export interface RealSignals {
  pressure: number; counter: number; range: number; pocket: number; kicking: number; clinch: number;
  tdEntry: number; top: number; subHunt: number; scramble: number; pace: number; risk: number; finish: number;
  slpm: number; sapm: number; acc: number; def: number; td: number; tdDef: number; sub: number; kd: number;
  leg: number; body: number; clinchShare: number; groundShare: number;
}

const STRIKER_ARTS = new Set(["boxing", "kickboxing", "muaythai", "karate", "taekwondo", "brawler"]);
/** The Muay Thai styles: a Thai background, or a real fighter who kicks like one. */
const THAI = new Set<StyleId>(["khao", "femur", "tae", "mat", "sok", "bouk", "lak", "teep"]);
/** Thai styles built on the clinch: a wrestler's clinch time doesn't make one. */
const THAI_CLINCH = new Set<StyleId>(["khao", "sok", "bouk"]);
const GRAPPLER_ARTS = new Set(["wrestling", "greco", "sambo", "judo", "bjj"]);
/** The grappling styles that go looking for the submission. */
const HUNTERS = new Set<StyleId>(["subHunter", "guard", "backTaker", "legLocker"]);
/** What's left without a real style of that kind: no background produces them. */
const FALLBACK = new Set<StyleId>(["basic", "sprawl", "getup"]);

function avg(a: Record<AttrKey, number>, keys: AttrKey[]): number {
  return keys.reduce((s, k) => s + a[k], 0) / keys.length;
}

/** How natural a style is for a background: its first background most of all. */
function artBonus(f: Fighter, id: StyleId): number {
  if (FALLBACK.has(id)) return 0;
  const i = FIGHT_STYLES[id].arts.indexOf(f.base);
  return i < 0 ? 0 : [26, 18, 12, 8, 6, 5][i] ?? 4;
}

/**
 * How much of a real fighter's clinch time is wrestling, 0..1: a chain wrestler
 * pinning on the fence spends minutes in the clinch without throwing a knee.
 */
function wrestlingClinch(r: RealSignals): number {
  return clamp((r.td - 1.2) / 3, 0, 1) * clamp((r.tdEntry - 0.3) / 0.4, 0, 1);
}

function realBonus(id: StyleId, r: RealSignals): number {
  // The clinch a striking style is built on: the clinch time that isn't wrestling.
  const wc = wrestlingClinch(r);
  const clinch = r.clinch - wc * 0.3;
  const clinchShare = r.clinchShare - wc * 8;
  switch (id) {
    case "outBoxer": return (r.range - 0.5) * 40 + (r.acc - 47) * 1.1 + (r.def - 54) * 0.9 - (r.pressure - 0.5) * 30 - (r.kicking - 0.45) * 22;
    case "pressure": return (r.pressure - 0.5) * 50 + (r.pace - 0.6) * 30 + (r.pocket - 0.5) * 20 - (r.kicking - 0.5) * 10;
    case "counter": return (r.counter - 0.4) * 60 - (r.pressure - 0.5) * 22;
    case "slugger": return (r.risk - 0.5) * 30 + (r.finish - 0.5) * 30 + (r.kd - 0.45) * 30 - (r.kicking - 0.45) * 22;
    case "dutch": return (r.kicking - 0.45) * 40 + (r.leg - 18) * 1.4 + (r.pressure - 0.5) * 15;
    case "point": return (r.range - 0.6) * 45 + (r.kicking - 0.45) * 12 + (r.counter - 0.4) * 10;
    case "flash": return (r.kicking - 0.62) * 70 + (r.range - 0.55) * 15;
    case "khao": return (clinch - 0.45) * 50 + (clinchShare - 11) * 1.4 + (r.kicking - 0.45) * 10;
    case "peekaboo": return (r.def - 54) * 1.2 + (r.pocket - 0.5) * 30 + (r.kd - 0.45) * 15 - (r.kicking - 0.45) * 22 - 4;
    case "boxerPuncher": return (r.acc - 47) * 0.9 + (r.kd - 0.45) * 25 + (r.range - 0.5) * 10 - (r.kicking - 0.45) * 22;
    case "k1": return (r.kicking - 0.5) * 35 + (r.pace - 0.6) * 30 + (r.slpm - 4.2) * 6;
    case "sniper": return (r.leg - 20) * 1.6 + (r.range - 0.55) * 30 + (r.kicking - 0.5) * 15;
    case "tae": return (r.kicking - 0.6) * 55 + (r.body - 18) * 0.8;
    case "mat": return (r.kd - 0.45) * 20 + (r.pocket - 0.5) * 25 + (r.kicking - 0.45) * 10 + (r.body - 18) * 0.6;
    case "sok": return (clinch - 0.5) * 30 + (r.finish - 0.5) * 20 + (clinchShare - 12) * 0.8 - 6;
    case "bouk": return (r.pressure - 0.55) * 45 + (clinch - 0.45) * 20 + (r.kicking - 0.45) * 10;
    // The wall takes the opponent's best and fires back: a striker's patience, not a wrestler's.
    case "lak": return (r.counter - 0.45) * 40 + (r.def - 52) * 0.6 + (r.kicking - 0.45) * 10 - wc * 14;
    case "kyokushin": return (r.body - 20) * 1.2 + (r.leg - 18) * 0.8 + (r.pressure - 0.5) * 20;
    case "sanda": return (r.kicking - 0.55) * 30 + (clinch - 0.45) * 10 - 10;
    case "femur": return (r.kicking - 0.5) * 30 + (r.counter - 0.4) * 25 + (r.body - 18) * 0.8;
    case "volume": return (r.slpm - 4.6) * 12 + (r.pace - 0.65) * 40;
    case "brawler": return (r.risk - 0.6) * 30 + (r.sapm - 4.2) * 6 - (r.def - 50) * 0.8;
    case "basic": return 0;
    // The newer styles: kicks that set up the boxing, the body first, the shell, the slow start.
    case "rangePocket": return (r.kicking - 0.45) * 20 + (r.pocket - 0.5) * 25 + (r.range - 0.5) * 15 - 6;
    case "switch": return (r.acc - 47) * 0.4 + (r.counter - 0.4) * 15 - 8;
    case "teep": return (r.kicking - 0.5) * 25 + (r.body - 18) * 0.8 + (r.range - 0.55) * 15 - 8;
    case "feint": return (r.kd - 0.45) * 20 + (r.acc - 47) * 0.4 - Math.max(0, r.td - 2) * 4 - 8;
    case "late": return (r.def - 52) * 0.3 + (r.pace - 0.6) * 10 - 12;
    case "bodySnatcher": return (r.body - 20) * 1.4 + (r.pocket - 0.5) * 20 - 4;
    case "shell": return (r.def - 56) * 1.2 + (r.counter - 0.45) * 30 - 6;
    // Wrestling: how often they shoot, from where, and what they do on top.
    case "chain": return (r.td - 2) * 9 + (r.tdEntry - 0.5) * 40 + (r.top - 0.5) * 15;
    case "rider": return (r.top - 0.6) * 45 + (r.td - 2) * 6 + (r.groundShare - 18) * 0.6;
    case "wrestleBoxer": return (r.td - 1.5) * 6 + (r.tdDef - 65) * 0.6 + (r.kd - 0.4) * 12 - Math.max(0, r.td - 3.5) * 8;
    case "clincher": return (clinch - 0.5) * 40 + (clinchShare - 12) * 1.2;
    case "blast": return (r.td - 1.6) * 5 + (r.tdEntry - 0.5) * 30 - (r.clinch - 0.45) * 15 - Math.max(0, r.td - 4) * 6;
    case "grinder": return (r.clinch - 0.45) * 35 + (r.clinchShare - 11) * 1 + (r.tdEntry - 0.4) * 20 + (r.td - 1.5) * 3;
    case "scrambler": return (r.scramble - 0.72) * 45 + (r.tdEntry - 0.35) * 10;
    case "pounder": return (r.top - 0.5) * 30 + (r.finish - 0.5) * 25 + (r.groundShare - 15) * 0.9;
    case "thrower": return (r.clinch - 0.45) * 25 + (r.tdEntry - 0.4) * 10;
    case "functional": return 5 - Math.max(0, r.td - 2.6) * 5 - Math.max(0, 0.6 - r.td) * 10;
    case "sprawl": return (r.tdDef - 65) * 1.2 - (r.tdEntry - 0.3) * 40 + (r.td < 1 ? 8 : 0);
    case "bodyLock": return (r.clinch - 0.45) * 25 + (r.tdEntry - 0.45) * 15 - 6;
    case "frontHead": return (r.tdDef - 70) * 0.8 + (r.scramble - 0.7) * 30 + (r.subHunt - 0.3) * 10 - Math.max(0, 2 - r.td) * 4 - 10;
    case "pacePusher": return (r.td - 2.5) * 7 + (r.pace - 0.65) * 30 - 4;
    // Grappling: how often they go for the tap, and from where.
    case "subHunter": return (r.subHunt - 0.36) * 55 + (r.sub - 0.6) * 16 + (r.scramble - 0.6) * 8;
    case "guard": return (r.subHunt - 0.35) * 35 - (r.top - 0.45) * 30 + (r.sub - 0.6) * 8 - (r.td - 1.2) * 3;
    case "backTaker": return (r.subHunt - 0.3) * 25 + (r.scramble - 0.65) * 30 + (r.sub - 0.5) * 12 + (r.td - 1.2) * 2;
    case "legLocker": return (r.subHunt - 0.6) * 40 - 10;
    case "passer": return (r.top - 0.5) * 40 + (r.sub - 0.5) * 15 + (r.subHunt - 0.25) * 10;
    case "catchWrestler": return (r.subHunt - 0.45) * 25 + (r.top - 0.55) * 25 - 8;
    // Position before the submission: a wrestler's top game with few attempts (UFC median: 0.2 a fight's 15 minutes).
    case "positional": return (0.4 - r.subHunt) * 30 + (0.45 - r.sub) * 15 + (r.top - 0.45) * 30 + (r.td - 1.6) * 4;
    case "sweeper": return (r.scramble - 0.7) * 30 - (r.top - 0.45) * 20 - 6;
    case "guillotine": return (r.subHunt - 0.35) * 30 + (r.tdDef - 70) * 0.5 - 12;
    case "elbows": return (r.top - 0.55) * 30 + (r.finish - 0.5) * 20 + (r.groundShare - 15) * 0.6 - Math.max(0, r.subHunt - 0.3) * 30 - 6;
    case "getup": return (r.tdDef - 60) * 0.5 - (r.td - 0.8) * 12 - (r.subHunt - 0.3) * 25 - (r.top - 0.4) * 15;
    // The thinking styles: accuracy and defence together, a fighter who gets better as the fight goes.
    // Real fighters known for them are named in data/iqstyles.ts; the numbers only nudge.
    case "adaptive": return (r.acc - 48) * 0.6 + (r.def - 55) * 0.5 + (r.body - 18) * 0.4 - (r.kicking - 0.5) * 15 - 8;
    case "longShort": return (r.kicking - 0.5) * 15 + (r.range - 0.5) * 15 + (r.pocket - 0.5) * 15 + (r.acc - 47) * 0.4 - 10;
    case "distance": return (r.range - 0.6) * 35 + (r.counter - 0.45) * 25 + (r.def - 56) * 0.5 - 10;
    case "feintKick": return (r.kicking - 0.62) * 45 + (r.acc - 47) * 0.3 - 10;
    case "sandaIQ": return (r.kicking - 0.5) * 20 + (r.counter - 0.45) * 20 - 12;
    case "timing": return (r.td - 1.6) * 4 + (r.tdEntry - 0.45) * 15 + (r.acc - 47) * 0.3 - Math.max(0, r.td - 4) * 4 - 8;
    case "grips": return (r.clinch - 0.45) * 20 + (r.tdEntry - 0.4) * 10 - 10;
    case "strategic": return (r.top - 0.5) * 20 + (r.subHunt - 0.3) * 10 + (r.def - 52) * 0.3 - 10;
  }
}

/** Pick a striking, a wrestling and a grappling style, and how well they are known. */
export function pickStyles(f: Fighter, rng: Rng, real: RealSignals | null, level?: number): FighterStyle {
  const a = f.attrs;
  const strike = avg(a, ["boxing", "kicks", "clinchStrikes", "counters", "strikeDef"]);
  const wrestle = avg(a, ["takedowns", "tdd", "clinchControl", "topControl"]);
  const grapple = avg(a, ["subs", "bottomGame", "passing", "subDef"]);
  const ground = (wrestle + grapple) / 2;
  const noise = real ? 3 : 9;
  const score = (id: StyleId): number => {
    // The thinking styles take no draw: the other styles' draws stay what they were before these were added, so nobody's styles moved.
    const think = thinkingStyle(id);
    let v = styleFit(a, id) * 0.6 + artBonus(f, id) + (think ? 0 : rng.normal(0, noise));
    if (real) v += clamp(realBonus(id, real), -35, 40);
    // Who reaches for what.
    if (id === "basic") v += ground > strike + 1.5 ? 12 : GRAPPLER_ARTS.has(f.base) ? 2 : -30;
    if (id === "sprawl" || id === "getup") v += strike > ground + 1.5 ? 10 : STRIKER_ARTS.has(f.base) ? 2 : -30;
    if (id === "brawler" && f.base !== "brawler") v += a.aggression > 14 && a.strikeDef < 11 ? 0 : -25;
    if (id === "legLocker" && f.base !== "sambo" && f.base !== "bjj") v -= 30;
    if ((id === "flash" || id === "point") && !["karate", "taekwondo", "kickboxing"].includes(f.base) && (!real || real.kicking < 0.6)) v -= 14;
    if (THAI.has(id) && f.base !== "muaythai" && (!real || real.kicking < 0.55)) v -= 22;
    // A wrestler's kicks don't make a nak muay: the clinch styles want a Thai background or a striker's clinch.
    if (THAI_CLINCH.has(id) && f.base !== "muaythai" && real && wrestlingClinch(real) > 0.3) v -= 18;
    if (id === "kyokushin" && f.base !== "karate" && f.base !== "kickboxing") v -= 14;
    if (id === "peekaboo" && f.base !== "boxing" && f.base !== "brawler") v -= 12;
    if (id === "sanda" && f.base !== "kickboxing") v -= 20;
    // A switch-hitter fights from both stances; a shoulder roll is a boxer's defence.
    if (id === "switch") v += f.stance === "switch" ? 18 : -14;
    if (id === "shell" && f.base !== "boxing") v -= 12;
    if (id === "catchWrestler") v -= f.base !== "wrestling" && f.base !== "sambo" ? 26 : 6;
    // The thinking styles are a smart fighter's: fight IQ picks them. A real fighter has one when known for it (data/iqstyles.ts).
    if (think) v += real ? -40 : (a.fightIQ - 14) * 4;
    if (id === "clincher" && f.base !== "greco" && f.base !== "wrestling" && (!real || real.clinch < 0.6)) v -= 12;
    // On the mat: wrestlers hold position more often than they hunt, jiu-jitsu players the other
    // way round. A real fighter's own numbers say it better, so the rule counts for less there.
    const lean = real ? 0.5 : 1;
    if (id === "positional") v += (wrestle > grapple + 1 ? 6 : grapple > wrestle + 1 ? -10 : 0) * lean;
    if (HUNTERS.has(id)) v += (grapple > wrestle + 0.5 ? 4 : wrestle > grapple + 1.5 ? -10 : 0) * lean;
    if (id === "functional") v += (wrestle > ground + 1 || wrestle > 15 ? -8 : 0) * lean;
    return v;
  };
  const best = <T extends StyleId>(list: T[]): T => {
    let pick = list[0];
    let top = -Infinity;
    for (const id of list) {
      const v = score(id);
      if (v > top) {
        top = v;
        pick = id;
      }
    }
    return pick;
  };
  const s = best(STRIKE_STYLES) as StrikeStyle;
  const w = best(WRESTLE_STYLES) as WrestleStyle;
  const g = best(GRAPPLE_STYLES) as GrappleStyle;
  const lvl = level ?? ovrOf(a);
  const fights = f.rec.w + f.rec.l + f.rec.d + (f.am.w + f.am.l) * 0.4;
  const mastery = (id: StyleId): number => {
    const fit = styleFit(a, id);
    const base = 18 + (lvl - 45) * 1.15 + Math.min(fights, 30) * 0.7 + rng.normal(0, 6);
    return Math.round(clamp(base * (0.62 + 0.38 * (fit / 100)), 8, 96));
  };
  return { s, sm: mastery(s), w, wm: mastery(w), g, gm: mastery(g) };
}

/**
 * A style from before the three slots (one striking and one "grappling" style that was
 * sometimes a wrestling one): the old second style goes to the slot it belongs in, with
 * its mastery, and the empty slot is picked the way a new fighter's would be, a little
 * less deep.
 */
export function upgradeStyle(f: Fighter, seed: number): void {
  const st = f.style as (FighterStyle & { w?: WrestleStyle; wm?: number }) | undefined;
  if (!st || st.w) return;
  const old = st.g as string as StyleId;
  const pick = pickStyles(f, new Rng(hashString(f.id) ^ seed ^ 0x3a11), null);
  const fill = (m: number) => Math.round(clamp(m * 0.92, 8, 95));
  if (FIGHT_STYLES[old]?.kind === "wrestle") {
    st.w = old as WrestleStyle;
    st.wm = st.gm;
    st.g = pick.g;
    st.gm = fill(Math.min(pick.gm, st.sm + 6));
  } else {
    st.w = pick.w;
    st.wm = fill(Math.min(pick.wm, st.sm + 6));
  }
}

/** A fighter's styles: worked out (and kept) for fighters from older saves and tests. */
export function fightStyle(f: Fighter): FighterStyle {
  if (!f.style) f.style = pickStyles(f, new Rng(hashString(f.id) ^ 0x5f1e), null);
  else if (!f.style.w) upgradeStyle(f, 0x5f1e);
  return f.style;
}

/** What a striker is called, by the family of the striking style. */
const STRIKER_WORD: Partial<Record<StyleGroup, string>> = { Boxing: "Boxer", Kickboxing: "Kickboxer", "Muay Thai": "Muay Thai", Karate: "Karateka", Taekwondo: "Taekwondo", Sanda: "Sanda" };

function strikerWord(id: StrikeStyle): string {
  return STRIKER_WORD[FIGHT_STYLES[id].group] ?? (id === "brawler" ? "Brawler" : id === "volume" ? "Volume striker" : "Striker");
}

/** Which side of the game a tag belongs to, for the athletes' filter. */
export type GameKind = "striker" | "wrestler" | "grappler" | "allround";

/**
 * The fighter's game in a word or two, from the three pillars and the styles: Belal Muhammad
 * a wrestler, Khamzat Chimaev a grappler (wrestling and submissions both), Charles Oliveira
 * a submission specialist, Alex Pereira a kickboxer, Tom Aspinall an all-rounder. A fighter
 * who sprawls and gets up is named for the striking. For show: the camps' plans read styleOf.
 */
export function gameTag(f: Fighter): { tag: string; kind: GameKind } {
  const a = f.attrs;
  const s = pillarRating(a, "striking");
  const w = pillarRating(a, "wrestling");
  const g = pillarRating(a, "grappling");
  const st = fightStyle(f);
  const strikerGame = st.w === "sprawl" || st.g === "getup";
  const top = Math.max(s, w, g);
  if (strikerGame && s >= top - 3) return { tag: strikerWord(st.s), kind: "striker" };
  if (top - Math.min(s, w, g) <= 5) return { tag: "All-rounder", kind: "allround" };
  if (s === top) return w >= s - 2 && !strikerGame ? { tag: "Wrestle-boxer", kind: "wrestler" } : { tag: strikerWord(st.s), kind: "striker" };
  if (w >= g) return g >= w - 2 ? { tag: "Grappler", kind: "grappler" } : { tag: s >= w - 3 ? "Wrestle-boxer" : "Wrestler", kind: "wrestler" };
  return { tag: a.subs >= 15 ? "Submission specialist" : "Grappler", kind: "grappler" };
}

/** The three styles' names, striking first: shown one a line, so a name never breaks in two. */
export function styleNames(f: Fighter): string[] {
  const st = fightStyle(f);
  return [st.s, st.w, st.g].map((id) => FIGHT_STYLES[id].name);
}

/** How much of a style's craft a fighter has at a mastery (0..1): the fight engine's curve, also drawn on the screens. */
export const masteryCurve = (m: number) => Math.pow(clamp(m, 0, 100) / 100, 0.9);
const curve = masteryCurve;

/**
 * What the styles add up to in a fight, each trait scaled by mastery. Raw (balanced false):
 * the styles as written, before the balance (data/stylebalance.ts) that keeps any one from
 * being simply better; the engine reads those for how often a style tries what it's built on.
 */
export function traitsOf(f: Fighter, balanced = true): Traits {
  const st = fightStyle(f);
  const t = {} as Traits;
  const S = balanced ? styleTraits(st.s) : FIGHT_STYLES[st.s].t;
  const W = balanced ? styleTraits(st.w) : FIGHT_STYLES[st.w].t;
  const G = balanced ? styleTraits(st.g) : FIGHT_STYLES[st.g].t;
  // Mastery, and how well the attributes fit the style: a style is only as good as what it's built on.
  const ms = curve(st.sm) * fitMul(styleFit(f.attrs, st.s));
  const mw = curve(st.wm) * fitMul(styleFit(f.attrs, st.w));
  const mg = curve(st.gm) * fitMul(styleFit(f.attrs, st.g));
  for (const k of TRAIT_KEYS) t[k] = (S[k] ?? 0) * ms + (W[k] ?? 0) * mw + (G[k] ?? 0) * mg;
  // A Fight IQ twist: a smart fighter brings the reads to any style.
  t.solve += iqTwist(f) * 0.35;
  return t;
}

/**
 * How much of a "Fight IQ twist" a fighter brings to styles that aren't thinking ones (0..1):
 * a pressure fighter or a wrestler with the fight IQ to read the opponent anyway.
 */
export function iqTwist(f: Fighter): number {
  const st = fightStyle(f);
  if (thinkingStyle(st.s) || thinkingStyle(st.w) || thinkingStyle(st.g)) return 0;
  return clamp((f.attrs.fightIQ - 14.5) / 4, 0, 1);
}

/** One sentence on how a fighter thinks in a fight, for the fighter page. */
export function iqSentence(f: Fighter): string {
  const real = IQ_STYLES[f.id];
  if (real && !f.ctrl) return real.line;
  const st = fightStyle(f);
  const think = [st.s, st.w, st.g].find((id) => thinkingStyle(id));
  const iq = f.attrs.fightIQ;
  if (think) return `${FIGHT_STYLES[think].name}: works the opponent out round by round, and ${iq >= 14 ? "makes them pay for every habit" : "is still learning to see it fast enough"}.`;
  if (iqTwist(f) >= 0.25) return `${FIGHT_STYLES[st.s].name} with a Fight IQ twist: reads the opponent whatever the style.`;
  if (iq >= 14) return "Smart in there: takes the corner's word and fixes what isn't working.";
  if (iq <= 8) return "Fights on instinct: the same plan whatever happens, and mistakes when hurt or tired.";
  return "Sticks to the plan: adjusts between rounds when the corner says so.";
}

/** Whether a fighter fights a thinking style, or brings a Fight IQ twist to another one. */
export function thinkingFighter(f: Fighter): "style" | "twist" | null {
  const st = fightStyle(f);
  if (thinkingStyle(st.s) || thinkingStyle(st.w) || thinkingStyle(st.g)) return "style";
  return iqTwist(f) >= 0.25 ? "twist" : null;
}

/** The counters a fighter's styles have on the other's (data/matchups.ts). */
export function countersOn(f: Fighter, o: Fighter): Counter[] {
  const a = fightStyle(f);
  const b = fightStyle(o);
  const mine = [a.s, a.w, a.g];
  const theirs = [b.s, b.w, b.g];
  return COUNTERS.filter((c) => mine.includes(c.a) && theirs.includes(c.b));
}

/**
 * Styles make fights: a style that counters the other's gets more from its own tools (the
 * counter-puncher's counters, the sprawl, the throws), as far as it's mastered and fits.
 */
export function withCounters(t: Traits, f: Fighter, cs: Counter[]): Traits {
  if (!cs.length) return t;
  const st = fightStyle(f);
  const out = { ...t };
  for (const c of cs) {
    const { m } = slotOf(st, FIGHT_STYLES[c.a].kind);
    const k = curve(m) * fitMul(styleFit(f.attrs, c.a)) * c.edge;
    const S = styleTraits(c.a);
    for (const key of Object.keys(S) as TraitKey[]) out[key] += (S[key] ?? 0) * k;
  }
  return out;
}

export const TRAIT_KEYS: TraitKey[] = [
  "jab", "headMove", "range", "cage", "body", "volume", "counter", "power", "lowKick", "blitz", "flash", "clinch", "teep",
  "read", "mix", "chain", "shot", "fence", "scramble", "gnp", "pass", "ride", "hunt", "hold", "getup", "guard", "back", "legs",
  "throw", "sprawl", "elbow", "kick", "catch", "inside", "late",
  "solve", "trap", "adapt", "timing", "grips", "score",
];

/** Change one of a fighter's styles. What they knew is kept, in case they come back to it. */
export function switchStyle(f: Fighter, id: StyleId): void {
  const st = fightStyle(f);
  const kind = FIGHT_STYLES[id].kind;
  const cur = slotOf(st, kind);
  if (cur.id === id) return;
  st.known = { ...(st.known ?? {}), [cur.id]: cur.m };
  // A new style starts from what carries over: the attributes that suit it.
  const start = st.known[id] ?? Math.round(clamp(6 + styleFit(f.attrs, id) * 0.22, 6, 30));
  delete st.known[id];
  setSlot(st, kind, id, start);
}

/** A fighter who knows a style knows its signature techniques, more of them the deeper the style goes. */
/** A real fighter known for the thinking game gets the Fight IQ style they really fight with (data/iqstyles.ts). */
export function applyIqStyle(f: Fighter): boolean {
  const iq = IQ_STYLES[f.id];
  if (!iq || !f.style || f.ctrl) return false;
  const st = fightStyle(f);
  if (iq.s) st.s = iq.s;
  if (iq.w) st.w = iq.w;
  if (iq.g) st.g = iq.g;
  return true;
}

export function grantStyleTech(f: Fighter): void {
  const st = fightStyle(f);
  for (const kind of STYLE_KINDS) {
    const { id, m } = slotOf(st, kind);
    const lvl = m >= 80 ? 2 : m >= 45 ? 1 : 0;
    if (!lvl) continue;
    FIGHT_STYLES[id].tech.forEach((t, i) => {
      // The first signature move goes deepest.
      const want = Math.max(0, lvl - (i >= 2 ? 1 : 0));
      if (want > (f.tech[t] ?? 0)) f.tech[t] = want;
    });
  }
}

/** The slot a style goes in. */
export function kindOf(id: StyleId): StyleKind {
  return FIGHT_STYLES[id].kind;
}
