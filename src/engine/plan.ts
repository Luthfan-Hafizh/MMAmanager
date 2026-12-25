// Fight plans, built like a tactic in a football management game: a style to
// start from and a dozen instructions the corner can change between rounds.

import type { Attrs } from "../model/types";
import { groundScore, groupScore, styleOf, type AttrKey } from "../model/attributes";
import type { FighterStyle, GrappleStyle, StrikeStyle, StyleId, WrestleStyle } from "../data/fightstyles";
import { HUNTS } from "../data/matchups";
import { PLAN_TABLE } from "../data/plantable";
import { clamp } from "../core/util";
import { rangeDials, type RangeEdges } from "./range";

/**
 * The corner's words, about the opponent: "Take him down!" against a man, "Take her
 * down!" against a woman. The calls are written with "him"; women's fights swap it.
 */
export function forOpponent(text: string, sex: "M" | "F" | undefined): string {
  if (sex !== "F") return text;
  return text.replace(/\b(him|his)\b/g, "her").replace(/\b(Him|His)\b/g, "Her").replace(/\bhe\b/g, "she").replace(/\bHe\b/g, "She").replace(/\bhimself\b/g, "herself");
}

export type PlanStyle =
  | "balanced"
  | "boxer"
  | "pressure"
  | "counter"
  | "outfighter"
  | "kickboxer"
  | "muaythai"
  | "brawler"
  | "wrestleboxer"
  | "grinder"
  | "grappler"
  | "submission";

/** "mix" spreads the attacks so the opponent can't settle; "opening" goes wherever the defence isn't. */
export type Target = "head" | "balanced" | "body" | "legs" | "mix" | "opening";
export type TopMode = "gnp" | "balanced" | "control" | "subs";
export type BottomMode = "getup" | "balanced" | "guard";
export type DefMode = "normal" | "tdd" | "guard" | "move";

export interface FightPlan {
  style: PlanStyle;
  /** -2 slow and patient .. 2 relentless pace. */
  tempo: number;
  /** -2 safe volume .. 2 big power shots, taking risks. */
  risk: number;
  /** -2 long range .. 2 in the pocket. */
  range: number;
  /** -2 hands only .. 2 kick-heavy. */
  kicks: number;
  target: Target;
  /** -2 lead and press .. 2 wait and counter. */
  counter: number;
  /** 0 never .. 4 relentless. */
  takedowns: number;
  /** -2 avoid the clinch .. 2 seek it. */
  clinch: number;
  cage: boolean;
  top: TopMode;
  bottom: BottomMode;
  finish: boolean;
  defense: DefMode;
  /** Corner shouts only: lead with the jab, lift the shin on the kicks, get inside and stay there. */
  jab?: boolean;
  checkLegs?: boolean;
  inside?: boolean;
}

export const STYLE_NAMES: Record<PlanStyle, string> = {
  balanced: "Balanced",
  boxer: "Boxer",
  pressure: "Pressure fighter",
  counter: "Counter-striker",
  outfighter: "Out-fighter",
  kickboxer: "Kickboxer",
  muaythai: "Muay Thai",
  brawler: "Brawler",
  wrestleboxer: "Wrestle-boxer",
  grinder: "Grinder",
  grappler: "Grappler",
  submission: "Submission hunter",
};

export const STYLE_DESC: Record<PlanStyle, string> = {
  balanced: "Take what the fight gives: strike, mix in takedowns, adapt.",
  boxer: "Jab, move the head and win the pocket with the hands.",
  pressure: "Walk them down, cut off the cage and never let them breathe.",
  counter: "Let them come, make them miss and punish every entry.",
  outfighter: "Stay long, move, score and get out before they can answer.",
  kickboxer: "Long combinations finished with kicks to every level.",
  muaythai: "Chop the legs, kick the body and knee them in the clinch.",
  brawler: "Every punch thrown to end it. High risk, high reward.",
  wrestleboxer: "Strike to set up the shot, shoot to set up the strikes.",
  grinder: "Fence, clinch, take down, hold down. Win every minute.",
  grappler: "Get it to the floor and advance: pass, mount, back.",
  submission: "Hunt the neck and the limbs from anywhere.",
};

const BASE: FightPlan = {
  style: "balanced", tempo: 0, risk: 0, range: 0, kicks: 0, target: "balanced", counter: 0,
  takedowns: 2, clinch: 0, cage: false, top: "balanced", bottom: "balanced", finish: true, defense: "normal",
};

