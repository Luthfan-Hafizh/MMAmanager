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
import { ovrOf, pillarRating, type AttrKey, attrSum } from "../model/attributes";
import type { Fighter } from "../model/types";
import { COUNTERS, ZONE_CONTROL, answers, type Counter } from "../data/matchups";
import type { FightPlan } from "../engine/plan";
import { IQ_STYLES } from "../data/iqstyles";
import { REAL_STYLES } from "../data/realstyles";
import { FIGHT_STYLES, combosOf, GRAPPLE_STYLES, STRIKE_STYLES, WRESTLE_STYLES, STYLE_KINDS, fitMul, setSlot, slotOf, styleFit, attrMean, styleTraits, thinkingStyle, type FighterStyle, type GrappleStyle, type StrikeStyle, type StyleGroup, type StyleId, type TraitKey, type Traits, type WrestleStyle } from "../data/fightstyles";

/** Tendencies from the real-fighter snapshot, 0..1, and official numbers. */
export interface RealSignals {
  pressure: number; counter: number; range: number; pocket: number; kicking: number; clinch: number;
  tdEntry: number; top: number; subHunt: number; scramble: number; pace: number; risk: number; finish: number;
  slpm: number; sapm: number; acc: number; def: number; td: number; tdDef: number; sub: number; kd: number;
  leg: number; body: number; clinchShare: number; groundShare: number;
}