export const PRESETS: Record<PlanStyle, FightPlan> = {
  balanced: { ...BASE },
  boxer: { ...BASE, style: "boxer", range: 0, kicks: -2, counter: 0, takedowns: 0, clinch: -1, bottom: "getup", defense: "tdd" },
  pressure: { ...BASE, style: "pressure", tempo: 2, risk: 1, range: 1, kicks: -1, counter: -2, takedowns: 1, cage: true, bottom: "getup" },
  counter: { ...BASE, style: "counter", tempo: -1, risk: 0, range: -1, kicks: 0, counter: 2, takedowns: 1, clinch: -1, defense: "move", bottom: "getup" },
  outfighter: { ...BASE, style: "outfighter", tempo: 0, risk: -1, range: -2, kicks: 1, counter: 1, takedowns: 0, clinch: -2, defense: "move", bottom: "getup" },
  kickboxer: { ...BASE, style: "kickboxer", tempo: 1, range: -1, kicks: 2, target: "balanced", takedowns: 0, clinch: -1, defense: "tdd", bottom: "getup" },
  muaythai: { ...BASE, style: "muaythai", tempo: 1, risk: 1, range: 0, kicks: 2, target: "legs", takedowns: 0, clinch: 1, bottom: "getup", defense: "tdd" },
  brawler: { ...BASE, style: "brawler", tempo: 1, risk: 2, range: 2, kicks: -1, target: "head", counter: -1, takedowns: 0, clinch: 0, bottom: "getup" },
  wrestleboxer: { ...BASE, style: "wrestleboxer", tempo: 1, range: 0, kicks: -1, takedowns: 3, clinch: 1, cage: true, top: "gnp" },
  grinder: { ...BASE, style: "grinder", tempo: 1, risk: -1, range: 1, kicks: -2, takedowns: 4, clinch: 2, cage: true, top: "control" },
  grappler: { ...BASE, style: "grappler", tempo: 0, risk: -1, range: 0, kicks: -1, takedowns: 3, clinch: 1, top: "balanced", bottom: "guard" },
  submission: { ...BASE, style: "submission", tempo: 0, risk: 0, kicks: -1, takedowns: 3, clinch: 1, top: "subs", bottom: "guard" },
};

export function preset(style: PlanStyle): FightPlan {
  return { ...PRESETS[style] };
}

export const TAKEDOWN_TEXT = ["Never", "Rarely", "When open", "Often", "Relentless"];
export const SCALE_TEXT: Record<string, string[]> = {
  tempo: ["Very patient", "Patient", "Normal", "High", "Relentless"],
  risk: ["Very safe", "Safe", "Normal", "Power shots", "All-in"],
  range: ["Long range", "Outside", "Mixed", "Close", "In the pocket"],
  kicks: ["Hands only", "Mostly hands", "Mixed", "Kick often", "Kick-heavy"],
  counter: ["Lead always", "Lead", "Mixed", "Counter", "Counter only"],
  clinch: ["Avoid", "Break fast", "Neutral", "Welcome", "Seek it"],
};
export const TARGET_TEXT: Record<Target, string> = { head: "Head hunting", balanced: "All levels", body: "Body work", legs: "Attack the legs", mix: "Mix it up", opening: "Find the opening" };
export const TARGET_DESC: Record<Target, string> = {
  head: "Everything upstairs: the knockout, but easier to read.",
  balanced: "Take what is there.",
  body: "Drain the gas tank and bring the hands down.",
  legs: "Chop the legs: slows them down and takes the movement away.",
  mix: "Head, body and legs in turn: the defence can't settle on one.",
  opening: "Read the defence and hit what it leaves open.",
};
export const TOP_TEXT: Record<TopMode, string> = { gnp: "Ground and pound", balanced: "Balanced", control: "Hold position", subs: "Hunt submissions" };
export const BOTTOM_TEXT: Record<BottomMode, string> = { getup: "Get up at once", balanced: "Balanced", guard: "Work the guard" };
export const DEF_TEXT: Record<DefMode, string> = { normal: "Normal", tdd: "Stop the takedown", guard: "High guard", move: "Move and angle off" };

export function planName(p: FightPlan): string {
  return STYLE_NAMES[p.style];
}

/** The fighters' styles, when the plan is for real fighters (and not just their attributes). */
export interface PlanStyles {
  me?: FighterStyle;
  opp?: FighterStyle;
}

/**
 * How often each wrestling style wants to shoot, on the plan's 0-4 takedown dial. The
 * camp's plan meets it halfway: the attributes say what the fighter can do, the style
 * what they like to do. The chain wrestler never stops; the striker's sprawl never starts.
 */
export const STYLE_TD: Record<WrestleStyle, number> = {
  chain: 4, rider: 3.5, blast: 3, pounder: 2.5, grinder: 3, thrower: 2.5, clincher: 2.5,
  functional: 2.5, wrestleBoxer: 2.5, scrambler: 2, sprawl: 0,
  frontHead: 1, pacePusher: 4, kneeShot: 0.5, slam: 3, bodyLock: 2.5,
  timing: 2.5, grips: 2.5,
  escape: 2,
};

/**
 * How each striking style likes to fight, on the plan's dials. A camp's plan meets it with
 * what the attributes say (the style counts for more): a volume striker keeps the pace up,
 * a leg-kick sniper stays long and chops the legs, an elbow fighter wants it in the pocket.
 * The plain style has no way of its own.
 */
export type StrikeDials = Partial<Pick<FightPlan, "tempo" | "risk" | "range" | "kicks" | "counter" | "clinch" | "target" | "cage" | "defense">>;
export const STRIKE_DIALS: Record<StrikeStyle, StrikeDials> = {
  outBoxer: { tempo: 0, risk: -1, range: 0, kicks: -2, counter: 0, clinch: -1, defense: "move" },
  pressure: { tempo: 2, risk: 0, range: 1, kicks: -1, counter: -2, clinch: 0, target: "body", cage: true },
  counter: { tempo: -1, risk: 0, range: 0, kicks: -1, counter: 2, clinch: -1, defense: "move" },
  slugger: { tempo: 0, risk: 2, range: 1, kicks: -2, counter: -1, target: "head" },
  peekaboo: { tempo: 1, risk: 1, range: 2, kicks: -2, counter: 0, cage: true },
  boxerPuncher: { tempo: 0, risk: 1, range: 0, kicks: -2, counter: 0, clinch: -1 },
  dutch: { tempo: 1, risk: 0, range: 0, kicks: 1, counter: -1, target: "legs" },
  k1: { tempo: 1, risk: 0, range: 0, kicks: 1, counter: -1, target: "mix" },
  sniper: { tempo: 0, risk: -1, range: -2, kicks: 2, counter: 1, clinch: -2, target: "legs", defense: "move" },
  khao: { tempo: 1, risk: 0, range: 1, kicks: 1, counter: -1, clinch: 2, target: "body", cage: true },
  femur: { tempo: -1, risk: -1, range: -1, kicks: 2, counter: 1, clinch: 0 },
  tae: { tempo: 0, risk: 0, range: -2, kicks: 2, counter: 0, clinch: -2 },
  mat: { tempo: 1, risk: 1, range: 1, kicks: 0, counter: -1, target: "body", cage: true },
  sok: { tempo: 1, risk: 1, range: 2, kicks: -1, counter: -1, clinch: 1, cage: true },
  bouk: { tempo: 2, risk: 1, range: 1, kicks: 0, counter: -2, clinch: 1, cage: true },
  lak: { tempo: -1, risk: -1, range: 0, kicks: 1, counter: 2, clinch: 0 },
  nakmuay: { tempo: 1, risk: 0, range: 1, kicks: 1, counter: 0, clinch: 1, target: "mix" },
  kyokushin: { tempo: 1, risk: 0, range: 1, kicks: 1, counter: -1, target: "body", cage: true },
  point: { tempo: 0, risk: -1, range: -2, kicks: 1, counter: 1, clinch: -2, defense: "move" },
  flash: { tempo: 0, risk: 1, range: -1, kicks: 2, counter: 0, clinch: -1, target: "head" },
  sanda: { tempo: 0, risk: 0, range: -1, kicks: 1, counter: 1, clinch: 0 },
  volume: { tempo: 2, risk: -1, range: 0, kicks: 0, counter: -1, target: "mix" },
  brawler: { tempo: 1, risk: 2, range: 2, kicks: -1, counter: -1, target: "head", cage: true },
  basic: {},
  rangePocket: { tempo: 1, risk: 0, range: 0, kicks: 1, counter: 0, clinch: -1, target: "mix" },
  unorthodox: { tempo: 1, risk: 1, range: 0, kicks: 1, counter: 0, target: "mix" },
  rhythm: { tempo: 0, risk: 0, range: -1, kicks: 1, counter: 0, clinch: -1, target: "head", defense: "move" },
  showman: { tempo: -1, risk: 0, range: 0, kicks: -1, counter: 2, target: "head" },
  straight: { tempo: 0, risk: 0, range: -1, kicks: -1, counter: 0, clinch: -1, target: "head" },
  powerCounter: { tempo: -2, risk: 1, range: 0, kicks: 0, counter: 2, target: "head" },
  calfPressure: { tempo: 1, risk: 0, range: 1, kicks: 1, counter: -1, target: "legs", cage: true },
  fastStart: { tempo: 2, risk: 1, range: 1, kicks: 0, counter: -2, target: "head" },
  finisher: { tempo: 1, risk: 1, range: 1, kicks: -1, counter: -1, target: "head", cage: true },
  feint: { tempo: 0, risk: 1, range: 0, kicks: -1, counter: 0, target: "head" },
  late: { tempo: 0, risk: -1, counter: 0 },
  bodySnatcher: { tempo: 1, risk: 0, range: 1, kicks: 0, counter: -1, target: "body" },
  shell: { tempo: -1, risk: -1, range: 0, kicks: -2, counter: 2, clinch: -1, defense: "move" },
  adaptive: { tempo: 0, risk: -1, range: 0, kicks: -1, counter: 1, target: "opening" },
  longShort: { tempo: 0, risk: 0, range: 0, kicks: 1, counter: 0, clinch: -1, target: "mix" },
  distance: { tempo: -1, risk: -1, range: -2, kicks: 1, counter: 2, clinch: -2, defense: "move" },
};