const STRIKER_ARTS = new Set(["boxing", "kickboxing", "muaythai", "karate", "taekwondo", "brawler"]);
/** The Muay Thai styles: a Thai background, or a real fighter who kicks like one. */
const THAI = new Set<StyleId>(["khao", "femur", "tae", "mat", "sok", "bouk", "lak"]);
/** Thai styles built on the clinch: a wrestler's clinch time doesn't make one. */
const THAI_CLINCH = new Set<StyleId>(["khao", "sok", "bouk"]);
const GRAPPLER_ARTS = new Set(["wrestling", "greco", "sambo", "judo", "bjj"]);
/** The grappling styles that go looking for the submission. */
const HUNTERS = new Set<StyleId>(["subHunter", "guard", "backTaker", "legLocker"]);
/** What's left without a real style of that kind: no background produces them. */
const FALLBACK = new Set<StyleId>(["basic", "sprawl", "getup"]);
/** The plain styles a fighter starts with, before the game takes a shape: commoner lower down. */
const GENERIC = new Set<StyleId>(["basic", "functional", "positional", "feint"]);
/** Styles only a few fight: how far each is pushed down, for a real fighter and a made-up one. */
const NICHE: Partial<Record<StyleId, [number, number]>> = {
  calfPressure: [8, 16], finisher: [6, 15], fastStart: [4, 13], straight: [2, 7], late: [0, 5],
  kneeShot: [8, 22], slam: [0, 4], guardStriker: [14, 24], crucifix: [0, 24], judoFinisher: [0, 8], elbows: [0, 6],
  escape: [8, 9], standup: [8, 9],
};
/** Styles added once the world was tuned: they roll their own dice, so everyone else's picks stay what they were. */
const LATER = new Set<StyleId>(["escape", "standup"]);
/** Styles that are no more, and what fighters who had them fight now (switch-hitting is the stance's). */
const RETIRED: Record<string, StyleId | null> = { teep: "femur", sandaIQ: "sanda", bodyLock: "grinder", feintKick: "flash", switch: null };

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
    // Every weapon: kicks, the clinch and the finishes, none of them alone.
    case "nakmuay": return Math.min(r.kicking - 0.4, clinch - 0.4) * 50 + (r.leg - 16) * 0.5 + (r.finish - 0.5) * 10 - 4;
    case "lak": return (r.counter - 0.45) * 40 + (r.def - 52) * 0.6 + (r.kicking - 0.45) * 10 - wc * 14;
    case "kyokushin": return (r.body - 20) * 1.2 + (r.leg - 18) * 0.8 + (r.pressure - 0.5) * 20;
    case "sanda": return (r.kicking - 0.55) * 30 + (clinch - 0.45) * 10 - 10;
    case "femur": return (r.kicking - 0.5) * 30 + (r.counter - 0.4) * 25 + (r.body - 18) * 0.8;
    case "volume": return (r.slpm - 4.6) * 12 + (r.pace - 0.65) * 40;
    case "brawler": return (r.risk - 0.6) * 30 + (r.sapm - 4.2) * 6 - (r.def - 50) * 0.8;
    case "basic": return 0;
    // The newer styles: kicks that set up the boxing, the body first, the shell, the slow start.
    case "rangePocket": return (r.kicking - 0.45) * 20 + (r.pocket - 0.5) * 25 + (r.range - 0.5) * 15 - 6;
    // The newest: the unreadable, the broken rhythm, the showman, the straight shot, the one-punch
    // counter, the calf kicks walking forward, the storm at the bell and the finisher.
    case "unorthodox": return (r.slpm - 4.6) * 4 + (r.kicking - 0.5) * 12 + (r.risk - 0.55) * 25 + (r.pace - 0.65) * 15 - 12;
    case "rhythm": return (r.range - 0.6) * 30 + (r.def - 55) * 0.6 + (r.kd - 0.45) * 15 + (r.kicking - 0.5) * 8 - 12;
    case "showman": return (r.counter - 0.45) * 25 + (r.def - 55) * 0.5 - 16;
    case "straight": return (r.acc - 48) * 0.9 + (r.kd - 0.45) * 20 + (r.range - 0.55) * 15 - (r.kicking - 0.5) * 10 - 10;
    case "powerCounter": return (r.counter - 0.5) * 45 + (r.kd - 0.6) * 25 - 8;
    case "calfPressure": return (r.leg - 20) * 1.4 + (r.pressure - 0.55) * 35 - 6;
    case "fastStart": return (r.finish - 0.6) * 30 + (r.risk - 0.55) * 25 + (r.pressure - 0.5) * 10 - 10;
    case "finisher": return (r.finish - 0.6) * 35 + (r.kd - 0.6) * 25 - 8;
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
    case "kneeShot": return (r.tdDef - 72) * 0.8 + (clinch - 0.45) * 20 - r.td * 3 - 4;
    // Takedowns from the clinch rather than the shot.
    case "bodyLock": return (r.clinch - 0.45) * 30 + (r.tdEntry - 0.4) * 25 + (r.td - 1.5) * 3 - 6;
    case "slam": return (r.td - 2.5) * 6 + (r.top - 0.55) * 20 + (r.finish - 0.55) * 15 - 8;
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
    case "judoFinisher": return (r.clinch - 0.45) * 20 + (r.subHunt - 0.4) * 25 - 12;
    case "guardPuller": return (r.subHunt - 0.45) * 35 - (r.td - 0.8) * 8 - (r.top - 0.4) * 20 - 8;
    // Heavy on top: long control, a few chokes, little ground and pound.
    // Holds it rather than hunts it: decisions and late finishes, not a fast tap.
    case "smother": return (r.top - 0.6) * 40 + (r.groundShare - 18) * 0.5 + (r.sub - 0.5) * 6 - Math.max(0, r.finish - 0.45) * 30 - (r.subHunt - 0.5) * 10 - 9;
    case "crucifix": return (r.top - 0.6) * 30 + (r.groundShare - 20) * 0.6 + (r.finish - 0.5) * 10 - 12;
    case "guardStriker": return (0.4 - r.top) * 20 - (r.subHunt - 0.3) * 20 - 8;
    case "getup": return (r.tdDef - 60) * 0.5 - (r.td - 0.8) * 12 - (r.subHunt - 0.3) * 25 - (r.top - 0.4) * 15;
    // Up again: a scrambler with no interest in the submission, a wrestler's version and a jiu-jitsu player's.
    case "escape": return (r.scramble - 0.74) * 45 + (r.tdDef - 70) * 0.3 - Math.max(0, r.td - 1.5) * 6 - (r.top - 0.5) * 20 - 6;
    case "standup": return (r.scramble - 0.72) * 40 - (r.subHunt - 0.25) * 40 - (r.top - 0.42) * 25 - 6;
    // The thinking styles: accuracy and defence together, a fighter who gets better as the fight goes.
    // Real fighters known for them are named in data/iqstyles.ts; the numbers only nudge.
    case "adaptive": return (r.acc - 48) * 0.6 + (r.def - 55) * 0.5 + (r.body - 18) * 0.4 - (r.kicking - 0.5) * 15 - 8;
    case "longShort": return (r.kicking - 0.5) * 15 + (r.range - 0.5) * 15 + (r.pocket - 0.5) * 15 + (r.acc - 47) * 0.4 - 10;
    case "distance": return (r.range - 0.6) * 35 + (r.counter - 0.45) * 25 + (r.def - 56) * 0.5 - 10;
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
  // The attributes don't change while the styles are picked: their average and the overall, once.
  const all = attrMean(a);
  const ov = ovrOf(a);
  const score = (id: StyleId): number => {
    // The thinking styles take no draw: the other styles' draws stay what they were before these were added, so nobody's styles moved.
    const think = thinkingStyle(id);
    let v = styleFit(a, id, all) * 0.6 + artBonus(f, id) + (LATER.has(id) ? new Rng(hashString(`${f.id}:${id}`)).normal(0, noise) : think ? 0 : rng.normal(0, noise));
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
    // A shoulder roll is a boxer's defence; a judo finish wants a judoka, a guard pull a jiu-jitsu player.
    if (id === "judoFinisher" && f.base !== "judo" && f.base !== "sambo") v -= 22;
    if (id === "guardPuller" && f.base !== "bjj") v -= 16;
    if (id === "kneeShot" && f.base !== "muaythai" && f.base !== "kickboxing" && (!real || real.clinch < 0.5)) v -= 10;
    // The rare ones: few fighters fight like that.
    if (id === "unorthodox" || id === "showman" || id === "rhythm") v -= real ? 0 : 10;
    // The plain styles are where a fighter starts: the better the fighter, the more defined the style.
    if (id === "feint") v -= 8;
    const niche = NICHE[id];
    if (niche) v -= real ? niche[0] : niche[1];
    if (GENERIC.has(id)) v += clamp((52 - ov) * 0.35, -6, 6);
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
  const lvl = level ?? ov;
  const fights = f.rec.w + f.rec.l + f.rec.d + (f.am.w + f.am.l) * 0.4;
  const mastery = (id: StyleId): number => {
    const fit = styleFit(a, id, all);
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
  else {
    if (!f.style.w) upgradeStyle(f, 0x5f1e);
    if (!FIGHT_STYLES[f.style.s] || !FIGHT_STYLES[f.style.w] || !FIGHT_STYLES[f.style.g]) retire(f);
  }
  return f.style;
}

/**
 * A style that was retired: the fighter keeps the mastery in the style that took it over. A
 * switch-hitter gets the striking style that fits them best, the stance does the switching.
 */
function retire(f: Fighter): void {
  const st = f.style!;
  const swap = (id: string): StyleId => {
    const to = RETIRED[id];
    if (to) return to;
    const pick = pickStyles(f, new Rng(hashString(f.id) ^ 0x7e71), null);
    return pick.s;
  };
  if (!FIGHT_STYLES[st.s]) st.s = swap(st.s) as StrikeStyle;
  if (!FIGHT_STYLES[st.w]) st.w = swap(st.w) as WrestleStyle;
  if (!FIGHT_STYLES[st.g]) st.g = swap(st.g) as GrappleStyle;
  if (st.known) {
    const k: Partial<Record<StyleId, number>> = {};
    for (const [id, m] of Object.entries(st.known) as [string, number][]) {
      const to = FIGHT_STYLES[id as StyleId] ? (id as StyleId) : RETIRED[id];
      if (to && to !== st.s && to !== st.w && to !== st.g) k[to] = Math.max(k[to] ?? 0, m);
    }
    st.known = k;
  }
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
  const S = balanced ? styleTraits(st.s) : FIGHT_STYLES[st.s].t;
  const W = balanced ? styleTraits(st.w) : FIGHT_STYLES[st.w].t;
  const G = balanced ? styleTraits(st.g) : FIGHT_STYLES[st.g].t;
  // The same styles, masteries and attributes as last time: the same traits (never changed by a caller).
  const sum = attrSum(f.attrs);
  const memo = (balanced ? traitsMemo : rawMemo).get(f);
  if (memo && memo.sum === sum && memo.S === S && memo.W === W && memo.G === G && memo.sm === st.sm && memo.wm === st.wm && memo.gm === st.gm) return memo.t;
  // Mastery, and how well the attributes fit the style: a style is only as good as what it's built on.
  const all = attrMean(f.attrs);
  const ms = curve(st.sm) * fitMul(styleFit(f.attrs, st.s, all));
  const mw = curve(st.wm) * fitMul(styleFit(f.attrs, st.w, all));
  const mg = curve(st.gm) * fitMul(styleFit(f.attrs, st.g, all));
  const iq = iqTwist(f);
  const t = {} as Traits;
  for (const k of TRAIT_KEYS) t[k] = (S[k] ?? 0) * ms + (W[k] ?? 0) * mw + (G[k] ?? 0) * mg;
  // Two styles that work together give the extra, as far as the lesser of the two is known.
  for (const c of combosOf(st)) {
    const m = Math.min(slotOf(st, FIGHT_STYLES[c.a].kind).m, slotOf(st, FIGHT_STYLES[c.b].kind).m);
    for (const [k, v] of Object.entries(c.t) as [TraitKey, number][]) t[k] += v * curve(m);
  }
  // A Fight IQ twist: a smart fighter brings the reads to any style.
  t.solve += iq * 0.35;
  (balanced ? traitsMemo : rawMemo).set(f, { sum, S, W, G, sm: st.sm, wm: st.wm, gm: st.gm, t });
  return t;
}

interface TraitsMemo {
  sum: number;
  S: Partial<Traits>;
  W: Partial<Traits>;
  G: Partial<Traits>;
  sm: number;
  wm: number;
  gm: number;
  t: Traits;
}
/** Each fighter's traits as last worked out, balanced and raw: the booking reads them hundreds of times a day. */
const traitsMemo = new WeakMap<Fighter, TraitsMemo>();
const rawMemo = new WeakMap<Fighter, TraitsMemo>();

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
export function withCounters(t: Traits, f: Fighter, cs: Counter[], holds?: number[]): Traits {
  if (!cs.length) return t;
  const st = fightStyle(f);
  const out = { ...t };
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    const { m } = slotOf(st, FIGHT_STYLES[c.a].kind);
    const k = curve(m) * fitMul(styleFit(f.attrs, c.a)) * c.edge * (holds?.[i] ?? 1);
    const S = styleTraits(c.a);
    for (const key of Object.keys(S) as TraitKey[]) out[key] += (S[key] ?? 0) * k;
  }
  return out;
}