/** The style's share when its way of fighting meets what the attributes say. */
const STYLE_SHARE = 0.65;

/** A plan with the striking style's way of fighting worked in. */
export function withStrikeStyle(p: FightPlan, s: StrikeStyle): FightPlan {
  const d = STRIKE_DIALS[s];
  const q = { ...p };
  const mix = (a: number, b: number | undefined) => (b === undefined ? a : clamp(Math.round((1 - STYLE_SHARE) * a + STYLE_SHARE * b), -2, 2));
  q.tempo = mix(q.tempo, d.tempo);
  q.risk = mix(q.risk, d.risk);
  q.range = mix(q.range, d.range);
  q.kicks = mix(q.kicks, d.kicks);
  q.counter = mix(q.counter, d.counter);
  q.clinch = mix(q.clinch, d.clinch);
  if (d.target) q.target = d.target;
  if (d.cage !== undefined) q.cage = d.cage;
  if (d.defense && q.defense === "normal") q.defense = d.defense;
  return q;
}

/** What a grappling style does on top, and underneath, when the plan is the fighter's own. */
export const STYLE_TOP: Record<GrappleStyle, TopMode> = {
  subHunter: "subs", guard: "subs", legLocker: "subs", backTaker: "balanced", passer: "balanced",
  catchWrestler: "balanced", positional: "control", getup: "balanced", smother: "control",
  sweeper: "balanced", guillotine: "subs", elbows: "gnp", strategic: "balanced",
  judoFinisher: "subs", guardPuller: "subs", crucifix: "gnp", guardStriker: "balanced",
  standup: "balanced",
};
export const STYLE_BOTTOM: Record<GrappleStyle, BottomMode> = {
  subHunter: "guard", guard: "guard", legLocker: "guard", backTaker: "balanced", passer: "balanced",
  catchWrestler: "balanced", positional: "balanced", getup: "getup", smother: "balanced",
  sweeper: "balanced", guillotine: "guard", elbows: "balanced", strategic: "balanced",
  judoFinisher: "balanced", guardPuller: "guard", crucifix: "balanced", guardStriker: "guard",
  standup: "getup",
};

/** The top and bottom game a fighter's styles call for: the plan's ground dials as they would set them. */
export function styleGround(st: FighterStyle, me: Attrs): { top: TopMode; bottom: BottomMode } {
  let top = STYLE_TOP[st.g];
  // A hunter without the skills to finish holds instead; a ground-and-pounder's neutral top game hits.
  if (top === "subs" && me.subs < 13) top = "balanced";
  // A ground-and-pounder pounds, whatever else the grappling style likes to do on top.
  if (st.w === "pounder" && top !== "subs") top = "gnp";
  if (top === "balanced" && st.w === "rider" && st.g !== "passer" && st.g !== "backTaker") top = "control";
  if (top === "balanced" && st.g === "getup" && me.groundStrikes >= 12) top = "gnp";
  if (top === "balanced" && me.groundStrikes >= 15 && me.groundStrikes > me.subs + 1) top = "gnp";
  let bottom = STYLE_BOTTOM[st.g];
  if (bottom === "balanced" && (st.w === "sprawl" || st.w === "escape")) bottom = "getup";
  return { top, bottom };
}

/**
 * A fighter's own plan, before any opponent: the preset for how they fight, set by their styles.
 * On Hard a camp starts here and the rest is up to you.
 */
export function stylePlan(me: Attrs, st?: FighterStyle): FightPlan {
  // Ground and pound is for the mat: being good at it makes nobody a stand-up striker.
  const tag = styleOf({ ...me, groundStrikes: (me.boxing + me.kicks + me.power) / 3 });
  let style: PlanStyle;
  switch (tag) {
    case "Boxer": style = "boxer"; break;
    case "Kickboxer": style = "kickboxer"; break;
    case "Muay Thai": style = "muaythai"; break;
    case "Pressure striker": style = "pressure"; break;
    case "Counter striker": style = "counter"; break;
    case "Brawler": style = "brawler"; break;
    case "Wrestle-boxer": style = "wrestleboxer"; break;
    case "Wrestler": style = "grinder"; break;
    case "Grappler": style = "grappler"; break;
    case "Submission specialist": style = "submission"; break;
    default: style = "balanced";
  }
  const p = st ? withStrikeStyle(preset(style), st.s) : preset(style);
  if (st) p.takedowns = clamp(Math.round((p.takedowns + STYLE_TD[st.w]) / 2), 0, 4);
  return p;
}

/**
 * The plan a fighter's own camp would pick against this opponent. With the range
 * edges (engine/range.ts) the camp picks the range where the styles and the reach
 * favour them; without, the reach alone decides. With the fighters' styles, the
 * wrestling style sets how often they shoot and the grappling style what they do on
 * the mat: Belal Muhammad's camp plans to hold position, Charles Oliveira's to hunt.
 */
export function suggestPlan(me: Attrs, opp: Attrs, reachDiff: number, edges?: RangeEdges, styles?: PlanStyles): FightPlan {
  const myS = groupScore(me, "striking");
  const myG = groundScore(me);
  const opS = groupScore(opp, "striking");
  const opG = groundScore(opp);
  const myWrest = (me.takedowns + me.clinchControl + me.topControl) / 3;
  const opTdd = opp.tdd;
  const st = styles?.me;
  const p = stylePlan(me, st);
  // Matchup adjustments, as a camp would make them.
  const grapplingEdge = myWrest - opTdd;
  const strikingEdge = myS - opS;
  if (grapplingEdge > 2 && strikingEdge < 1) p.takedowns = clamp(p.takedowns + 1, 0, 4);
  if (grapplingEdge < -2.5 && p.takedowns > 1) p.takedowns -= 1;
  if (strikingEdge < -2 && myG > opG + 1.5) p.takedowns = clamp(p.takedowns + 1, 0, 4);
  if (opG > myG + 2) {
    p.defense = "tdd";
    p.bottom = me.bottomGame > 13 ? "balanced" : "getup";
    if (p.clinch > -1) p.clinch -= 1;
  }
  if (st) {
    const g = styleGround(st, me);
    p.top = g.top;
    // A guard player stays a guard player; anyone else gets up against a better grappler.
    p.bottom = g.bottom === "guard" || !(opG > myG + 2) ? g.bottom : "getup";
  }
  if (edges) {
    // Fight where the edge is: long with the reach and the teep, inside with the elbows.
    const d = rangeDials(edges, p.range, p.clinch);
    p.range = d.range;
    p.clinch = d.clinch;
  } else {
    if (reachDiff >= 3 && p.range > -1 && myS >= opS - 1) p.range -= 1;
    if (reachDiff <= -3 && p.range < 2) p.range += 1;
  }
  if (opp.power > 15 && opp.boxing > 14) p.defense = p.defense === "tdd" ? "tdd" : "guard";
  if (opp.cardio < 10 && me.cardio > 13) p.tempo = clamp(p.tempo + 1, -2, 2);
  if (me.cardio < 10) p.tempo = clamp(p.tempo - 1, -2, 2);
  if (opp.chin < 10 && me.power > 13) p.risk = clamp(p.risk + 1, -2, 2);
  if (opp.kicks > 15 && opp.boxing < 12) p.range = clamp(p.range + 1, -2, 2);
  // Go after the weak spot, as a camp would after watching the film.
  if (p.target === "balanced") {
    if (me.kicks >= 13 && opp.toughness < 11 && opp.footwork < 13) p.target = "legs";
    else if (opp.cardio < 10 && (me.boxing >= 12 || me.kicks >= 13)) p.target = "body";
    else if (opp.chin < 9 && me.power >= 13) p.target = "head";
    else if (me.fightIQ >= 15) p.target = "opening";
  }
  if (!st) {
    if (me.subs > 15 && myG > opG) p.top = "subs";
    else if (me.groundStrikes > 15) p.top = "gnp";
  }
  if (st && styles?.opp) {
    // What the measured table says works for this pair of styles, kind by kind.
    const op = styles.opp;
    // A camp sends only a fighter who can finish after the submissions, and never a positional
    // grappler: holding position is the style (Merab, Arman, Umar all have the subs and don't).
    const finisher = me.subs >= 13 && st.g !== "positional";
    for (const t of [PLAN_TABLE[`${st.s}>${op.s}`], PLAN_TABLE[`${st.w}>${op.w}`], PLAN_TABLE[`${st.g}>${op.g}`]]) {
      if (t) tweakPlan(p, finisher || t.top !== "subs" ? t : { ...t, top: undefined });
    }
    // The film study: go after the weak spot the styles hunt, cover the one theirs hunt.
    for (const h of huntsOn(st, opp).slice(0, 2)) if (h.attr !== "subDef" || finisher) huntWith(p, h.style, h.attr);
    for (const h of huntsOn(op, me).slice(0, 2)) coverFrom(p, h.style, h.attr);
  }
  return p;
}

/** A change to a plan: numbers move a dial by that much, the rest set it. */
export interface PlanTweak {
  tempo?: number;
  risk?: number;
  range?: number;
  kicks?: number;
  counter?: number;
  clinch?: number;
  takedowns?: number;
  target?: Target;
  top?: TopMode;
  bottom?: BottomMode;
  defense?: DefMode;
  cage?: boolean;
  jab?: boolean;
  checkLegs?: boolean;
  inside?: boolean;
}