/**
 * How much of a counter holds in this fight, about 1 as written: it needs the attributes to work
 * (12 holds as written; less blunts it, more sharpens it), it lives at one range and whoever
 * controls that range decides how much of the fight it gets, and a plan built to answer it takes
 * about half of it away.
 */
export function counterHold(c: Counter, f: Fighter, o: Fighter, oPlan?: FightPlan): { k: number; need: number; zone: number; answered: boolean } {
  const avgOf = (x: Fighter, keys: AttrKey[]) => keys.reduce((a, k) => a + x.attrs[k], 0) / keys.length;
  const need = clamp(1 + (avgOf(f, c.needs) - 12) * 0.09, 0.3, 1.5);
  const zone = clamp(1 + (avgOf(f, ZONE_CONTROL[c.zone]) - avgOf(o, ZONE_CONTROL[c.zone])) * 0.07, 0.5, 1.45);
  const answered = !!oPlan && answers(oPlan, c.answer);
  return { k: need * zone * (answered ? 0.5 : 1), need, zone, answered };
}

/** A fighter with a style they know swapped in for one fight (a counter-pick), at the mastery they have in it. */
export function withPick(f: Fighter, id: StyleId | undefined): Fighter {
  if (!id || !FIGHT_STYLES[id]) return f;
  const st = fightStyle(f);
  const kind = FIGHT_STYLES[id].kind;
  if (slotOf(st, kind).id === id) return f;
  const m = st.known?.[id];
  if (m === undefined) return f;
  const ns: FighterStyle = { ...st };
  setSlot(ns, kind, id, m);
  return { ...f, style: ns };
}