/** A plan with a tweak applied, in place. */
export function tweakPlan(p: FightPlan, t: PlanTweak): FightPlan {
  for (const k of ["tempo", "risk", "range", "kicks", "counter", "clinch"] as const) if (t[k]) p[k] = clamp(p[k] + t[k]!, -2, 2);
  if (t.takedowns) p.takedowns = clamp(p.takedowns + t.takedowns, 0, 4);
  if (t.target) p.target = t.target;
  if (t.top) p.top = t.top;
  if (t.bottom) p.bottom = t.bottom;
  if (t.defense) p.defense = t.defense;
  if (t.cage !== undefined) p.cage = t.cage;
  if (t.jab !== undefined) p.jab = t.jab;
  if (t.checkLegs !== undefined) p.checkLegs = t.checkLegs;
  if (t.inside !== undefined) p.inside = t.inside;
  return p;
}

/** How weak an attribute is to a camp watching the film: nothing above 10, all of it at 4. */
export function weakness(v: number): number {
  return clamp((10.5 - v) / 6.5, 0, 1);
}

/** A weak spot one side's styles go after in the other: the worst first. */
export interface HuntOn {
  style: StyleId;
  attr: AttrKey;
  how: string;
  /** 0..1, how weak the attribute is. */
  w: number;
}

/** The weak spots a fighter's three styles hunt in the opponent's attributes, the worst first. */
export function huntsOn(styles: FighterStyle, victim: Attrs): HuntOn[] {
  const out: HuntOn[] = [];
  for (const id of [styles.s, styles.w, styles.g] as StyleId[]) {
    for (const h of HUNTS[id] ?? []) {
      const w = weakness(victim[h.attr]);
      if (w > 0) out.push({ style: id, attr: h.attr, how: h.how, w });
    }
  }
  return out.sort((a, b) => b.w - a.w);
}

const up = (v: number, by = 1) => clamp(v + by, -2, 2);

/** The camp goes after a weak spot with the style that hunts it. */
function huntWith(p: FightPlan, style: StyleId, attr: AttrKey): void {
  const free = p.target === "balanced" || p.target === "mix";
  switch (attr) {
    case "tdd": p.takedowns = clamp(p.takedowns + 1, 0, 4); break;
    case "footwork":
      if (style === "pressure") p.cage = true;
      else if (style === "sok") p.inside = true;
      else if (style === "sniper") p.target = "legs";
      else p.jab = true;
      break;
    case "cardio": p.tempo = up(p.tempo); if (free && style !== "volume") p.target = "body"; break;
    case "chin": p.risk = up(p.risk); if (free) p.target = "head"; break;
    case "toughness": if (free || p.target === "opening") p.target = style === "dutch" ? "legs" : "body"; break;
    case "clinchControl": p.clinch = up(p.clinch); if (style === "grinder" || style === "clincher") p.cage = true; break;
    case "strikeDef": if (free) p.target = "head"; break;
    case "fightIQ":
    case "kicks": p.counter = up(p.counter); break;
    case "speed": p.tempo = up(p.tempo); break;
    case "takedowns": if (p.defense === "normal") p.defense = "tdd"; break;
    case "bottomGame":
      p.takedowns = clamp(p.takedowns + 1, 0, 4);
      p.top = style === "pounder" ? "gnp" : style === "passer" ? "balanced" : "control";
      break;
    case "subDef": p.top = "subs"; break;
    default: break;
  }
}

/** The camp covers a weak spot the opponent's style hunts. */
function coverFrom(p: FightPlan, style: StyleId, attr: AttrKey): void {
  switch (attr) {
    case "tdd": p.defense = "tdd"; p.clinch = Math.min(p.clinch, 0); break;
    case "footwork":
      if (style === "sok") { p.clinch = Math.min(p.clinch, -1); p.range = up(p.range, -1); }
      else if (style === "sniper") { p.checkLegs = true; p.range = up(p.range); }
      else if (style === "outBoxer") p.range = up(p.range);
      else p.counter = up(p.counter);
      break;
    case "cardio": p.tempo = up(p.tempo, -1); break;
    case "chin": if (p.defense !== "tdd") p.defense = "guard"; p.risk = up(p.risk, -1); break;
    case "toughness": if (style === "dutch") p.checkLegs = true; else p.range = up(p.range); break;
    case "clinchControl": p.clinch = up(p.clinch, -2); break;
    case "strikeDef": if (p.defense !== "tdd") p.defense = "guard"; break;
    case "fightIQ": p.jab = true; p.risk = up(p.risk, -1); break;
    case "kicks": p.kicks = up(p.kicks, -1); break;
    case "speed": p.counter = up(p.counter); break;
    case "takedowns": p.takedowns = Math.max(0, p.takedowns - 1); break;
    case "scrambles": if (style === "backTaker" && p.bottom === "getup") p.bottom = "balanced"; else if (style === "scrambler") p.top = "control"; break;
    case "bottomGame": p.defense = "tdd"; p.bottom = "getup"; break;
    case "subDef": p.bottom = "getup"; if (style === "guard") p.top = "control"; break;
    default: break;
  }
}

/** The engine's view of a plan. */
export interface Dials {
  tempo: number;
  risk: number;
  rangePref: number; // -1 long .. 1 close
  kickShare: number;
  targetHead: number;
  targetBody: number;
  targetLegs: number;
  counter: number; // 0..1
  tdRate: number;
  clinchRate: number;
  cage: number;
  topGnp: number;
  topPass: number;
  topSub: number;
  topHold: number;
  botUp: number;
  botSub: number;
  botSweep: number;
  /** Told to get up: how much of the danger on the way (the neck, the back, a trapped arm) is left. */
  botRisk: number;
  /** How much of the time underneath goes into work: told to get up, the fighter never stops moving, and pays for it in breath. */
  botWork: number;
  finish: boolean;
  defTdd: number;
  defGuard: number;
  defMove: number;
  /** Spread the attacks so the defence can't settle. */
  mix: boolean;
  /** Hit whatever the defence leaves open. */
  exploit: boolean;
  jab: boolean;
  checkLegs: boolean;
  /** Told to get inside: commits to the entry and throws the short shots in close. */
  inside: boolean;
}

const TD_RATE = [0, 0.13, 0.4, 0.78, 1.25];

export function dialsOf(p: FightPlan): Dials {
  const target = p.target;
  return {
    tempo: 1 + 0.13 * p.tempo,
    risk: p.risk,
    rangePref: p.range / 2,
    kickShare: clamp(0.27 + 0.11 * p.kicks, 0.03, 0.55),
    targetHead: target === "head" ? 1.35 : target === "balanced" || target === "opening" ? 1 : target === "mix" ? 0.86 : 0.85,
    targetBody: target === "body" ? 2.0 : target === "balanced" || target === "opening" ? 1 : target === "mix" ? 1.3 : 0.8,
    targetLegs: target === "legs" ? 2.1 : target === "balanced" || target === "opening" ? 1 : target === "mix" ? 1.35 : 0.7,
    counter: clamp(0.5 + p.counter * 0.22, 0.05, 0.95),
    tdRate: TD_RATE[clamp(Math.round(p.takedowns), 0, 4)],
    clinchRate: clamp(0.5 + 0.3 * p.clinch, 0.05, 1.3),
    cage: p.cage ? 1 : 0,
    topGnp: p.top === "gnp" ? 1.7 : p.top === "subs" ? 0.7 : 1,
    topPass: p.top === "control" ? 0.8 : p.top === "subs" ? 1.3 : 1,
    topSub: p.top === "subs" ? 2.4 : p.top === "gnp" ? 0.6 : p.top === "control" ? 0.4 : 1,
    topHold: p.top === "control" ? 1.7 : p.top === "gnp" ? 0.7 : 1,
    botUp: p.bottom === "getup" ? 1.8 : p.bottom === "guard" ? 0.45 : 1,
    // "Get up at once" means it: no submission from underneath, no guard pulls, hardly a sweep, and
    // the neck and the back looked after on the way. Everything goes into standing up.
    botSub: p.bottom === "guard" ? 2.2 : p.bottom === "getup" ? 0 : 1,
    botSweep: p.bottom === "guard" ? 1.5 : p.bottom === "getup" ? 0.5 : 1,
    botRisk: p.bottom === "getup" ? 0.65 : 1,
    botWork: p.bottom === "getup" ? 1.25 : 1,
    finish: p.finish,
    defTdd: p.defense === "tdd" ? 1 : 0,
    defGuard: p.defense === "guard" ? 1 : 0,
    defMove: p.defense === "move" ? 1 : 0,
    mix: target === "mix",
    exploit: target === "opening",
    jab: !!p.jab,
    checkLegs: !!p.checkLegs,
    inside: !!p.inside,
  };
}

/** Corner shouts: instructions for the rest of the round, one from each group. */
export type Shout =
  | "push" | "calm"
  | "head" | "body" | "legs" | "mix" | "opening"
  | "jab" | "inside" | "pressure" | "circle" | "counter" | "clinch"
  | "takedown" | "stand" | "getup" | "control" | "gnp" | "subs"
  | "power" | "finish" | "defend" | "check";

export type ShoutGroup = "pace" | "target" | "range" | "ground" | "risk";

export const SHOUT_GROUPS: { id: ShoutGroup; label: string }[] = [
  { id: "pace", label: "Pace" },
  { id: "target", label: "Target" },
  { id: "range", label: "Range" },
  { id: "ground", label: "Grappling" },
  { id: "risk", label: "Risk and defence" },
];