/** One counter in a fight, either way, and how much of it holds. */
export interface MatchEdge {
  c: Counter;
  /** The first fighter's counter on the second. */
  mine: boolean;
  k: number;
  need: number;
  zone: number;
  answered: boolean;
}

/** The counters between two fighters, both ways, as they hold with these plans. */
export function matchupOf(me: Fighter, opp: Fighter, myPlan?: FightPlan, oppPlan?: FightPlan): MatchEdge[] {
  return [
    ...countersOn(me, opp).map((c) => ({ c, mine: true, ...counterHold(c, me, opp, oppPlan) })),
    ...countersOn(opp, me).map((c) => ({ c, mine: false, ...counterHold(c, opp, me, myPlan) })),
  ];
}

/** How fast a fighter works out a style that has the better of them, per round: the fight IQ, the composure. */
export function adjustRate(f: Fighter): number {
  return clamp(0.07 + 0.02 * (f.attrs.fightIQ - 10) + 0.008 * (f.attrs.composure - 10), 0.02, 0.22);
}

export const TRAIT_KEYS: TraitKey[] = [
  "jab", "headMove", "range", "cage", "body", "volume", "counter", "power", "lowKick", "blitz", "flash", "clinch", "teep",
  "read", "mix", "chain", "shot", "fence", "scramble", "gnp", "pass", "ride", "hunt", "hold", "getup", "guard", "back", "legs",
  "throw", "sprawl", "elbow", "kick", "catch", "inside", "late",
  "solve", "trap", "adapt", "timing", "grips", "score",
  "unread", "rhythm", "taunt", "straight", "kopunch", "calf", "early", "finish", "knee", "bodyTax", "kneeShot", "slam", "drain", "pull", "throwSub", "crucifix", "upStrike",
  "pin", "lock", "iron", "wade", "stepIn", "threat", "roll", "brawl", "sweep", "weight",
  "frame", "pop",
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
  const iq = { ...REAL_STYLES[f.id], ...IQ_STYLES[f.id] };
  if ((!iq.s && !iq.w && !iq.g) || !f.style || f.ctrl) return false;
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