export const SHOUTS: { id: Shout; group: ShoutGroup; label: string; desc: string }[] = [
  { id: "push", group: "pace", label: "Push the pace!", desc: "More output and pressure for the rest of the round. Costs gas." },
  { id: "calm", group: "pace", label: "Slow down, breathe", desc: "Lower the pace, pick the shots, save the gas tank." },
  { id: "head", group: "target", label: "Head hunting", desc: "Everything upstairs: looking for the knockout." },
  { id: "body", group: "target", label: "Go to the body", desc: "Body shots drain the gas tank and bring the hands down." },
  { id: "legs", group: "target", label: "Chop the legs", desc: "Low kicks: slow them down and take the movement away." },
  { id: "mix", group: "target", label: "Mix it up", desc: "Head, body, legs in turn: the defence can't settle on one." },
  { id: "opening", group: "target", label: "Find the opening", desc: "Read the defence and hit whatever it leaves open." },
  { id: "jab", group: "range", label: "Use the jab, stay long", desc: "Long range, jab first, take no risks." },
  { id: "inside", group: "range", label: "Get inside!", desc: "Slip the jab, close the distance and work in the pocket: elbows, uppercuts, short hooks. Long arms get jammed in there." },
  { id: "pressure", group: "range", label: "Walk him down", desc: "Close the distance, cut off the cage, pin him on the fence." },
  { id: "circle", group: "range", label: "Circle off the fence", desc: "Move, take angles, don't get pinned." },
  { id: "counter", group: "range", label: "Make him miss, counter", desc: "Let him lead and punish the misses." },
  { id: "clinch", group: "range", label: "Tie him up", desc: "Clinch to slow the fight down or to recover." },
  { id: "takedown", group: "ground", label: "Take him down!", desc: "Shoot often." },
  { id: "stand", group: "ground", label: "Keep it standing", desc: "No shooting: defend the takedown and get up." },
  { id: "getup", group: "ground", label: "Get up now!", desc: "Off the back at once, whatever it costs." },
  { id: "control", group: "ground", label: "Hold him down", desc: "On top: keep the position and bank the round." },
  { id: "gnp", group: "ground", label: "Ground and pound", desc: "On top: posture up and punish." },
  { id: "subs", group: "ground", label: "Hunt the submission", desc: "Attack the neck and the arms from anywhere." },
  { id: "power", group: "risk", label: "Load up", desc: "Power shots: more damage, less accuracy." },
  { id: "finish", group: "risk", label: "Finish it!", desc: "All-in to end it now." },
  { id: "defend", group: "risk", label: "Hands up, survive", desc: "Defence first: high guard, safe shots." },
  { id: "check", group: "risk", label: "Check the kicks", desc: "Lift the shin: leg kicks hurt the kicker. Leaves a little less upstairs." },
];

export const SHOUT_BY_ID = Object.fromEntries(SHOUTS.map((s) => [s.id, s])) as Record<Shout, (typeof SHOUTS)[number]>;

export function applyShout(p: FightPlan, s: Shout): FightPlan {
  const q = { ...p };
  switch (s) {
    case "push": q.tempo = clamp(q.tempo + 2, -2, 2); q.counter = clamp(q.counter - 1, -2, 2); break;
    case "calm": q.tempo = clamp(q.tempo - 2, -2, 2); q.risk = clamp(q.risk - 1, -2, 2); break;
    case "head": q.target = "head"; break;
    case "body": q.target = "body"; break;
    case "legs": q.target = "legs"; q.kicks = clamp(q.kicks + 1, -2, 2); break;
    case "mix": q.target = "mix"; break;
    case "opening": q.target = "opening"; break;
    case "jab": q.range = -2; q.risk = clamp(q.risk - 1, -2, 2); q.jab = true; q.clinch = Math.min(q.clinch, -1); break;
    case "inside": q.range = 2; q.counter = clamp(q.counter - 1, -2, 2); q.inside = true; q.clinch = Math.max(q.clinch, 0); break;
    case "pressure": q.range = clamp(q.range + 1, -2, 2); q.cage = true; q.tempo = clamp(q.tempo + 1, -2, 2); q.counter = clamp(q.counter - 1, -2, 2); break;
    case "circle": q.defense = "move"; q.range = clamp(q.range - 1, -2, 2); q.cage = false; break;
    case "counter": q.counter = 2; q.tempo = clamp(q.tempo - 1, -2, 2); break;
    case "clinch": q.clinch = 2; break;
    case "takedown": q.takedowns = 4; break;
    case "stand": q.takedowns = 0; q.bottom = "getup"; q.defense = "tdd"; break;
    case "getup": q.bottom = "getup"; break;
    case "control": q.top = "control"; break;
    case "gnp": q.top = "gnp"; break;
    case "subs": q.top = "subs"; q.bottom = "guard"; break;
    case "power": q.risk = 2; break;
    case "finish": q.risk = 2; q.tempo = 2; q.finish = true; q.counter = -2; break;
    case "defend": q.defense = "guard"; q.risk = -2; q.tempo = clamp(q.tempo - 1, -2, 2); q.clinch = 1; break;
    case "check": q.checkLegs = true; break;
  }
  return q;
}

/** Every active shout on top of the plan, in group order. */
export function applyShouts(p: FightPlan, shouts: Partial<Record<ShoutGroup, Shout>>): FightPlan {
  let q = p;
  for (const g of SHOUT_GROUPS) {
    const sh = shouts[g.id];
    if (sh) q = applyShout(q, sh);
  }
  return q;
}
