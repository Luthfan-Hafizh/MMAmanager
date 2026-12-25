// The fight engine. A fight is played exchange by exchange: on the feet at range
// or against the fence, in the clinch, and on the ground position by position.
// Damage is kept for the head, body and legs; stamina drains with work and body
// shots; knockdowns, referee stoppages, submissions and cuts end fights; three
// judges score every round on the ten-point must system.
//
// Two random streams: `rng` decides everything that happens, `crng` only picks
// commentary wording, so the text never changes a result.

import { Rng } from "../core/rng";
import { clamp, withA } from "../core/util";
import type { AttrKey } from "../model/attributes";
import { ATTRS, ovrOf } from "../model/attributes";
import type { BoutResult, Drill, Fighter, FightLogLine, Method, RoundStat, FightShape } from "../model/types";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import type { TechId } from "../data/techniques";
import { SUB_NAMES } from "../data/techniques";
import { BOTH, PLAIN_WAYS, signatureOf, waysOf, type BlowFamily, type Signature, type Ways } from "./ways";
import { applyShouts, dialsOf, forOpponent, suggestPlan, weakness, SHOUT_BY_ID, type Dials, type FightPlan, type Shout, type ShoutGroup } from "./plan";
import { signatureFlags, type SignatureFlags } from "../world/traits";
import { fitMods, fitOf, TELLS, type PlanFactor } from "./planfit";
import { adjustRate, counterHold, countersOn, withPick, fightStyle, masteryCurve, traitsOf, withCounters } from "../world/fightstyle";
import { FIGHT_STYLES, type StyleId, type Traits } from "../data/fightstyles";
import { HUNTS, WEAK_WORD, withAnswer, type Counter } from "../data/matchups";
import { BACK_ELBOW, CLINCH_STRIKES, GROUND_STRIKES, STRIKE_LIST, STRIKES, WHEEL_KICK, type StrikeDef, type StrikeId, type Zone } from "./strikes";
import {
  LONG_WEAPONS, RANGE_K, SHORT_WEAPONS, STANDING, WANT, bestRange, closerWins, distanceScore, rangeEdges, rangeProfile, rangeSide, stopChance,
  type RangeEdges, type RangeProfile, type RangeSide,
} from "./range";

export interface Condition {
  rust: number; // 0..1, ring rust
  cut: number; // 0..1, weight cut drain
  injury: number; // 0..1, carried into the fight
  prep: number; // -1..1, camp preparation
  home: boolean;
  shortNotice: boolean;
  /** Days' notice for a fighter who stepped in. */
  notice?: number;
  /** The size gap on the night, -1..1, when someone fights outside their division. */
  size?: number;
  /** Where an injury a fighter carries into the fight is: it hurts what that part does. */
  injuryArea?: string;
  /** Partners in camp who fought like the opponent: that part of his game is no surprise. */
  drill?: Drill;
  /** How much of the camp they were there for, 0..1: all of it when left out. */
  drilled?: number;
  /** Yesterday's fight in a tournament, still in the legs, 0..0.35 (world/championships.ts). */
  tired?: number;
  /** The corner's way with a fighter between rounds, -1..1: a private head coach's Motivation (career/staff.ts). */
  lift?: number;
  /** The minute's breathing and ice, -0.4..0.4: an S&C coach of your own in the corner, by their Recovery. */
  breath?: number;
  /** A hot night in the open air, 0..1 after the camp's answer (career/weather.ts): the gas tank drains faster and refills slower. */
  heat?: number;
  /** Rain on an open-air canvas, 0..1 after the camp's answer: the standing leg goes on a kick, and takedowns finish easier on this fighter. */
  wet?: number;
}

/**
 * What a camp's partners copied: the opponent's own weapons in that part of the fight,
 * which come as no surprise. Only what he does with them is blunted, so it pays to
 * drill what he actually relies on.
 */
const DRILLED: Record<Drill, ReadonlySet<AttrKey>> = {
  strike: new Set<AttrKey>(["boxing", "kicks", "power", "counters"]),
  grapple: new Set<AttrKey>(["takedowns", "clinchControl", "topControl", "passing", "subs", "groundStrikes", "scrambles"]),
};
/** How much is taken off: a little more on the mat, where less of a fight is spent. */
export const DRILL_BLUNT: Record<Drill, number> = { strike: 0.94, grapple: 0.93 };
/** Seconds from the start of a round to the first exchange (the walk to the centre). */
const MEET_SEC = 4;

/** How a short camp tells: 1 with a day's notice, 0 with three weeks. */
const snHurt = (days?: number) => 1 - clamp(days ?? 21, 0, 21) / 21;

export interface FightInput {
  a: Fighter;
  b: Fighter;
  planA?: FightPlan;
  planB?: FightPlan;
  condA?: Partial<Condition>;
  condB?: Partial<Condition>;
  rounds: number;
  roundSec: number;
  div: DivisionId;
  title?: boolean;
  seed: number;
  log?: boolean;
  /** 0 amateur .. 5 the UFC: lower levels are sloppier and finish more. */
  tier?: number;
  /** Amateur rules: shin guards, no elbows to the head, three rounds of three minutes. */
  amateur?: boolean;
  /**
   * A tournament bout, where someone has to go through (IMMAF's championships): a draw
   * after the scheduled rounds goes to an extra round, and that round decides it.
   */
  overtime?: boolean;
  /** AI corners adjust plans between rounds. Off for a side the player corners. */
  aiCorner?: [boolean, boolean];
  /**
   * The sides fighting to a game plan the player set. "Never" on the takedowns is kept there: no
   * corner, instinct or opening shoots for them. Only the player's own call does.
   */
  own?: [boolean, boolean];
  /** An open-air night's weather (career/weather.ts), for the commentary: the conditions themselves come in each side's Condition. */
  weather?: { sky: "heat" | "rain"; temp: number };
  /**
   * The night's named officials (world/officials.ts): the referee's habits (stop -1 late .. 1 early,
   * stand -1 patient .. 1 quick) and the three judges, whose lean is added to the year's.
   */
  officials?: { ref: { name: string; stop: number; stand: number }; judges: { lean: number; noise: number; vol: number; home: number }[] };
  /** The chance A wins before the bell (the closing line), for the live chance to win. */
  prior?: number;
  /** Where the judges lean this year (world/history.ts): above zero control counts more, below damage. */
  lean?: number;
  /**
   * The game plan read against the opponent (engine/planfit.ts), side by side: how much it
   * counts (0 or missing: not at all, as in the world's own fights) and how much of the good
   * is lost because the opponent prepared for it. Set for fights a player is part of.
   */
  fit?: [FitSide, FitSide];
  /** How many times the two have fought before: a thinking fighter remembers, and starts the rematch with reads. */
  met?: number;
  /**
   * How new each side finds the other (world/results.ts familiarity): a rare style never seen
   * before, from partners, on tape or in the cage, and a stance not often faced. 0 known .. 1 new.
   */
  fam?: [Fam, Fam];
  /** A style each side picked for this fight in camp (world/fightstyle.ts withPick). */
  picks?: [StyleId | undefined, StyleId | undefined];
}

export interface Fam {
  /** How much the opponent's styles surprise this fighter. */
  style: number;
  /** How unfamiliar the opponent's stance is. */
  stance: number;
}

export interface FitSide {
  k: number;
  blunt?: number;
  /** The camp watched the tape: the opponent's habits count (off for the world's AI camps). */
  tells?: boolean;
}

/**
 * The live chance to win: a logistic model over `FightSim.winFeatures`, fitted on 160,000
 * moments of 4,000 simulated fights. The pre-fight line counts for less as the fight goes
 * on and the cards for more; the round under way, head and body damage, the gas tanks,
 * a stunned fighter and who is on top do the rest (a knockdown shows through the damage,
 * the stun and the round). Each tenth of predicted chance lands within about two points
 * of how often it happened; log loss 0.408 against 0.599 for the line alone, 0.240 in
 * the last third of fights.
 */
/**
 * Judging. Each judge leans somewhere: to damage (the default), to volume (strikes landed
 * counted more than how hard they landed) or to grappling (takedowns and control), and
 * some are swayed by a home crowd more than others. `home` is what a home crowd is worth
 * on a card, in the scorer's units (about a hard strike), at a judge's average sway.
 * Real fights (scripts/measure-home.mjs, the Wikipedia record tables): outside the United
 * States the home fighter won 61% of 200 fights and 66% of 82 decisions, matchmaking
 * included; inside it 42% of 536, where the visitors who made it are the better fighters.
 * Tuned so identical fighters give the home one about 55%, most of it on the cards.
 *
 * `sd` is how far apart two judges can see the same round, and `ten8` how readily a round goes
 * 10-8. Real fights (scripts/measure-cards.mjs): of the UFC's 2,189 three-round decisions since
 * 2018, 78.3% were unanimous, 18.5% split and 1.6% by majority, 1.6% were draws; the three cards
 * differed in 58.6%, and a judge scored 4.8% of rounds 10-8. The world's own UFC: 78.3%, 18.5%,
 * 1.6% and 1.5%, 57.3%, and 4.3%.
 */
export const JUDGING = { home: 2.2, vol: 0.75, sd: 1.5, ten8: 0.5 };

/**
 * How much a fighter's form moves: `night` from one fight to the next (an inconsistent fighter
 * more), `round` from one round to the next, so a fight swings as real ones do. Half the judges'
 * cards over three rounds are 29-28 (52% in the UFC since 2018) and 38% are 30-27 (36%); with
 * the form set for the whole night it was 41% and 41%.
 */
const FORM = { night: 0.055, round: 0.1 };

/** What an empty tank still has in it, by heart; what being hurt costs, by composure; what heart finds in the last round when behind. */
const HEART_LOW = 0.16;
const CALM_HURT = 0.36;
const DIG_DEEP = 0.07;
const CALM_BEHIND = 0.12;
/**
 * What knowing a technique is worth. Technique finds the target (each level of it, working, sharp and
 * second nature, lands more often) far more than it hits harder: the weight behind a shot is the
 * fighter's own. And a move you throw yourself is a move you see coming, so the same knowledge
 * defends. A fighter who knows everything wins more exchanges, not twice the knockouts. About 1 in all
 * for the moves most pros know, at the level they know them.
 */
const RAW_HIT = 0.945;
const KNOWN_HIT = 0.02;
/**
 * The edges in a strike multiply, and a fighter who has them all (the plan, the style, the range, a
 * mastered shot) would land nine in ten. Nobody does for long: past `from` each edge is worth less,
 * and no more than `from + room` ever lands. A round of twenty clean shots at 75% is a great one.
 */
export const LAND_TOP = { from: 0.6, room: 0.25 };
/** `p` with its top taken off: the same under `from`, closing on `from + room` above it. */
const topOff = (p: number, c: { from: number; room: number }) => (p <= c.from ? p : c.from + c.room * (1 - Math.exp((c.from - p) / c.room)));
/**
 * Under a fighter who punches down, the arms come up: for every head shot thrown on the ground this
 * many more only find gloves and elbows. They are counted as thrown and do nothing else, so the fight
 * is the same with or without them. With them about two in three land there, as in the UFC (its own
 * article on expected accuracy, February 2025: 66% for somebody who throws mostly on the ground, 93%
 * for the body there, 33% for the head at distance).
 */
const ARMS = 0.3;
/**
 * Whoever hunts submissions knows them from the other side too: against one of their own kind the
 * openings are fewer (`tries`) and the grips are fought sooner (`taps`). Two specialists end it that
 * way a third of the time in the UFC, not half. `at` is an ordinary UFC fighter's own hunting.
 */
export const SUB_WISE = { tries: 1.4, taps: 0.25, at: 0.59 };
const RAW_LAND = 0.938;
const KNOWN_LAND = 0.045;
const SEEN_LAND = 0.012;
/** The same for submissions: a choke drilled is a choke finished more often, and one felt coming. */
const KNOWN_TAP = 0.08;
const SEEN_TAP = 0.05;
/**
 * Taking risks (the plan's power shots, -2 to 2): each step puts more into every shot on the feet and
 * leaves more open behind it. A gamble, not a better way to fight: more knockouts, both ways.
 */
const RISK = { force: 0.036, open: 0.055 };
/** Technique behind a landed strike: the part everyone has and the part the skill adds (1 together for an ordinary UFC fighter, tired as they are). */
const HANDS: Record<"punch" | "kick" | "clinch" | "ground", [number, number]> = { punch: [0.9, 0.165], kick: [0.75, 0.4], clinch: [0.665, 0.55], ground: [0.3, 1.05] };
/**
 * Drawn into a brawl: how hard a head shot has to be, how often it draws an undisciplined fighter
 * in, for how many seconds, how much more lands on them, how much more they throw and how much less of it lands.
 */
const LURE = { at: 0.85, chance: 1.3, secs: [20, 45] as [number, number], open: 1.25, busy: 1.12, wild: 0.94 };

/**
 * How fights end besides the clean knockout, tuned to the real thing: what ended the UFC's
 * stoppages since 2014 in the real fighters' records (scripts/check-real.ts prints both).
 */
export const ENDS = {
  /** A clean shot to the body folds anyone, by the square of its force past `liverAt`; a worn body folds on less. */
  liver: 0.042,
  liverAt: 1.05,
  worn: 0.03,
  /** Legs all but gone give out under one more kick. */
  legs: 0.045,
  /** The doctor between rounds, by how bad the cut is (0 to 3). */
  doctor: [0, 0.015, 0.24, 0.85],
  /** The corner stops it between rounds: a fighter with this little left in the head, losing clearly. */
  cornerAt: 22,
  corner: 0.13,
  /**
   * With a belt on it they hardly ever do (this share of the time). In the UFC since 2012 a corner
   * stopped one three-round fight in four hundred, one main event in sixty and one title fight in
   * two hundred; at one rate for all it was one title fight in six here, most of them in the breaks
   * a three-round fight doesn't have.
   */
  cornerBelt: 0.25,
  /** A slam that knocks them out, per takedown: the lifters' styles more. */
  slam: 0.0036,
  /** A knee, an arm or a shoulder that goes as the fighter is taken down, and a shin broken on a check. */
  tdInjury: 0.001,
  checkInjury: 0.002,
  /** A knee that gives way on a planted leg, per kick thrown. */
  kickInjury: 0.00004,
};

/**
 * Five rounds are paced. Nobody gives the first one everything, they open up in the second, and
 * by the championship rounds there is less on every shot and sweat on every grip. In the real UFC
 * since 2012, 18% of the five-round fights end in the first round against 26% of the others, 15%
 * by submission against 18%, and of those that reach the fourth only one in five ends before the
 * last bell (without this, one in three did). By round: the chance that a shot drops or rocks
 * someone, and that a hold is finished.
 */
export const LONG = { ko: [0.7, 1.12, 1, 0.55, 0.5], sub: [0.55, 0.9, 0.8, 0.45, 0.45] };

export const WIN_COEF = [1.28, 0, 0.25, 1.3, 1.63, 2.73, 2.5, -0.14, 2.67, 0.44, 0, 0.58];

type Pos = "dist" | "clinch" | "ground";
export type GPos = "guard" | "half" | "side" | "mount" | "back";
type Range = 0 | 1 | 2; // long, mid, close

export const GPOS_NAME: Record<GPos, string> = {
  guard: "full guard",
  half: "half guard",
  side: "side control",
  mount: "full mount",
  back: "back control",
};

export interface Side {
  f: Fighter;
  i: 0 | 1;
  name: string;
  /** How a real fighter really fights, from the official numbers (engine/ways.ts); all 1 for the rest. */
  w: Ways;
  /** What a real fighter finishes with, from the record; none for the rest. */
  fin: Signature | null;
  /** How often hurting this opponent, and catching them in a submission, is the end of it: their habits and the other's together. */
  ends: number;
  taps: number;
  /** How much they look for the choke from the back: the record's chokes, and more for one who catches people more than most, as a choke from there can hardly be surer than it is. */
  hunt: number;
  n: Record<AttrKey, number>;
  plan: FightPlan;
  base: FightPlan;
  d: Dials;
  /** The corner's shouts this round, one from each group. */
  shouts: Partial<Record<ShoutGroup, Shout>>;
  /** What the fighter's styles add up to, scaled by mastery (with any counter on the other's styles). */
  tr: Traits;
  /** The same before the balance: how often the styles try what they're built on (the shots). */
  raw: Traits;
  /** This fighter's styles that counter the other's (data/matchups.ts). */
  counters: Counter[];
  /** How much of each counter holds right now: the attributes, the range, the answer, the rounds gone. */
  holds: number[];
  /** The styles' traits before any counter or surprise. */
  trBase: Traits;
  /** How much the other's styles surprise this fighter (rare, never seen), and the other's stance: 0..1, fading by the round. */
  surp: number;
  stNew: number;
  /** Where the fighter is guarding: head, body, legs, adding up to 1. It follows what they get hit with. */
  read: [number, number, number];
  /** Things the commentary has already pointed out. */
  noted: Record<string, boolean>;
  /** A call acted on this instant: the fighter does it in the next exchange. */
  now?: Shout | null;
  sta: number;
  cap: number;
  head: number;
  body: number;
  legs: number;
  stun: number;
  cut: number;
  kd: number;
  /** What the night makes of every attribute before tiredness and damage (rate), kept until a new round or a new plan. */
  rated: Record<AttrKey, number> | null;
  /** Each strike's weight for these dials and styles, by range and place in the combination (strikeWeights). */
  pick: { d: Dials; tr: Traits; w: Float64Array[] } | null;
  /** What tiredness and damage leave of every attribute (e), and the stamina, head and stun it was worked out at. */
  fh: number;
  fhSta: number;
  fhHead: number;
  fhStun: boolean;
  cond: Condition;
  chinRes: number;
  rs: RoundStat[];
  imp: number[]; // judging: effective striking
  gimp: number[]; // judging: effective grappling
  agg: number[];
  ctl: number[];
  dmgDealt: number[];
  unanswered: number;
  /** Punches and elbows to the head taken in that run, for what a stoppage is called. */
  ranP: number;
  ranE: number;
  /** The shot that last dropped or rocked this fighter, and when (seconds into the fight). */
  hurtBy: string;
  hurtAt: number;
  lastLanded: number;
  wobbled: number;
  night: number;
  /** This round's form: some rounds a fighter is a little sharper, some a little flat. */
  form: number;
  /** The fighter's traits that change a fight (world/traits.ts). */
  sig: SignatureFlags;
  /** The craft at each range (engine/range.ts), with the reach and height, and where this fighter has the edge here. */
  rp: RangeProfile;
  at: RangeSide;
  edge: RangeEdges;
  /** The standing range that suits this fighter against this opponent: 0 long, 1 boxing range, 2 inside. */
  best: Range;
  /** Significant strikes landed on the feet, by round: at long range, boxing range and inside. */
  rg: [number, number, number][];
  /** How far the reach pulls this fighter's range preference (the longer one drifts long). */
  drift: number;
  /** Average attribute level, so choices follow a fighter's own strengths at any level. */
  lvl: number;
  /** Fouls committed this fight, and points taken away by round. */
  fouls: number;
  ded: number[];
  /** Seconds left seeing badly after an eye poke. */
  poked: number;
  /** Seconds left trading instead of fighting the plan: a hard shot drew an undisciplined fighter in. */
  lured: number;
  /** How many times that has happened tonight. */
  lures: number;
  /** When this fighter last shot for a takedown, in seconds into the fight: the other's hands drop for a while after it. */
  shotAt: number;
  /** A jab that just landed, by how well it's known: the next punch comes in behind it. */
  setUp: number;
  /** Covering up under ground strikes that just landed: the next pass or submission comes easier, and getting up harder. */
  soft: boolean;
  /** Punches on the ground on their way to the arms instead of the head (see ARMS). */
  onArms: number;
  /** Times back on the feet from underneath, and tries, all fight: what the corner says after "Get up now!". */
  ups: number;
  upTries: number;
  /** The round an accidental low blow or eye poke was taken and fought on: between rounds the fighter may say they can't go on. */
  fouled?: number;
  /**
   * How well the fighter knows each style, as craft around an ordinary pro's (about mastery
   * 55): a mastered style lands more and gives away less with its own tools, a raw one less.
   */
  craft: { s: number; w: number; g: number };
  /** This round, the times a weak spot was found: the corner's live calls read these. */
  hunted: Record<HuntKey, number>;
  /** The attributes this fighter's styles go after (data/matchups.ts HUNTS): what they find counts, even where a trait is light. */
  hunts: Partial<Record<AttrKey, true>>;
  /**
   * For "Why did it go that way?" (career/why.ts), kept beside the fight and never read by it:
   * the knockdowns this side could expect (the sum of each landed head shot's chance), and the
   * plan's changes going into a round or during one.
   */
  kdExp: number;
  chg: PlanChange[];
  /** The plan the round started with (shouts aside): what the next round's plan is compared with. */
  p0: FightPlan;
  /** The plan read against the opponent, and the multipliers it puts on this side's attributes (both plans counted). */
  fit: PlanFactor[];
  pm: Partial<Record<AttrKey, number>>;
  /**
   * Fight IQ in the fight: how far this fighter has worked the opponent out, 0..1. It builds as
   * the opponent's attacks come (faster with fight IQ and a thinking style, slower against a
   * smart or unpredictable opponent) and it's what the reads do: a sharper eye on the counter,
   * shots that find the gaps, the trap, the range that's working.
   */
  sv: number;
  /** The traits before the scorecards moved them (the strategic grappler plays the score). */
  tr0: Traits;
}

/** The weak spots the corner watches for: caught backing out, worn down on the fence, kept down, the neck. */
export type HuntKey = "exit" | "fence" | "reach" | "pace" | "ride" | "back" | "scramble" | "subs" | "legs" | "body" | "kicks" | "counters" | "shots" | "stuffed" | "chin" | "guard" | "blitz" | "clinch" | "pass" | "sweep"
  | "read" | "hurt" | "temper" | "timing" | "slam";
const blankHunted = (): Record<HuntKey, number> => ({
  exit: 0, fence: 0, reach: 0, pace: 0, ride: 0, back: 0, scramble: 0, subs: 0, legs: 0, body: 0, kicks: 0, counters: 0, shots: 0, stuffed: 0, chin: 0, guard: 0, blitz: 0, clinch: 0, pass: 0, sweep: 0,
  read: 0, hurt: 0, temper: 0, timing: 0, slam: 0,
});

/** The attributes a fighter's three styles hunt. */
/** A change of plan, for "Why did it go that way?" (career/why.ts): going into round `r`, or during it (`mid`). */
export interface PlanChange {
  r: number;
  /** What changed: "td+", "td-", "tdd", a new target ("legs", "body", "head", "opening", "mix", "balanced"), "inside", "outside", "faster", "slower", "risk". */
  what: string[];
  mid?: boolean;
}

/** Notes what a new plan changed from the last one: the takedowns, the target, the range, the pace. */
function notePlanChange(s: Side, was: FightPlan, now: FightPlan, r: number, mid: boolean): void {
  if (was === now) return;
  const what: string[] = [];
  if (now.takedowns >= was.takedowns + 1) what.push("td+");
  else if (now.takedowns <= was.takedowns - 1) what.push("td-");
  if (now.defense === "tdd" && was.defense !== "tdd") what.push("tdd");
  if (now.target !== was.target) what.push(now.target);
  if (now.range >= was.range + 1) what.push("inside");
  else if (now.range <= was.range - 1) what.push("outside");
  if (now.tempo >= was.tempo + 1) what.push("faster");
  else if (now.tempo <= was.tempo - 1) what.push("slower");
  if (now.risk >= was.risk + 1) what.push("risk");
  if (what.length) s.chg.push(mid ? { r, what, mid } : { r, what });
}

function huntsOf(f: Fighter): Partial<Record<AttrKey, true>> {
  const st = fightStyle(f);
  const out: Partial<Record<AttrKey, true>> = {};
  for (const id of [st.s, st.w, st.g]) for (const h of HUNTS[id] ?? []) out[h.attr] = true;
  return out;
}

/** A style's name for the commentary, without the gloss: "Muay Tae", not "Muay Tae (kicker)". */
function plainStyle(id: StyleId): string {
  return FIGHT_STYLES[id].name.replace(/\s*\(.*\)$/, "");
}

/** Mastery where craft is ordinary (the curve at about 55): above it a style works better, below it worse. */
const CRAFT_MID = 0.58;

/**
 * Below-average defence, 0..1: how far an attribute (as the engine reads it) is under an
 * ordinary 12. The styles that hunt it find more there.
 */
const lack = (v: number) => clamp(0.58 - v, 0, 0.5);

/**
 * The styles' numbers. Craft: how much more a mastered style lands with its own tools (per
 * point of craft over ordinary), and how much less it gives away. Then the counters: a
 * wrestler shooting on a kick, a sprawl punishing the shot.
 */
export const STYLE_K = {
  craftS: 0.035,
  craftSDef: 0.025,
  craftClinch: 0.03,
  craftClinchDef: 0.02,
  craftTd: 0.07,
  craftTdDef: 0.045,
  craftGnp: 0.03,
  craftPass: 0.06,
  craftPassDef: 0.04,
  craftUp: 0.05,
  craftUpDef: 0.05,
  craftSweep: 0.06,
  craftSweepDef: 0.04,
  craftSub: 0.08,
  craftSubDef: 0.06,
  /** A wrestler shoots on a kick this often per point of the shooting styles, and it lands this much more. */
  kickShot: 0.08,
  kickShotLands: 1.35,
  /** The timing wrestler goes in under a punch this often per point, and it lands this much more. */
  punchShot: 0.1,
  punchShotLands: 1.2,
  /** A sprawl punishes a stuffed shot this often per point, with a free shot on the way up. */
  sprawlPunish: 0.55,
};
const K = STYLE_K;

/** What comes back from a fighter who swings when hit and from one who walks in behind a kick, and what goes over the top of a takedown that never came. */
const SWING: Record<"brawl" | "wade" | "show", Partial<Record<StrikeId, number>>> = {
  brawl: { hook: 1.2, overhand: 1, uppercut: 0.5, cross: 0.5 },
  wade: { hook: 1, cross: 0.7, bodyPunch: 0.5, overhand: 0.8, uppercut: 0.4 },
  show: { overhand: 1, cross: 0.8, hook: 0.7 },
};
/** The move a combination came out of, for the commentary. */
type Way = "step" | "show" | "brawl" | "wade" | "roll";

/** Where a fighter guards on average: measured over thousands of fights, so a normal fight is neutral. */
export const BASE_READ: [number, number, number] = [0.748, 0.133, 0.119];
const ZI: Record<Zone, 0 | 1 | 2> = { head: 0, body: 1, leg: 2 };
export const ZONE_WORD = ["head", "body", "legs"] as const;

interface Hit {
  name: string;
  zone: Zone;
  landed: boolean;
  /** Landed: how hard ("", "glancing", "hard", "clean"). Missed: why ("slipped", "blocked", "checked", "short", "parried", "missed"). */
  how: string;
}

/**
 * How a line sounds at fight night (ui/fightsound.ts): the shots it tells in the order thrown, a
 * body on the canvas, what a big shot did. Kept beside the log (FightSim.soundOf), never in it, so
 * a saved fight's log is what it always was.
 */
export interface LineSound {
  shots?: ShotSound[];
  /** A takedown finished (a lift and slam, or an ordinary one), a shot stuffed, the tap. */
  body?: "slam" | "td" | "sprawl" | "tap";
  /** What a big shot did. The shot itself is on the line before, or in `shots` when no line told it. */
  hurt?: "kd" | "ko" | "rock" | "stop";
}

/** One shot as it sounds: what threw it, where it went, how hard it landed (0..1), or how it was stopped. */
export interface ShotSound {
  w: "punch" | "kick" | "knee" | "elbow";
  z: Zone;
  p: number;
  /** Not landed: on the guard, a checked kick (shin on shin), smothered inside, or into the air. */
  miss?: "block" | "check" | "jam" | "air";
  /** Thrown on the mat: short and muffled. */
  g?: boolean;
  /** Who threw it, when it isn't the line's side (a line told from the one who slipped it or caught it). */
  by?: 0 | 1;
}

/** Where the fight is as a line is said: the octagon at fight night draws it, the scorebug names it (whereAt). */
export interface Place {
  pos: Pos;
  range: Range;
  fence: -1 | 0 | 1;
  top: 0 | 1;
  ctrl: 0 | 1;
  gpos: GPos;
}

const weapon =(name: string): ShotSound["w"] => (/knee/.test(name) ? "knee" : /kick|teep/.test(name) ? "kick" : /elbow/.test(name) ? "elbow" : "punch");

/** A shot from a summary line's list, as it sounds: how hard from the commentary's word for it. */
function hitSound(h: Hit, g = false): ShotSound {
  const s: ShotSound = { w: weapon(h.name), z: h.zone, p: 0 };
  if (h.landed) s.p = h.how === "clean" ? 1 : h.how === "hard" ? 0.75 : h.how === "glancing" ? 0.25 : 0.5;
  else s.miss = h.how === "checked" ? "check" : h.how === "blocked" || h.how === "parried" ? "block" : h.how === "jammed" ? "jam" : "air";
  if (g) s.g = true;
  return s;
}

/** A landed shot by its force, as it sounds. */
function forceSound(name: string, zone: Zone, force: number, where: string): ShotSound {
  const s: ShotSound = { w: weapon(name), z: zone, p: clamp((force - 0.3) / 1.1, 0.15, 1) };
  if (where === "ground") s.g = true;
  return s;
}

const NUM = ["no", "one", "two", "three", "four", "five", "six"];
const MISS_TEXT: Record<string, string> = {
  slipped: "is slipped", blocked: "is blocked", parried: "is parried", short: "falls short", checked: "is checked", evaded: "misses", missed: "misses",
  jammed: "is smothered",
};
const FLASHY = new Set(["headKick", "spinKick", "questionMark", "spinFist"]);

/** What a strike is called when it ends a fight, as the record books write it; nothing for an ordinary punch. */
function readBlow(name: string): string | null {
  if (/wheel kick/.test(name)) return "Spinning wheel kick";
  if (/head kick|question/.test(name)) return "Head kick";
  if (/flying knee/.test(name)) return "Flying knee";
  if (/knee to the body|up the middle/.test(name)) return "Knee to the body";
  if (/knee/.test(name)) return "Knee";
  if (/back elbow/.test(name)) return "Spinning back elbow";
  if (/backfist/.test(name)) return "Spinning backfist";
  if (/elbow/.test(name)) return "Elbow";
  if (/spinning back kick/.test(name)) return "Spinning back kick";
  if (/up-kick/.test(name)) return "Up-kick";
  if (/leg kick|calf/.test(name)) return "Leg kicks";
  if (/body kick|switch kick|teep/.test(name)) return "Body kick";
  if (/to the body/.test(name)) return "Punch to the body";
  if (/superman/.test(name)) return "Superman punch";
  return null;
}
/** What a strike's name says about it: every shot that lands asks, so each name is read once. */
interface StrikeName {
  /** What it's called when it ends a fight; nothing for an ordinary punch. */
  blow: string | null;
  /** Thrown with a leg (a kick, a knee, a teep). */
  leg: boolean;
  kick: boolean;
  /** A kick or a teep, not a knee. */
  far: boolean;
  knee: boolean;
  elbow: boolean;
  /** The head kick, the question mark and the spinning ones. */
  flash: boolean;
}
const strikeNames = new Map<string, StrikeName>();
function nameOf(name: string): StrikeName {
  let x = strikeNames.get(name);
  if (!x) {
    x = {
      blow: readBlow(name), leg: /kick|knee|teep/.test(name), kick: /kick/.test(name), far: /kick|teep/.test(name), knee: /knee/.test(name),
      elbow: name.includes("elbow"), flash: /head kick|spinning|question mark/.test(name),
    };
    strikeNames.set(name, x);
  }
  return x;
}
const blowName = (name: string): string | null => nameOf(name).blow;
/** The family a blow belongs to in the records, for a real fighter's own finishing blows (engine/ways.ts). */
function blowFamily(name: string): BlowFamily {
  const b = blowName(name);
  if (b === null || b === "Superman punch") return "punch";
  if (b.startsWith("Spinning")) return b.endsWith("kick") ? "spinKick" : "spinFist";
  return b === "Head kick" ? "headKick" : b === "Flying knee" ? "flyKnee" : b === "Knee to the body" ? "kneeBody" : b === "Knee" ? "knee" : b === "Elbow" ? "elbow" : b === "Body kick" ? "bodyKick" : b === "Punch to the body" ? "bodyPunch" : b === "Leg kicks" ? "legs" : "headKick";
}

/** How much more (or less) this blow finishes fights for this fighter than for most. The ones also thrown more often (pickStrike) count by their root here. */
function ownBlow(fin: Signature, name: string): number {
  const k = blowFamily(name);
  const v = fin.ko[k] ?? 1;
  return k === "headKick" || k === "flyKnee" || k === "spinKick" || k === "spinFist" || k === "elbow" || k === "knee" ? Math.sqrt(v) : v;
}

/** How well a technique is known: a real fighter who has finished fights with it knows it, whatever the sheet says. */
function knows(s: Side, id: TechId): number {
  const v = techOf(s.f, id);
  if (v > 0 || !s.fin) return v;
  const own = id === "spinningBackfist" ? s.fin.ko.spinFist : id === "spinningBackKick" ? s.fin.ko.spinKick : id === "flyingKnee" ? s.fin.ko.flyKnee : undefined;
  return (own ?? 1) > 1.5 ? 1 : 0;
}

/** How long after the shot that hurt them a finish is still that shot's ("Head kick and punches"), in seconds. */
const HURT_BY = 40;

function plural(name: string): string {
  const i = name.indexOf(" to the ");
  if (i > 0) return plural(name.slice(0, i)) + name.slice(i);
  return /(ch|sh|s)$/.test(name) ? `${name}es` : `${name}s`;
}
function article(phrase: string): string {
  return withA(phrase);
}
/** "a jab, two right hands and a leg kick" */
function listOf(names: string[]): string {
  const counts: [string, number][] = [];
  for (const n of names) {
    const c = counts.find((x) => x[0] === n);
    if (c) c[1]++;
    else counts.push([n, 1]);
  }
  const parts = counts.map(([n, c]) => (c === 1 ? article(n) : `${NUM[c] ?? c} ${plural(n)}`));
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
/** "the jab and one of the leg kicks" */
function landedOf(hits: Hit[]): string {
  const groups: { name: string; c: number; k: number }[] = [];
  for (const h of hits) {
    let g = groups.find((x) => x.name === h.name);
    if (!g) groups.push((g = { name: h.name, c: 0, k: 0 }));
    g.c++;
    if (h.landed) g.k++;
  }
  const parts = groups.filter((g) => g.k > 0).map((g) =>
    g.c === 1 ? `the ${g.name}` : g.k === g.c ? (g.c === 2 ? `both ${plural(g.name)}` : `all ${NUM[g.c]} ${plural(g.name)}`) : `${g.k === 1 ? "one" : NUM[g.k]} of the ${plural(g.name)}`,
  );
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** Each strike in STRIKE_LIST's order: 1 a long weapon, 2 a short one, 0 neither (engine/range.ts). */
const REACH_CLASS = STRIKE_LIST.map((sd) => (LONG_WEAPONS.has(sd.id) ? 1 : SHORT_WEAPONS.has(sd.id) ? 2 : 0));

/** The counted statistics, without the end-of-round condition. */
type StatKey = Exclude<keyof RoundStat, "hd" | "bd" | "lg" | "st" | "gd" | "rd">;

export const blankRound = (): RoundStat => ({
  sigL: 0, sigA: 0, totL: 0, totA: 0, head: 0, body: 0, leg: 0, headA: 0, bodyA: 0, legA: 0,
  dist: 0, clinch: 0, ground: 0, kd: 0, tdL: 0, tdA: 0, subA: 0, rev: 0, ctrl: 0,
});

function norm(v: number): number {
  return clamp((v - 1) / 19, 0, 1);
}

function techOf(f: Fighter, id: TechId): number {
  return f.tech[id] ?? 0;
}

/** Moments of a pace draining a small gas tank (each step it does) before the corner calls it. */
const PACE_MIN = 12;
/**
 * How often a weak spot must be found in a round before the corner names it. The ground hunts
 * (a submission attempt, the back, a scramble, a stuffed shot, a pass) come about once a round at most,
 * so once is enough: their lines read right for "once".
 */
const HUNT_MIN: Record<HuntKey, number> = {
  exit: 2, fence: 3, reach: 4, pace: PACE_MIN, ride: 2, back: 1, scramble: 1, subs: 1, legs: 4, body: 4, kicks: 2, counters: 3, shots: 2, stuffed: 1, chin: 2, guard: 2, blitz: 3, clinch: 3,
  read: 6, hurt: 2, temper: 2, timing: 4, slam: 1,
  pass: 1,
  sweep: 1,
};
/**
 * The attributes that explain each hunt, for its plain name (data/matchups.ts). The corner calls
 * it a weak spot only when one of them really is weak (plan.ts's weakness): pinned on the fence
 * with good feet and a good gas tank is the fight, not a hole.
 */
const HUNT_ATTRS: Record<HuntKey, AttrKey[]> = {
  exit: ["footwork"], fence: ["footwork", "cardio"], reach: ["footwork"], pace: ["cardio"], ride: ["bottomGame", "scrambles"], back: ["scrambles"],
  scramble: ["scrambles"], subs: ["subDef"], legs: ["toughness"], body: ["toughness"], kicks: ["kicks"], counters: ["fightIQ"], shots: ["tdd"], stuffed: ["takedowns"],
  chin: ["chin"], guard: ["strikeDef"], blitz: ["speed"], clinch: ["clinchControl"],
  pass: ["bottomGame"],
  sweep: ["topControl"],
  read: ["fightIQ"], hurt: ["recovery"], temper: ["composure"], timing: ["counters"], slam: ["toughness"],
};

/**
 * The corner names the weak spot hunted most in the round: the fighter's own ("they've
 * found it: here's how to cover it") or the opponent's ("we've found it: keep going").
 */
function huntNote(h: Record<HuntKey, number>, ours: boolean, o: Side, victim: Side): { text: string; shout?: Shout } | null {
  // The weakest of a hunt's attributes in the fighter it was found in, if any is weak at all.
  const weakest = (k: HuntKey): AttrKey | undefined =>
    HUNT_ATTRS[k].filter((a) => weakness(victim.f.attrs[a]) > 0).sort((a, b) => victim.f.attrs[a] - victim.f.attrs[b])[0];
  const key = (Object.keys(HUNT_MIN) as HuntKey[]).filter((k) => h[k] >= HUNT_MIN[k] && weakest(k)).sort((a, b) => h[b] / HUNT_MIN[b] - h[a] / HUNT_MIN[a])[0];
  if (!key) return null;
  const attr = weakest(key)!;
  const n = h[key];
  const she = o.f.sex === "F";
  const he = she ? "she" : "he";
  const He = she ? "She" : "He";
  const him = she ? "her" : "him";
  const his = she ? "her" : "his";
  const word = WEAK_WORD[attr] ?? "a weak spot";
  if (ours) {
    const fix: Record<HuntKey, [string, Shout]> = {
      exit: [`every time you back straight out, ${he} catches you (${n} times). Take an angle out, or tie ${him} up.`, "circle"],
      fence: attr === "cardio"
        ? [`${he} keeps you on the fence, and it's emptying the tank (${n} times). Circle off and slow it down.`, "circle"]
        : [`${he} keeps pinning you on the fence (${n} times). Circle off before ${he} gets there.`, "circle"],
      reach: [`${he}'s picking you apart at range (${n} landed as you tried to close). Don't follow ${him}: cut the cage off and step across.`, "pressure"],
      pace: [`the pace is breaking you, and the tank is going. Slow it down, tie ${him} up and breathe.`, "calm"],
      ride: attr === "scrambles"
        ? [`${he} wins the scramble every time you try to get up (${n}). Hips out first, then stand.`, "getup"]
        : [`${he} drags you back down every time you get up (${n}). Hips out first, then stand.`, "getup"],
      back: [n === 1
        ? `${he} took your back as you turned to get up. Face ${him} and stand up square.`
        : `${he} takes your back every time you turn to get up (${n}). Face ${him} and stand up square.`, "defend"],
      scramble: [n === 1
        ? `${he} won the scramble, and the position didn't hold. Stay heavy, and don't chase it.`
        : `${he} wins every scramble (${n}): the position never holds. Stay heavy, and don't chase it.`, "control"],
      subs: [n === 1
        ? `${he}'s already gone for a submission. Hands in, chin down, and get out from underneath.`
        : `${he}'s hunting the submission (${n} attempts). Hands in, chin down, and get out from underneath.`, "getup"],
      legs: [`${he}'s taking your legs (${n} kicks). Check them, or close the distance.`, "check"],
      body: [`${he}'s breaking the body (${n} to the body). Elbows tight, and step in behind the kicks.`, "inside"],
      kicks: [`${he}'s waiting for your kicks and catching them (${n}). Fewer kicks, more hands.`, "jab"],
      counters: [`${he}'s countering everything you lead with (${n}). Feint, lead with the jab, make ${him} commit first.`, "jab"],
      shots: [`${he}'s finding your hips (${n} takedowns). Keep it standing: sprawl and get back to the middle.`, "stand"],
      stuffed: [n === 1
        ? `${he} sprawled on your shot and made you pay. Set the shots up with strikes, or keep it standing.`
        : `${he} sprawls on every shot and makes you pay (${n}). Set the shots up with strikes, or keep it standing.`, "stand"],
      chin: [`${he}'s hunting your chin (${n} clean shots). Hands up, move the head.`, "defend"],
      guard: [`${he}'s getting through your guard (${n} clean ones to the head). Hands up, and don't stand in front of ${him}.`, "defend"],
      blitz: [`${he}'s beating you to the punch from range (${n} times). Take the fight to ${him}: no room to blitz.`, "pressure"],
      clinch: [`${he}'s winning every tie-up (${n} times). Don't reach for the clinch: break the grip and get back to range.`, "jab"],
      pass: [n === 1
        ? `${he} passed your guard and settled on top. Frame on the hips and get the guard back, or get up.`
        : `${he}'s passing your guard (${n} times). Frame on the hips and get the guard back, or get up.`, "getup"],
      sweep: [n === 1
        ? `${he} swept you off the top. Stay heavy: hips down, and don't give up the underhook.`
        : `${he}'s sweeping you off the top (${n} times). Stay heavy: hips down, and don't give up the underhook.`, "control"],
      read: [`${he}'s seen everything you throw coming (${n} landed): the same shots, the same way. Change it up: double the jab, feint, switch levels.`, "mix"],
      hurt: [`${he} jumps on you every time you're hurt (${n} landed while you were still hurt). Tie ${him} up or get on your bike until it clears.`, "defend"],
      temper: [`${he}'s pulling you into wild exchanges, and ${he}'s waiting for them (${n}). Don't bite: stay behind the jab.`, "calm"],
      timing: [`${he} never gives you the same timing twice: you're waiting on a counter that doesn't come (${n}). Stop waiting: lead, and make ${him} react.`, "pressure"],
      slam: [n === 1
        ? `${he} slammed you, and it took something out of you. Don't let ${him} lift you: hips away, and get to the fence.`
        : `every takedown is a slam, and it's taking it out of you (${n}). Don't let ${him} lift you: hips away, and get to the fence.`, "stand"],
    };
    return { text: `${He}'s found your weak spot, ${word}: ${fix[key][0]}`, shout: fix[key][1] };
  }
  const go: Record<HuntKey, [string, Shout]> = {
    exit: [`${he} backs straight out and you catch ${him} every time (${n}). Stay on ${him}.`, "inside"],
    fence: attr === "cardio"
      ? [`${he} can't get off the fence (${n} times), and it's emptying ${his} tank. Keep cutting the cage.`, "pressure"]
      : [`${he} can't get off the fence (${n} times). Keep cutting the cage.`, "pressure"],
    reach: [`${he} can't close the distance (${n} landed at range). Keep ${him} on the end of it.`, "jab"],
    pace: [`${his} tank can't keep up with the pace. Keep it on ${him}.`, "push"],
    ride: attr === "scrambles"
      ? [`${he} loses every scramble: you've put ${him} back down ${n} times. Keep riding.`, "control"]
      : [`${he} can't stay up: you've dragged ${him} back down ${n} times. Keep riding.`, "control"],
    back: [n === 1
      ? `${he} gave up the back turning to get up. Wait for the turn again.`
      : `${he} gives up the back every time ${he} turns to get up (${n}). Wait for the turn.`, "control"],
    scramble: [n === 1 ? `${he} lost the scramble. Keep it moving.` : `${he} loses every scramble (${n}). Keep it moving.`, "getup"],
    subs: [n === 1
      ? `${his} submission defence has a hole: you got an attempt in. Keep hunting.`
      : `${his} defence is there to take (${n} attempts). Keep hunting.`, "subs"],
    legs: [`${his} legs can't take the kicks (${n}). Keep chopping.`, "legs"],
    body: [`${his} body can't take it (${n} to the body). Keep going there.`, "body"],
    kicks: [`${he} kicks sloppy and you catch them (${n}). Wait for the next one.`, "counter"],
    counters: [`${he} leads with the same things and walks onto the counters (${n}). Keep waiting for it.`, "counter"],
    shots: [`the takedowns are there (${n}). Keep shooting.`, "takedown"],
    stuffed: [n === 1
      ? `${his} shot was sloppy: you stuffed it and made ${him} pay. Let ${him} shoot.`
      : `${his} shots are sloppy: you've stuffed and punished ${n}. Let ${him} shoot.`, "counter"],
    chin: [`${his} chin is going (${n} big shots). Keep throwing the heavy ones.`, "power"],
    guard: [`${his} guard is leaking (${n} clean ones to the head). Keep going upstairs.`, "head"],
    blitz: [`${he} can't react to the blitz (${n}). Keep blitzing from range.`, "jab"],
    clinch: [`${he} can't handle the clinch (${n}). Tie ${him} up again.`, "clinch"],
    pass: [n === 1
      ? `${he} couldn't keep ${his} guard when you passed. Keep the pressure on top.`
      : `${he} can't keep ${his} guard: you've passed it ${n} times. Keep the pressure on top.`, "control"],
    sweep: [n === 1
      ? `${he} couldn't hold you down when you swept. Get the underhook and come up again.`
      : `${he} can't hold the top: you've swept ${him} ${n} times. Get the underhook and come up again.`, "getup"],
    read: [`${he} throws the same things the same way, and you're on all of them (${n} landed). Keep reading ${him}.`, "opening"],
    hurt: [`${he} can't shake it off when ${he}'s hurt (${n} landed while ${he} was still hurt). Hurt ${him} and stay on ${him}.`, "finish"],
    temper: [`${he} bites every time: the wild exchanges are yours (${n}). Keep pulling ${him} in.`, "counter"],
    timing: [`${he} can't time you (${n} combinations with nothing back). Keep breaking the rhythm.`, "mix"],
    slam: [n === 1 ? `the slam hurt ${him}. Put ${him} down hard again.` : `every slam takes something out of ${him} (${n}). Keep putting ${him} down hard.`, "takedown"],
  };
  return { text: `You've found ${his} weak spot, ${word}: ${go[key][0]}`, shout: go[key][1] };
}

/** What works for a fighter in close, for the corner's words. */
function insideTools(s: Side): string {
  if (s.tr.elbow > 0.3) return "that's where the elbows land";
  if (s.tr.clinch > 0.45) return "grab the neck and knee";
  if (s.tr.inside > 0.3) return "short hooks and uppercuts";
  return "the reach doesn't count in there";
}

/** A poor gas tank meeting a pressure fighter's pace (it only touches cardio below average). */
const PACE_DRAIN = 25;
/** How much harder a rider makes getting up for a poor bottom game (sweeps take 70% of it). */
const RIDE_HUNT = 2.5;

const SUB_BASE: Record<string, number> = {
  rnc: 0.33, armTriangle: 0.22, guillotine: 0.15, darce: 0.19, anaconda: 0.18, triangle: 0.16,
  armbar: 0.16, kimura: 0.11, heelHook: 0.15, kneebar: 0.1, americana: 0.1, neckCrank: 0.16,
  northSouth: 0.16, ezekiel: 0.1, vonFlue: 0.18, twister: 0.12, ankleLock: 0.07, calfSlicer: 0.1, peruvian: 0.16,
};
const SUB_TECH: Record<string, TechId> = {
  rnc: "rnc", armTriangle: "armTriangle", guillotine: "guillotine", darce: "darce", anaconda: "darce", triangle: "triangle",
  armbar: "armbar", kimura: "kimura", heelHook: "heelHook", kneebar: "heelHook", americana: "kimura", neckCrank: "rnc",
  northSouth: "armTriangle", ezekiel: "armTriangle", vonFlue: "armTriangle", twister: "backTake", ankleLock: "heelHook", calfSlicer: "heelHook", peruvian: "darce",
};
/**
 * A real fighter goes for what the record says, and yours for what you had them taught; any other
 * made-up one has no record to go by, so the sport's own mix stands in. Left to what they were taught,
 * they won as often by armbar as by guillotine (12% each, where the UFC has 7% and 18%). It only says
 * which one is tried, never how often.
 */
const MADE_PICK: Record<string, number> = { guillotine: 1.9, rnc: 1.2, armbar: 0.6, triangle: 0.6 };
/** What a fighter who was never taught it hardly tries. */
const SUB_TAUGHT: Record<string, number> = { heelHook: 0.25, darce: 0.5, anaconda: 0.6, calfSlicer: 0.2, twister: 0.2, peruvian: 0.3 };
/**
 * The submissions by position and how often each is tried, weighed so that what ends the world's
 * fights is what ends the UFC's (622 submissions since 2014 in the real fighters' records: 41%
 * rear-naked chokes, 18% guillotines, 10% arm-triangles, 7% armbars, 7% d'Arces and anacondas,
 * 6% neck and face cranks, 4% triangles, 2% kimuras and the rare ones).
 */
const SUB_TOP: Record<GPos, [string, number][]> = {
  guard: [["guillotine", 0.08], ["kneebar", 0.02]],
  half: [["armTriangle", 0.36], ["kimura", 0.06], ["darce", 0.41], ["anaconda", 0.23], ["calfSlicer", 0.06]],
  side: [["armTriangle", 0.34], ["kimura", 0.05], ["americana", 0.08], ["darce", 0.26], ["anaconda", 0.15], ["northSouth", 0.14], ["vonFlue", 0.08]],
  mount: [["armbar", 0.8], ["armTriangle", 0.36], ["americana", 0.1], ["ezekiel", 0.2]],
  back: [["rnc", 3.4], ["neckCrank", 0.62], ["armbar", 0.1], ["twister", 0.04]],
};
const SUB_BOTTOM: Record<GPos, [string, number][]> = {
  guard: [["triangle", 1.25], ["armbar", 1.1], ["guillotine", 0.3], ["kimura", 0.14], ["heelHook", 0.6], ["ankleLock", 0.1]],
  half: [["kimura", 0.15], ["guillotine", 0.22], ["heelHook", 0.4], ["kneebar", 0.06]],
  side: [["kimura", 0.2]],
  mount: [],
  back: [],
};
/** From underneath, how often each position gives something to attack: hardly ever from under side control. */
const BOTTOM_AT: Record<GPos, number> = { guard: 1, half: 0.7, side: 0.08, mount: 0, back: 0 };
/** The neck a failed shot leaves out there. */
const SUB_FRONT: [string, number][] = [["guillotine", 0.5], ["darce", 0.25], ["anaconda", 0.22], ["peruvian", 0.05]];

/** One choice on a corner call: what to do, or nothing (keep the plan). */
export interface AdviceOption {
  label: string;
  shout: Shout | null;
  primary?: boolean;
}

/** A call from the corner during a round. The fight doesn't stop for it. */
export interface LiveAdvice {
  key: string;
  text: string;
  /** The first option is the corner's call. */
  options: AdviceOption[];
  urgent: boolean;
  round: number;
  t: number;
  /** The clock time it stops applying. */
  until: number;
  /** What the fighter does with it if nobody chooses. */
  instinct: number;
}

/** A foul: what it's called, the line, the damage, and how likely a point, a stoppage and a ruling of intent are. */
interface Foul {
  what: string;
  line: string;
  hurt: number;
  flagrant: number;
  out: number;
  intent: number;
  poke?: boolean;
  low?: boolean;
}

/** A call and what was done with it. */
export interface CornerCall {
  /** Whose corner it was. */
  i: 0 | 1;
  r: number;
  t: number;
  key: string;
  text: string;
  choice: string;
  by: "you" | "instinct" | "corner";
  shout: Shout | null;
  ok: boolean;
}

/** What the corner does with the minute between rounds. */
export type CornerFocus = "recover" | "cut" | "tactics" | "head";

/** An input from outside the fight: a call answered, a shout, a plan change, the minute in the corner. */
export type TapeOp =
  | ["act", 0 | 1, Shout | null, { key: string; text: string; label: string; by: CornerCall["by"] } | null]
  | ["shout", 0 | 1, Shout]
  | ["clear", 0 | 1, ShoutGroup]
  | ["plan", 0 | 1, FightPlan]
  | ["corner", 0 | 1, CornerFocus]
  | ["next"]
  | ["towel", 0 | 1]
  | ["foulout", 0 | 1]
  | ["advice", 0 | 1, number]
  | ["feedback", 0 | 1]
  | ["call", CornerCall];

/** One input and the exchange it came after. */
export interface TapeEntry {
  n: number;
  op: TapeOp;
}

/**
 * A watched fight on tape: every input, with the exchange it came after, and how
 * many exchanges have been fought. The fight is seeded, so playing the tape back
 * (`FightSim.replay`) rebuilds it exactly: same punches, same clock, same lines.
 */
export interface Tape {
  steps: number;
  ops: TapeEntry[];
}

const AGGRESSIVE = new Set<Shout>(["push", "finish", "power", "pressure", "takedown", "gnp", "head", "inside"]);
/** Calls a fighter acts on in the very next exchange. */
const IMMEDIATE = new Set<Shout>(["finish", "power", "push", "pressure", "takedown", "clinch", "circle", "getup", "gnp", "subs", "inside"]);
const CAREFUL = new Set<Shout>(["calm", "defend", "clinch", "jab", "circle", "counter", "control", "stand", "check"]);
const FOLLOW_UP = new Set<Shout>(["legs", "body", "head", "opening", "mix", "push", "pressure", "takedown", "finish", "jab", "circle", "defend", "counter", "subs", "gnp", "inside"]);
/** "Velasquez ___." */
const ACTION_3RD: Record<Shout, string> = {
  push: "ups the pace", calm: "slows it down to breathe", head: "starts head hunting", body: "goes to the body", legs: "goes after the legs",
  mix: "mixes up the levels", opening: "looks for the opening", jab: "goes back to the jab and stays long", inside: "slips inside to work in close", pressure: "walks {him} down",
  circle: "circles off the fence", counter: "sits back to counter", clinch: "ties {him} up", takedown: "changes levels, looking for the takedown",
  stand: "keeps it standing", getup: "fights to get back up", control: "settles in on top", gnp: "postures up to ground and pound",
  subs: "hunts for a submission", power: "loads up on the power shots", finish: "goes for the finish", defend: "puts the hands up to survive",
  check: "starts lifting the shin to check the kicks",
};
/** "...wants to ___, but..." */
const ACTION_INF: Record<Shout, string> = {
  push: "push the pace", calm: "slow it down", head: "go upstairs", body: "go to the body", legs: "chop the legs", mix: "mix it up",
  opening: "find the opening", jab: "use the jab", inside: "get inside", pressure: "walk {him} down", circle: "circle off the fence", counter: "counter",
  clinch: "tie {him} up", takedown: "shoot", stand: "keep it standing", getup: "get up", control: "hold {him} down", gnp: "ground and pound",
  subs: "hunt the submission", power: "load up", finish: "finish it", defend: "cover up", check: "check the kicks",
};

/** What a fighter did last on the mat (FightSim.gAct): on top, riding, passing, ground and pound or a submission; underneath, getting up, a sweep, a submission, strikes off the back or tying up. */
export interface GroundAct {
  i: 0 | 1;
  k: "ride" | "pass" | "gnp" | "sub" | "up" | "sweep" | "strike" | "tie";
  /** The submission, when it was one (an id in SUB_NAMES). */
  sub?: string;
  /** A pass: the position it started from, so the screen can tell a pass that worked (the position moved) from one still being worked. */
  from?: GPos;
}

export interface FightOutcome extends BoutResult {
  stats: [RoundStat, RoundStat];
  sides: [Side, Side];
  excitement: number;
}

/** Submission attempts: how often, before the style and the plan. */
const SUB_RATE = { top: 0.095, bottom: 0.09 };

/**
 * How much a fighter on top looks for the submission: the grappling style's hunting, the
 * passer's pressure and the leg-locker's eye for the legs, against the positional grappler's
 * patience, the rider's ride and the ground-and-pounder's fists.
 */
export function huntTop(t: Traits): number {
  return clamp(0.55 + 1.05 * t.hunt + 0.25 * t.pass + 0.2 * t.legs - 0.35 * t.hold - 0.15 * t.ride - 0.15 * t.gnp, 0.2, 2.2);
}

/** The same from underneath: the guard player attacks, the get-up specialist only wants up. */
export function huntBottom(t: Traits): number {
  // The two who only want up (the escape wrestler, the technical stand-up) hardly ever look for one.
  const up = t.frame + t.pop;
  return clamp(0.8 + 0.8 * t.guard + 0.6 * t.legs + 0.6 * t.hunt - 0.6 * t.getup - 0.9 * up - 0.4 * t.hold, up > 0.2 ? 0.04 : 0.15, 2.6);
}

/** How hard a grappling style looks for the finish: what makes a poor submission defence pay. */
function subEye(t: Traits): number {
  return clamp(t.hunt + 0.6 * t.guard + 0.6 * t.legs + 0.4 * t.back, 0, 1.4);
}

/** What a side brings to the bell, with this opponent in front of them. */
export interface Reading {
  /** The styles of theirs that counter the other's. */
  counters: Counter[];
  /** The styles' traits, on their own and with the counters. */
  base: Traits;
  traits: Traits;
  at: RangeSide;
  /** Where they have the edge, range by range. */
  edge: RangeEdges;
  plan: FightPlan;
}

/** Both sides read against each other before the bell. The quick model for far-off fights (engine/quick.ts) starts from the same. */
export function readFight(input: FightInput): [Reading, Reading] {
  const { a, b } = input;
  // The range battle: each side's craft at each range, and where each has the edge.
  // Styles make fights: a style that counters the other's gets more from its own tools.
  const cA = countersOn(a, b);
  const cB = countersOn(b, a);
  const baseA = traitsOf(a);
  const baseB = traitsOf(b);
  const trA = withCounters(baseA, a, cA);
  const trB = withCounters(baseB, b, cB);
  const atA = rangeSide(a, rangeProfile(a, trA, !!input.amateur));
  const atB = rangeSide(b, rangeProfile(b, trB, !!input.amateur));
  const edgeA = rangeEdges(atA, atB);
  const edgeB = rangeEdges(atB, atA);
  const sa = fightStyle(a);
  const sb = fightStyle(b);
  // A smart fighter's own plan already has the answer to a style that has the better of them.
  const answered = (p: FightPlan, f: Fighter, cs: Counter[]) => (f.attrs.fightIQ >= 15 ? cs.reduce((q, c) => withAnswer(q, c.answer), p) : p);
  const planA = input.planA ?? answered(suggestPlan(a.attrs, b.attrs, a.reach - b.reach, edgeA, { me: sa, opp: sb }), a, cB);
  const planB = input.planB ?? answered(suggestPlan(b.attrs, a.attrs, b.reach - a.reach, edgeB, { me: sb, opp: sa }), b, cA);
  return [
    { counters: cA, base: baseA, traits: trA, at: atA, edge: edgeA, plan: planA },
    { counters: cB, base: baseB, traits: trB, at: atB, edge: edgeB, plan: planB },
  ];
}

export class FightSim {
  readonly input: FightInput;
  readonly rng: Rng;
  readonly crng: Rng;
  readonly s: [Side, Side];
  /** The last round: the scheduled ones, and one more once a tournament bout goes to an extra round. */
  rounds: number;
  /** The rounds the bout was made for. */
  readonly scheduled: number;
  /** A tournament bout level after the scheduled rounds: the extra round is on, or was fought. */
  ot = false;
  readonly roundSec: number;
  readonly punch: number;
  readonly sloppy: number;
  readonly defMul: number;
  readonly paceMul: number;
  readonly subMul: number;
  readonly subDefMul: number;
  /** Amateur rules (shin guards, no elbows to the head). */
  readonly am: boolean;
  readonly logOn: boolean;
  readonly judges: { lean: number; noise: number; vol: number; home: number }[];
  /** The named referee, if the night has one. */
  readonly ref?: { name: string; stop: number; stand: number };
  round = 1;
  t = 0;
  pos: Pos = "dist";
  top: 0 | 1 = 0;
  gpos: GPos = "guard";
  /** Seconds each side has spent on top on the mat (the control statistic counts the clinch too). */
  topSec: [number, number] = [0, 0];
  /** The last thing done on the mat, for the live position line. Cleared each time the fight hits the mat. */
  gAct: GroundAct | null = null;
  ctrl: 0 | 1 = 0;
  fence: -1 | 0 | 1 = -1;
  range: Range = 0;
  between = false;
  over = false;
  quiet = 0;
  winner: 0 | 1 | null = null;
  method: Method = "DEC";
  detail = "";
  endRound = 0;
  endTime = 0;
  log: FightLogLine[] = [];
  cards: [number, number][][] = []; // [round][judge] scores
  /** Seconds fought at long range, boxing range, inside, in the clinch and on the ground, by round. */
  place: number[][] = [];
  /** Where the exchange under way is fought, as an index into `place`. */
  private where = 0;
  /** A watched fight's live chance that A wins: [seconds since the first bell, chance], every ten seconds and at each bell. */
  wp: [number, number][] = [];
  /**
   * Open stance: a southpaw against an orthodox fighter, or a switch hitter who takes it
   * when it suits. The rear straight and the body kick to the open side land more for
   * both, the jab and the lead hook less. Real fights say neither stance wins more: in
   * 114 between a known southpaw and a known orthodox fighter (Wikipedia records,
   * scripts/build-stance.mjs), each side won 57.
   */
  private open = false;
  private aiCorner: [boolean, boolean];
  private own: [boolean, boolean];
  /** Live corner calls: when each kind was last given, the calls made, and the follow-ups waiting. */
  private adviceAt: [Record<string, number>, Record<string, number>] = [{}, {}];
  private lastAdvice: [number, number] = [-9999, -9999];
  calls: CornerCall[] = [];
  private checks: { i: 0 | 1; sh: Shout; at: number; base: Record<string, number>; done?: boolean }[] = [];
  /** Exchanges fought: the clock a tape runs on. */
  steps = 0;
  /** A watched fight records every input from outside it, so it can be rebuilt exactly. Null: not recorded. */
  tape: TapeEntry[] | null = null;
  /** Inside an exchange: the other corner's calls are part of the fight, not inputs. */
  private inside = 0;

  constructor(input: FightInput) {
    // A style picked for this fight (a counter-pick in camp) fights in its slot, at the mastery kept in it.
    if (input.picks) input = { ...input, a: withPick(input.a, input.picks[0]), b: withPick(input.b, input.picks[1]) };
    this.input = input;
    this.rng = new Rng(input.seed);
    this.crng = new Rng(input.seed ^ 0x5bd1e995);
    this.rounds = input.rounds;
    this.scheduled = input.rounds;
    this.roundSec = input.roundSec;
    this.punch = DIVISIONS[input.div].punch;
    const tier = input.tier ?? 5;
    // Lower levels: wider skill gaps already, plus sloppier defence.
    this.sloppy = [1.16, 1.1, 1.06, 1.03, 1.02, 1][clamp(tier, 0, 5)];
    this.defMul = [0.8, 0.82, 0.88, 0.93, 0.95, 1][clamp(tier, 0, 5)];
    this.paceMul = [1.28, 1.17, 1.09, 1.04, 1.03, 1][clamp(tier, 0, 5)];
    this.subMul = [1.3, 1.25, 1.15, 1.05, 1.03, 1][clamp(tier, 0, 5)];
    this.subDefMul = [0.86, 0.88, 0.9, 0.96, 0.97, 1][clamp(tier, 0, 5)];
    this.am = !!input.amateur;
    this.logOn = !!input.log;
    this.aiCorner = input.aiCorner ?? [true, true];
    this.own = input.own ?? [false, false];
    const reachDiff = input.a.reach - input.b.reach;
    const [ra, rb] = readFight(input);
    this.s = [this.side(input.a, 0, ra.plan, input.condA, ra.traits, ra.at, ra.edge), this.side(input.b, 1, rb.plan, input.condB, rb.traits, rb.at, rb.edge)];
    this.s[0].counters = ra.counters;
    this.s[1].counters = rb.counters;
    for (const s of this.s) {
      s.trBase = s === this.s[0] ? ra.base : rb.base;
      const fam = input.fam?.[s.i];
      s.surp = fam?.style ?? 0;
      s.stNew = fam?.stance ?? 0;
      const o = this.other(s);
      const both = s.w !== PLAIN_WAYS && o.w !== PLAIN_WAYS;
      s.ends = s.w.stop * o.w.out * (both ? BOTH.ko : 1);
      s.taps = s.w.tap * o.w.caught * (both ? BOTH.sub : 1);
      s.hunt = (s.fin?.back ?? 1) * Math.sqrt(clamp(s.taps, 1, 5));
    }
    for (const s of this.s) this.restyle(s);
    this.refit();
    // A rematch: a thinking fighter remembers the first fight, and starts with some of the reads.
    if (input.met) for (const s of this.s) s.sv = Math.min(0.45, input.met * 0.16 * (0.3 + 1.3 * this.e(s, "fightIQ")) * (1 + 0.5 * s.tr.solve) * (1 - 0.6 * this.other(s).tr.unread));
    this.s[0].drift = reachDiff * WANT.perInch;
    this.s[1].drift = -reachDiff * WANT.perInch;
    if (this.s[0].name === this.s[1].name) {
      this.s[0].name = input.a.fam ? `${input.a.surname} ${input.a.first}` : `${input.a.first} ${input.a.surname}`;
      this.s[1].name = input.b.fam ? `${input.b.surname} ${input.b.first}` : `${input.b.first} ${input.b.surname}`;
    }
    // The big stage: some come alive with a belt on it, some freeze. A main event is a smaller one.
    if (!input.title && input.rounds >= 5) for (const s of this.s) {
      s.night *= 1 + 0.04 * (s.n.composure - 0.6);
      s.rated = null;
    }
    if (input.title) for (const s of this.s) {
      // A belt on the line: the calm ones fight their fight.
      s.night *= s.sig.big * (1 + 0.08 * (s.n.composure - 0.6));
      s.rated = null;
    }
    if (this.logOn) this.wp.push([0, Math.round(this.winNow() * 1000) / 1000]);
    const drawn = [0, 1, 2].map(() => ({ lean: this.rng.normal(input.lean ?? 0, 0.14), noise: 0.85 + this.rng.next() * 0.5, vol: this.rng.next() < 0.35 ? 0.3 + this.rng.next() * 0.3 : this.rng.next() * 0.15, home: 0.4 + this.rng.next() * 1.2 }));
    // Named judges score in place of the drawn ones. The draws still happen, so the rest of the fight runs on the same numbers.
    const off = input.officials;
    this.judges = off ? off.judges.map((j) => ({ lean: (input.lean ?? 0) + j.lean, noise: j.noise, vol: j.vol, home: j.home })) : drawn;
    this.ref = off?.ref;
    this.startRoundStats();
    const sa = input.a.stance;
    const sb = input.b.stance;
    this.open = sa !== sb || sa === "switch";
    this.opening();
  }

  /**
   * The styles at this point of the fight: each counter as much as holds now (the attributes, the
   * range, the other's answer), less every round as the other side works it out, and a rare style
   * the other has never seen worth more early on.
   */
  private restyle(s: Side) {
    const o = this.other(s);
    const fade = Math.pow(1 - adjustRate(o.f), this.round - 1);
    s.holds = s.counters.map((c) => counterHold(c, s.f, o.f, o.plan).k * fade);
    let t = withCounters(s.trBase, s.f, s.counters, s.holds);
    // A surprise: what the other has never seen works better, for a round or two.
    const sp = o.surp * Math.pow(0.55, this.round - 1);
    if (sp > 0.02) {
      t = { ...t };
      for (const k of Object.keys(t) as (keyof Traits)[]) t[k] += s.trBase[k] * 0.3 * sp;
    }
    s.tr0 = t;
    s.tr = t;
    s.rated = null;
  }

  /** What the commentary says before the first exchange: the stances, and the partners a camp brought in. */
  private opening() {
    if (!this.logOn) return;
    const rf = this.ref;
    if (rf) {
      const habit = [rf.stop > 0.35 ? "quick to stop a fight" : rf.stop < -0.35 ? "known for letting them fight" : "", rf.stand > 0.35 ? "fast with the stand-up" : rf.stand < -0.35 ? "patient on the ground" : ""].filter(Boolean).join(", and ");
      this.say(`${rf.name} is the referee${habit ? `: ${habit}` : ""}.`, undefined, false, "read");
    }
    const wx = this.input.weather;
    if (wx) this.say(wx.sky === "heat" ? `A hot night in the open air: ${wx.temp}°C at the first bell. The gas tanks will be tested.` : `Rain over the open roof: the canvas is wet before the first bell, and the footing will matter.`, undefined, false, "read");
    const sw = this.s.find((s) => s.f.stance === "switch");
    if (sw) this.say(`${sw.name} switches stances: it'll be open stance whenever it suits, the rear hand and the kick to the open side.`, sw.i, false, "read");
    else if (this.open) this.say(`Southpaw against orthodox: an open-stance fight, the rear straight and the kick to the liver side there for both.`, undefined, false, "read");
    for (const s of this.s) {
      const d = s.cond.drill;
      if (d) this.say(`${s.name}'s camp brought in partners who ${d === "strike" ? "strike" : "wrestle"} like ${this.other(s).name}.`, s.i, false, "corner");
    }
    // What the tape found: the habit the plan is built to walk through.
    for (const s of this.s) {
      const t = s.fit.find((x) => x.tell);
      if (t?.tell) this.say(forOpponent(`${s.name}'s camp found it on the tape: ${this.other(s).name} ${TELLS[t.tell].text}. The plan is built for it.`, this.other(s).f.sex), s.i, false, "corner");
    }
    // A rematch: the one who learned more from the first fight.
    if (this.input.met) {
      const [x, y] = this.s[0].sv >= this.s[1].sv ? [this.s[0], this.s[1]] : [this.s[1], this.s[0]];
      if (x.sv - y.sv > 0.06) this.say(`They've done this before${this.input.met > 1 ? ` (${this.input.met} times)` : ""}, and ${x.name} looks like the one who studied it: ${x.f.sex === "F" ? "she" : "he"} knows what's coming.`, x.i, false, "read");
    }
    // Styles make fights: a counter is named before the first exchange, and whether it holds.
    for (const s of this.s) {
      s.counters.forEach((c) => {
        const why = c.why.charAt(0).toUpperCase() + c.why.slice(1);
        const o = this.other(s);
        const h = counterHold(c, s.f, o.f, o.plan);
        const tail = h.answered ? ` But ${o.name}'s camp saw it coming: ${c.answer.how}.` : h.need < 0.75 ? ` But ${s.name} may not have the tools to make it count.` : h.zone < 0.8 ? ` If ${s.name} can keep it there.` : "";
        this.say(`Styles make fights. ${s.name}: ${plainStyle(c.a)}. ${o.name}: ${plainStyle(c.b)}. ${why}.${tail}`, s.i, false, "read");
      });
      if (s.surp > 0.35) this.say(`${s.name} has never really seen anything like ${this.other(s).name}'s style. The first round will tell.`, this.other(s).i, false, "read");
      if (s.stNew > 0.45 && !s.surp) this.say(`${s.name} hasn't faced many ${this.other(s).f.stance === "switch" ? "switch-hitters" : "southpaws"}.`, this.other(s).i, false, "read");
    }
  }

  private side(f: Fighter, i: 0 | 1, plan: FightPlan, c: Partial<Condition> | undefined, tr: Traits, at: RangeSide, edge: RangeEdges): Side {
    const n = {} as Record<AttrKey, number>;
    for (const k of ATTRS) n[k] = norm(f.attrs[k]);
    const cond: Condition = { rust: 0, cut: 0, injury: 0, prep: 0, home: false, shortNotice: false, ...c };
    const wear = clamp((f.dmg - 60) / 500, 0, 0.3);
    // Yesterday's tournament fight: less in the tank, and a little less to take a shot with.
    const tired = cond.tired ?? 0;
    const chinRes = (0.5 + 0.9 * n.chin) * (1 - cond.cut * 0.18) * (1 - wear * 0.5) * (1 + 0.05 * (cond.size ?? 0)) * (1 - tired * 0.12);
    // A short camp: the gas tank isn't built, more so the later the call.
    const cap = 100 - cond.cut * 22 - (cond.shortNotice ? 1 + 3 * snHurt(cond.notice) : 0) + cond.prep * 3 - tired * 14 - (cond.heat ?? 0) * 6;
    const st = fightStyle(f);
    const craft = { s: masteryCurve(st.sm) - CRAFT_MID, w: masteryCurve(st.wm) - CRAFT_MID, g: masteryCurve(st.gm) - CRAFT_MID };
    return {
      f, i, name: f.surname, w: waysOf(f), fin: signatureOf(f), ends: 1, taps: 1, hunt: 1, n, plan, base: plan, d: dialsOf(plan), shouts: {}, tr, raw: traitsOf(f, false), counters: [], holds: [], trBase: tr, surp: 0, stNew: 0, read: [...BASE_READ] as [number, number, number], noted: {},
      sta: cap, cap, head: 100, body: 100, legs: 100, stun: 0, cut: 0, kd: 0, rated: null, pick: null, fh: 1, fhSta: NaN, fhHead: NaN, fhStun: false, cond, chinRes,
      rs: [], imp: [], gimp: [], agg: [], ctl: [], dmgDealt: [], unanswered: 0, ranP: 0, ranE: 0, hurtBy: "", hurtAt: -999, lastLanded: 0, wobbled: 0,
      night: 1 + this.rng.normal(0, FORM.night * (1.45 - f.hid.consistency / 20)),
      form: 1,
      sig: signatureFlags(f),
      rp: at.rp,
      at,
      edge,
      best: STANDING.indexOf(bestRange(edge)) as Range,
      rg: [],
      drift: 0,
      lvl: Math.max(0.15, ATTRS.reduce((a, k) => a + n[k], 0) / ATTRS.length),
      fouls: 0,
      ded: [],
      poked: 0,
      lured: 0,
      lures: 0,
      shotAt: -999,
      setUp: 0,
      soft: false,
      onArms: 0,
      ups: 0,
      upTries: 0,
      craft,
      hunted: blankHunted(),
      hunts: huntsOf(f),
      kdExp: 0,
      chg: [],
      p0: plan,
      fit: [],
      pm: {},
      sv: 0,
      tr0: tr,
    };
  }

  private startRoundStats() {
    // The referee's "fight!" and the walk to the centre: nothing lands in the first seconds. Without
    // them one fight in 180 ended inside seven seconds, ten times the UFC's own rate (four ever).
    this.t = MEET_SEC;
    this.place.push([MEET_SEC, 0, 0, 0, 0]);
    for (const s of this.s) {
      s.rg.push([0, 0, 0]);
      s.rs.push(blankRound());
      s.imp.push(0);
      s.gimp.push(0);
      s.agg.push(0);
      s.ctl.push(0);
      s.dmgDealt.push(0);
      s.ded.push(0);
      s.hunted = blankHunted();
      s.form = 1 + this.rng.normal(0, FORM.round);
      // Behind on the cards, a calm fighter keeps boxing and another starts to press.
      if (this.round > 1 && this.scoreDiff(s) < -0.5) s.form *= 1 + CALM_BEHIND * (s.n.composure - 0.6);
      // Behind going into the last: what a fighter has left is heart.
      if (this.round === this.rounds && this.round > 1 && this.scoreDiff(s) < -0.5) s.form *= 1 + DIG_DEEP * (s.n.heart - 0.5);
      s.rated = null;
    }
  }

  // ---------- helpers ----------

  private rs(s: Side): RoundStat {
    return s.rs[this.round - 1];
  }

  /**
   * Read both plans against the opponents again (engine/planfit.ts): at the start, and whenever
   * a plan changes. Off unless the fight asks for it.
   */
  private refit() {
    const fit = this.input.fit;
    if (!fit || !this.s) return;
    const mods = this.s.map((s) => {
      const k = fit[s.i]?.k ?? 0;
      s.fit = k > 0 ? fitOf(s.plan, s.f, this.other(s).f, !!fit[s.i]?.tells) : [];
      return k > 0 ? fitMods(s.fit, k, fit[s.i]?.blunt ?? 0) : { me: {}, opp: {} };
    });
    for (const s of this.s) {
      const pm: Partial<Record<AttrKey, number>> = {};
      const add = (m: Partial<Record<AttrKey, number>>) => {
        for (const [a, v] of Object.entries(m)) pm[a as AttrKey] = (pm[a as AttrKey] ?? 1) + (v as number);
      };
      add(mods[s.i].me);
      add(mods[1 - s.i].opp);
      s.pm = pm;
      s.rated = null;
    }
  }

  private other(s: Side): Side {
    return this.s[1 - s.i];
  }

  /** The strikes' weights as one is picked (pickStrike), kept rather than made for every pick. */
  private pickW = new Float64Array(STRIKE_LIST.length);

  /** Effective attribute 0..1 after fatigue, damage, rust and injury. */
  e(s: Side, k: AttrKey): number {
    // Tiredness and damage: worked out again only when the stamina, the head or a stun has changed.
    if (s.sta !== s.fhSta || s.head !== s.fhHead || s.stun > 0 !== s.fhStun) {
      // Heart is what's left when the tank isn't; a calm fighter keeps the hands up and the head clear when hurt.
      const low = clamp(0.55 + HEART_LOW * (s.n.heart - 0.6), 0.46, 0.64);
      const fat = low + (1 - low) * Math.pow(clamp(s.sta, 0, 100) / 100, 0.75);
      const hurt = 1 - 0.22 * Math.pow(1 - s.head / 100, 1.6) - (s.stun > 0 ? clamp(0.32 - CALM_HURT * (s.n.composure - 0.6), 0.16, 0.5) : 0);
      s.fh = fat * hurt;
      s.fhSta = s.sta;
      s.fhHead = s.head;
      s.fhStun = s.stun > 0;
    }
    let v = (s.rated ?? this.rate(s))[k] * s.fh;
    // Taken legs: slower feet, a weaker base against the shot, less spring in the shots.
    if (s.legs < 100) {
      if (k === "footwork" || k === "tdd" || k === "speed") v *= 0.62 + 0.38 * (s.legs / 100);
      else if (k === "power" || k === "kicks") v *= 0.8 + 0.2 * (s.legs / 100);
    }
    // A poked eye: the shots coming in are harder to see.
    if (s.poked > 0 && (k === "strikeDef" || k === "counters")) v *= 0.85;
    return v;
  }

  /**
   * What the night makes of every attribute before tiredness and damage: the form, the rust, an
   * injury carried in, the plan, the other camp's partners. It moves between rounds and when a
   * plan changes, so it's kept until then (rated = null) rather than worked out at every strike.
   */
  private rate(s: Side): Record<AttrKey, number> {
    const out = {} as Record<AttrKey, number>;
    for (const k of ATTRS) out[k] = this.rateOne(s, k);
    s.rated = out;
    return out;
  }

  private rateOne(s: Side, k: AttrKey): number {
    let v = s.n[k] * s.night * s.form;
    // A fast starter is sharper early and fades; a diesel engine warms up.
    if (s.sig.fast) v *= this.round === 1 ? 1.05 : this.round === 2 ? 1 : 0.96;
    else if (s.sig.diesel) v *= this.round === 1 ? 0.97 : this.round === 2 ? 1 : 1.035;
    if (s.cond.rust > 0) {
      const fade = this.round === 1 ? 1 : this.round === 2 ? 0.65 : 0.4;
      v *= 1 - s.cond.rust * 0.11 * fade;
    }
    if (s.cond.injury > 0) {
      v *= 1 - s.cond.injury * 0.05;
      // What the injured part does suffers most.
      const area = s.cond.injuryArea;
      const hit =
        area === "hand" ? k === "boxing" || k === "power" || k === "clinchStrikes" || k === "groundStrikes" || k === "counters"
        : area === "knee" || area === "leg" ? k === "kicks" || k === "footwork" || k === "takedowns" || k === "tdd" || k === "speed" || k === "scrambles"
        : area === "shoulder" || area === "arm" ? k === "takedowns" || k === "clinchControl" || k === "subs" || k === "boxing" || k === "topControl" || k === "passing"
        : area === "body" || area === "back" ? k === "cardio" || k === "strength" || k === "toughness" || k === "takedowns"
        : area === "head" ? k === "chin" || k === "composure"
        : false;
      if (hit) v *= 1 - s.cond.injury * 0.22;
    }
    if (s.cond.prep) v *= 1 + s.cond.prep * 0.025;
    const pm = s.pm[k];
    if (pm) v *= pm;
    // The other corner brought in partners who fight like this one.
    const seen = this.s[1 - s.i].cond.drill;
    // An unorthodox fighter can't be copied: the partners never looked like that.
    if (seen && DRILLED[seen].has(k)) v *= 1 - (1 - DRILL_BLUNT[seen]) * (this.s[1 - s.i].cond.drilled ?? 1) * (1 - 0.7 * s.tr.unread);
    if (s.cond.home && (k === "composure" || k === "heart")) v *= 1.04;
    if (k === "cardio") v *= 1 - s.cond.cut * 0.25;
    if (k === "strikeDef" || k === "subDef" || k === "tdd") v *= this.defMul;
    if (k === "subDef") v *= this.subDefMul;
    if (k === "strength") v *= 1 - s.cond.cut * 0.08;
    if (k === "cardio" && s.cond.shortNotice) v *= 1 - 0.02 * snHurt(s.cond.notice);
    const z = s.cond.size;
    if (z) {
      // Up a weight class: the bigger man is stronger and hits harder; the smaller one is a touch quicker.
      if (k === "strength") v *= 1 + 0.1 * z;
      else if (k === "power") v *= 1 + 0.06 * z;
      else if (k === "takedowns" || k === "tdd" || k === "clinchControl" || k === "topControl" || k === "passing") v *= 1 + 0.05 * z;
      else if (k === "speed") v *= 1 - 0.03 * z;
    }
    return v;
  }

  /** The attribute as it matters for choosing what to do: relative to the fighter's own level. */
  ce(s: Side, k: AttrKey): number {
    return this.e(s, k) * (0.66 / s.lvl);
  }

  /** While a combination is thrown, big moments wait here so the summary line comes first. */
  private buf: FightLogLine[] | null = null;
  private hits: Hit[] | null = null;
  /** Each line's sound (ui/fightsound.ts), beside the log and never in it. */
  private sounds: WeakMap<FightLogLine, LineSound> | null = null;
  /** The shot being landed was told by the line before it (a knee into the shot, a right hand on a caught kick): no line of its own. */
  private told = false;
  /** A shot that got no line of its own: heard with what it did, if it did anything (hurtSound). */
  private untold: ShotSound | null = null;
  /** Where the fight was at each line, beside the log like the sounds. */
  private places: WeakMap<FightLogLine, Place> | null = null;
  /** Where the exchange being held started: its summary line, said after the moments it holds but shown before them, is placed there. */
  private exAt: Place | null = null;

  /** How a line sounds at fight night: its shots, a body on the canvas, what a big shot did. */
  soundOf(line: FightLogLine): LineSound | undefined {
    return this.sounds?.get(line);
  }

  /** Where the fight was when a line was said (a fight rebuilt from its tape has none for the lines before). */
  whereAt(line: FightLogLine): Place | undefined {
    return this.places?.get(line);
  }

  /** Where the fight is now. */
  whereNow(): Place {
    return { pos: this.pos, range: this.range, fence: this.fence, top: this.top, ctrl: this.ctrl, gpos: this.gpos };
  }

  /** A combination starts: its big moments wait for the summary line, which goes where the combination started. */
  private hold() {
    this.buf = [];
    this.exAt = this.whereNow();
  }

  private say(text: string, side?: 0 | 1, big = false, kind?: string, snd?: LineSound) {
    if (!this.logOn) return;
    const line: FightLogLine = { r: this.round, t: Math.round(this.t), text, side, big, kind };
    if (snd) (this.sounds ??= new WeakMap()).set(line, snd);
    let at: Place;
    if (this.buf) at = this.whereNow();
    else {
      at = this.exAt ?? this.whereNow();
      this.exAt = null;
    }
    (this.places ??= new WeakMap()).set(line, at);
    if (this.buf) this.buf.push(line);
    else this.log.push(line);
  }

  /** A big moment's sound, with the shot behind it when no line told that shot. */
  private hurtSound(hurt: NonNullable<LineSound["hurt"]>): LineSound {
    const s: LineSound = { hurt };
    if (this.untold) s.shots = [this.untold];
    this.untold = null;
    return s;
  }

  /** A summary line that isn't said (the finish says it): its shots are heard with the first line that is. */
  private hearWith(held: FightLogLine[], hits: Hit[]) {
    const l = held[0];
    if (!l || !hits.length) return;
    (this.sounds ??= new WeakMap()).set(l, { ...this.sounds.get(l), shots: hits.map((h) => hitSound(h)) });
  }

  /** How much of a finish a five-round fight allows in this round (LONG); any other schedule, all of it. */
  private paced(k: "ko" | "sub"): number {
    return this.scheduled < 5 ? 1 : LONG[k][Math.min(this.round, 5) - 1];
  }

  private pickText(opts: string[]): string {
    return opts[Math.floor(this.crng.next() * opts.length)];
  }

  private spend(s: Side, cost: number) {
    // A late starter's first round costs less: the energy is saved for later.
    const save = this.round === 1 ? 1 - 0.3 * s.tr.late : 1;
    // A disciplined fighter doesn't waste any.
    s.sta = clamp(s.sta - cost * save * (1.12 - 0.2 * s.n.discipline) * (1.27 - 0.54 * s.n.cardio) * (1 + s.cond.cut * 0.3) * (1 + 0.18 * (s.cond.heat ?? 0)), 0, s.cap);
  }

  private recover(dt: number) {
    for (const s of this.s) {
      const r = 0.075 * (0.5 + 0.72 * s.n.cardio) * (0.55 + 0.45 * s.body / 100);
      let gain = r * dt;
      if (this.pos === "ground" && this.top !== s.i) gain *= 0.35;
      if (this.pos === "clinch" && this.ctrl !== s.i) gain *= 0.6;
      // A hot night: the breath comes back slower.
      if (s.cond.heat) gain *= 1 - 0.3 * s.cond.heat;
      s.sta = clamp(s.sta + gain, 0, s.cap);
      if (s.stun > 0) {
        s.stun = Math.max(0, s.stun - dt * (0.7 + 0.6 * s.n.recovery) * (s.sig.comeback ? 1.35 : 1) * (1 + 0.35 * s.tr.brawl));
      }
      if (s.poked > 0) s.poked = Math.max(0, s.poked - dt);
      if (s.lured > 0) s.lured = Math.max(0, s.lured - dt);
    }
  }

  // ---------- the loop ----------

  /** One exchange. Returns the seconds it took. */
  step(): number {
    if (this.over || this.between) return 0;
    this.exAt = null;
    this.steps++;
    this.inside++;
    const dt = this.exchange();
    this.inside--;
    this.settleWin();
    return dt;
  }

  /**
   * Over, however it ended (a finish, a foul, the cards, a corner or a doctor between
   * rounds, an action of the player's): the line's last point is the result.
   */
  private settleWin() {
    if (!this.over || !this.logOn) return;
    const last = this.wp[this.wp.length - 1];
    if (!last || last[1] !== this.winNow()) this.trackWin(true);
  }

  private exchange(): number {
    let dt: number;
    this.where = this.pos === "clinch" ? 3 : this.pos === "ground" ? 4 : this.range;
    const urgent = this.s.find((x) => x.now);
    const forced = urgent ? this.immediate(urgent) : null;
    if (forced !== null) dt = forced;
    else if (this.pos === "dist") dt = this.distance();
    else if (this.pos === "clinch") dt = this.clinch();
    else dt = this.ground();
    if (this.over) {
      this.trackWin(true);
      // The finishing exchange takes its time too: a knockout in the first exchange isn't at 0:00.
      // One that would have run past the horn ends somewhere in the time that was left, not on
      // the bell itself: capped at the round's end, one submission in eighteen came at 5:00.
      // From the fight's own dice (nothing draws them after a finish): the commentary's would let
      // what was said move the clock.
      if (this.endTime === this.t) {
        const left = this.roundSec - this.t;
        const took = dt < left ? Math.max(1, dt) : left * (0.3 + 0.65 * this.rng.next());
        this.endTime = Math.min(this.roundSec, this.t + took);
      }
      return dt;
    }
    const left = this.roundSec - this.t;
    if (dt > left) dt = left;
    this.place[this.round - 1][this.where] += dt;
    this.t += dt;
    this.recover(dt);
    this.maybeFoul();
    if (this.over) return dt;
    if (this.logOn) this.cues();
    this.aiReactAll();
    if (this.pos === "ground") this.s[this.top].ctl[this.round - 1] += dt;
    if (this.pos === "clinch") this.s[this.ctrl].ctl[this.round - 1] += dt * 0.5;
    if (this.pos === "ground") {
      this.rs(this.s[this.top]).ctrl += dt;
      this.topSec[this.top] += dt;
    }
    if (this.pos === "clinch") this.rs(this.s[this.ctrl]).ctrl += dt * 0.7;
    this.expireShouts();
    if (this.t >= this.roundSec - 0.01) this.finishRound();
    this.trackWin(this.between);
    return dt;
  }

  run(): FightOutcome {
    let guard = 0;
    while (!this.over && guard++ < 20000) {
      if (this.between) this.nextRound();
      else this.step();
    }
    return this.outcome();
  }

  // ---------- a watched fight: on tape, rebuilt from it, finished without the player ----------

  private rec(op: TapeOp) {
    if (this.tape && !this.inside) this.tape.push({ n: this.steps, op });
  }

  /** The tape so far (null when the fight isn't recorded). */
  tapeOf(): Tape | null {
    return this.tape ? { steps: this.steps, ops: this.tape } : null;
  }

  /** Rebuild a watched fight from its tape: the same exchanges, every input at the moment it came. Recording goes on from there. */
  static replay(input: FightInput, tape: Tape): FightSim {
    const sim = new FightSim(input);
    for (const e of tape.ops) {
      sim.runTo(e.n);
      sim.apply(e.op);
    }
    sim.runTo(tape.steps);
    sim.tape = tape.ops.slice();
    return sim;
  }

  private runTo(n: number) {
    let g = 0;
    while (this.steps < n && !this.over && !this.between && g++ < 50000) this.step();
  }

  private apply(op: TapeOp) {
    switch (op[0]) {
      case "act":
        this.act(op[1], op[2], op[3] ?? undefined);
        break;
      case "shout":
        this.shout(op[1], op[2]);
        break;
      case "clear":
        this.clearShout(op[1], op[2]);
        break;
      case "plan":
        this.setPlan(op[1], op[2]);
        break;
      case "corner":
        this.corner(op[1], op[2]);
        break;
      case "next":
        this.nextRound();
        break;
      case "towel":
        this.towel(op[1]);
        break;
      case "foulout":
        this.claimFoul(op[1]);
        break;
      case "advice":
        this.liveAdvice(op[1], op[2]);
        break;
      case "feedback":
        this.cornerFeedback(op[1]);
        break;
      case "call":
        this.noteCall(op[1]);
        break;
    }
  }

  /** A call answered by shouting it from the corner: what was called, and whether it was heard. */
  noteCall(c: CornerCall) {
    this.rec(["call", c]);
    this.calls.push(c);
  }

  /** Answer a corner call. The fighter acts on it; a manager shouts it, and it may go unheard. */
  answer(i: 0 | 1, adv: LiveAdvice, k: number, by: CornerCall["by"], asFighter: boolean): boolean {
    const op = adv.options[k];
    if (asFighter) return this.act(i, op.shout, { key: adv.key, text: adv.text, label: op.label, by });
    const ok = op.shout ? this.shout(i, op.shout) : true;
    this.noteCall({ i, r: this.round, t: Math.round(this.t), key: adv.key, text: adv.text, choice: op.label, by, shout: op.shout, ok });
    return ok;
  }

  /**
   * The rest of a watched fight, played out at once: side `i` answers the corner's calls
   * on instinct (or does what the corner says), and the corner spends each minute on the
   * breathing. Recorded like the rest of the fight.
   */
  playOut(i: 0 | 1, quality: number, follow: boolean, asFighter: boolean): FightOutcome {
    let g = 0;
    while (!this.over && g++ < 20000) {
      if (this.between) {
        this.corner(i, "recover");
        this.nextRound();
        continue;
      }
      this.step();
      const adv = this.liveAdvice(i, quality);
      if (adv) this.answer(i, adv, follow ? 0 : adv.instinct, follow ? "corner" : "instinct", asFighter);
      this.cornerFeedback(i);
    }
    return this.outcome();
  }

  /** The corner stops the fight between rounds: a TKO to the other side. */
  towel(i: 0 | 1) {
    if (!this.between || this.over) return;
    this.rec(["towel", i]);
    const s = this.s[i];
    this.between = false;
    this.finish(this.other(s), "TKO", "Corner stoppage");
    this.endTime = this.roundSec;
    this.say(`${s.name}'s corner has seen enough and waves it off. The fight is over.`, this.other(s).i, true, "finish");
    this.settleWin();
  }

  /** Between rounds: the fighter fouled (a low blow, an eye poke) in the round just over may still say they can't go on. */
  canClaimFoul(i: 0 | 1): boolean {
    return this.between && !this.over && this.s[i].fouled === this.round;
  }

  /**
   * The fighter can't go on after the accidental foul: a no contest before the halfway mark
   * (two rounds of three, three of five), the scorecards after it, a technical decision.
   */
  claimFoul(i: 0 | 1) {
    if (!this.canClaimFoul(i)) return;
    this.rec(["foulout", i]);
    const s = this.s[i];
    this.between = false;
    this.t = this.roundSec;
    const half = this.rounds >= 5 ? 3 : 2;
    if (this.round < half) {
      this.over = true;
      this.winner = null;
      this.method = "NC";
      this.detail = "Accidental foul";
      this.endRound = this.round;
      this.endTime = this.roundSec;
      this.say(`${s.name} tells the doctor it's no good after the accidental foul. The fight is waved off: a no contest.`, undefined, true, "finish");
      return;
    }
    this.decide(true);
    this.endTime = this.roundSec;
    this.say(`${s.name} tells the doctor it's no good after the accidental foul. It goes to the scorecards: a technical decision.`, undefined, true, "finish");
    this.settleWin();
  }

  /** Corner time: AI corners adjust, then the next round starts. */
  nextRound() {
    if (!this.between || this.over) return;
    this.rec(["next"]);
    for (const s of this.s) {
      // Shouts were for that round; a new round starts from the plan.
      s.shouts = {};
      if (this.aiCorner[s.i]) this.aiAdjust(s);
      else {
        s.plan = s.base;
        s.d = dialsOf(s.base);
        this.refit();
        this.knowsTheScore(s);
      }
      notePlanChange(s, s.p0, s.plan, this.round + 1, false);
      s.p0 = s.plan;
      // A minute on the stool to think: the reads go further for a thinking fighter.
      s.sv = Math.min(1, s.sv + 0.03 * (0.3 + this.e(s, "fightIQ")) * (1 + s.tr.solve));
      s.noted.up = false;
      s.noted.down = false;
      // The habit shows again, and the plan was ready for it (commentary only).
      const tells = s.fit.filter((x) => x.tell);
      if (this.logOn && tells.length && this.crng.next() < 0.5) {
        const t = tells[Math.floor(this.crng.next() * tells.length)].tell!;
        this.say(forOpponent(TELLS[t].line, this.other(s).f.sex), s.i, false, "read");
      }
      // In the corner they reset their guard a little.
      for (let k = 0; k < 3; k++) s.read[k] = s.read[k] * 0.65 + BASE_READ[k] * 0.35;
    }
    this.between = false;
    this.round += 1;
    // The styles for the new round: each side has had a minute to work out what's beating it.
    for (const s of this.s) {
      this.restyle(s);
      this.playTheScore(s);
      this.whatPays(s);
    }
    this.t = 0;
    this.pos = "dist";
    this.fence = -1;
    this.range = 0;
    this.quiet = 0;
    this.startRoundStats();
    this.say(`Round ${this.round} begins.`, undefined, true, "round");
  }

  setPlan(i: 0 | 1, plan: FightPlan) {
    this.rec(["plan", i, { ...plan }]);
    const s = this.s[i];
    // During a round it counts for that round; one made between rounds shows in the next round's plan.
    if (!this.between) notePlanChange(s, s.base, plan, this.round, true);
    s.base = plan;
    s.plan = applyShouts(plan, s.shouts);
    s.d = dialsOf(s.plan);
    this.refit();
  }

  /** A shout from the corner, followed or not depending on discipline and damage. */
  shout(i: 0 | 1, sh: Shout): boolean {
    this.rec(["shout", i, sh]);
    const s = this.s[i];
    const def = SHOUT_BY_ID[sh];
    const listen = 0.45 + 0.45 * s.n.discipline - (s.stun > 0 ? 0.25 : 0) - (1 - s.head / 100) * 0.2;
    if (!this.rng.chance(clamp(listen, 0.15, 0.95))) {
      this.say(`${s.name}'s corner is shouting "${forOpponent(def.label, this.other(s).f.sex).replace(/[!.]$/, "")}", but ${s.name} isn't listening.`, s.i, false, "corner");
      return false;
    }
    s.shouts = { ...s.shouts, [def.group]: sh };
    s.plan = applyShouts(s.base, s.shouts);
    s.d = dialsOf(s.plan);
    this.refit();
    if (sh === "check") s.read[2] = Math.min(0.5, s.read[2] + 0.1);
    if (sh === "defend") s.read[0] = Math.min(0.8, s.read[0] + 0.08);
    // The corner gets through: back to the plan.
    if (CAREFUL.has(sh)) s.lured = 0;
    this.normRead(s);
    this.say(`${s.name} hears the corner: "${forOpponent(def.label, this.other(s).f.sex).replace(/[!.]$/, "")}".`, s.i, false, "corner");
    return true;
  }

  /** Take a shout back: the plan for that part of the fight returns. */
  clearShout(i: 0 | 1, g: ShoutGroup) {
    const s = this.s[i];
    if (!s.shouts[g]) return;
    this.rec(["clear", i, g]);
    const next = { ...s.shouts };
    delete next[g];
    s.shouts = next;
    s.plan = applyShouts(s.base, s.shouts);
    s.d = dialsOf(s.plan);
    this.refit();
  }

  private normRead(s: Side) {
    const t = s.read[0] + s.read[1] + s.read[2];
    for (let k = 0; k < 3; k++) s.read[k] /= t;
  }

  /** How open each level is: above 1 the guard has moved away from it, below 1 it is covered. */
  openness(s: Side): [number, number, number] {
    return [0, 1, 2].map((k) => clamp(Math.pow(BASE_READ[k] / s.read[k], 0.45), 0.62, 1.35)) as [number, number, number];
  }

  /** The defender learns from what comes at them: the guard drifts towards it. */
  private adapt(def: Side, att: Side, zone: Zone, landed: boolean) {
    const z = ZI[zone];
    let a = (0.02 + 0.045 * this.e(def, "fightIQ")) * (1 + 0.8 * def.tr.read) * (1 - 0.45 * att.tr.mix) * (1 - 0.4 * att.tr.unread) * (landed ? 1.6 : 1);
    // A switch hitter changes the look: harder to read.
    if (att.f.stance === "switch") a *= 0.92;
    if (att.d.mix) a *= 0.7;
    if (def.d.checkLegs && z === 2) a *= 1.3;
    const r = def.read;
    for (let k = 0; k < 3; k++) r[k] = r[k] * (1 - a) + (k === z ? a : 0);
    this.learn(def, att, landed ? 1.3 : 1);
    if (!this.logOn) return;
    const ratio = r[z] / BASE_READ[z];
    const key = `read${z}`;
    if (ratio > (z === 0 ? 1.25 : 1.65) && !def.noted[key]) {
      def.noted[key] = true;
      const she = def.f.sex === "F";
      this.say(
        z === 2
          ? `${def.name} has read the low kicks: ${she ? "she's" : "he's"} lifting the shin early now.`
          : z === 1
            ? `${def.name} is keeping the elbows tight: the body shots have been noticed.`
            : `${def.name} shells up high: ${she ? "she's" : "he's"} had enough of the head shots.`,
        def.i, false, "read",
      );
    } else if (ratio < (z === 0 ? 1.1 : 1.35)) def.noted[key] = false;
  }

  private expireShouts() {
    // shouts last until the end of the round
  }

  /** Between rounds the corner gives water, works the cut, and fixes the plan. */
  corner(i: 0 | 1, focus: CornerFocus) {
    this.rec(["corner", i, focus]);
    const s = this.s[i];
    if (focus === "recover") s.sta = clamp(s.sta + 6 + 6 * s.n.recovery, 0, s.cap);
    if (focus === "cut" && s.cut > 0) s.cut = Math.max(0, s.cut - (this.rng.chance(0.55) ? 1 : 0));
    if (focus === "head") s.head = clamp(s.head + 4 + 3 * s.n.recovery, 0, 100);
    // The corner shows what they saw: a fighter who can take it in starts the round a step ahead.
    if (focus === "tactics") s.sv = Math.min(1, s.sv + 0.06 * (0.3 + this.e(s, "fightIQ")));
  }

  /** Told never to shoot, by the player: the plan as it stands says no takedowns (a change between rounds counts at once). */
  private noShots(s: Side): boolean {
    return this.own[s.i] && s.base.takedowns <= 0;
  }

  private aiAdjust(s: Side) {
    // Reset any shout, then tweak for the state of the fight.
    s.shouts = {};
    const o = this.other(s);
    // Not every fighter takes in what the corner says: the lower the fight IQ, the more often it's the same plan again.
    const deaf = lack(this.e(s, "fightIQ"));
    if (deaf > 0 && this.rng.chance(0.6 * deaf)) {
      s.plan = s.base;
      s.d = dialsOf(s.base);
      this.refit();
      return;
    }
    const p = { ...s.base };
    const behind = this.scoreDiff(s) < -0.5;
    const ahead = this.scoreDiff(s) > 1;
    const last = this.round + 1 === this.rounds;
    if (s.sta < 45) p.tempo = clamp(p.tempo - 1, -2, 2);
    if (behind && last) {
      p.tempo = clamp(p.tempo + 1, -2, 2);
      p.risk = clamp(p.risk + 1, -2, 2);
      p.counter = clamp(p.counter - 1, -2, 2);
    }
    if (ahead && last && (s.n.discipline > 0.5 || s.n.fightIQ > 0.55)) p.risk = clamp(p.risk - 1, -2, 2);
    // A striker being taken down keeps the fight standing.
    const tdAgainst = o.rs.reduce((a, r) => a + r.tdL, 0);
    if (tdAgainst >= 2 && p.takedowns <= 1) p.defense = "tdd";
    // A grappler losing on the feet shoots more.
    if (behind && s.n.takedowns > o.n.tdd + 0.08 && !this.noShots(s)) p.takedowns = clamp(p.takedowns + 1, 0, 4);
    // Legs chopped: stop kicking, move in.
    if (s.legs < 55 && p.range < 1) p.range += 1;
    // The range battle: beaten where it was fought, go where the edge is.
    const myR = s.rg[this.round - 1] ?? [0, 0, 0];
    const hisR = o.rg[this.round - 1] ?? [0, 0, 0];
    if (s.best === 2 && hisR[0] + hisR[1] >= myR[0] + myR[1] + 5 && p.range < 2) p.range += 1;
    if (s.best === 0 && hisR[2] >= myR[2] + 4 && p.range > -2) {
      p.range -= 1;
      p.clinch = Math.min(p.clinch, 0);
    }
    if (o.legs < 60 && s.n.kicks > 0.55) p.target = "legs";
    // A smart corner sees where the guard has gone and sends the shots elsewhere.
    const open = this.openness(o);
    const t: 0 | 1 | 2 | null = p.target === "legs" ? 2 : p.target === "body" ? 1 : p.target === "head" ? 0 : null;
    if (t !== null && open[t] < 0.85 && s.n.fightIQ > 0.45) p.target = "opening";
    s.plan = p;
    s.d = dialsOf(p);
    this.refit();
  }

  /**
   * A thinking fighter knows the scorecards going into the last round, whatever the corner says:
   * ahead, no risks; behind, it's now or never.
   */
  private knowsTheScore(s: Side) {
    if (this.round + 1 !== this.rounds || this.e(s, "fightIQ") < 0.55) return;
    const d = this.scoreDiff(s);
    if (d > 1) {
      s.d = dialsOf({ ...s.plan, risk: clamp(s.plan.risk - 1, -2, 2) });
      this.say(`${s.name} knows the cards: ahead going into the last, and there's nothing to give away now.`, s.i, false, "read");
    } else if (d < -0.5) {
      s.d = dialsOf({ ...s.plan, risk: clamp(s.plan.risk + 1, -2, 2), tempo: clamp(s.plan.tempo + 1, -2, 2) });
      this.say(`${s.name} knows the cards are the wrong way: this round has to be won, and won clearly.`, s.i, false, "read");
    }
  }

  /** The strategic grappler plays the score: holds position when ahead, hunts the neck when behind. */
  private playTheScore(s: Side) {
    const k = s.tr0.score;
    if (!k) return;
    const d = this.scoreDiff(s);
    const ahead = d > 1;
    const behind = d < -0.5;
    s.tr = {
      ...s.tr0,
      hunt: Math.max(0, s.tr0.hunt + (behind ? 0.6 : ahead ? -0.25 : 0) * k),
      hold: Math.max(0, s.tr0.hold + (ahead ? 0.5 : behind ? -0.3 : 0) * k),
      getup: Math.max(0, s.tr0.getup + (ahead ? 0.2 : 0) * k),
    };
  }

  /** The long-and-short fighter counts what's landing: the next round goes to the range that has paid best so far, once there's enough to go by. */
  private whatPays(s: Side) {
    if (s.tr.adapt <= 0.05) return;
    const mine = this.landedAt(s.i);
    const his = this.landedAt((1 - s.i) as 0 | 1);
    let at = -1;
    let top = -Infinity;
    for (let r = 0; r < 3; r++) {
      const n = mine[r] + his[r];
      if (n < 6) continue;
      const v = (mine[r] - his[r]) / Math.sqrt(n);
      if (v > top) {
        top = v;
        at = r;
      }
    }
    if (at < 0 || at === s.best) return;
    s.best = at as Range;
    this.say(`${s.name} knows where it's working now, and takes the fight there: ${["long range", "boxing range", "inside"][at]}.`, s.i, false, "read");
  }

  /** Under pressure, hurt or out of air: a fighter without the fight IQ and the composure makes mistakes. 0..0.5. */
  private panic(s: Side): number {
    if (s.stun <= 0 && s.sta >= 30) return 0;
    return lack((this.e(s, "fightIQ") + this.e(s, "composure")) / 2);
  }

  /** How fast a fighter works an opponent out, per attack seen. */
  private solveRate(s: Side, o: Side): number {
    return 0.0016 * (0.35 + 1.3 * this.e(s, "fightIQ")) * (1 + 1.6 * s.tr.solve + 0.4 * s.tr.read + (s.sig.thinker ? 0.5 : 0))
      * (1 - 0.45 * o.tr.mix) * (1 - 0.35 * o.tr.volume) * (1 - 0.5 * o.tr.unread) * (1 - 0.25 * o.tr.rhythm) * (1.25 - 0.6 * this.e(o, "fightIQ"))
      * (1 - 0.4 * s.surp * Math.pow(0.55, this.round - 1)) * (o.f.stance === "switch" ? 0.88 : 1);
  }

  /** The reads build: a thinking fighter learns from every attack that comes. The commentary says when one is a step ahead. */
  private learn(s: Side, o: Side, k: number) {
    const before = s.sv;
    s.sv = Math.min(1, s.sv + this.solveRate(s, o) * k);
    if (!this.logOn || s.sv - o.sv < 0.12) return;
    const she = s.f.sex === "F";
    if (before < 0.45 && s.sv >= 0.45 && !s.noted.solve1) {
      s.noted.solve1 = true;
      this.say(`${s.name} has the timing now: ${she ? "she's" : "he's"} a beat ahead of what ${o.name} throws.`, s.i, false, "read");
    } else if (before < 0.75 && s.sv >= 0.75 && !s.noted.solve2) {
      s.noted.solve2 = true;
      this.say(`${s.name} has solved ${o.name}: ${she ? "she" : "he"} knows what's coming before it comes.`, s.i, false, "read");
    }
  }

  /** What the corner sees between rounds: plain advice from the state of the fight. */
  /** The corner's notes at each break, kept so the next break can say what changed. */
  private noteMemo = new Map<string, { text: string; shout?: Shout }[]>();

  cornerNotes(i: 0 | 1): { text: string; shout?: Shout }[] {
    const key = `${i}:${this.round}`;
    const kept = this.noteMemo.get(key);
    if (kept) return kept;
    const made = this.makeCornerNotes(i);
    // What's new comes first; what the corner already said last break goes to the back.
    const before = new Set((this.noteMemo.get(`${i}:${this.round - 1}`) ?? []).map((n) => n.text));
    const fresh = made.filter((n) => !before.has(n.text));
    const notes = [...fresh, ...made.filter((n) => before.has(n.text))].slice(0, 4);
    this.noteMemo.set(key, notes);
    return notes;
  }

  /** Who won each round so far on the judges' cards, from a side's view: 1 won, -1 lost, 0 even. */
  private roundsWon(s: Side): number[] {
    return this.cards.map((r) => Math.sign(r.reduce((a, j) => a + Math.sign(j[s.i] - j[1 - s.i]), 0)));
  }

  private makeCornerNotes(i: 0 | 1): { text: string; shout?: Shout }[] {
    const me = this.s[i];
    const o = this.other(me);
    const notes: { text: string; shout?: Shout }[] = [];
    const he = o.f.sex === "F" ? "she" : "he";
    const his = o.f.sex === "F" ? "her" : "his";
    // What changed since the last break: the momentum, and the work rate.
    const won = this.roundsWon(me);
    const cur = won[this.round - 1] ?? 0;
    const prev = won[this.round - 2];
    if (prev !== undefined && cur > 0 && prev < 0) notes.push({ text: `That one was yours: you've turned it around. Same again.` });
    else if (prev !== undefined && cur < 0 && prev > 0) notes.push({ text: `${he.charAt(0).toUpperCase() + he.slice(1)} took that one back. What worked in round ${this.round - 1}? Go back to it.` });
    const nowL = me.rs[this.round - 1]?.sigL ?? 0;
    const thenL = me.rs[this.round - 2]?.sigL;
    if (thenL !== undefined && thenL >= 8 && nowL <= thenL * 0.6) notes.push({ text: `Your output dropped: ${nowL} landed that round, ${thenL} the one before. Let your hands go.`, shout: "push" });
    else if (thenL !== undefined && nowL >= 8 && nowL >= thenL * 1.6) notes.push({ text: `Much busier that round: ${nowL} landed, ${thenL} the one before. Keep that pace.` });
    const open = this.openness(o);
    const covered = [0, 1, 2].filter((z) => open[z] < 0.85);
    const opens = [0, 1, 2].filter((z) => open[z] > 1.1).sort((a, b) => open[b] - open[a]);
    if (covered.length && opens.length) {
      notes.push({ text: `${o.name} is guarding the ${ZONE_WORD[covered[0]]} now. The ${ZONE_WORD[opens[0]]} ${opens[0] === 2 ? "are" : "is"} open: go there.`, shout: opens[0] === 0 ? "head" : opens[0] === 1 ? "body" : "legs" });
    }
    // The weak spots hunted in the round just fought, named: ours they found, theirs we found.
    const mine = huntNote(me.hunted, true, o, me);
    if (mine) notes.push(mine);
    const theirs = huntNote(o.hunted, false, o, o);
    if (theirs) notes.push(theirs);
    if (o.legs < 55 && open[2] >= 0.9) notes.push({ text: `${his.charAt(0).toUpperCase() + his.slice(1)} lead leg is hurt (${Math.round(o.legs)}%). Keep chopping it.`, shout: "legs" });
    if (o.body < 60) notes.push({ text: `The body shots are working: ${he}'s slowing down.`, shout: "body" });
    if (o.sta < 45 && me.sta > o.sta + 10) notes.push({ text: `${o.name} is tired. Push the pace now.`, shout: "push" });
    if (me.sta < 40) notes.push({ text: `You're running on fumes. Slow it down and pick your shots.`, shout: "calm" });
    if (me.head < 55) notes.push({ text: `You're getting hit clean too often. Hands up, move the head.`, shout: "defend" });
    if (me.legs < 60 && o.rs.reduce((a, r) => a + r.leg, 0) >= 8) notes.push({ text: `${he.charAt(0).toUpperCase() + he.slice(1)}'s chopping your leg. Check the kicks.`, shout: "check" });
    // The range battle, from the round just fought.
    const myR = me.rg[this.round - 1] ?? [0, 0, 0];
    const hisR = o.rg[this.round - 1] ?? [0, 0, 0];
    const He = he.charAt(0).toUpperCase() + he.slice(1);
    const him = o.f.sex === "F" ? "her" : "him";
    if (me.best === 2 && myR[2] >= hisR[2] + 4) notes.push({ text: `Inside you won it ${myR[2]} to ${hisR[2]}. Get back in there.`, shout: "inside" });
    else if (me.best === 2 && hisR[0] + hisR[1] >= myR[0] + myR[1] + 5) notes.push({ text: `${o.name} won it at range, ${hisR[0] + hisR[1]} to ${myR[0] + myR[1]}. Close the distance: inside, ${insideTools(me)}.`, shout: "inside" });
    if (me.best === 0 && hisR[2] >= myR[2] + 4) notes.push({ text: `${He} keeps getting inside (${hisR[2]} landed in close). Jab and move: keep ${him} long.`, shout: "jab" });
    // The takedowns, told for the round just fought.
    const tdAgainst = o.rs.reduce((a, r) => a + r.tdL, 0);
    const myTd = me.rs.reduce((a, r) => a + r.tdL, 0);
    const tdNow = o.rs[this.round - 1]?.tdL ?? 0;
    const myTdNow = me.rs[this.round - 1]?.tdL ?? 0;
    if (tdAgainst >= 2 && tdNow > 0) notes.push({ text: `${he.charAt(0).toUpperCase() + he.slice(1)}'s taking you down${tdNow === 2 ? ", twice that round" : tdNow > 2 ? `, ${tdNow} times that round` : " again"}. Stay off the fence and keep it standing.`, shout: "stand" });
    else if (tdAgainst >= 2) notes.push({ text: `You kept it standing that round. That's how it's won: stay off the fence.` });
    else if (myTd >= 2 && myTdNow > 0) notes.push({ text: `The wrestling is working. Keep taking ${o.f.sex === "F" ? "her" : "him"} down.`, shout: "takedown" });
    const lead = this.scoreDiff(me);
    const left = this.rounds - this.round;
    if (lead < -0.4) notes.push({ text: left <= 1 ? `You're behind on the cards. You need a finish or a big round.` : `You're behind on the cards. You need this round.`, shout: left <= 1 ? "finish" : "push" });
    else if (lead > 1 && left <= 1) notes.push({ text: `You're ahead. Stay safe, don't give it away.` });
    if (!notes.length) notes.push({ text: cur < 0 ? `Nothing's broken: it was the small things. Be first, and have the last word before the bell.` : cur > 0 ? `It's going to plan. Same again.` : `Nothing in it so far. Be first in every exchange, and finish the round stronger.` });
    return notes.slice(0, 4);
  }

  // ---------- live corner calls ----------

  /** Fight time from the first bell, in seconds. */
  private clockAll(): number {
    return (this.round - 1) * this.roundSec + this.t;
  }

  /** Who is winning the round so far, from this side's view: -1 losing it clearly .. 1 winning it clearly. */
  roundEdge(i: 0 | 1): number {
    const r = this.round - 1;
    const me = this.s[i];
    const o = this.other(me);
    const a = (me.imp[r] ?? 0) + (me.gimp[r] ?? 0) * me.w.hit;
    const b = (o.imp[r] ?? 0) + (o.gimp[r] ?? 0) * o.w.hit;
    return clamp((a - b) / (4 + 0.25 * (a + b)), -1, 1);
  }

  /**
   * The corner reads the fight and calls something: urgent calls when someone
   * is hurt or pinned, strategic ones about the pace, the opening, the cards.
   * A better head coach (quality 0..1) notices sooner and reads the guard.
   * Uses no randomness: asking never changes the fight.
   */
  liveAdvice(i: 0 | 1, quality = 0.6): LiveAdvice | null {
    const a = this.advise(i, quality);
    // A call given starts its cooldown: that's a change to the fight, so it goes on the tape.
    if (a) this.rec(["advice", i, quality]);
    return a;
  }

  private advise(i: 0 | 1, quality: number): LiveAdvice | null {
    if (this.over || this.between) return null;
    const me = this.s[i];
    const o = this.other(me);
    const now = this.clockAll();
    if (now - this.lastAdvice[i] < 14) return null;
    const she = o.f.sex === "F";
    const he = she ? "she" : "he";
    const him = she ? "her" : "him";
    const his = she ? "her" : "his";
    const He = he.charAt(0).toUpperCase() + he.slice(1);
    const His = his.charAt(0).toUpperCase() + his.slice(1);
    const left = this.roundSec - this.t;
    const r = this.round - 1;
    const active = (sh: Shout | null) => !!sh && Object.values(me.shouts).includes(sh);
    const noShots = this.noShots(me);
    const make = (key: string, cooldown: number, urgent: boolean, lasts: number, text: string, all: AdviceOption[]): LiveAdvice | null => {
      const options = noShots ? all.filter((x) => x.shout !== "takedown") : all;
      if (now - (this.adviceAt[i][key] ?? -9999) < cooldown) return null;
      if (active(options[0].shout)) return null;
      this.adviceAt[i][key] = now;
      this.lastAdvice[i] = now;
      options[0].primary = true;
      const a: LiveAdvice = { key, text, options, urgent, round: this.round, t: Math.round(this.t), until: Math.min(this.roundSec, this.t + lasts), instinct: 0 };
      a.instinct = this.instinctFor(me, a);
      return a;
    };
    const open = this.openness(o);
    const myRound = me.rs[r];
    const oRound = o.rs[r];

    // Urgent: someone is hurt.
    if (me.stun > 0) return make("hurt", 25, true, 8, "You're hurt! Survive this!", [
      { label: `Tie ${him} up`, shout: "clinch" }, { label: "Hands up, survive", shout: "defend" }, { label: "Fire back", shout: "power" },
    ]);
    if (o.stun > 0) return make("finish", 20, true, 7, `${He}'s hurt! Finish ${him}!`, [
      { label: "Finish it!", shout: "finish" }, { label: "Stay composed", shout: null },
    ]);
    // Drawn into a brawl: the corner sees it, and wants the plan back.
    if (me.lured > 5 && this.pos === "dist") return make("brawl", 60, true, 10, "You're brawling! Back to the game plan!", [
      { label: "Use the jab, stay long", shout: "jab" }, { label: "Slow down, breathe", shout: "calm" }, { label: `Trade with ${him}`, shout: null },
    ]);
    // On the ground.
    if (this.pos === "ground" && this.top === o.i) {
      const guard = me.tr.guard > 0.3 || me.n.subs > 0.62;
      return make("bottom", 55, false, 25, guard ? `Attack from the bottom: ${he}'s leaving an arm in!` : "Don't stay on your back! Get up!", guard
        ? [{ label: "Hunt the submission", shout: "subs" }, { label: "Get up now!", shout: "getup" }]
        : [{ label: "Get up now!", shout: "getup" }, { label: "Hunt the submission", shout: "subs" }]);
    }
    if (this.pos === "ground" && this.top === me.i) {
      const neck = me.n.subs > me.n.groundStrikes + 0.08 || o.sta < 40;
      return make("top", 55, false, 25, neck ? `${He}'s tired underneath. Look for the neck!` : "Posture up and let the hands go!", neck
        ? [{ label: "Hunt the submission", shout: "subs" }, { label: "Ground and pound", shout: "gnp" }, { label: `Hold ${him} down`, shout: "control" }]
        : [{ label: "Ground and pound", shout: "gnp" }, { label: "Hunt the submission", shout: "subs" }, { label: `Hold ${him} down`, shout: "control" }]);
    }
    // The fence.
    if (this.pos === "dist" && this.fence === me.i && this.quiet === 0) return make("fence", 75, true, 12, "You're on the fence! Get off it!", [
      { label: "Circle off the fence", shout: "circle" }, { label: `Tie ${him} up`, shout: "clinch" },
    ]);
    if (this.pos === "dist" && this.fence === o.i && !noShots && this.e(me, "takedowns") > this.e(o, "tdd") - 0.02) return make("tdChance", 70, true, 10, `${He}'s on the fence. Take ${him} down!`, [
      { label: `Take ${him} down!`, shout: "takedown" }, { label: "Keep striking", shout: null },
    ]);
    // The end of the round and the cards.
    const edge = this.roundEdge(i);
    if (left < 40 && left > 5 && Math.abs(edge) < 0.35) return make(`steal${this.round}`, 9999, false, 35, "Thirty seconds! Steal the round!", [
      { label: "Push the pace!", shout: "push" }, { label: `Take ${him} down!`, shout: "takedown" }, { label: "Stay safe", shout: null },
    ]);
    if (this.round === this.rounds && this.scoreDiff(me) < -0.5 && this.t > this.roundSec * 0.3) return make("behind", 9999, false, 45, "You're down on the cards. You need a finish!", [
      { label: "Finish it!", shout: "finish" }, { label: `Take ${him} down!`, shout: "takedown" }, { label: "Push the pace!", shout: "push" },
    ]);
    if (this.round === this.rounds && this.scoreDiff(me) > 1 && this.t > this.roundSec * 0.3) return make("ahead", 9999, false, 45, "You're winning this. Stay smart, don't get caught.", [
      { label: "Use the jab, stay long", shout: "jab" }, { label: "Hands up, survive", shout: "defend" }, { label: "Keep pushing", shout: null },
    ]);
    // The gas tanks.
    if (o.sta < 50 + 10 * quality && me.sta > o.sta + 8) return make("oppTired", 90, false, 25, `${He}'s breathing hard. Push the pace!`, [
      { label: "Push the pace!", shout: "push" }, { label: "Keep it steady", shout: null },
    ]);
    if (me.sta < 42) return make("meTired", 90, false, 25, "You're gassing. Slow it down and breathe.", [
      { label: "Slow down, breathe", shout: "calm" }, { label: "Push through", shout: null },
    ]);
    // The guard: a good coach sees where it has gone.
    const best = [0, 1, 2].sort((a, b) => open[b] - open[a])[0];
    const covered = [0, 1, 2].filter((z) => open[z] < 0.88);
    if (quality >= 0.35 && covered.length && open[best] > 1.25 - 0.15 * quality) {
      const words = ["head", "body", "legs"];
      const go: Shout = best === 0 ? "head" : best === 1 ? "body" : "legs";
      return make("opening", 70, false, 30, `${He}'s covering the ${words[covered[0]]}. The ${words[best]} ${best === 2 ? "are" : "is"} open!`, [
        { label: best === 0 ? "Go upstairs" : best === 1 ? "Go to the body" : "Chop the legs", shout: go }, { label: "Find the opening", shout: "opening" }, { label: "Mix it up", shout: "mix" },
      ]);
    }
    // Damage that shows.
    if (o.legs < 72 && (myRound?.leg ?? 0) >= 4 && open[2] >= 0.9) return make("legHurt", 80, false, 30, `${His} lead leg is going. Chop it down!`, [
      { label: "Chop the legs", shout: "legs" }, { label: "Go upstairs", shout: "head" },
    ]);
    if (o.body < 72 && (myRound?.body ?? 0) >= 4) return make("bodyHurt", 80, false, 30, `The body shots are hurting ${him}. Dig to the body!`, [
      { label: "Go to the body", shout: "body" }, { label: "Head hunting", shout: "head" },
    ]);
    if (me.legs < 75 && (oRound?.leg ?? 0) >= 4) return make("myLeg", 80, false, 30, `${He}'s chopping your leg. Check the kicks!`, [
      { label: "Check the kicks", shout: "check" }, { label: `Walk ${him} down`, shout: "pressure" },
    ]);
    // The range battle: kept on the outside, swarmed inside, or winning in close.
    if (this.pos === "dist") {
      const myR = me.rg[r] ?? [0, 0, 0];
      const hisR = o.rg[r] ?? [0, 0, 0];
      const tool = o.tr.teep > 0.3 && techOf(o.f, "teep") > 0 ? "teep" : "jab";
      if (me.best === 2 && hisR[0] + hisR[1] >= myR[0] + myR[1] + 4 && myR[2] <= hisR[2] + 1) return make("getInside", 80, false, 30, `${He}'s keeping you on the end of the ${tool}. Get inside: ${insideTools(me)}!`, [
        { label: "Get inside!", shout: "inside" }, { label: `Walk ${him} down`, shout: "pressure" }, { label: `Tie ${him} up`, shout: "clinch" },
      ]);
      if (me.best === 0 && hisR[2] >= myR[2] + 4) return make("keepOut", 80, false, 30, `${He}'s doing ${his} damage inside. Keep ${him} on the end of the ${me.tr.teep > 0.3 && techOf(me.f, "teep") > 0 ? "teep" : "jab"}!`, [
        { label: "Use the jab, stay long", shout: "jab" }, { label: "Circle out", shout: "circle" }, { label: `Tie ${him} up`, shout: "clinch" },
      ]);
      if (me.best === 2 && myR[2] >= hisR[2] + 5 && myR[2] >= 6) return make("stayInside", 150, false, 30, `It's working in close: ${myR[2]} landed inside this round. Stay in the pocket!`, [
        { label: "Stay inside", shout: "inside" }, { label: "Keep mixing it up", shout: null },
      ]);
    }
    // The wrestling and the range.
    if ((oRound?.tdL ?? 0) >= 2) return make("tdAgainst", 90, false, 30, `${He}'s taking you down at will. Keep it standing!`, [
      { label: "Keep it standing", shout: "stand" }, { label: "Circle off the fence", shout: "circle" },
    ]);
    if (this.pos === "dist" && (oRound?.dist ?? 0) >= (myRound?.dist ?? 0) + 6) {
      const reach = me.f.reach - o.f.reach >= 2;
      return make("range", 90, false, 30, reach ? `Use your reach! Keep ${him} on the end of the jab.` : `${He}'s winning at range. Close the distance!`, reach
        ? [{ label: "Use the jab, stay long", shout: "jab" }, { label: `Walk ${him} down`, shout: "pressure" }]
        : [{ label: `Walk ${him} down`, shout: "pressure" }, { label: `Take ${him} down!`, shout: "takedown" }, { label: "Make them miss, counter", shout: "counter" }]);
    }
    return null;
  }

  /** What a fighter does with a call when nobody chooses: the disciplined and clever follow the corner, the rest follow their nature. */
  private instinctFor(s: Side, a: LiveAdvice): number {
    let best = 0;
    let top = -Infinity;
    a.options.forEach((op, k) => {
      let v = k === 0 ? 0.1 + 0.35 * s.n.discipline + 0.25 * s.n.fightIQ : 0;
      if (op.shout === null) v += 0.3 * (1 - s.n.aggression);
      if (op.shout && AGGRESSIVE.has(op.shout)) v += 0.6 * s.n.aggression + 0.3 * s.raw.volume + 0.3 * s.tr.power;
      if (op.shout && CAREFUL.has(op.shout)) v += 0.5 * s.n.composure + 0.2 * s.n.discipline;
      if (op.shout === "takedown" || op.shout === "subs" || op.shout === "gnp" || op.shout === "control") v += 0.45 * Math.max(s.n.takedowns, s.n.subs);
      if (v > top) {
        top = v;
        best = k;
      }
    });
    return best;
  }

  /**
   * The fighter acts on a call (fighter mode: you are the fighter, so it isn't
   * a shout that may go unheard). Dazed, the body may not answer.
   */
  act(i: 0 | 1, sh: Shout | null, call?: { key: string; text: string; label: string; by: CornerCall["by"] }): boolean {
    const r = this.actNow(i, sh, call);
    this.settleWin();
    return r;
  }

  private actNow(i: 0 | 1, sh: Shout | null, call?: { key: string; text: string; label: string; by: CornerCall["by"] }): boolean {
    this.rec(["act", i, sh, call ? { ...call } : null]);
    const s = this.s[i];
    const o = this.other(s);
    const him = o.f.sex === "F" ? "her" : "him";
    const record = (ok: boolean) => {
      if (call) this.calls.push({ i, r: this.round, t: Math.round(this.t), key: call.key, text: call.text, choice: call.label, by: call.by, shout: sh, ok });
    };
    if (!sh) {
      this.say(`${s.name} sticks with the plan.`, s.i, false, call?.by === "you" ? "call" : "corner");
      record(true);
      return true;
    }
    if (s.stun > 0 && !this.rng.chance(clamp(0.35 + 0.5 * s.n.composure, 0.3, 0.85))) {
      this.say(`${s.name} wants to ${ACTION_INF[sh].replace("{him}", him)}, but the legs aren't there yet.`, s.i, false, call?.by === "you" ? "call" : "corner");
      record(false);
      return false;
    }
    const deaf = lack(this.e(s, "fightIQ"));
    if (call?.by === "corner" && deaf > 0 && this.rng.chance(0.5 * deaf)) {
      this.say(`The corner shouts it, but ${s.name} doesn't take it in.`, s.i, false, "corner");
      record(false);
      return false;
    }
    const def = SHOUT_BY_ID[sh];
    s.shouts = { ...s.shouts, [def.group]: sh };
    s.plan = applyShouts(s.base, s.shouts);
    s.d = dialsOf(s.plan);
    this.refit();
    if (sh === "check") s.read[2] = Math.min(0.5, s.read[2] + 0.1);
    if (sh === "defend") s.read[0] = Math.min(0.85, s.read[0] + 0.06);
    // Told to settle down, and doing it: the brawl is over.
    if (CAREFUL.has(sh)) s.lured = 0;
    this.normRead(s);
    const by = call?.by === "instinct" ? " on instinct" : call?.by === "corner" ? ", as the corner says" : "";
    this.say(`${s.name} ${ACTION_3RD[sh].replace("{him}", him)}${by}.`, s.i, false, call?.by === "you" ? "call" : "corner");
    record(true);
    // The corner will say whether it's working.
    if (FOLLOW_UP.has(sh)) this.checks.push({ i, sh, at: this.clockAll(), base: this.snapshotFor(i) });
    // Some calls are done on the spot, in the next exchange.
    if (IMMEDIATE.has(sh)) s.now = sh;
    return true;
  }

  /** A call acted on this instant: the swarm, the shot, the escape, the tie-up. Null when it doesn't fit the position. */
  private immediate(s: Side): number | null {
    const sh = s.now;
    s.now = null;
    const o = this.other(s);
    if (!sh || s.stun > 0) return null;
    if (this.pos === "dist") {
      if (sh === "circle" && this.fence === s.i) {
        if (this.rng.chance(clamp(0.45 + 0.4 * this.e(s, "footwork") - 0.2 * this.e(o, "footwork"), 0.2, 0.9))) {
          this.fence = -1;
          this.say(`${s.name} angles off and gets back to the centre.`, s.i);
        } else this.say(`${s.name} tries to circle out, but ${o.name} cuts the angle off.`, o.i);
        return 2.5;
      }
      if (sh === "takedown") return this.shoot(s, o, false);
      if (sh === "clinch") return this.enterClinch(s, o);
      if (sh === "inside") return this.goInside(s, o);
      if (sh === "finish" || sh === "power" || sh === "push" || sh === "pressure") return this.combo(s, o);
      return null;
    }
    if (this.pos === "clinch") {
      if (sh === "takedown") return this.shoot(s, o, true);
      if (sh === "circle" || sh === "getup") {
        this.pos = "dist";
        this.fence = -1;
        this.say(`${s.name} breaks the clinch and resets.`, s.i);
        return 3;
      }
      return null;
    }
    if (this.top === s.i && (sh === "gnp" || sh === "finish" || sh === "subs")) return this.topMove(s, o);
    if (this.top !== s.i && (sh === "getup" || sh === "subs")) return this.bottomMove(s, o);
    return null;
  }

  private snapshotFor(i: 0 | 1): Record<string, number> {
    const me = this.s[i];
    const o = this.other(me);
    const sum = (s: Side, k: StatKey) => s.rs.reduce((a, r) => a + r[k], 0);
    return {
      head: sum(me, "head"), body: sum(me, "body"), leg: sum(me, "leg"), sig: sum(me, "sigL"), abs: sum(o, "sigL"),
      tdL: sum(me, "tdL"), tdA: sum(me, "tdA"), subA: sum(me, "subA"), kd: sum(me, "kd"), oStun: o.stun > 0 ? 1 : 0,
      ins: me.rg.reduce((a, x) => a + x[2], 0), up: me.ups, upT: me.upTries,
    };
  }

  /** Twenty-odd seconds after a call was acted on, the corner says whether it's working. */
  cornerFeedback(i: 0 | 1): { text: string; good: boolean } | null {
    const done = () => this.checks.reduce((a, c) => a + (c.done ? 1 : 0), 0);
    const before = this.tape ? done() : 0;
    const out = this.feedback(i);
    if (this.tape && done() !== before) this.rec(["feedback", i]);
    return out;
  }

  private feedback(i: 0 | 1): { text: string; good: boolean } | null {
    const now = this.clockAll();
    const me = this.s[i];
    const o = this.other(me);
    const he = o.f.sex === "F" ? "she" : "he";
    const He = he.charAt(0).toUpperCase() + he.slice(1);
    for (const c of this.checks) {
      if (c.i !== i || c.done || now - c.at < 22) continue;
      c.done = true;
      const n = this.snapshotFor(i);
      const d = (k: string) => n[k] - c.base[k];
      let out: { text: string; good: boolean } | null = null;
      switch (c.sh) {
        case "legs":
          out = this.openness(o)[2] < 0.85 ? { text: `${He}'s checking the kicks now. Go upstairs!`, good: false }
            : d("leg") >= 3 ? { text: `It's working: ${d("leg")} leg kicks in and ${he}'s favouring the leg.`, good: true }
            : { text: "The kicks aren't landing. Set them up with the hands first!", good: false };
          break;
        case "body":
          out = d("body") >= 3 ? { text: `It's working: ${d("body")} to the body, ${he}'s slowing down.`, good: true }
            : this.openness(o)[1] < 0.85 ? { text: `${He}'s covering the body now. Switch it up!`, good: false }
            : { text: "Nothing's getting to the body. Go upstairs first, then dig.", good: false };
          break;
        case "head": case "opening": case "mix":
          out = d("head") + d("body") + d("leg") >= 5 ? { text: `That's it! ${d("head") + d("body") + d("leg")} clean shots since.`, good: true } : { text: "Nothing's landing clean. Change something!", good: false };
          break;
        case "push": case "pressure":
          out = me.sta < 35 ? { text: "Careful, you're running out of gas!", good: false }
            : d("sig") - d("abs") >= 3 ? { text: `You're winning the exchanges, ${d("sig")} to ${d("abs")}. Keep it up!`, good: true }
            : d("abs") > d("sig") + 3 ? { text: `${He}'s countering you coming in. Be smarter!`, good: false } : null;
          break;
        case "takedown":
          out = d("tdL") >= 1 ? { text: "Got the takedown! Now work from there.", good: true } : d("tdA") >= 2 ? { text: `${He}'s stuffing the shots. Strike first, then shoot!`, good: false } : null;
          break;
        case "finish":
          out = d("kd") > 0 ? { text: "Down! Stay on top of it!", good: true } : o.stun <= 0 && !this.over ? { text: `${He} survived it. Settle down or you'll gas out.`, good: false } : null;
          break;
        case "jab": case "circle": case "defend": case "counter":
          out = d("abs") <= d("sig") ? { text: `Good, ${he}'s not finding you now.`, good: true } : { text: "Still getting hit. Move your head!", good: false };
          break;
        case "subs": case "gnp":
          out = d("subA") > 0 || d("sig") >= 4 ? { text: "Good work on top. Keep the pressure on.", good: true } : null;
          break;
        case "getup":
          out = d("up") >= 1 ? { text: "That's it, back on the feet. Now stay off the fence!", good: true }
            : d("upT") >= 2 ? { text: `${He}'s riding you. Hips out first, then stand!`, good: false } : null;
          break;
        case "inside":
          out = d("ins") >= 3 ? { text: `It's working in close: ${d("ins")} landed inside since.`, good: true }
            : d("abs") >= d("sig") + 3 ? { text: `You're getting picked off on the way in. Move the head first, then go!`, good: false } : null;
          break;
      }
      if (out) {
        this.say(`${me.name}'s corner: "${out.text}"`, me.i, false, "corner");
        return out;
      }
    }
    return null;
  }

  /**
   * In a live fight the other corner calls too, and its fighter acts on the
   * calls by instinct: the same rules on both sides, so your choices are a
   * chess match. The world's AI-against-AI fights don't do this.
   */
  private aiReactAll() {
    for (const s of this.s) {
      if (!this.aiCorner[s.i] || this.aiCorner[1 - s.i] || this.over || this.between) continue;
      const adv = this.liveAdvice(s.i, 0.55);
      if (!adv) continue;
      const op = adv.options[adv.instinct];
      this.act(s.i, op.shout, { key: adv.key, text: adv.text, label: op.label, by: adv.instinct === 0 ? "corner" : "instinct" });
    }
  }

  /**
   * What the live chance to win is read from, from A's side: the pre-fight line (early and
   * late), the cards (and late), the round under way, head, body and legs, the gas tanks, a
   * stunned fighter, the knockdowns and who is on top. Swapping the corners flips every sign.
   */
  winFeatures(prior = this.input.prior ?? this.ovrPrior()): number[] {
    const [A, B] = this.s;
    const total = this.scheduled * this.roundSec;
    const elapsed = Math.min(total, (Math.min(this.round, this.scheduled) - 1) * this.roundSec + this.t);
    const rem = clamp(1 - elapsed / total, 0, 1);
    const q = clamp(prior, 0.02, 0.98);
    const L = Math.log(q / (1 - q));
    const cards = this.scoreDiff(A);
    const edge = this.between || this.over ? 0 : this.roundEdge(0) * clamp(this.t / this.roundSec, 0, 1);
    return [
      L * rem, L * (1 - rem), cards, cards * (1 - rem), edge,
      (A.head - B.head) / 100, (A.body - B.body) / 100, (A.legs - B.legs) / 100, (A.sta - B.sta) / 100,
      (B.stun > 0 ? 1 : 0) - (A.stun > 0 ? 1 : 0), B.kd - A.kd, this.pos === "ground" ? (this.top === 0 ? 1 : -1) : 0,
    ];
  }

  /** Without a line: the overall ratings, priced the way the books start from. */
  private ovrPrior(): number {
    const d = (ovrOf(this.s[0].f.attrs) - ovrOf(this.s[1].f.attrs)) * 28;
    return 1 / (1 + Math.pow(10, -d / 400));
  }

  /** A point on the watched fight's chance-to-win line, every ten seconds of fight time (or now, at a bell or the end). */
  private trackWin(force = false) {
    if (!this.logOn) return;
    const at = Math.round((Math.min(this.round, this.rounds) - 1) * this.roundSec + Math.min(this.t, this.roundSec));
    const last = this.wp[this.wp.length - 1];
    if (!force && last && at - last[0] < 10) return;
    if (last && last[0] === at) this.wp.pop();
    this.wp.push([at, Math.round(this.winNow() * 1000) / 1000]);
  }

  /** Each judge's leaning, a letter apiece: d damage, v volume, g grappling. */
  judgeLeanings(): string {
    return this.judges.map((j) => (j.lean > 0.12 ? "g" : j.vol >= 0.3 ? "v" : "d")).join("");
  }

  /** The chance A wins, now. Settled once it's over. */
  winNow(): number {
    if (this.over) return this.winner === 0 ? 1 : this.winner === 1 ? 0 : 0.5;
    const x = this.winFeatures();
    let z = 0;
    for (let k = 0; k < x.length; k++) z += WIN_COEF[k] * x[k];
    return 1 / (1 + Math.exp(-z));
  }

  /** Where the fight has been, in seconds: long range, boxing range, inside, the clinch, the ground (one round, or all of it). */
  placeOf(round?: number): number[] {
    const rows = round ? [this.place[round - 1] ?? [0, 0, 0, 0, 0]] : this.place;
    return [0, 1, 2, 3, 4].map((k) => rows.reduce((a, x) => a + x[k], 0));
  }

  /** Significant strikes a side landed on the feet at long range, boxing range and inside (one round, or all of them). */
  landedAt(i: 0 | 1, round?: number): [number, number, number] {
    const rows = round ? [this.s[i].rg[round - 1] ?? [0, 0, 0]] : this.s[i].rg;
    return [0, 1, 2].map((k) => rows.reduce((a, x) => a + x[k], 0)) as [number, number, number];
  }

  /** Rough round-by-round lead from this side's view, in rounds. */
  scoreDiff(s: Side): number {
    let d = 0;
    for (const r of this.cards) {
      const mine = r.reduce((a, j) => a + j[s.i], 0);
      const theirs = r.reduce((a, j) => a + j[1 - s.i], 0);
      d += (mine - theirs) / 3;
    }
    return d;
  }

  // ---------- on the feet ----------

  private initiative(s: Side): number {
    const o = this.other(s);
    let v = (0.42 + 0.62 * this.ce(s, "aggression") + 0.28 * this.ce(s, "workRate") + 0.12 * this.ce(s, "speed")) * s.d.tempo * this.paceMul;
    v *= 1.12 - 0.5 * (s.d.counter - 0.5);
    if (s.lured > 0) v *= LURE.busy;
    // Hands glued to the head throw less.
    if (s.d.defGuard) v *= 0.93;
    // How busy a style is comes from the style as written: the balance trims how well it works, never how much it throws.
    v *= 1 + 0.3 * s.raw.volume - 0.06 * s.tr.counter + (this.range === 0 ? 0.08 * s.tr.blitz : 0);
    // The late starter: a quiet first round, then more every round after it.
    if (s.tr.late) v *= 1 + s.tr.late * (this.round === 1 ? -0.3 : 0.14 * Math.min(this.round - 1, 3));
    // The fast starter: a storm in the first round, a little less every round after it.
    if (s.tr.early) v *= 1 + s.tr.early * (this.round === 1 ? 0.55 : -0.05 * Math.min(this.round - 1, 3));
    // The one-punch counter waits for it, and the shoulder roll has little interest in leading.
    v *= (1 - 0.3 * s.tr.kopunch) * (1 - 0.25 * s.raw.roll);
    // A body that's been dug into slows the hands down.
    if (o.tr.bodyTax > 0) v *= 1 - 0.4 * o.tr.bodyTax * (1 - s.body / 100);
    // Nobody leads much at a range they don't want: the pressure fighter at the end of the
    // jab, the out-boxer trapped in the pocket.
    const want = this.wantRange(s);
    v *= 1 - RANGE_K.dislike * (this.range === 0 ? clamp(want - WANT.long, 0, 1) : this.range === 2 ? clamp(WANT.close - want, 0, 1) : 0);
    if (s.stun > 0) v *= 0.35;
    if (o.stun > 0) v *= (s.d.finish ? 2.3 : 1.5) * (1 + 0.95 * s.tr.finish);
    if (s.sta < 30) v *= 0.75;
    // Two fighters who have each other worked out: nobody wants to lead into the counter. A chess match.
    v *= 1 - 0.22 * Math.min(s.sv, o.sv);
    return Math.max(0.05, v);
  }

  /**
   * How much a fighter walks forward into the exchanges, 0 to 1.5: cutting off the cage, the
   * pocket, the volume, the power, a high pace. A counter-puncher feeds on it.
   */
  private forward(s: Side): number {
    const t = s.tr;
    return clamp(t.cage + 0.5 * t.inside + 0.4 * t.volume + 0.3 * t.power + 0.25 * t.brawl + 0.25 * t.wade + 0.5 * s.d.cage + 2 * Math.max(0, s.d.tempo - 1) + 0.3 * Math.max(0, s.d.rangePref) + (s.d.inside ? 0.3 : 0), 0, 1.5);
  }

  /** Where a plan wants the fight on the feet: -1 long .. 1 in the pocket; the longer fighter drifts long. */
  private wantRange(s: Side): number {
    const base = s.d.rangePref + s.drift + (s.d.inside ? WANT.inside : 0);
    // A thinking fighter fights where it's winning, not where it's comfortable; the long-and-short kickboxer most of all.
    const pull = clamp(0.8 * s.tr.adapt + 0.5 * s.n.fightIQ * s.sv, 0, 0.85);
    if (pull <= 0) return base;
    const target = s.best === 0 ? WANT.long - 0.3 : s.best === 2 ? WANT.close + 0.3 : 0;
    return base + pull * (target - base);
  }

  private distance(): number {
    const [A, B] = this.s;
    const before = this.range;
    // The range battle (engine/range.ts): each side pulls the fight to where it wants it.
    // When one wants it closer than the other, it's the craft of getting in (cutting off the
    // cage, slipping the jab) against the craft of keeping it long (the jab, the teep, the
    // reach); otherwise footwork and range control decide, as ever.
    const prefA = this.wantRange(A);
    const prefB = this.wantRange(B);
    const fwA = this.e(A, "footwork") + A.d.defMove * 0.08;
    const fwB = this.e(B, "footwork") + B.d.defMove * 0.08;
    const split = Math.abs(prefA - prefB) >= 0.3;
    const closer = prefA > prefB ? A : B;
    let pA: number;
    if (split) {
      const keeper = this.other(closer);
      const push = (closer.d.inside ? 0.04 : 0) + RANGE_K.tempoPush * (closer.d.tempo - 1) + (this.fence === keeper.i ? 0.1 : 0)
        + 0.6 * closer.tr.elbow * lack(this.e(keeper, "footwork"));
      const hold = this.wantRange(keeper) < WANT.long ? "long" : "mid";
      const pc = closerWins(distanceScore(closer === A ? fwA : fwB, closer === A ? fwB : fwA, closer.at, keeper.at, hold) + push);
      pA = closer === A ? pc : 1 - pc;
    } else pA = clamp(0.5 + (fwA + A.tr.range * 0.08 - fwB - B.tr.range * 0.08) * 1.2, 0.15, 0.85);
    const winA = this.rng.chance(pA);
    const pref = winA ? prefA : prefB;
    const wanted = pref < WANT.long ? 0 : pref > WANT.close ? 2 : 1;
    // One step at a time: from long range to inside, and back out, the fight passes through
    // boxing range.
    this.range = (wanted > before + 1 ? before + 1 : wanted < before - 1 ? before - 1 : wanted) as Range;
    const drift = this.rng.chance(RANGE_K.drift);
    if (drift) this.range = (this.range === 1 ? (this.rng.chance(0.5) ? 0 : 2) : 1) as Range;
    this.where = this.range;
    // Coming in closer than the other one wants: the teep or the jab may be waiting.
    let first: Side | null = null;
    if (split && !drift && this.range > before && (winA ? A : B) === closer) {
      const keeper = this.other(closer);
      const target = this.range;
      if (keeper.stun <= 0 && this.rng.chance(stopChance(closer.at, keeper.at) * RANGE_K.stopStep * (closer.d.inside ? 0.85 : 1) * (1 - Math.min(0.5, 0.35 * closer.tr.wade)))) {
        const dt = this.stopHit(keeper, closer, before, target);
        if (dt !== null) return dt;
      } else if (target === 2 && this.logOn && this.crng.chance(0.3)) this.say(this.pickText([
        `${closer.name} slips inside the jab.`, `${closer.name} gets past the jab and into the pocket.`, `${closer.name} closes the distance; they're in close now.`,
      ]), closer.i);
      // Getting in is often the moment to throw first.
      if (this.rng.chance(RANGE_K.first)) first = closer;
      // The long-and-short fighter sits down in the pocket and meets the one coming in.
      if (first === closer && keeper.tr.adapt > 0.05 && keeper.stun <= 0 && this.rng.chance(clamp(0.5 * keeper.tr.adapt, 0, 0.6))) first = keeper;
    } else if (split && !drift && this.range < before && (winA ? A : B) !== closer) {
      // Backing out of the range the other one wants: straight back, the shots follow; good
      // footwork takes an angle and gets out clean.
      const dt = this.exitHit(closer, this.other(closer), before as Range);
      if (dt !== null) return dt;
      if (this.rng.chance(RANGE_K.keepFirst)) first = this.other(closer);
    }

    // The fence: a pressure fighter walks the other one back.
    if (this.fence === -1) {
      for (const s of this.s) {
        const o = this.other(s);
        const press = (0.25 + s.d.cage * 0.5 + (s.d.tempo - 1) * 1.2 + s.tr.cage * 0.35) * (0.6 + this.e(s, "footwork") - this.e(o, "footwork") * 0.8 - o.d.defMove * 0.12);
        if (press > 0 && this.rng.chance(clamp(press * 0.18, 0, 0.3))) {
          this.fence = o.i;
          break;
        }
      }
    } else {
      // Only footwork gets a fighter off the fence, and a tired one stays there.
      const wall = this.s[this.fence];
      const pin = this.other(wall);
      if (this.rng.chance(clamp((0.25 + this.e(wall, "footwork") * 0.35 - 0.1 * pin.tr.cage) * (0.75 + 0.25 * wall.sta / 100), 0.08, 0.6))) this.fence = -1;
    }
    // Going backwards costs more than coming forward, and the fence most of all: a pressure
    // fighter breaks a small gas tank.
    for (const s of this.s) {
      const o = this.other(s);
      const press = 0.8 * s.tr.cage + 0.3 * s.d.cage + 1.5 * Math.max(0, s.d.tempo - 1) + 0.3 * s.tr.volume + 0.2 * s.tr.inside;
      if (press > 0.15 && this.wantRange(s) > this.wantRange(o) + 0.1) {
        const pinned = this.fence === o.i;
        this.spend(o, press * (pinned ? RANGE_K.pressFence : RANGE_K.pressBack) * (1 + 20 * lack(this.e(o, "cardio"))));
        if (pinned) o.hunted.fence++;
        else if (lack(this.e(o, "cardio")) > 0) o.hunted.pace++;
      } else if (press > 0.15) {
        this.spend(o, press * RANGE_K.pressBack * PACE_DRAIN * lack(this.e(o, "cardio")));
        // Kept on the fence counts whoever wants the closer range: it's the pressure that pins.
        if (this.fence === o.i) o.hunted.fence++;
        else if (lack(this.e(o, "cardio")) > 0) o.hunted.pace++;
      }
    }

    let iA = this.initiative(A);
    let iB = this.initiative(B);
    const pace = (iA + iB) / 2;
    let idle = clamp(0.19 - 0.3 * (pace - 0.9), 0.04, 0.42);
    // How much a real fighter throws and lets the other throw: a quiet pair waits longer, a busy
    // one hardly at all, with less time between the exchanges.
    let hurry = 1;
    if (A.w !== PLAIN_WAYS || B.w !== PLAIN_WAYS) {
      const was = iA + iB;
      iA *= A.w.vol * B.w.opp;
      iB *= B.w.vol * A.w.opp;
      const busy = ((1 - idle) * (iA + iB)) / was;
      idle = clamp(1 - busy, 0.02, 0.9);
      hurry = Math.max(1, busy / 0.98);
    }
    if (!first && this.rng.chance(idle)) {
      this.quiet += 1;
      if (this.logOn && this.crng.chance(0.6)) this.idleText();
      return this.rng.range(2.2, 5.6) / Math.max(0.6, pace);
    }
    this.quiet = 0;
    // Whoever just got in throws first.
    const att = first ?? (this.rng.chance(iA / (iA + iB)) ? A : B);
    const def = this.other(att);
    this.agg(att, 0.06);
    // A high pace is paid for in the gas tank.
    if (att.d.tempo > 1) this.spend(att, RANGE_K.tempoCost * (att.d.tempo - 1));

    // Choose the action.
    const st = (this.ce(att, "boxing") + this.ce(att, "kicks")) / 2;
    const tdSkill = this.ce(att, "takedowns");
    const wStrike = 1.0 * (0.7 + st);
    let wTd = 0.11 * att.w.td * att.d.tdRate * (0.3 + tdSkill) * clamp(0.6 + 1.2 * (this.e(att, "takedowns") - this.e(def, "tdd")), 0.35, 1.3);
    if (this.fence === def.i) wTd *= 1.35;
    if (def.stun > 0) wTd *= 0.6;
    if (this.range === 0) wTd *= 0.8;
    // The wrestling styles shoot: the blast double from open space, the chain wrestler and the
    // rider again and again. A chain wrestler finds poor takedown defence and keeps going back.
    // How often is the style as written (raw): the balance changes how well it works, not what it tries.
    // The pace-pusher never stops shooting; the timing wrestler waits for the punch to go under.
    wTd *= (1 + 4.3 * att.raw.shot + 1.0 * att.raw.chain + 3.3 * att.raw.ride + 1.0 * att.raw.gnp + 2.6 * att.raw.drain + 0.8 * att.raw.threat) * (1 - 0.5 * att.raw.sprawl) * (1 - 0.6 * att.raw.timing);
    wTd *= 1 + 2.4 * att.tr.chain * lack(this.e(def, "tdd"));
    if (att.lured > 0) wTd *= 0.4;
    if (this.fence === def.i) wTd *= 1 + 0.4 * att.tr.fence;
    // The clinch styles tie up: the knee fighter, the dirty boxer, the fence grinder, the
    // elbow fighter. The range fighters and the kickers stay out of it.
    let wClinch = att.w.clinch * att.d.clinchRate * 0.42 * (0.4 + this.ce(att, "clinchControl"));
    wClinch *= Math.max(0.25, 1 + 1.6 * att.raw.clinch + 0.9 * att.raw.fence + 1.1 * att.raw.pin + 1.6 * att.raw.lock + 0.5 * att.raw.elbow - 0.6 * att.raw.range - 0.4 * att.raw.flash - 0.5 * att.raw.shot + (att.d.jab ? -0.4 : 0));
    if (this.fence === def.i) wClinch *= 1.6;
    if (this.range === 2) wClinch *= 1.5 * (1 + 0.4 * att.rp.clinch);
    if (att.sta < 35 && att.n.clinchControl > 0.5) wClinch *= 1.6;
    // The guard puller sits straight down into the guard: no shot, no clinch, just the bottom game.
    // (Told to get up at once, nobody sits down.)
    const wPull = att.raw.pull > 0.05 && att.d.botSub > 0 && def.stun <= 0 && att.stun <= 0 ? 0.32 * att.raw.pull * (0.5 + this.ce(att, "bottomGame")) * (this.range === 2 ? 1.4 : 1) : 0;
    const r = this.rng.next() * (wStrike + wTd + wClinch + wPull);
    let dt: number;
    if (r >= wStrike + wTd + wClinch) dt = this.pullGuard(att, def);
    else if (r < wTd) dt = this.shoot(att, def, false);
    else if (r < wTd + wClinch) dt = this.enterClinch(att, def);
    else dt = this.combo(att, def) / hurry;
    return dt;
  }

  /** Pulling guard: down to the bottom on purpose, and the attacks start at once. */
  private pullGuard(att: Side, def: Side): number {
    this.spend(att, 1.2);
    this.pos = "ground";
    this.gAct = null;
    this.top = def.i;
    this.gpos = "guard";
    this.fence = -1;
    this.quiet = 0;
    this.say(this.pickText([`${att.name} pulls guard and goes straight to work from the bottom.`, `${att.name} sits down into the guard: ${att.f.sex === "F" ? "she" : "he"} wants it there.`]), att.i, false, "pass");
    // Every way into a submission follows the fighter's habit of going for one, as the mat's do.
    if (this.rng.chance(0.35 * att.tr.pull * att.w.sub)) {
      const sub = this.pickSub(att, SUB_BOTTOM.guard);
      this.gAct = { i: att.i, k: "sub", sub };
      this.subAttempt(att, def, sub, "guard pull", 1 + 0.3 * att.tr.pull);
    }
    return 4 + this.rng.range(1, 3);
  }

  private agg(s: Side, v: number) {
    s.agg[this.round - 1] += v;
  }

  /**
   * The keeper meets the closer on the way in: a teep to the chest, a jab, a counter
   * right hand or a calf kick, thrown from the range the keeper wanted. Landed, the
   * closer has to reset (the seconds it took); missed, the closer is in (null).
   */
  private stopHit(k: Side, c: Side, from: number, to: number): number | null {
    const t = k.tr;
    const w: Partial<Record<StrikeId, number>> = { jab: 1 + 1.2 * t.jab, cross: 0.45 + 1.2 * t.counter, calfKick: 0.25 + 0.8 * t.lowKick };
    if (techOf(k.f, "teep") > 0) w.teep = 0.4 + 0.2 * techOf(k.f, "teep") + 1.6 * t.teep;
    const sd = STRIKES[this.rng.choose(w)];
    this.range = from as Range;
    this.where = from;
    const log = this.logOn;
    const hits: Hit[] = [];
    if (log) {
      this.hold();
      this.hits = hits;
    }
    const landed = this.throwStrike(k, c, sd, 0, false, true);
    const held = this.buf ?? [];
    this.buf = null;
    this.hits = null;
    if (landed) this.agg(k, 0.04);
    if (log) {
      const what = sd.id === "teep" ? "a teep to the chest" : sd.id === "jab" ? "a stiff jab" : sd.id === "cross" ? "a counter right hand" : "a calf kick";
      // Over: the finish says it, and the shot is heard with it.
      if (this.over) this.hearWith(held, hits);
      else if (landed) this.say(this.pickText([
        `${k.name} meets ${c.name} coming in with ${what}, and ${c.name} has to reset.`,
        `${c.name} walks onto ${what} from ${k.name} and is sent back out.`,
      ]), k.i, false, "land", { shots: hits.map((h) => hitSound(h)) });
      else this.say(sd.id === "teep" ? `${c.name} slips past the teep and gets inside.` : `${c.name} slips the ${sd.id === "jab" ? "jab" : sd.id === "cross" ? "right hand" : "kick"} and gets inside.`, c.i, false, "miss", { shots: [{ w: weapon(sd.name), z: sd.zone, p: 0, miss: "air", by: k.i }] });
      for (const l of held) this.log.push(l);
    }
    if (this.over) return 1.5;
    if (landed) return 2 + this.rng.range(0.5, 1.6);
    this.range = to as Range;
    this.where = to;
    return null;
  }

  /**
   * Backing out of close range, or out of boxing range to long: whoever wanted it closer
   * throws on the way out. Straight back eats an elbow, a hook or an uppercut; good footwork
   * takes an angle and gets out clean. A fighter built for close range catches more of them.
   * Landed, the exchange ends there (the seconds it took); otherwise null.
   */
  private exitHit(c: Side, k: Side, from: Range): number | null {
    if (c.stun > 0 || this.over) return null;
    const craft = from === 2 ? c.rp.inside : 0.5 * c.rp.mid;
    const feet = this.e(k, "footwork") + 0.06 * k.d.defMove;
    const p = clamp((RANGE_K.exitBase + RANGE_K.exitCraft * craft) * Math.exp(-RANGE_K.exitFeet * (feet - 0.58)) * (k.stun > 0 ? 1.4 : 1), 0.02, 0.5);
    if (!this.rng.chance(p)) return null;
    const w: Partial<Record<StrikeId, number>> = from === 2
      ? { hook: 1, uppercut: 0.4 + c.tr.inside, elbow: this.am ? 0 : 0.15 + 3 * c.tr.elbow + 0.3 * techOf(c.f, "elbows") }
      : { cross: 1, hook: 0.6, legKick: 0.3 + 0.8 * c.tr.lowKick };
    const sd = STRIKES[this.rng.choose(w)];
    const to = this.range;
    this.range = from;
    this.where = from;
    const log = this.logOn;
    const hits: Hit[] = [];
    if (log) {
      this.hold();
      this.hits = hits;
    }
    this.exitBonus = RANGE_K.exitAcc;
    const landed = this.throwStrike(c, k, sd, 0, false, true);
    this.exitBonus = 1;
    const held = this.buf ?? [];
    this.buf = null;
    this.hits = null;
    if (landed) {
      k.hunted.exit++;
      this.agg(c, 0.04);
    }
    if (log) {
      const what = sd.id === "elbow" ? "an elbow" : sd.id === "uppercut" ? "an uppercut" : sd.id === "hook" ? "a hook" : sd.id === "legKick" ? "a leg kick" : "a right hand";
      // Over: the finish says it, and the shot is heard with it.
      if (this.over) this.hearWith(held, hits);
      else if (landed) this.say(this.pickText([
        `${k.name} backs straight out and ${c.name} catches ${k.f.sex === "F" ? "her" : "him"} with ${what} on the way.`,
        `${c.name} follows ${k.name} out with ${what}: no angle on the exit.`,
      ]), c.i, false, "land", { shots: hits.map((h) => hitSound(h)) });
      else if (this.crng.chance(0.4)) this.say(`${k.name} angles off and gets out clean; ${c.name}'s ${sd.name} misses.`, k.i, false, "miss", { shots: [{ w: weapon(sd.name), z: sd.zone, p: 0, miss: "air", by: c.i }] });
      for (const l of held) this.log.push(l);
    }
    if (this.over) return 1.5;
    this.range = to;
    this.where = to;
    return landed ? 2 + this.rng.range(0.5, 1.5) : null;
  }

  /** A shot thrown on someone backing straight out: they're moving onto it, a little easier to land. */
  private exitBonus = 1;

  /** Told to get inside: past whatever the other one has waiting, then the work in close. */
  private goInside(s: Side, o: Side): number {
    const before = this.range;
    this.where = 2;
    if (before < 2 && o.stun <= 0 && this.wantRange(o) < this.wantRange(s) - 0.3 && this.rng.chance(stopChance(s.at, o.at))) {
      const dt = this.stopHit(o, s, before, 2);
      if (dt !== null) return dt;
    }
    this.range = 2;
    return this.combo(s, o);
  }

  private pickStrike(att: Side, def: Side, counter: boolean, k = 0): StrikeDef {
    let best: StrikeDef = STRIKES.jab;
    let total = 0;
    // Each strike's weight, in a list kept for every pick (nothing else picks while one is picked).
    const weights = this.pickW;
    const base = this.strikeWeights(att, k >= 1);
    // Read once for every strike (nothing changes while one is picked): the fight IQ, and how
    // much each target draws for the guard the other has shown there.
    const fIQ = this.e(att, "fightIQ");
    const readPull = (z: 0 | 1 | 2) => {
      const forced = (z === 0 && att.d.targetHead > 1.2) || (z !== 0 && (att.d.targetLegs > 1.5 || att.d.targetBody > 1.5));
      const iq = att.d.exploit ? 1.1 : att.d.mix ? 0.15 : 0.6 * fIQ * (forced ? 0.35 : 1);
      return Math.pow(clamp(BASE_READ[z] / def.read[z], 0.4, 2.5), iq);
    };
    // The guard: a smart fighter hits what's left open, and told to, anyone tries. Told to stay
    // on one target, they mostly do. Damage invites more: a hurt body gets hit again by someone
    // who notices, and so does a hurt leg.
    const head = readPull(0);
    const body = readPull(1) * (def.body < 60 ? 1 + 0.3 * fIQ : 1);
    const leg = readPull(2) * (def.legs < 55 ? 1.3 : 1);
    const kick = (counter ? 0.25 : 1) * (att.legs < 50 ? att.legs / 50 : 1);
    for (let si = 0; si < STRIKE_LIST.length; si++) {
      let w = base[si];
      if (w > 0) {
        const sd = STRIKE_LIST[si];
        w *= sd.zone === "head" ? head : sd.zone === "body" ? body : leg;
        if (sd.kick) w *= kick;
        else if (counter && (sd.id === "cross" || sd.id === "hook")) w *= 1.6;
        total += w;
      }
      weights[si] = w;
    }
    let x = this.rng.next() * total;
    for (let k = 0; k < STRIKE_LIST.length; k++) {
      x -= weights[k];
      if (x <= 0 && weights[k] > 0) {
        best = STRIKE_LIST[k];
        break;
      }
    }
    // The spinning ones: a wheel kick for a head kick from a fighter who has the spin, and the elbow as often as the fist.
    if (best.id === "headKick" && knows(att, "spinningBackKick") > 0 && this.rng.chance(0.25)) return WHEEL_KICK;
    if (best.id === "spinFist" && !this.am && this.rng.chance(0.45)) return BACK_ELBOW;
    return best;
  }

  /**
   * How much each strike weighs for a fighter before the moment comes into it: the range, the
   * techniques, the plan and the styles, for the first strike of a combination or the ones after
   * it. Kept until the plan or the styles change (both are replaced when they do, never edited).
   */
  private strikeWeights(att: Side, after: boolean): Float64Array {
    if (!att.pick || att.pick.d !== att.d || att.pick.tr !== att.tr) att.pick = { d: att.d, tr: att.tr, w: [] };
    const at = this.range * 2 + (after ? 1 : 0);
    const kept = att.pick.w[at];
    if (kept) return kept;
    const weights = new Float64Array(STRIKE_LIST.length);
    const kickShare = att.d.kickShare * (0.55 + att.n.kicks) / (0.55 + att.n.boxing * 0.9);
    const fin = att.fin?.ko;
    const t = att.tr;
    for (let si = 0; si < STRIKE_LIST.length; si++) {
      const sd = STRIKE_LIST[si];
      let w = sd.w * sd.range[this.range];
      if (sd.exclusive) {
        const m = knows(att, sd.tech!);
        if (m <= 0) continue;
        w *= 0.6 + m * 0.3;
      } else if (sd.tech) {
        w *= 1 + techOf(att.f, sd.tech) * 0.08;
      }
      w *= sd.kick ? kickShare * 3.3 : (1 - kickShare) * 1.35;
      if (sd.zone === "head") w *= att.d.targetHead;
      else if (sd.zone === "body") w *= att.d.targetBody * att.w.body;
      else w *= att.d.targetLegs * att.w.leg;
      if (sd.id === "jab") w *= 1.25 - att.d.risk * 0.22 + att.n.boxing * 0.3;
      else if (sd.power) w *= 1 + att.d.risk * 0.1;
      if (sd.id === "overhand") w *= 1 + att.d.risk * 0.3 + (att.n.power - 0.5);
      if (sd.id === "calfKick") w *= 1 + techOf(att.f, "calfKick") * 0.15 + 3 * t.calf;
      if (sd.id === "knee") w *= this.am ? 0.5 : 1 + 30 * t.knee;
      if (sd.id === "cross" || sd.id === "jab") w *= 1 + t.straight * (this.open ? 0.8 : 0.4);
      // Styles.
      if (sd.id === "jab") w *= 1 + 0.8 * t.jab + (att.d.jab ? 0.9 : 0) - 0.2 * t.power;
      else if (!sd.kick && sd.power) w *= (1 + 0.25 * t.power) * (att.d.jab ? 0.7 : 1);
      if (sd.zone === "body") w *= 1 + 0.6 * t.body;
      // Low-kick styles chop the legs, and end the combinations there.
      if (sd.zone === "leg") w *= after ? 1 + 2.8 * t.lowKick : 1 + 1.8 * t.lowKick;
      if (FLASHY.has(sd.id)) w *= 1 + 1.0 * t.flash;
      if (sd.id === "teep") w *= 1 + 1.2 * t.teep;
      else if (sd.id === "bodyKick") w *= 1 + 0.5 * t.teep;
      if (sd.id === "superman") w *= 1 + t.blitz;
      if (sd.id === "bodyKick" || sd.id === "switchKick") w *= 1 + 1.0 * t.kick;
      else if (sd.id === "headKick") w *= 1 + 0.6 * t.kick;
      // The range battle: a fighter built for close range throws the short shots in
      // there; at long range the range fighters stay with the long weapons.
      const cls = REACH_CLASS[si];
      if (this.range === 2) {
        if (cls === 2) w *= 1 + RANGE_K.pickShort * att.rp.inside + (att.d.inside ? 0.25 : 0);
        else if (cls === 1) w *= 1 - RANGE_K.pickLongInside * att.rp.inside;
      } else if (this.range === 0 && cls === 1) w *= 1 + RANGE_K.pickLong * att.rp.long;
      // Open stance: the rear straight and the kick to the open side, less of the jab.
      if (this.open) w *= sd.id === "cross" ? 1.08 : sd.id === "bodyKick" ? 1.1 : sd.id === "jab" ? 0.92 : 1;
      // No elbows to the head under amateur rules.
      if (sd.id === "elbow") w *= this.am ? 0 : 1 + 8 * t.elbow;
      // A real fighter's own finishing blow, thrown more often (and worth more when it lands: landed).
      if (fin) {
        const own = sd.id === "headKick" || sd.id === "questionMark" ? fin.headKick : sd.id === "elbow" ? fin.elbow : sd.id === "flyKnee" ? fin.flyKnee : sd.id === "spinFist" ? fin.spinFist : sd.id === "spinKick" ? fin.spinKick : undefined;
        if (own) w *= Math.sqrt(own);
      }
      weights[si] = w;
    }
    att.pick.w[at] = weights;
    return weights;
  }

  private combo(att: Side, def: Side): number {
    let n = 1;
    const cont = clamp(0.39 + 0.22 * this.ce(att, "workRate") + 0.07 * att.d.tempo - 0.06 * att.d.risk + 0.15 * att.raw.volume + (def.stun > 0 ? 0.25 : 0), 0.12, 0.8);
    while (n < 5 && this.rng.chance(cont)) n++;
    let prevLanded = false;
    let dt = 1.5 + n * 0.6;
    const log = this.logOn;
    const lead: Hit[] = [];
    const back: Hit[] = [];
    if (log) {
      this.hold();
      this.hits = lead;
    }
    let caught = false;
    let leadJab = false;
    let hitAny = false;
    let answered = false;
    // Range-and-pocket: in behind the kick. A kick thrown, for the fighter who walks through them.
    let stepped = false;
    let kicked = false;
    let way: Way | undefined;
    // The wrestle-boxer drops as if for the legs, and the punch comes over the hands that went down.
    const shown = att.tr.threat > 0.05 && this.range > 0 && def.stun <= 0 && !this.noShots(att) && this.rng.chance(clamp(0.32 * att.raw.threat, 0, 0.35));
    const led = () => (stepped ? "step" : shown ? "show" : undefined);
    for (let k = 0; k < n && !this.over; k++) {
      const sd = shown && k === 0 ? STRIKES[this.rng.choose(SWING.show)] : this.pickStrike(att, def, stepped, k);
      if (k === 0) leadJab = sd.id === "jab";
      kicked ||= sd.kick;
      if (this.catches(def, att, sd)) {
        dt += this.caughtKick(def, att, sd);
        caught = true;
        break;
      }
      // A wrestler times the shot on the kick: the kicker is on one leg.
      if (sd.kick && this.range < 2 && def.stun <= 0 && this.rng.chance(this.kickShot(def, sd))) {
        if (log) {
          const held = this.buf ?? [];
          this.buf = null;
          this.hits = null;
          this.tellCombo(att, def, lead, back);
          for (const l of held) this.log.push(l);
          // Not a takedown yet: the shot's own line says how it ends, and only that one slams.
          this.say(`${def.name} times the ${sd.name} and changes levels under it.`, def.i, false, "td", {});
        }
        att.hunted.kicks++;
        return dt - 1 + this.shoot(def, att, false, 0, K.kickShotLands);
      }
      // The timing wrestler waits for the hands to come, and goes in under the punch.
      if (!sd.kick && this.range < 2 && def.tr.timing > 0.05 && def.stun <= 0 && this.rng.chance(this.punchShot(def, att))) {
        if (log) {
          const held = this.buf ?? [];
          this.buf = null;
          this.hits = null;
          this.tellCombo(att, def, lead, back, led());
          for (const l of held) this.log.push(l);
          this.say(this.pickText([`${def.name} ducks under the ${sd.name} and shoots.`, `The ${sd.name} comes, and ${def.name} is already underneath it.`]), def.i, false, "td", {});
        }
        if (def.hunts.fightIQ) att.hunted.read++;
        return dt - 1 + this.shoot(def, att, false, 0, K.punchShotLands);
      }
      // Rain on an open-air canvas: a kick off a wet mat can take the standing leg with it.
      if (sd.kick && att.cond.wet && this.range < 2 && this.rng.chance(0.07 * att.cond.wet)) {
        if (log) {
          const held = this.buf ?? [];
          this.buf = null;
          this.hits = null;
          this.tellCombo(att, def, lead, back);
          for (const l of held) this.log.push(l);
        }
        return dt + this.slip(att, def, sd);
      }
      if (stepped) this.exitBonus = 1 + 0.16 * att.tr.stepIn * (1 + 1.2 * lack(this.e(def, "footwork")));
      else if (shown && k === 0) this.exitBonus = 1 + 0.22 * att.tr.threat * this.fear(att, def);
      prevLanded = this.throwStrike(att, def, sd, k, prevLanded, false);
      this.exitBonus = 1;
      hitAny ||= prevLanded;
      // The kick has found the distance: one step, and the hands come in right behind it.
      if (k === 0 && sd.kick && this.range === 0 && att.tr.stepIn > 0.05 && !this.over && this.rng.chance(clamp(0.95 * att.raw.stepIn, 0, 0.9))) {
        stepped = true;
        this.range = 1;
        this.where = 1;
        n = Math.max(n, 2) + (this.rng.chance(0.45) ? 1 : 0);
      }
    }
    if (!this.over && !caught) {
      // The counter. What there is to counter: a fighter walking forward behind power shots
      // walks onto it; a jab from the outside gives little; predictable attacks get read.
      const ct = def.tr.counter;
      const fwd = this.forward(att);
      const bait = (0.35 + 0.75 * fwd) * (leadJab ? 0.55 : 1) * (this.range === 0 ? 0.75 : 1);
      const pc = clamp((0.04 + 0.43 * this.ce(def, "counters")) * (0.7 + 0.6 * def.d.counter) * (1 + 0.12 * att.d.risk) * (1.27 - 0.45 * att.n.discipline) * (1 + RANGE_K.walkOnto * fwd) * (1 + ct * (-0.4 + 1.2 * bait)) * (1 + 3.2 * ct * lack(this.e(att, "fightIQ"))) * (def.stun > 0 ? 0.3 : 1)
        // The reads: the one who has worked the other out counters more; the trap was laid for this; a hurt, tired fighter walks onto it.
        * clamp(1 + 0.5 * (def.sv - att.sv) + def.tr.trap * (0.25 + 0.9 * def.sv), 0.6, 2.2) * (1 + 1.4 * this.panic(att))
        * (1 - 0.5 * att.tr.rhythm) * (1 + 0.6 * def.tr.kopunch * bait) * (1 + 0.8 * def.tr.taunt * this.riled(att))
        // The shoulder roll: a miss is what it was waiting for.
        * (hitAny ? 1 : 1 + 0.7 * def.tr.roll), 0, 0.7);
      if (this.rng.chance(pc)) {
        if (log) this.hits = back;
        const m = this.rng.chance(0.3) ? 2 : 1;
        let pl = false;
        let any = false;
        // Off the shoulder, the straight goes back down the middle.
        const rolled = def.tr.roll > 0.05 && this.rng.chance(clamp(0.8 * def.raw.roll, 0, 0.8));
        if (rolled && (!log || this.crng.chance(0.55))) way = "roll";
        for (let k = 0; k < m && !this.over; k++) {
          const sd = rolled && k === 0 ? STRIKES.cross : this.pickStrike(def, att, true, k);
          pl = this.throwStrike(def, att, sd, k, pl, true);
          any ||= pl;
        }
        if (any && ct > 0.2) att.hunted.counters++;
        // The showman's taunts: a hot head walked into it.
        if (any && def.hunts.composure) att.hunted.temper++;
        answered = any;
        dt += 1.2;
      } else if (def.stun <= 0 && (def.tr.wade > 0.05 || def.tr.brawl > 0.05)) {
        // Walking through the kick, the puncher is inside it with the hands going. Hit clean, the
        // brawler swings straight back.
        const wade = kicked && this.range < 2 && this.rng.chance(clamp(0.85 * def.raw.wade, 0, 0.85));
        const brawl = !wade && hitAny && this.rng.chance(clamp(0.8 * def.raw.brawl, 0, 0.75));
        if (wade || brawl) {
          way = wade ? "wade" : "brawl";
          if (wade) {
            this.range = (this.range + 1) as Range;
            this.where = this.range;
          }
          if (log) this.hits = back;
          const t = def.tr;
          this.exitBonus = wade ? 0.95 + 0.14 * t.wade : 0.88 + 0.14 * t.brawl;
          const m = this.rng.chance(0.5) ? 2 : 1;
          let pl = false;
          for (let k = 0; k < m && !this.over; k++) {
            const sd = STRIKES[this.rng.choose(wade ? SWING.wade : SWING.brawl)];
            pl = this.throwStrike(def, att, sd, k, pl, false);
            answered ||= pl;
          }
          this.exitBonus = 1;
          dt += 1;
        }
      }
    }
    // Broken rhythm: the combination landed, and nothing came back from a fighter who lives on the counter.
    if (hitAny && !answered && !caught && att.hunts.counters) def.hunted.timing++;
    if (log) {
      const held = this.buf ?? [];
      this.buf = null;
      this.hits = null;
      this.tellCombo(att, def, lead, back, led(), way);
      for (const l of held) this.log.push(l);
    }
    return this.over ? dt : dt + this.rng.range(0.4, 2.3);
  }

  /** The chance a wrestler shoots on this kick: the chain wrestler's and the blast double's timing. */
  /** The referee in a line: "referee Okafor" for a named one, else "the referee". */
  private refWho(cap = false): string {
    const r = this.ref;
    const who = r ? `referee ${r.name.split(" ").slice(1).join(" ") || r.name}` : "the referee";
    return cap ? who[0].toUpperCase() + who.slice(1) : who;
  }

  /** A slip on a wet canvas: down without being hit, and the other one decides whether to follow. */
  private slip(s: Side, o: Side, sd: StrikeDef): number {
    this.spend(s, 1.2);
    const him = s.f.sex === "F" ? "her" : "him";
    if (o.d.tdRate > 0.2 && this.rng.chance(clamp(0.3 + 0.6 * o.d.tdRate, 0, 0.85))) {
      this.pos = "ground";
      this.gAct = null;
      this.top = o.i;
      this.gpos = "guard";
      this.fence = -1;
      this.quiet = 0;
      o.gimp[this.round - 1] += 0.5;
      this.say(`${s.name}'s standing leg goes on the wet canvas as the ${sd.name} goes out, and ${o.name} jumps on top.`, o.i, false, "td");
      return 2;
    }
    this.say(`${s.name} slips on the wet canvas throwing the ${sd.name}. ${o.name} waves ${him} back up.`, s.i, false, "miss");
    return 2.5;
  }

  private kickShot(def: Side, sd: StrikeDef): number {
    const t = def.tr;
    const w = t.chain + t.shot + 0.5 * t.ride;
    if (w <= 0.05 || def.d.tdRate <= 0) return 0;
    return clamp(K.kickShot * w * Math.min(1, def.d.tdRate / 0.78) * (sd.zone === "leg" ? 0.5 : 1), 0, 0.3);
  }

  /** The chance the timing wrestler goes in under this punch: more against a fighter who throws the same way every time, and once the reads are in. */
  private punchShot(def: Side, att: Side): number {
    if (def.d.tdRate <= 0 || this.noShots(def)) return 0;
    return clamp(K.punchShot * def.raw.timing * Math.min(1.2, def.d.tdRate / 0.78) * (0.6 + 0.8 * def.sv) * (1 + 2.5 * lack(this.e(att, "fightIQ"))), 0, 0.2);
  }

  /**
   * How much a fighter has to respect the other's takedown, about 1 when it's a real one: the
   * shot against the defence, and whether it was shown in the last minute or so.
   */
  private fear(att: Side, def: Side): number {
    return clamp(0.55 + 1.2 * (this.e(att, "takedowns") - this.e(def, "tdd")) + (this.clock() - att.shotAt < 75 ? 0.5 : 0), 0.15, 1.4);
  }

  /** A kick the defender can catch: the body kick, the switch kick, the teep, less often the head kick. */
  private catches(def: Side, att: Side, sd: StrikeDef): boolean {
    if (!def.tr.catch || this.range === 2) return false;
    if (sd.id !== "bodyKick" && sd.id !== "switchKick" && sd.id !== "teep" && sd.id !== "headKick") return false;
    const read = 0.5 * this.e(def, "clinchControl") + 0.5 * this.e(def, "speed") - 0.6 * this.e(att, "kicks") - 0.4 * this.e(att, "speed");
    const p = 0.11 * def.tr.catch * Math.exp(2.2 * read) * (sd.id === "headKick" ? 0.45 : 1) * (def.stun > 0 ? 0.2 : 1);
    const hit = this.rng.chance(clamp(p, 0, 0.4));
    if (hit) att.hunted.kicks++;
    return hit;
  }

  /** The kick is caught: the catcher sweeps the standing leg (a takedown), or holds it and punishes. */
  private caughtKick(c: Side, k: Side, sd: StrikeDef): number {
    const sk = this.rs(k);
    sk.sigA++;
    sk.totA++;
    if (sd.zone === "head") sk.headA++;
    else sk.bodyA++;
    this.spend(k, sd.cost);
    const sc = this.rs(c);
    const kick = sd.name;
    // The kick caught in the arms: a pat, not a landed shot.
    const caught: ShotSound = { w: "kick", z: sd.zone, p: 0, miss: "block", by: k.i };
    const sweep = clamp(0.5 * Math.exp(1.6 * (0.5 * this.e(c, "takedowns") + 0.5 * this.e(c, "strength") - 0.6 * this.e(k, "tdd") - 0.4 * this.e(k, "footwork"))) * (1 + 0.3 * c.tr.throw), 0.12, 0.8);
    if (!this.noShots(c) && this.rng.chance(sweep)) {
      sc.tdA++;
      sc.tdL++;
      c.gimp[this.round - 1] += 1.1;
      this.pos = "ground";
      this.gAct = null;
      this.top = c.i;
      const adv = this.landing(c, k);
      this.gpos = this.rng.chance(0.55 - adv * 0.3) ? "guard" : "half";
      this.fence = -1;
      this.quiet = 0;
      this.say(`${c.name} catches the ${kick} and sweeps the standing leg. ${k.name} is in ${GPOS_NAME[this.gpos]}.`, c.i, false, "td", { shots: [caught], body: "td" });
      return 3 + this.rng.range(1, 3);
    }
    // Holds the leg and fires a right hand while the kicker hops.
    sc.sigA++;
    sc.totA++;
    sc.headA++;
    this.spend(c, STRIKES.cross.cost);
    const p = clamp(0.62 * Math.exp(1.2 * (this.e(c, "boxing") - this.e(k, "strikeDef"))), 0.25, 0.85);
    if (this.rng.chance(p)) {
      this.say(`${c.name} catches the ${kick} and fires a right hand while ${k.name} hops on one leg.`, c.i, false, "land", { shots: [caught, { w: "punch", z: "head", p: 0.7 }] });
      this.told = true;
      this.landed(c, k, "head", STRIKES.cross.dmg, STRIKES.cross.ko, "right hand", true, "dist");
      this.told = false;
    } else this.say(`${c.name} catches the ${kick}, but ${k.name} pulls the leg free.`, c.i, false, "miss", { shots: [caught] });
    return 2;
  }

  /** One line for a combination and one for the counter, then anything big. */
  private tellCombo(att: Side, def: Side, lead: Hit[], back: Hit[], led?: Way, way?: Way) {
    if (lead.length) this.say(this.comboLine(att, lead, false, led), att.i, false, lead.some((h) => h.landed) ? "land" : "miss", { shots: lead.map((h) => hitSound(h)) });
    if (back.length) this.say(this.comboLine(def, back, true, way), def.i, false, back.some((h) => h.landed) ? "land" : "miss", { shots: back.map((h) => hitSound(h)) });
    // Going where the guard isn't.
    const up = lead.find((h) => h.landed && h.zone === "head");
    if (up && def.read[2] / BASE_READ[2] > 1.55 && !def.noted.up && this.crng.chance(0.7)) {
      def.noted.up = true;
      this.say(`With ${def.name} guarding low, ${att.name} goes upstairs.`, att.i, false, "read");
    }
    const low = lead.find((h) => h.landed && h.zone !== "head");
    if (low && def.read[0] / BASE_READ[0] > 1.22 && !def.noted.down && this.crng.chance(0.7)) {
      def.noted.down = true;
      this.say(`${def.name} is covering up high, so ${att.name} goes ${low.zone === "leg" ? "low" : "to the body"}.`, att.i, false, "read");
    }
  }

  private comboLine(a: Side, hits: Hit[], counter: boolean, way?: Way): string {
    const nm = a.name;
    if (way && (way !== "step" || hits.length > 1)) {
      const what = listOf((way === "step" ? hits.slice(1) : hits).map((h) => h.name));
      const own = way === "step"
        ? this.pickText([`${nm} finds the distance with ${article(hits[0].name)} and steps in behind it with ${what}`, `${article(hits[0].name).replace(/^./, (c) => c.toUpperCase())} from ${nm}, and in right behind it with ${what}`])
        : way === "show"
          ? this.pickText([`${nm} drops for the legs and comes up with ${what}`, `${nm} shows the takedown and goes over the top with ${what}`, `The hands go down to meet a shot that never comes, and ${nm} is over them with ${what}`])
          : way === "wade"
            ? this.pickText([`${nm} takes the kick on the arms and walks through it with ${what}`, `The kick doesn't stop ${nm}, who is inside it with ${what}`, `${nm} blocks the kick and walks straight in with ${what}`])
            : way === "roll"
              ? this.pickText([`${nm} rolls it off the shoulder and comes back down the middle with ${what}`, `Off the shoulder, and ${nm} answers with ${what}`, `${nm} turns the shoulder, lets it go by and fires ${what}`, `${nm} leans away behind the shoulder and comes back with ${what}`])
              : this.pickText([`${nm} takes it and swings straight back with ${what}`, `${nm} eats it and fires back with ${what}`, `Hit clean, and ${nm} answers with ${what}`]);
      const n = hits.filter((h) => h.landed).length;
      if (hits.length === 1) return `${own}${n ? ", and it lands" : ", but it misses"}.`;
      if (!n) return `${own}, but nothing lands clean.`;
      if (n === hits.length) return `${own}, and ${n === 2 ? "both land" : `all ${NUM[n] ?? n} land`}.`;
      return `${own}: ${landedOf(hits)} ${n === 1 ? "lands" : "land"}.`;
    }
    if (hits.length === 1) {
      const h = hits[0];
      if (h.landed) {
        const what = article(`${h.how ? `${h.how} ` : ""}${h.name}`);
        if (counter) return `${nm} counters with ${what}.`;
        return this.pickText([`${nm} lands ${what}.`, `${nm} connects with ${what}.`, `${nm} finds the target with ${what}.`]);
      }
      const miss = MISS_TEXT[h.how] ?? "misses";
      return counter ? `${nm} tries to counter with ${article(h.name)}, but it ${miss}.` : this.pickText([`${nm}'s ${h.name} ${miss}.`, `${nm} throws ${article(h.name)}; it ${miss}.`]);
    }
    const list = listOf(hits.map((h) => h.name));
    const head = counter ? `${nm} fires back with ${list}` : this.pickText([`${nm} throws ${list}`, `${nm} puts together ${list}`, `${nm} lets go with ${list}`]);
    const landed = hits.filter((h) => h.landed);
    if (!landed.length) return `${head}, but nothing lands clean.`;
    if (landed.length === hits.length) return `${head}, and ${hits.length === 2 ? "both land" : `all ${NUM[hits.length] ?? hits.length} land`}.`;
    return `${head}: ${landedOf(hits)} ${landed.length === 1 ? "lands" : "land"}.`;
  }

  /** A Kyokushin fighter doesn't show it: once or twice a fight, the booth notices. */
  private ironText(s: Side, name: string) {
    if (!this.logOn || s.raw.iron <= 0.3 || s.noted[`iron${this.round}`] || !this.crng.chance(0.14)) return;
    s.noted[`iron${this.round}`] = true;
    this.say(this.pickText([`${s.name} takes the ${name} and doesn't flinch.`, `That ${name} would slow most people down. ${s.name} walks straight back in.`, `The ${name} lands, and nothing in ${s.name}'s face says so.`]), s.i, false, "state");
  }

  /** Why a strike missed, for the commentary only. */
  private missWhy(def: Side, sd: StrikeDef): string {
    const r = this.crng.next();
    if (sd.zone === "leg") return r < 0.5 ? "short" : "evaded";
    if (sd.kick) return r < 0.55 ? "blocked" : "short";
    if (this.range === 0 && r < 0.35) return "short";
    if (def.d.defGuard || def.read[0] > 0.7) return r < 0.7 ? "blocked" : "slipped";
    if (def.tr.headMove > 0.3 || def.n.strikeDef > 0.6) return r < 0.6 ? "slipped" : r < 0.8 ? "blocked" : "parried";
    return r < 0.4 ? "blocked" : r < 0.75 ? "slipped" : "missed";
  }

  /** The quiet moments: feints, footwork, the fence. */
  private idleText() {
    const [x, y] = this.crng.chance(0.5) ? [this.s[0], this.s[1]] : [this.s[1], this.s[0]];
    if (this.fence >= 0) {
      const wall = this.s[this.fence as 0 | 1];
      const pin = this.other(wall);
      this.say(this.pickText([`${pin.name} keeps ${wall.name} near the fence, looking for the opening.`, `${wall.name} is circling along the fence, trying to get back to the centre.`, `${pin.name} cuts off the exit; ${wall.name} is stuck on the fence.`]));
      return;
    }
    const press = this.s.find((q) => q.d.cage || q.d.tempo > 1.1);
    if (press && this.crng.chance(0.35)) {
      this.say(`${press.name} walks forward; ${this.other(press).name} circles away.`);
      return;
    }
    this.say(this.pickText(
      this.range === 0
        ? [`They circle at long range, both looking for the distance.`, `${x.name} flicks out a feint; ${y.name} doesn't bite.`, `${x.name} pumps the lead hand, measuring the distance.`, `A quiet moment: ${x.name} and ${y.name} reset in the centre.`]
        : this.range === 2
          ? [`They're head to head in the pocket, both looking for the short shot.`, `${x.name} hand-fights in close, looking for an angle.`, `${x.name} rolls under, still in the pocket.`]
          : [`${x.name} feints, ${y.name} flinches. Nothing thrown.`, `They're standing in range, both waiting for the other to commit.`, `${x.name} changes levels with a feint.`, `${x.name} switches stance to give a different look.`],
    ));
  }

  /** The state of the fighters, said once when it shows. */
  private cues() {
    for (const s of this.s) {
      const she = s.f.sex === "F";
      const cue = (key: string, cond: boolean, text: string) => {
        if (cond && !s.noted[key]) {
          s.noted[key] = true;
          this.say(text, (1 - s.i) as 0 | 1, false, "state");
        }
      };
      cue("sta45", s.sta < 45, `${s.name} is breathing through the mouth now.`);
      cue("sta25", s.sta < 25, `${s.name} is exhausted: the hands are dropping.`);
      cue("leg55", s.legs < 55, `${s.name}'s lead leg is reddening from the kicks.`);
      cue("leg35", s.legs < 35, `${s.name} is limping: the leg is badly hurt.`);
      cue("body55", s.body < 55, `${s.name} winces every time ${she ? "she" : "he"} is hit to the body.`);
      cue("head50", s.head < 50, `${s.name} is badly marked up.`);
    }
  }

  private throwStrike(att: Side, def: Side, sd: StrikeDef, k: number, prevLanded: boolean, counter: boolean): boolean {
    const st = this.rs(att);
    st.sigA++;
    st.totA++;
    if (sd.zone === "head") st.headA++;
    else if (sd.zone === "body") st.bodyA++;
    else st.legA++;
    this.spend(att, sd.cost * att.w.ease * (1.2 - 0.32 * att.n.workRate) * (1 + 0.12 * att.tr.unread + (this.round === 1 ? 0.25 * att.tr.early : 0)));
    if (sd.kick && this.rng.chance(ENDS.kickInjury * (att.f.hid.injuryProne / 8))) {
      this.injured(att, "Knee", `${att.name} plants to kick and the knee buckles! ${att.f.sex === "F" ? "She" : "He"} can't put weight on it, and the referee stops the fight: a TKO by injury.`);
      return false;
    }
    const off = 0.55 * this.e(att, sd.skill) + 0.25 * this.e(att, "speed") + 0.2 * this.e(att, "fightIQ");
    // Footwork defends at range: at long range it takes a fighter out of reach. Inside there's
    // no room to move, and it's the hands, the head and the tie-up.
    const rg = this.range;
    const sdf = this.e(def, "strikeDef");
    const spd = this.e(def, "speed");
    const fw = this.e(def, "footwork");
    let defv: number;
    if (sd.zone === "leg") defv = rg === 0 ? 0.4 * sdf + 0.42 * fw + 0.18 * spd : rg === 1 ? 0.45 * sdf + 0.35 * fw + 0.2 * spd : 0.5 * sdf + 0.3 * fw + 0.2 * spd;
    else defv = rg === 0 ? 0.48 * sdf + 0.22 * spd + 0.3 * fw : rg === 1 ? 0.55 * sdf + 0.25 * spd + 0.2 * fw : 0.6 * sdf + 0.22 * spd + 0.06 * fw + 0.12 * this.e(def, "clinchControl");
    defv += def.d.defMove * 0.025 + techOf(def.f, "checkKicks") * (sd.zone === "leg" ? 0.012 : 0);
    if (!sd.kick) defv += 0.1 * def.tr.headMove;
    if (sd.zone === "leg" && def.d.checkLegs) defv += 0.02;
    let p = sd.acc * 1.1 * Math.exp(1.55 * (off - defv)) * this.sloppy * att.w.acc * def.w.def;
    // Where the guard is: the level it has moved to is covered, the others are open.
    const z = ZI[sd.zone];
    p *= clamp(Math.pow(BASE_READ[z] / def.read[z], 0.45), 0.62, 1.35);
    // The reads: the fighter who has the other worked out finds the gaps and sees the shots coming.
    p *= clamp(1 + 0.25 * (att.sv - def.sv), 0.8, 1.25) * (1 - 0.4 * this.panic(att));
    p *= 1 + RISK.open * def.d.risk;
    const t = att.tr;
    if (sd.id === "jab") p *= 1 + 0.15 * t.jab;
    if (sd.power && !sd.kick) p *= 1 - 0.05 * t.power;
    if (this.range === 0 && !sd.kick) p *= 1 + 0.1 * t.blitz;
    if (FLASHY.has(sd.id)) p *= 1 + 0.35 * t.flash;
    // A feint draws the reaction; a slow fighter who bites is still recovering when the real one comes.
    if (t.mix > 0 && !sd.kick) p *= 1 + 1.2 * t.mix * lack(spd);
    // In the pocket, a fighter who can't move his feet can't angle off: the elbow fighter's
    // short shots find him, the elbows most of all.
    if (rg === 2 && t.elbow > 0) p *= (1 + 1.5 * t.elbow * lack(fw)) * (sd.id === "elbow" ? 1 + 3.5 * t.elbow * lack(fw) : 1);
    if (counter) p *= 1 + 0.08 * t.counter + 0.1 * t.counter * this.forward(def);
    // Out of reach: at long range the hooks and uppercuts fall short; inside, a kick to the
    // body or the head has no room.
    if (rg === 0 && !sd.kick && sd.id !== "jab" && sd.id !== "superman") p *= sd.id === "cross" || sd.id === "overhand" || sd.id === "spinFist" ? 0.94 : 0.85;
    else if (rg === 2 && sd.kick && sd.zone !== "leg" && sd.id !== "flyKnee") p *= 0.85;
    // Craft: a fighter who has mastered a striking style lands more with it and gives less away.
    p *= (1 + K.craftS * att.craft.s) * (1 - K.craftSDef * def.craft.s) * this.exitBonus;
    // The range battle (engine/range.ts). Reach wins at long range; at boxing range the
    // straight shots keep a little of it and the hooks give it back; inside, the longer
    // fighter's punches and kicks get jammed, unless the style folds the arms (elbows,
    // uppercuts, short hooks). Then the craft of the range: a fighter built for it.
    const reach = clamp(att.f.reach - def.f.reach, -8, 8);
    const longW = LONG_WEAPONS.has(sd.id);
    let jam = 0;
    if (this.range === 0) p *= 1 + reach * RANGE_K.reachLong;
    else if (this.range === 1) p *= 1 + (longW ? reach : SHORT_WEAPONS.has(sd.id) ? -reach : 0) * RANGE_K.reachMid;
    else if (reach > 0) {
      jam = reach * (longW ? RANGE_K.jamLong : RANGE_K.jamShort) * (1 - RANGE_K.fold * att.rp.inside);
      p *= 1 - jam;
    }
    if (this.open) {
      p *= sd.id === "cross" ? 1.05 : sd.id === "bodyKick" ? 1.06 : sd.id === "jab" ? 0.95 : sd.id === "hook" ? 0.97 : 1;
      // The fight for the outside foot: whoever wins it lines up the rear hand, the sniper twice over.
      if (sd.id === "cross") p *= 1 + (0.08 + 0.25 * t.straight) * (this.outside(att, def) - 0.5);
    }
    if (sd.id === "cross" || sd.id === "jab") p *= 1 + 0.15 * t.straight;
    // A stance not often faced: the shots come from the side not expected, mostly early on.
    if (def.stNew > 0) p *= 1 + 0.09 * def.stNew * Math.pow(0.5, this.round - 1);
    // The showman's hands are low: it's part of the show. The brawler never had a guard.
    // Whoever it gets to swings at air.
    if (!sd.kick) p *= (1 + 0.07 * def.tr.taunt + 0.08 * def.tr.brawl) * (def.tr.taunt > 0 ? 1 - 0.2 * def.tr.taunt * this.riled(att) : 1);
    // Hands that have to be ready for the takedown are late to the punch.
    if (t.threat > 0 && !sd.kick && sd.zone === "head" && rg < 2) p *= 1 + 0.14 * t.threat * this.fear(att, def);
    // The long-and-short fighter is sharpest where it has been working, and slow feet can't take that away.
    if (t.adapt > 0 && rg === att.best) p *= 1 + 0.07 * t.adapt * (1 + 1.5 * lack(fw));
    // A raised shoulder covers the chin and leaves the ribs.
    if (def.tr.roll > 0 && sd.zone === "body") p *= 1 + 0.1 * def.tr.roll;
    const ar = att.rp;
    const dr = def.rp;
    p *= 1 + (this.range === 0 ? RANGE_K.style.long * (ar.long - dr.long) : this.range === 1 ? RANGE_K.style.mid * (ar.mid - dr.mid) : RANGE_K.style.inside * (ar.inside - dr.inside));
    const known = sd.tech ? knows(att, sd.tech) : 0;
    p *= (sd.exclusive ? 0.86 + known * 0.1 : RAW_LAND + known * KNOWN_LAND) * (1 - (sd.tech ? techOf(def.f, sd.tech) : 0) * SEEN_LAND);
    if (def.d.defGuard) p *= sd.zone === "head" ? 0.84 : 1.1;
    // On the fence, and more so tired: what a pressure fighter works for.
    if (this.fence === def.i) p *= 1.08 + 0.3 * (0.6 - def.n.composure) + 1.0 * t.cage * clamp((60 - def.sta) / 60, 0, 1);
    if (def.stun > 0) p *= 1.55;
    // Trading instead of boxing: everything comes back.
    if (def.lured > 0) p *= LURE.open;
    if (att.lured > 0) p *= LURE.wild;
    if (k > 0) p *= prevLanded ? 1.06 + 0.04 * att.setUp : 0.95;
    att.setUp = 0;
    if (counter) p *= 1.1;
    // Opponent pressure on a counter-striker makes him miss less... counter fighters read leads.
    if (!counter && def.d.counter > 0.6) p *= 1 - (def.d.counter - 0.6) * 0.18 * def.n.counters;
    p = Math.max(0.04, topOff(p, LAND_TOP));
    if (!this.rng.chance(p)) {
      let how = "";
      // Checked leg kick: the kicker eats the shin. More often when the defender is waiting for it.
      if (sd.zone === "leg" && this.rng.chance((0.08 + techOf(def.f, "checkKicks") * 0.07) * clamp(def.read[2] / BASE_READ[2], 0.7, 2.2) * (def.d.checkLegs ? 1.4 : 1))) {
        att.legs = clamp(att.legs - 1.6 * (1.1 - 0.4 * att.n.toughness), 0, 100);
        how = "checked";
        if (this.rng.chance(ENDS.checkInjury * (att.f.hid.injuryProne / 8))) {
          if (this.hits) this.hits.push({ name: sd.name, zone: sd.zone, landed: false, how });
          this.injured(att, "Leg", `${def.name} checks the ${sd.name} and ${att.name}'s leg gives way underneath! It's broken, and the referee waves it off.`);
          return false;
        }
      }
      this.adapt(def, att, sd.zone, false);
      // Jammed inside: the long punches have no room.
      const jammed = !how && longW && jam > 0.05 && this.crng.chance(0.6);
      if (this.hits) this.hits.push({ name: sd.name, zone: sd.zone, landed: false, how: how || (jammed ? "jammed" : this.missWhy(def, sd)) });
      if (jammed && this.logOn && !att.noted.jammed && this.crng.chance(0.5)) {
        att.noted.jammed = true;
        this.say(`${att.name}'s long arms are getting smothered in close: no room for the straight shots.`, def.i, false, "read");
      }
      return false;
    }
    att.rg[this.round - 1][this.range]++;
    this.adapt(def, att, sd.zone, true);
    if (this.hits) this.hits.push({ name: sd.name, zone: sd.zone, landed: true, how: "" });
    if (sd.id === "jab") att.setUp = techOf(att.f, "jab");
    else if (sd.id === "teep") {
      // Straight into the stomach: it takes a breath, and it makes room off the fence.
      this.spend(def, 0.5 * knows(att, "teep"));
      if (this.fence === att.i) this.fence = -1;
    }
    this.landed(att, def, sd.zone, sd.dmg * (RAW_HIT + known * KNOWN_HIT), sd.ko, sd.name, counter, "dist");
    return true;
  }

  /** How far a showman's hands-down act gets to a fighter, 0..1: not at all to a calm one, more to a tired one. */
  private riled(s: Side): number {
    return clamp((0.8 - this.e(s, "composure")) * 1.7, 0, 1);
  }

  /** Who has the outside foot in an open stance, 0..1: the footwork that steps outside the lead foot. */
  private outside(s: Side, o: Side): number {
    return clamp(0.5 + 1.6 * (this.e(s, "footwork") - this.e(o, "footwork")) + 0.1 * (s.tr.straight - o.tr.straight), 0.1, 0.9);
  }

  /** The weapon in trained hands: technique puts the weight behind a kick, a knee in the clinch, a punch from on top. Against the fighter's own level, so about 1 for an all-round fighter of any level. */
  private craftOf(s: Side, where: "dist" | "clinch" | "ground", is: StrikeName, name: string): number {
    if (name === "slam") return 1;
    const h = where === "ground" ? HANDS.ground : where === "clinch" ? HANDS.clinch : is.kick ? HANDS.kick : HANDS.punch;
    return h[0] + h[1] * this.ce(s, where === "ground" ? "groundStrikes" : where === "clinch" ? "clinchStrikes" : is.kick ? "kicks" : "boxing");
  }

  /** A strike thrown outside the usual exchanges (the knee that meets a shot, a slam): counted before it lands. */
  private threw(s: Side, zone: "head" | "body") {
    const st = this.rs(s);
    st.sigA++;
    st.totA++;
    if (zone === "head") st.headA++;
    else st.bodyA++;
  }

  /** A strike that landed: damage, stats, judging, and the knockout check. */
  private landed(att: Side, def: Side, zone: Zone, dmg: number, ko: number, name: string, counter: boolean, where: "dist" | "clinch" | "ground") {
    this.untold = null;
    const st = this.rs(att);
    st.sigL++;
    st.totL++;
    st[zone === "leg" ? "leg" : zone]++;
    st[where]++;
    att.unanswered = 0;
    att.ranP = 0;
    att.ranE = 0;
    def.unanswered++;
    const is = nameOf(name);
    if (zone === "head") {
      if (is.elbow) def.ranE++;
      else if (is.blow === null) def.ranP++;
    }
    att.lastLanded = this.t;
    const q = 0.55 + 0.75 * Math.pow(this.rng.next(), 2.2);
    const power = (0.55 + 0.81 * this.e(att, "power")) * (0.96 + 0.15 * (att.n.strength - 0.5));
    let force = dmg * power * q * (counter ? 0.94 + 0.4 * att.n.counters : 1) * this.craftOf(att, where, is, name);
    if (where === "ground") force *= 0.92;
    const t = att.tr;
    if (where !== "ground" && !is.leg) force *= 1 + 0.12 * t.power;
    if (where !== "ground") force *= 1 + RISK.force * att.d.risk;
    if (zone === "body") force *= 1 + 0.08 * t.body;
    else if (zone === "leg") force *= 1 + 0.1 * t.lowKick;
    if (zone !== "leg" && is.kick) force *= 1 + 0.12 * t.kick;
    if (name === "elbow") force *= 1 + 0.08 * t.elbow;
    // A stiff jab from a jab specialist: it snaps the head back and wins the rounds.
    if (name === "jab") force *= 1 + 0.3 * t.jab;
    // The flashy kicks land rarely, and land big.
    if (is.flash) force *= 1 + 0.3 * t.flash;
    // Shin guards (and knee pads) take some of the sting out of kicks and knees.
    if (this.am && is.leg) force *= zone === "leg" ? 0.75 : 0.88;
    if (counter) force *= 1 + 0.08 * t.counter + 0.22 * t.kopunch;
    if (where === "ground") force *= 1 + 0.1 * t.gnp;
    const d = def.tr;
    // Off the shoulder: a punch to the head glances. The uppercut comes up inside it.
    if (d.roll > 0 && zone === "head" && where === "dist" && !is.leg && !is.elbow && name !== "uppercut") force *= Math.max(0.5, 1 - 0.26 * d.roll);
    // Kicks land on the arms and the shins of a fighter who walks through them.
    if (d.wade > 0 && is.far) force *= Math.max(0.5, 1 - 0.28 * d.wade);
    if (name === "right hand" || name === "jab") force *= 1 + 0.12 * t.straight * (this.open ? 2 : 1);
    if (this.hits?.length) {
      const h = this.hits[this.hits.length - 1];
      if (h.landed && h.name === name) h.how = force < 0.55 ? "glancing" : force > 1.25 ? "clean" : force > 0.95 ? "hard" : "";
    }
    let lure = false;
    if (zone === "head" && where !== "ground" && force > LURE.at && def.lured <= 0 && def.stun <= 0 && def.d.risk < 1 && def.raw.brawl < 0.3 && this.rng.chance(LURE.chance * Math.pow(1 - def.n.discipline, 1.8))) {
      def.lured = this.rng.range(LURE.secs[0], LURE.secs[1]);
      def.lures++;
      // Told after the shot itself, and only to a fighter still standing in front of it.
      lure = this.logOn && !def.noted.lured;
    }
    let legHurt = 1;
    if (where === "dist" && this.range === 0 && att.raw.range > 0.3 && this.wantRange(def) > this.wantRange(att)) def.hunted.reach++;
    // A style that hunts a weak spot counts what it finds there, light trait or not: the corner reads every style.
    const hs = att.hunts;
    // Hurt: rocked now, or still carrying the damage a fighter slow to recover didn't shake off.
    if (hs.recovery && (def.stun > 0 || def.head < 70)) def.hunted.hurt++;
    if (hs.fightIQ && t.counter <= 0.2 && where !== "ground" && !counter) def.hunted.read++;
    if (zone === "head") {
      if (where !== "ground" && ((name === "elbow" && t.elbow > 0.3) || (is.flash && t.flash > 0.3) || hs.strikeDef)) def.hunted.guard++;
      if (where === "dist" && this.range === 0 && t.blitz > 0.3) def.hunted.blitz++;
      if (where !== "ground" && t.mix > 0.3 && lack(this.e(def, "speed")) > 0) def.hunted.blitz++;
      const absorb = 1.18 - 0.36 * def.n.chin;
      def.head = clamp(def.head - force * att.w.hurt * 2.15 * absorb, 0, 100);
      // Cuts.
      const cutP = (where === "ground" ? 0.012 : 0.004) * force * (is.elbow ? 4 : 1) * (this.am ? 0.5 : 1);
      if (this.rng.chance(cutP * (def.sig.bleeder ? 1.8 : 1))) this.cutOpen(def);
    } else if (zone === "body") {
      // The hardened body of a Kyokushin fighter takes it, and keeps its breath.
      const hard = Math.max(0.4, 1 - 0.5 * d.iron);
      if (d.iron > 0 && where !== "ground" && force > 0.8) this.ironText(def, name);
      const absorb = (1.44 - 0.83 * def.n.toughness) * (1 + 0.5 * t.body * lack(def.n.toughness)) * hard;
      def.body = clamp(def.body - force * att.w.hurt * 2.0 * absorb, 0, 100);
      if (name !== "slam" && (att.raw.kick > 0.3 || att.raw.body > 0.3 || att.raw.teep > 0.3 || att.raw.bodyTax > 0.3 || hs.toughness)) def.hunted.body++;
      // The body-snatcher's tax: every shot downstairs comes out of the gas tank.
      this.spend(def, force * 1.7 * (1.55 - 0.9 * def.n.toughness) * (1 + 0.7 * t.bodyTax) * hard);
      def.cap = Math.min(def.cap, 100 - 0.42 * (100 - def.body));
    } else {
      // Leg kicks take the legs, and fastest from a fighter who can't take them.
      const absorb = (1.48 - 0.9 * def.n.toughness) * (1 + 2.4 * t.lowKick * lack(def.n.toughness)) * (name === "calf kick" ? 1 + 0.45 * t.calf : 1) * Math.max(0.45, 1 - 0.4 * d.iron);
      if (d.iron > 0) this.ironText(def, name);
      def.legs = clamp(def.legs - force * att.w.hurt * 2.35 * absorb, 0, 100);
      if ((t.lowKick > 0.3 || hs.toughness) && def.legs < 90) def.hunted.legs++;
      // The judges see a leg buckle: a kick that hurts (an ordinary leg is 1) scores more, and a
      // leg that's going more still.
      legHurt = clamp(absorb / 0.95, 0.75, 1.8) * (def.legs < 50 ? 1 + 0.6 * (1 - def.legs / 50) : 1);
    }
    const weight = zone === "head" ? 1 : zone === "body" ? 0.8 : 0.62 * legHurt;
    att.imp[this.round - 1] += force * weight * att.w.hit;
    att.dmgDealt[this.round - 1] += force * att.w.hit;
    if (this.logOn) this.strikeText(att, def, name, zone, force, where);

    // The knockout check.
    if (zone === "head" && ko > 0) {
      const fresh = (this.round === 1 ? 1.22 : this.round === 2 ? 1.0 : 0.92) * (this.round === 1 ? 1 + 0.35 * t.early : 1);
      // A puncher finds a weak chin.
      const hunt = 1 + 0.8 * t.power * lack(def.n.chin);
      const impact = fresh * ko * force * this.punch * (1 + 0.7 * Math.pow(1 - def.head / 100, 1.3)) * (def.stun > 0 ? 1.45 * (1 + 0.4 * t.finish) : 1) * (counter ? 1.2 * (1 + 0.3 * t.kopunch) : 1) * hunt;
      if (hunt > 1.05 || hs.chin) def.hunted.chin++;
      const x = impact / def.chinRes;
      const five = this.paced("ko");
      const pKD = clamp(0.0094 * five * Math.pow(x, 3.4) * (this.sloppy * this.sloppy) * att.w.kd * (att.fin ? ownBlow(att.fin, name) : 1), 0, 0.6);
      att.kdExp += pKD;
      if (this.rng.chance(pKD)) {
        this.knockdown(att, def, name, x, where);
        return;
      }
      const pRock = clamp(0.02 * five * Math.pow(x, 2.6) * (d.brawl > 0 ? Math.max(0.5, 1 - 0.25 * d.brawl) : 1), 0, 0.45);
      if (def.stun <= 0 && this.rng.chance(pRock)) {
        def.stun = 5 + this.rng.next() * 8;
        def.wobbled++;
        def.hurtBy = name;
        def.hurtAt = this.clock();
        att.imp[this.round - 1] += 2.2;
        this.say(this.pickText([`${def.name} is rocked by the ${name}!`, `${def.name} is hurt! The ${name} landed flush.`, `Big ${name}! ${def.name}'s legs dip.`]), att.i, true, "rock", this.hurtSound("rock"));
        return;
      }
    }
    // A shot to the body can fold anyone: a clean one to the liver out of nowhere, less when the body is already worn.
    if (zone === "body" && name !== "slam" && where !== "ground") {
      // A knee up the middle or a hook to the liver needs less behind it than a kick that lands on the arm.
      const clean = Math.max(0, force - ENDS.liverAt + (is.far ? 0 : is.knee ? 0.36 : 0.32));
      const worn = def.body < 38 && force > 0.85 ? ENDS.worn * force * (1 - def.body / 38) : 0;
      const pFold = clamp((ENDS.liver * clean * clean + worn) * Math.pow(this.punch, 3) * (1.3 - def.n.toughness) * att.ends * (att.fin ? ownBlow(att.fin, name) : 1) * Math.max(0.4, 1 - 0.5 * d.iron), 0, 0.25);
      if (pFold > 0 && this.rng.chance(pFold)) {
        const blow = blowName(name) ?? "Punch to the body";
        // A kick or a knee that folds them is usually followed by punches before the referee gets there.
        const follow = !/Punch/.test(blow) && this.rng.chance(/kick/.test(blow) ? 0.8 : 0.6);
        this.finish(att, follow ? "TKO" : "KO", follow ? `${blow} and punches` : blow);
        this.say(
          follow
            ? `${def.name} folds from the ${name}! ${att.name} is on ${def.f.sex === "F" ? "her" : "him"} with punches, and the referee waves it off.`
            : this.pickText([`${def.name} folds from the ${name} and can't get up! It's over.`, `The ${name} lands flush and ${def.name} goes down holding the body. The referee waves it off.`]),
          att.i, true, "finish", this.hurtSound("stop"),
        );
        return;
      }
    }
    // Leg kicks can take the legs away.
    if (zone === "leg" && def.legs < 12) {
      if (this.rng.chance(ENDS.legs * (1 - def.legs / 12) * att.ends * (att.fin?.ko.legs ?? 1))) {
        this.finish(att, "TKO", "Leg kicks");
        this.say(`${def.name}'s leg gives out! It's over by leg kicks.`, att.i, true, "finish", this.hurtSound("stop"));
        return;
      }
    }
    // A stunned fighter taking unanswered shots gets saved by the referee: the shots that count are the ones upstairs and to the body.
    if (zone !== "leg" && (def.stun > 0 || def.head < 18)) {
      const danger = (def.stun > 0 ? 0.021 : 0.0065) * this.paced("ko") * Math.min(def.unanswered, 6) * (1.4 - def.head / 100) * (where === "ground" ? 0.6 + 1.15 * att.n.groundStrikes : 1) * (1 + 0.9 * t.finish) * att.ends;
      // The referee's habit: an early stopper saves them sooner, another lets it go a little longer.
      if (this.rng.chance(clamp(danger * (1.55 - def.n.heart * 0.5 - def.n.composure * 0.5) * (def.sig.comeback ? 0.8 : 1) * (1 + 0.35 * (this.ref?.stop ?? 0)), 0, 0.6))) {
        this.finish(att, "TKO", this.stopName(def, name));
        this.say(`${def.name} can't defend himself and ${this.refWho()} steps in! TKO.`.replace("himself", def.f.sex === "F" ? "herself" : "himself"), att.i, true, "finish", this.hurtSound("stop"));
      }
    }
    if (lure && !this.over && def.stun <= 0) {
      def.noted.lured = true;
      this.say(this.pickText([
        `${def.name} bites down and swings back: that wasn't the plan.`,
        `${def.name} didn't like that one, and the game plan is out of the window for now.`,
        `${def.name} is drawn into a brawl, and that's how ${att.name} wants it.`,
      ]), def.i, false, "state");
    }
  }

  private cutOpen(s: Side) {
    if (s.cut >= 3) return;
    s.cut++;
    this.say(s.cut === 1 ? `${s.name} is cut.` : s.cut === 2 ? `That cut on ${s.name} is getting worse.` : `${s.name} is bleeding badly.`, 1 - s.i as 0 | 1, s.cut >= 2, "cut");
  }

  private knockdown(att: Side, def: Side, name: string, x: number, where: "dist" | "clinch" | "ground") {
    def.kd++;
    this.rs(att).kd++;
    att.imp[this.round - 1] += 6.5;
    // Out cold?
    const pOut = Math.min(0.8, clamp(0.05 + 0.16 * (x - 1) - def.n.chin * 0.08 + (def.kd - 1) * 0.12 + 0.1 * att.tr.finish, 0.035, 0.7) * att.ends);
    if (this.rng.chance(pOut)) {
      const what = this.koName(def, name);
      this.finish(att, "KO", what);
      this.say(this.pickText([`${def.name} is out cold! What ${withA(name)}!`, `KNOCKOUT! The ${name} put ${def.name} down and out!`, `Lights out! ${att.name} lands the ${name} and ${def.name} is finished.`]), att.i, true, "finish", this.hurtSound("ko"));
      return;
    }
    def.stun = 5 + this.rng.next() * 6;
    def.head = clamp(def.head - 6, 0, 100);
    def.hurtBy = name;
    def.hurtAt = this.clock();
    this.say(this.pickText([`${def.name} goes down from the ${name}!`, `KNOCKDOWN! ${att.name}'s ${name} drops ${def.name}!`, `Down goes ${def.name}! The ${name} landed clean.`]), att.i, true, "kd", this.hurtSound("kd"));
    // Follow him down?
    // Follow them down? The aggressive and the finishers do; a guard player on the floor is no place to dive into.
    const follow = clamp(0.25 + 0.4 * att.n.aggression + (att.d.finish ? 0.25 : 0) + 0.5 * att.tr.finish + 0.15 * att.tr.gnp + 0.1 * att.tr.power - 0.25 * def.tr.guard - 0.2 * att.tr.range, 0.1, 0.95);
    if (where !== "ground" && this.rng.chance(follow)) {
      this.pos = "ground";
      this.gAct = null;
      this.top = att.i;
      this.gpos = this.rng.chance(0.5) ? "half" : this.rng.chance(0.5) ? "guard" : "side";
      this.fence = -1;
      // Immediate ground and pound.
      const h = this.hits;
      this.hits = null;
      this.say(`${att.name} follows ${def.name} down, looking to finish.`, att.i, false, "pass");
      for (let k = 0; k < 2 + (att.tr.finish > 0.3 ? 1 : 0) && !this.over; k++) this.gnpStrike(att, def);
      this.hits = h;
    }
  }

  /** Seconds into the fight. */
  private clock(): number {
    return (this.round - 1) * this.roundSec + this.t;
  }

  /** The kick, knee or elbow that hurt a fighter a moment ago, if a shot like that did: the finish is its doing. */
  private hurtWith(def: Side): string | null {
    return this.clock() - def.hurtAt <= HURT_BY ? blowName(def.hurtBy) : null;
  }

  /** A knockout by its blow, or by what set it up ("Head kick and punches"). */
  private koName(def: Side, name: string): string {
    const blow = blowName(name);
    if (blow) return blow;
    const hurt = this.hurtWith(def);
    if (hurt && !/punch/i.test(hurt)) return `${hurt} and punches`;
    return this.rng.chance(0.55) ? "Punch" : "Punches";
  }

  /** A stoppage, as the record books write it: what hurt them first, and what finished it. */
  private stopName(def: Side, name: string): string {
    const last = blowName(name);
    const hurt = this.hurtWith(def);
    if (hurt && !/punch/i.test(hurt)) {
      if (last === null) return `${hurt} and punches`;
      if (last === hurt) return hurt === "Knee" ? "Knees" : hurt === "Elbow" ? "Elbows" : hurt;
      return last === "Elbow" ? `${hurt} and elbows` : hurt;
    }
    if (last === "Elbow") return def.ranP ? "Elbows and punches" : "Elbows";
    if (last === "Knee" || last === "Knee to the body") return def.ranP ? "Knees and punches" : "Knees";
    if (last !== null && !/punch/i.test(last)) return def.ranP ? `${last} and punches` : last;
    return def.ranE > def.ranP ? "Elbows and punches" : def.ranE >= 3 ? "Punches and elbows" : "Punches";
  }

  /**
   * An injury that ends a fight: a knee, an arm or a shoulder as a takedown lands, a knee that
   * gives way on a planted leg, a shin broken on a check. Rare (about one stoppage in sixty),
   * and the fighter it happens to loses by TKO.
   */
  private injured(s: Side, what: "Knee" | "Arm" | "Shoulder" | "Leg", line: string, sound?: LineSound): void {
    this.finish(this.other(s), "TKO", `${what} injury`);
    this.say(line, this.other(s).i, true, "finish", sound);
  }

  private finish(att: Side, method: Method, detail: string) {
    this.recordCondition();
    this.over = true;
    this.winner = att.i;
    this.method = method;
    this.detail = detail;
    this.endRound = this.round;
    this.endTime = this.t;
  }

  private strikeText(att: Side, def: Side, name: string, zone: Zone, force: number, where: string) {
    // Told already: by the line before it (a knee into the shot, a right hand on a caught kick),
    // or a slam, whose own line said it.
    if (this.told || name === "slam") {
      this.told = false;
      return;
    }
    // In a combination the summary line tells the ordinary shots; only the big ones get their own.
    if (this.hits && force <= 1.25) return;
    if (!this.hits && force < 0.75 && !this.crng.chance(0.25)) {
      this.untold = forceSound(name, zone, force, where);
      return;
    }
    const big = force > 1.25;
    let t: string;
    if (where === "ground") {
      t = big ? this.pickText([`${att.name} drops a heavy ${name} from the top.`, `Hard ${name} from ${att.name} on the ground.`]) : `${att.name} lands ${article(name)} from on top.`;
    } else if (zone === "leg") {
      t = big ? `${att.name} chops the lead leg with a hard ${name}.` : `${att.name} lands ${article(name)}.`;
    } else if (zone === "body") {
      t = big ? this.pickText([`${att.name} digs a hard ${name} in.`, `Thudding ${name} from ${att.name}.`]) : `${att.name} goes to the body.`;
    } else {
      t = big ? this.pickText([`${att.name} lands a clean ${name}!`, `Big ${name} from ${att.name}!`, `${att.name} snaps ${def.name}'s head back with ${article(name)}.`]) : this.pickText([`${att.name} lands ${article(name)}.`, `${att.name} finds the target with ${article(name)}.`]);
    }
    // On its own the line is the shot; in a combination the summary line was.
    this.say(t, att.i, big, undefined, this.hits ? undefined : { shots: [forceSound(name, zone, force, where)] });
  }

  // ---------- takedowns and the clinch ----------

  /** How far past the guard a takedown lands: riding and passing on top against the guard underneath. */
  private landing(t: Side, b: Side): number {
    return 0.4 * this.e(t, "topControl") + 0.6 * this.e(t, "passing") - this.e(b, "bottomGame");
  }

  private shoot(att: Side, def: Side, fromClinch: boolean, chained = 0, bonus = 1): number {
    const st = this.rs(att);
    st.tdA++;
    att.shotAt = this.clock();
    // The knee waiting for the shot: a sloppy level change walks into it.
    if (!fromClinch && !chained && def.tr.kneeShot > 0.05 && def.stun <= 0 && this.rng.chance(clamp(0.24 * def.tr.kneeShot * (1 + 1.5 * lack(this.e(att, "takedowns"))) * (1 - 0.5 * att.tr.timing), 0, 0.35))) {
      this.spend(att, 2);
      att.hunted.stuffed++;
      this.say(this.pickText([`${att.name} changes levels and ${def.name} meets the shot with a knee!`, `${def.name} times the shot with a knee coming up.`]), def.i, false, "land", { shots: [{ w: "knee", z: "head", p: 0.85 }] });
      this.told = true;
      this.threw(def, "head");
      this.landed(def, att, "head", 1.15, 1.2, "knee", true, "dist");
      this.told = false;
      return this.over ? 2 : 3 + this.rng.range(0.5, 2);
    }
    // The timing wrestler shoots under the punch: it costs less.
    this.spend(att, (fromClinch ? 2.2 : 3.1 * (1 - 0.3 * att.tr.timing)) * att.w.shotEase);
    this.spend(def, 1.5);
    this.agg(att, 0.12);
    let off: number;
    let dfn: number;
    let base: number;
    let tech: number;
    const atCage = this.fence === def.i;
    const lv = (id: TechId) => techOf(att.f, id);
    if (fromClinch) {
      off = 0.3 * this.e(att, "clinchControl") + 0.5 * this.e(att, "takedowns") + 0.2 * this.e(att, "strength");
      dfn = 0.65 * this.e(def, "tdd") + 0.17 * this.e(def, "clinchControl") + 0.18 * this.e(def, "strength");
      base = 0.38;
      // The cage wrestler's work is on the fence, trips and throws are for the open, and the body lock is for both.
      tech = atCage ? 0.06 * lv("cageWrestling") + 0.04 * lv("bodyLock") + 0.02 * lv("trip") + 0.015 * lv("judoThrow") : 0.05 * lv("trip") + 0.045 * lv("judoThrow") + 0.04 * lv("bodyLock");
    } else {
      off = 0.66 * this.e(att, "takedowns") + 0.22 * this.e(att, "speed") + 0.12 * this.e(att, "strength");
      dfn = 0.68 * this.e(def, "tdd") + 0.14 * this.e(def, "strength") + 0.18 * this.e(def, "footwork");
      base = 0.31;
      // The double goes straight through in open space; the single is run to the fence and finished there.
      tech = atCage ? 0.06 * lv("singleLeg") + 0.025 * lv("doubleLeg") : 0.05 * lv("doubleLeg") + 0.035 * lv("singleLeg");
    }
    dfn += def.d.defTdd * 0.05 + techOf(def.f, "sprawl") * 0.015 + def.tr.sprawl * 0.32;
    let p = base * Math.exp((fromClinch ? 2.7 : 3.4) * (off - dfn)) * (1 + tech) * this.sloppy * bonus * def.w.tdd;
    // A thrower feeds on a fighter who clinches to knee: the hips are there for the taking.
    p *= fromClinch ? (1 + 0.1 * att.tr.throw + 0.08 * att.tr.fence + 0.14 * att.tr.lock) * (1 + 0.35 * att.tr.throw * def.tr.clinch) : 1 + 0.12 * att.tr.shot;
    p *= (1 + K.craftTd * att.craft.w) * (1 - K.craftTdDef * def.craft.w);
    if (chained) p *= 1 + 0.06 * chained;
    // Fight IQ on the mat's doorstep: the shot timed off the punch, the grips won first, the tired, panicked shot.
    if (fromClinch) p *= (1 + 0.4 * att.tr.grips) * (1 - 0.35 * def.tr.grips);
    else p *= (1 + 0.5 * att.tr.timing * (0.5 + att.sv)) * (1 - 0.12 * def.tr.grips) * (1 - 0.8 * this.panic(att));
    if (this.fence === def.i) p *= 1.2;
    if (def.stun > 0) p *= 1.5;
    if (def.sta < 30) p *= 1.15;
    // A wet canvas: the defender's feet go out from under the sprawl.
    if (def.cond.wet) p *= 1 + 0.3 * def.cond.wet;
    p = clamp(p, 0.04, 0.88);
    if (this.rng.chance(p)) {
      st.tdL++;
      if (fromClinch && att.raw.throw + att.raw.fence + att.raw.lock + att.raw.pin > 0.3) def.hunted.clinch++;
      else if (att.raw.chain + att.raw.shot + att.raw.throw + att.raw.threat + att.raw.drain > 0.3) def.hunted.shots++;
      att.gimp[this.round - 1] += 1.35;
      this.pos = "ground";
      this.gAct = null;
      this.top = att.i;
      if (this.rng.chance(ENDS.slam * (att.fin?.ko.slam ?? 1) * (0.3 + 4 * att.tr.slam + att.tr.throw) * Math.exp(2 * (this.e(att, "strength") - this.e(def, "strength"))) / def.chinRes)) {
        st.kd++;
        def.kd++;
        this.finish(att, "KO", "Slam");
        this.say(`${att.name} picks ${def.name} up and slams ${def.f.sex === "F" ? "her" : "him"}: ${def.name}'s head hits the canvas, and it's over!`, att.i, true, "finish", { body: "slam", hurt: "ko" });
        return 3;
      }
      if (this.rng.chance(ENDS.tdInjury * (def.f.hid.injuryProne / 8))) {
        const r = this.rng.next();
        const what = r < 0.6 ? "Knee" : r < 0.85 ? "Arm" : "Shoulder";
        this.injured(def, what, what === "Knee"
          ? `${def.name}'s knee twists as the takedown lands, and ${def.f.sex === "F" ? "she's" : "he's"} holding it. The referee stops the fight: a TKO by injury.`
          : what === "Arm"
            ? `${def.name} posts an arm on the way down and it gives way. The referee sees it at once: a TKO by injury.`
            : `${def.name}'s shoulder goes as the takedown lands. ${def.f.sex === "F" ? "She" : "He"} can't go on: a TKO by injury.`, { body: "td" });
        return 3;
      }
      // The body lock comes down past the legs, and a double driven all the way through lands past the guard.
      const adv = this.landing(att, def) + (fromClinch ? 0.35 * att.tr.lock : 0.04 * lv("doubleLeg"));
      // The slam: the takedown itself hurts, and costs the one doing the lifting.
      let slammed = false;
      if (att.tr.slam > 0.1 && this.rng.chance(0.65 * att.tr.slam)) {
        slammed = true;
        this.spend(att, 1.6 * att.tr.slam);
        this.say(this.pickText([`${att.name} lifts ${def.name} and slams ${def.f.sex === "F" ? "her" : "him"} to the canvas!`, `Huge slam from ${att.name}!`]), att.i, true, "td", { body: "slam" });
        if (att.hunts.toughness) def.hunted.slam++;
        this.threw(att, "body");
        this.landed(att, def, "body", 0.9 + 0.5 * att.tr.slam, 0, "slam", false, "ground");
        this.spend(def, 3 * att.tr.slam);
        if (!this.over && this.rng.chance(0.12 * att.tr.slam)) def.stun = 2 + this.rng.next() * 3;
        if (this.over) return 3;
      }
      // The pace-pusher's shots drain, landed or not.
      if (att.tr.drain > 0) this.spend(def, 1.6 * att.tr.drain * (1 + 1.2 * lack(this.e(def, "cardio"))));
      const r = this.rng.next();
      this.gpos = r < 0.48 - adv * 0.4 ? "guard" : r < 0.8 - adv * 0.2 ? "half" : r < 0.93 ? "side" : this.rng.chance(0.5) ? "back" : "mount";
      // A thrower lands in side control.
      if (fromClinch && att.tr.throw > 0 && this.gpos !== "back" && this.gpos !== "mount" && this.rng.chance(0.45 * att.tr.throw)) this.gpos = "side";
      // From the body lock it's one step around to the back.
      if (fromClinch && !atCage && (this.gpos === "guard" || this.gpos === "half") && lv("judoThrow") > 0 && this.rng.chance(0.1 * lv("judoThrow"))) this.gpos = "side";
      if (fromClinch && (this.gpos === "guard" || this.gpos === "half") && lv("bodyLock") > 0 && this.rng.chance(0.035 * lv("bodyLock"))) this.gpos = "back";
      if (fromClinch && att.tr.lock > 0.05 && this.gpos !== "back" && this.gpos !== "mount" && this.rng.chance(clamp(0.2 * att.raw.lock, 0, 0.3))) this.gpos = "back";
      this.fence = -1;
      this.quiet = 0;
      const how = fromClinch
        ? att.tr.throw > 0.3 || (lv("judoThrow") >= 2 && !atCage)
          ? this.pickText(["hits a beautiful hip toss", "throws him with a harai goshi", "turns the body lock into a throw"])
          : att.raw.lock > 0.3
            ? this.pickText(["lifts from the body lock and puts him down", "trips him out of the body lock", "drags him down by the waist, the hands still locked"])
          : att.tr.fence > 0.3
            ? this.pickText(["drags him down off the fence", "finishes the body lock against the cage", "mat-returns him off the fence"])
            : this.pickText(["trips him to the mat", "drags him down off the fence", "finishes the body lock takedown", "hits a hip toss"])
        : chained
          ? this.pickText(["switches to the single and finishes", "runs the pipe on the single and gets it", "keeps chaining and finally gets him down"])
          : att.tr.shot > 0.3
            ? this.pickText(["explodes through a double leg from the outside", "times the double under the punches", "blasts through with a double"])
            : this.pickText(["shoots a double leg and puts him down", "changes levels and finishes the single", "blasts through with a double", "times the shot perfectly"]);
      // After a slam the line is only where they landed: the slam was the takedown.
      if (slammed) this.say(`${def.name} lands in ${GPOS_NAME[this.gpos]}.`, att.i, false, "td", {});
      else this.say(`${att.name} ${how.replace("him", def.f.sex === "F" ? "her" : "him")}. ${def.name} is in ${GPOS_NAME[this.gpos]}.`, att.i, false, "td", { body: "td" });
      // The judo finish: the throw lands straight into the armlock, before the fighter underneath can settle.
      if (fromClinch && att.tr.throwSub > 0.1 && this.rng.chance(0.5 * att.tr.throwSub * att.w.neck)) {
        const sub = this.rng.chance(0.55) ? "armbar" : "kimura";
        this.gAct = { i: att.i, k: "sub", sub };
        this.subAttempt(att, def, sub, "the throw", 1.2 + 0.4 * att.tr.throwSub);
        if (this.over) return 4;
      }
      // A scrambler never lets it settle: the takedown lands, and a moment later the fighter is
      // back up, or on top. A rider is the one who keeps a scrambler down.
      if (def.tr.scramble > 0.1 && this.rng.chance(clamp(0.35 * def.tr.scramble * Math.exp(1.5 * (this.e(def, "scrambles") - this.e(att, "topControl"))) * Math.max(0.3, 1 - 0.6 * att.tr.ride), 0, 0.45))) {
        this.spend(def, 1.6);
        if (def.raw.scramble > 0.3) att.hunted.scramble++;
        // A submission hunter feeds on the scramble: the neck or an arm comes free on the way out.
        if (att.tr.hunt > 0.3 && this.rng.chance(clamp(0.2 * att.tr.hunt * Math.exp(1.2 * (this.e(att, "subs") - this.e(def, "subDef"))) * att.w.neck, 0, 0.35))) {
          const sub = this.rng.chance(0.65) ? "guillotine" : "kimura";
          this.gAct = { i: att.i, k: "sub", sub };
          this.subAttempt(att, def, sub, "the scramble", 1.1);
          // Caught or not, the scramble ended in the submission: where it left them stands.
          return this.over ? 4 : 6 + this.rng.range(2, 5);
        }
        if (this.rng.chance(0.35)) {
          this.top = def.i;
          this.gpos = "half";
          this.say(`${def.name} scrambles straight out of it and comes up on top!`, def.i, false, "pass");
        } else {
          this.pos = "dist";
          this.say(`${def.name} won't stay there: a scramble, and ${def.f.sex === "F" ? "she's" : "he's"} back on the feet.`, def.i);
        }
      } else if (def.tr.pop > 0.1 && this.gpos !== "mount" && this.rng.chance(clamp(0.42 * def.tr.pop * Math.exp(1.4 * (this.e(def, "scrambles") - this.e(att, "topControl"))) * (1 + 0.9 * lack(this.e(att, "topControl"))) * Math.max(0.4, 1 - 0.3 * att.tr.ride), 0, 0.55))) {
        // The escape wrestler: hips away, the hands peeled off the waist, standing before the takedown has settled.
        this.spend(def, 1.2);
        if (def.raw.pop > 0.3) att.hunted.sweep++;
        if (att.tr.back > 0.1 && this.rng.chance(clamp(0.2 * att.tr.back * def.d.botRisk, 0, 0.25))) {
          // The one who takes backs was waiting for the turn.
          this.gpos = "back";
          def.hunted.back++;
          this.say(`${def.name} is straight back up with the back turned, and ${att.name} has the hooks in.`, att.i, true, "pass");
        } else {
          def.ups++;
          def.upTries++;
          this.pos = "dist";
          this.say(this.pickText([
            `${def.name} peels the hands off the waist and stands straight back up. The takedown bought nothing.`,
            `Hips away, a hand on the mat, and ${def.name} is up before ${att.name} can settle.`,
            `${def.name} pops right back up.`,
          ]), def.i);
        }
      }
      return 6 + this.rng.range(2, 6);
    }
    // Defended. The pace-pusher's stuffed shot still drained the one stuffing it.
    if (att.tr.drain > 0) this.spend(def, 2.4 * att.tr.drain * (1 + 1.2 * lack(this.e(def, "cardio"))));
    if (def.raw.sprawl > 0.3) att.hunted.stuffed++;
    this.say(
      def.tr.sprawl > 0.3
        ? this.pickText([`${def.name} sprawls hard and stuffs it.`, `${att.name} shoots; ${def.name}'s hips are already back.`])
        : fromClinch
          ? this.pickText([`${def.name} defends the takedown against the fence.`, `${def.name} keeps the underhooks and stays up.`])
          : this.pickText([`${def.name} stuffs the takedown.`, `${att.name} shoots, but ${def.name} sprawls.`, `Good takedown defence from ${def.name}.`]),
      def.i, false, "tdd", fromClinch ? {} : { body: "sprawl" },
    );
    // What the pace is for: the stuffed shot still took something, and the booth counts them.
    if (att.raw.drain > 0.3 && this.logOn && def.sta < 70 && this.crng.chance(0.35)) {
      this.say(this.pickText([`Stuffed, but it cost ${def.name}, and ${att.name} is already coming again.`, `That's ${this.rs(att).tdA} shots this round. ${def.name} is paying for every one of them.`, `${att.name} doesn't need to finish them all: ${def.name} is breathing hard.`]), att.i, false, "state");
    }
    // The hands stay locked: the body-lock wrestler goes again before the grip is broken.
    if (fromClinch && chained < 2 && att.tr.lock > 0.05 && att.sta > 20 && this.rng.chance(clamp((chained ? 0.15 : 0.24) * att.raw.lock * (1 + 1.5 * lack(this.e(def, "clinchControl"))), 0, 0.7))) {
      this.say(this.pickText([`${att.name} keeps the hands locked and tries the other side.`, `${def.name} can't break the grip, and ${att.name} goes again.`]), att.i, false, "td", {});
      return 3 + this.shoot(att, def, true, chained + 1);
    }
    if (!fromClinch) {
      // A scrambler doesn't stop at the sprawl: round the corner and out on top.
      if (def.stun <= 0 && this.rng.chance(clamp(0.05 * Math.exp(2.4 * (this.e(def, "scrambles") - this.e(att, "scrambles"))), 0.01, 0.22))) {
        this.pos = "ground";
        this.gAct = null;
        this.top = def.i;
        this.gpos = this.rng.chance(0.25) ? "back" : "half";
        this.fence = -1;
        this.quiet = 0;
        def.gimp[this.round - 1] += 0.8;
        this.say(this.pickText([`${def.name} spins behind and comes out on top.`, `${def.name} beats ${att.name} to the corner and ends up on top.`]), def.i, false, "pass");
        return 4 + this.rng.range(1, 4);
      }
      // Front headlock and a choke for a defender who knows it.
      const g = Math.max(techOf(def.f, "guillotine"), techOf(def.f, "darce"));
      if (this.rng.chance((0.012 + g * 0.03) * def.w.neck * (0.4 + def.n.subs) * clamp(0.7 + 0.8 * def.tr.hunt + 0.3 * def.tr.guard - 0.5 * def.tr.hold - 0.5 * def.tr.getup - 0.5 * def.tr.frame - 0.4 * def.tr.pop, 0.2, 1.8) * (def.d.botSub > 0 ? 1 : 0.35))) {
        this.subAttempt(def, att, this.pickSub(def, SUB_FRONT), "front headlock");
        if (this.over) return 4;
      }
      // A sprawl-and-brawler punishes the stuffed shot on the way back up.
      if (def.tr.sprawl > 0.1 && !this.over && this.rng.chance(K.sprawlPunish * def.tr.sprawl)) {
        this.spend(att, 2.5 * def.tr.sprawl);
        const sd = STRIKES[this.rng.chance(0.6) ? "hook" : "uppercut"];
        const r0 = this.range;
        this.range = 2;
        const hits: Hit[] = [];
        if (this.logOn) {
          this.hold();
          this.hits = hits;
        }
        const hit = this.throwStrike(def, att, sd, 0, false, true);
        const held = this.buf ?? [];
        this.buf = null;
        this.hits = null;
        if (this.logOn) {
          if (this.over) this.hearWith(held, hits);
          else if (hit) this.say(`${def.name} punishes the shot: ${article(sd.name)} as ${att.name} comes back up.`, def.i, false, "land", { shots: hits.map((h) => hitSound(h)) });
          for (const l of held) this.log.push(l);
        }
        this.range = r0;
        if (this.over) return 3;
      }
      // A chain wrestler doesn't stop at one, or at two, and finds a poor defence again and again.
      // With a good single leg, anyone hangs on to the leg once.
      const keeps = (chained ? 0.3 : 0.48) * att.tr.chain * (1 + 2 * lack(this.e(def, "tdd"))) + (chained ? 0 : 0.04 * lv("singleLeg"));
      if (chained < 2 && keeps > 0 && att.sta > 25 && this.rng.chance(Math.min(0.85, keeps))) {
        this.say(`${att.name} doesn't let go: ${att.f.sex === "F" ? "she" : "he"} chains straight into another attempt.`, att.i, false, "td", {});
        return 2 + this.shoot(att, def, false, chained + 1);
      }
      if (this.rng.chance(0.2)) {
        this.pos = "clinch";
        this.ctrl = this.rng.chance(0.5) ? att.i : def.i;
        this.fence = this.rng.chance(0.6) ? def.i : -1;
      }
    }
    return 4 + this.rng.range(1, 5);
  }

  private enterClinch(att: Side, def: Side): number {
    this.spend(att, 1.2);
    const p = clamp(0.48 + 0.65 * (0.5 * this.e(att, "clinchControl") + 0.25 * this.e(att, "strength") + 0.25 * this.e(att, "speed") - 0.55 * this.e(def, "footwork") - 0.3 * this.e(def, "clinchControl") - 0.15 * this.e(def, "strength")) - (def.d.clinchRate < 0.4 ? 0.12 : 0) - 0.25 * def.tr.range + 0.2 * (att.tr.clinch + att.tr.fence + att.tr.lock) + 0.15 * att.tr.pin, 0.15, 0.88);
    if (!this.rng.chance(p)) {
      this.say(`${def.name} circles away from the clinch.`, def.i);
      return 3 + this.rng.range(0, 3);
    }
    this.pos = "clinch";
    const cc = 0.05 + 0.4 * (this.e(att, "clinchControl") - this.e(def, "clinchControl")) + 0.2 * (this.e(att, "strength") - this.e(def, "strength"));
    this.ctrl = this.rng.chance(clamp(0.55 + cc, 0.2, 0.85)) ? att.i : def.i;
    const holds = this.s[this.ctrl];
    if (holds.raw.clinch + holds.raw.fence + holds.raw.throw + holds.raw.pin + holds.raw.lock > 0.3) this.other(holds).hunted.clinch++;
    if (this.fence === -1 && this.rng.chance(0.45 + att.d.cage * 0.25)) this.fence = (1 - this.ctrl) as 0 | 1;
    this.say(this.fence >= 0 ? `${this.s[this.ctrl].name} pins ${this.s[1 - this.ctrl].name} against the fence.` : `They clinch up in the centre.`, this.ctrl);
    return 3 + this.rng.range(1, 4);
  }

  private clinch(): number {
    const c = this.s[this.ctrl];
    const o = this.other(c);
    const cAct = this.rng.chance(clamp(0.6 + (this.e(c, "clinchControl") - this.e(o, "clinchControl")) * 0.35 + (this.e(c, "clinchStrikes") - this.e(o, "clinchStrikes")) * 0.2, 0.35, 0.82));
    const actor = cAct ? c : o;
    const foe = this.other(actor);
    this.spend(c, 0.6);
    // Pinned on the fence by a grinder, it costs more to be there, and most of all a small gas tank.
    const pin = this.fence === o.i ? c.tr.pin : 0;
    this.spend(o, pin > 0 ? 1.0 + 1.1 * pin * (1 + 1.2 * lack(this.e(o, "cardio"))) : 1.0);
    // Wants out?
    // A clinch fighter stays; a range fighter wants out.
    // What a style tries (raw, before the balance): the range fighters and the shooters want out.
    const wantsOut = actor.d.clinchRate < 0.45 || (actor === o && actor.d.clinchRate < 0.8) || actor.raw.range > 0.3 || actor.raw.shot > 0.4 || actor.raw.sprawl > 0.5;
    const wStrike = (0.85 + this.ce(actor, "clinchStrikes") * 1.0 + techOf(actor.f, "plumKnees") * 0.15) * (1 + 0.6 * actor.tr.clinch + 0.4 * actor.tr.elbow);
    const wTd = 0.7 * actor.w.td * actor.d.tdRate * (0.25 + 0.5 * this.ce(actor, "clinchControl") + 0.5 * this.ce(actor, "takedowns")) * (actor === c ? 1.25 : 0.4) * (this.fence === foe.i ? 1.3 : 1)
      * (1 + (this.fence === foe.i ? 0.6 : 0.25) * actor.tr.fence + 0.4 * actor.tr.throw + 0.5 * actor.tr.chain + 0.7 * actor.tr.ride + 0.2 * actor.tr.shot + 1.2 * actor.raw.lock) * (1 - 0.35 * actor.tr.sprawl)
      // A thrower waits for a fighter who grabs the neck to knee.
      * (1 + 1.2 * actor.tr.throw * foe.tr.clinch);
    const wBreak = (wantsOut ? 1.4 : 0.5) * (actor === o ? 1.5 : 0.8) * Math.max(0.3, 1 - 0.8 * (actor.raw.clinch + actor.raw.fence + actor.raw.pin + 0.5 * actor.raw.lock));
    const wHold = actor === c ? 0.45 * (0.5 + actor.d.cage) * (this.fence === o.i ? 1 + 2.2 * actor.raw.pin : 1) : 0.15;
    const wRev = actor === o ? 0.35 : 0;
    const r = this.rng.next() * (wStrike + wTd + wBreak + wHold + wRev);
    if (r < wStrike) {
      // A thrower waits for the knee: a fighter who grabs the neck to knee gives up the hips.
      if (foe.tr.throw > 0.1 && actor.tr.clinch > 0.1 && foe.stun <= 0 && !this.noShots(foe) && this.rng.chance(clamp(0.4 * foe.tr.throw * (actor.tr.clinch + 0.4), 0, 0.35))) {
        this.say(this.pickText([`${actor.name} reaches for the neck to knee, and ${foe.name} turns in for the hip throw.`, `${foe.name} feels the knee coming and steps in under it for the throw.`]), foe.i);
        return this.shoot(foe, actor, true, 0, 1.3);
      }
      const n = 1 + (this.rng.chance(0.55) ? 1 : 0) + (this.rng.chance(0.2) ? 1 : 0);
      const hits: Hit[] = [];
      if (this.logOn) {
        this.hold();
        this.hits = hits;
      }
      for (let k = 0; k < n && !this.over; k++) {
        const kind = this.rng.choose({
          kneeBody: (1.1 + techOf(actor.f, "plumKnees") * 0.3) * (1 + 0.6 * actor.tr.clinch) * actor.w.body,
          kneeHead: (0.42 + techOf(actor.f, "plumKnees") * 0.25) * (1 + 0.6 * actor.tr.clinch) * Math.sqrt(actor.fin?.ko.knee ?? 1),
          elbow: this.am ? 0 : (0.35 + techOf(actor.f, "elbows") * 0.35) * (1 + 2.5 * actor.tr.elbow) * Math.sqrt(actor.fin?.ko.elbow ?? 1),
          dirty: 1.0,
        });
        const cs = CLINCH_STRIKES[kind];
        const known = kind === "dirty" ? 0 : techOf(actor.f, kind === "elbow" ? "elbows" : "plumKnees");
        const st = this.rs(actor);
        st.sigA++;
        st.totA++;
        if (cs.zone === "head") st.headA++;
        else st.bodyA++;
        this.spend(actor, cs.cost * actor.w.ease);
        const off = 0.68 * this.e(actor, "clinchStrikes") + 0.17 * this.e(actor, "clinchControl") + 0.15 * this.e(actor, "fightIQ");
        const dfn = 0.3 * this.e(foe, "clinchControl") + 0.25 * this.e(foe, "clinchStrikes") + 0.3 * this.e(foe, "strikeDef") + 0.15 * this.e(foe, "strength");
        // The clinch fighter's craft, and the taller one drives the knees up.
        const craft = (1 + RANGE_K.style.clinch * (actor.rp.clinch - foe.rp.clinch))
          * (kind === "kneeBody" || kind === "kneeHead" ? 1 + RANGE_K.kneeHeight * clamp(actor.f.height - foe.f.height, -8, 8) : 1);
        // A fighter who can't pivot off the tie-up eats the elbows.
        const pivot = kind === "elbow" ? 1 + 3.5 * actor.tr.elbow * lack(this.e(foe, "footwork")) : 1;
        const p = clamp(cs.acc * (1 + known * 0.05) * Math.exp(1.5 * (off - dfn)) * (actor === c ? 1.08 : 0.9) * (1 + 0.06 * actor.tr.clinch) * craft * this.sloppy * pivot
          * (1 + K.craftClinch * actor.craft.s) * (1 - K.craftClinchDef * foe.craft.w) * (1 - 0.3 * foe.tr.grips) * actor.w.acc * foe.w.def, 0.08, 0.9);
        if (this.rng.chance(p)) {
          this.hits?.push({ name: cs.name, zone: cs.zone, landed: true, how: "" });
          this.landed(actor, foe, cs.zone, cs.dmg * (RAW_HIT + known * KNOWN_HIT), cs.ko, cs.name, false, "clinch");
          if (actor.raw.clinch + actor.raw.fence > 0.3) foe.hunted.clinch++;
        } else this.hits?.push({ name: cs.name, zone: cs.zone, landed: false, how: "blocked" });
      }
      if (this.logOn) {
        const held = this.buf ?? [];
        this.buf = null;
        this.hits = null;
        const landed = hits.filter((h) => h.landed);
        if (hits.length) {
          this.say(
            landed.length
              ? `${this.pickText([
                `${this.fence >= 0 ? "Against the fence" : "In the clinch"}, ${actor.name} lands`, `In the clinch, ${actor.name} lands`, `${actor.name} finds room inside for`, `${actor.name} gets through in the clinch with`, `Short work inside from ${actor.name}, who lands`,
              ])} ${listOf(landed.map((h) => h.name))}${landed.length < hits.length ? `; ${foe.name} blocks the rest` : ""}.`
              : this.pickText([
                `${actor.name} works for ${listOf(hits.map((h) => h.name))} in the clinch, but ${foe.name} blocks ${hits.length === 1 ? "it" : "them"}.`,
                `${actor.name} looks for ${listOf(hits.map((h) => h.name))} inside, and ${foe.name} smothers ${hits.length === 1 ? "it" : "them"}.`,
                `Nothing there for ${actor.name} inside: ${foe.name} has the arms tied up.`,
              ]),
            actor.i, false, landed.length ? "land" : "miss", { shots: hits.map((h) => hitSound(h)) },
          );
        }
        for (const l of held) this.log.push(l);
      }
      // A little dirty work that isn't significant.
      this.rs(actor).totA += 2;
      this.rs(actor).totL += 1;
      return 5 + this.rng.range(1, 6);
    }
    if (r < wStrike + wTd) return this.shoot(actor, foe, true);
    if (r < wStrike + wTd + wBreak) {
      // A clinch fighter holds on: the knee fighter's plum, the grinder's underhooks.
      const p = clamp(0.5 + 0.6 * (this.e(actor, "footwork") * 0.55 + this.e(actor, "clinchControl") * 0.3 + this.e(actor, "strength") * 0.15 - this.e(foe, "clinchControl") * 0.5 - this.e(foe, "strength") * 0.3) + (actor === c ? 0.35 : 0) - 0.3 * (foe.raw.clinch + foe.raw.fence + foe.raw.lock) - (actor === o ? 0.3 * pin : 0), 0.12, 0.95);
      if (this.rng.chance(p)) {
        this.pos = "dist";
        this.fence = -1;
        this.say(this.pickText([`${actor.name} breaks free.`, `They separate.`, `${actor.name} pushes off and resets.`]), actor.i);
      }
      return 3 + this.rng.range(1, 4);
    }
    if (r < wStrike + wTd + wBreak + wHold) {
      // The grinder never rests there: head under the chin, short shots, knees to the thighs. The
      // judges see who is working, and the referee sees no reason to step in.
      if (actor === c && pin > 0.05) {
        const st = this.rs(c);
        st.totA += 4;
        st.totL += 3;
        c.imp[this.round - 1] += 0.45 * pin;
        this.agg(c, 0.08 * pin);
        o.legs = clamp(o.legs - 0.35 * pin, 0, 100);
        if (c.raw.pin > 0.3) o.hunted.clinch++;
        if (this.logOn && this.crng.chance(0.3)) this.say(this.pickText([
          `${c.name} has the head under ${o.name}'s chin and works: short shots, a knee to the thigh.`,
          `${o.name} can't get off the fence; ${c.name} leans and grinds.`,
          `Nothing pretty, but ${c.name} is winning this minute against the fence.`,
          `${c.name} steps on the foot, leans, and lets ${o.name} carry the weight.`,
          `${o.name} fights for an underhook; ${c.name} takes it straight back.`,
          `Shoulder, knee, short hook: ${c.name} never lets ${o.name} rest there.`,
        ]), c.i);
        if (this.rng.chance(clamp(0.75 * c.raw.pin, 0, 0.8))) return 6 + this.rng.range(2, 8);
      }
      this.quiet++;
      if (this.quiet >= 2 && this.rng.chance(0.35)) {
        this.pos = "dist";
        this.fence = -1;
        this.quiet = 0;
        this.say(`The referee separates them.`);
      }
      return 6 + this.rng.range(2, 8);
    }
    // Reversal of position on the fence.
    const p = clamp((0.32 + 0.4 * (this.e(actor, "clinchControl") - this.e(foe, "clinchControl")) + 0.2 * (this.e(actor, "strength") - this.e(foe, "strength"))) * Math.max(0.5, 1 - 0.3 * pin), 0.06, 0.7);
    if (this.rng.chance(p)) {
      this.ctrl = actor.i;
      if (this.fence >= 0) this.fence = foe.i;
      this.say(`${actor.name} turns ${foe.name} onto the fence.`, actor.i);
      if (actor.raw.clinch + actor.raw.fence > 0.3) foe.hunted.clinch++;
    }
    return 4 + this.rng.range(1, 4);
  }

  // ---------- the ground ----------

  private ground(): number {
    const T = this.s[this.top];
    const B = this.other(T);
    const pTop = clamp((0.55 + (this.e(T, "topControl") - this.e(B, "bottomGame")) * 0.5) / B.d.botWork + (B.stun > 0 ? 0.2 : 0), 0.3, 0.85);
    this.spend(T, 0.75);
    // All the weight on the chest: every second under a smotherer costs breath, and a small tank most.
    if (T.tr.weight > 0) {
      this.spend(B, 1.05 + 1.0 * T.tr.weight * (this.gpos === "guard" ? 0.5 : 1) * (1 + 1.5 * lack(this.e(B, "cardio"))));
      if (this.logOn && T.raw.weight > 0.3 && B.sta < 55 && !B.noted[`weight${this.round}`]) {
        B.noted[`weight${this.round}`] = true;
        this.say(`The weight is telling: ${B.name} is breathing hard underneath ${T.name}.`, T.i, false, "state");
      }
    } else this.spend(B, 1.05);
    if (this.rng.chance(pTop)) return this.topMove(T, B);
    return this.bottomMove(B, T);
  }

  private posFactor(g: GPos): number {
    return g === "mount" ? 1.55 : g === "back" ? 1.3 : g === "side" ? 1.2 : g === "half" ? 1 : 0.75;
  }

  private topMove(T: Side, B: Side): number {
    const strikerTop = T.plan.takedowns <= 1 && (T.n.boxing + T.n.kicks) / 2 > T.n.topControl + 0.08;
    const wGnp = 1.0 * T.w.ground * T.d.topGnp * (0.35 + this.ce(T, "groundStrikes")) * this.posFactor(this.gpos) * (B.stun > 0 ? 2.2 : 1) * (0.96 + techOf(T.f, "gnp") * 0.06) * (1 + 0.6 * T.tr.gnp);
    const wPass = this.gpos === "mount" || this.gpos === "back" ? 0.06 : 0.55 * T.d.topPass * (0.2 + 1.3 * this.ce(T, "passing")) * (1 + 0.3 * T.tr.pass + 0.15 * T.tr.hold);
    const subs = SUB_TOP[this.gpos];
    // How often a submission is tried comes from the style (and the plan); whether it works, from the skill.
    const wSub = subs.length ? this.subMul * SUB_RATE.top * this.wary(B) * T.w.sub * T.d.topSub * huntTop(T.tr) * (0.15 + this.ce(T, "subs") * 1.18) * (this.gpos === "back" ? 2.8 * (1 + 0.5 * T.tr.back) * T.hunt : this.gpos === "mount" ? 1.3 : 1) * (B.stun > 0 ? 1.3 : 1) * this.tools(T, subs)
      * (1 + 2.5 * subEye(T.tr) * lack(this.e(B, "subDef"))) : 0;
    const wHold = 0.3 * T.d.topHold * (1 + 0.3 * T.tr.hold + 0.25 * T.tr.ride);
    const wUp = strikerTop ? 0.6 : 0.03;
    const r = this.rng.next() * (wGnp + wPass + wSub + wHold + wUp);
    const soft = B.soft;
    B.soft = false;
    T.gimp[this.round - 1] += 0.12 * this.posFactor(this.gpos);
    if (r < wGnp) {
      this.gAct = { i: T.i, k: "gnp" };
      const n = 1 + (this.rng.chance(0.25 + 0.5 * T.n.groundStrikes) ? 1 : 0) + (this.rng.chance(0.5 * T.n.groundStrikes) ? 1 : 0) + (B.stun > 0 ? 2 : 0);
      const hits: Hit[] = [];
      const where = GPOS_NAME[this.gpos];
      if (this.logOn) {
        this.hold();
        this.hits = hits;
      }
      const before = this.rs(T).ground;
      for (let k = 0; k < n && !this.over; k++) this.gnpStrike(T, B);
      B.soft = this.rs(T).ground - before >= 2;
      if (this.logOn) {
        const held = this.buf ?? [];
        this.buf = null;
        this.hits = null;
        const landed = hits.filter((h) => h.landed).length;
        if (hits.length) {
          this.say(
            landed
              ? `${T.name} ${this.crng.chance(0.4) ? "postures up and lets go with" : "drops"} ${listOf(hits.map((h) => h.name))} from ${where}: ${landed === hits.length ? (hits.length === 1 ? "it lands" : hits.length === 2 ? "both land" : "all of them land") : `${NUM[landed]} ${landed === 1 ? "lands" : "land"}`}.`
              : this.pickText([
                `${T.name} rains down shots from ${where}, but ${B.name} covers up.`,
                `${T.name} swings from ${where}; ${B.name}'s arms are in the way of all of it.`,
                `${T.name} looks for the opening from ${where}, but ${B.name} gives nothing to hit.`,
              ]),
            T.i, false, landed ? "land" : "miss", { shots: hits.map((h) => hitSound(h, true)) },
          );
        }
        for (const l of held) this.log.push(l);
      }
      this.rs(T).totA += 2;
      this.rs(T).totL += 1;
      this.quiet = 0;
      return 5 + this.rng.range(1, 6);
    }
    if (r < wGnp + wPass) {
      this.gAct = { i: T.i, k: "pass", from: this.gpos };
      this.spend(T, 1.2);
      // A passer finds a guard that can't be kept; a grappler who knows the style passes it more.
      const p = clamp((soft ? 0.27 : 0.19) * Math.exp(3 * (this.e(T, "passing") - this.e(B, "bottomGame"))) * (1 + 0.55 * T.tr.pass + 0.1 * T.tr.hold) * this.sloppy
        * Math.exp(1.5 * (T.tr.pass + 0.5 * T.tr.hold) * lack(this.e(B, "bottomGame"))) * (1 + K.craftPass * T.craft.g) * (1 - K.craftPassDef * B.craft.g), 0.04, 0.65);
      if (this.rng.chance(p)) {
        const prev = this.gpos;
        const backTake = techOf(T.f, "backTake");
        if (this.gpos === "guard") this.gpos = this.rng.chance(0.78) ? "half" : "side";
        else if (this.gpos === "half") this.gpos = this.rng.chance(0.66 - backTake * 0.05 - T.tr.back * 0.12) ? "side" : this.rng.chance(0.55 - T.tr.back * 0.2) ? "mount" : "back";
        else if (this.gpos === "side") this.gpos = this.rng.chance(0.58 - backTake * 0.06 - T.tr.back * 0.15) ? "mount" : "back";
        T.gimp[this.round - 1] += this.gpos === "mount" || this.gpos === "back" ? 1.1 : 0.45;
        if (T.raw.pass > 0.3) B.hunted.pass++;
        // A submission style passes to finish: from side control, the mount or the back, a poor submission defence is what it's after.
        if (T.hunts.subDef && this.gpos !== "half" && lack(this.e(B, "subDef")) > 0.05) B.hunted.subs++;
        this.quiet = 0;
        this.say(`${T.name} ${this.gpos === "back" ? "takes the back" : this.gpos === "mount" ? "climbs to full mount" : "passes to " + GPOS_NAME[this.gpos]}${prev === "guard" && this.gpos !== "half" ? "" : ""}.`, T.i, this.gpos === "mount" || this.gpos === "back", "pass");
      } else if (this.logOn && this.crng.chance(0.35)) {
        this.say(this.pickText([`${T.name} works to pass, but ${B.name} keeps ${T.f.sex === "F" ? "her" : "him"} in ${GPOS_NAME[this.gpos]}.`, `${B.name} recovers the guard as ${T.name} tries to pass.`]), B.i);
      }
      return 5 + this.rng.range(2, 7);
    }
    if (r < wGnp + wPass + wSub) {
      const sub = this.pickSub(T, subs);
      this.gAct = { i: T.i, k: "sub", sub };
      this.subAttempt(T, B, sub, GPOS_NAME[this.gpos], soft ? 1.2 : 1);
      return 7 + this.rng.range(2, 8);
    }
    if (r < wGnp + wPass + wSub + wHold) {
      this.gAct = { i: T.i, k: "ride" };
      this.quiet++;
      if (this.logOn && this.crng.chance(0.35)) this.say(this.pickText([
        `${T.name} keeps heavy pressure in ${GPOS_NAME[this.gpos]}.`,
        `${T.name} holds ${B.name} down, controlling the wrists.`,
        `${B.name} is stuck under ${T.name} in ${GPOS_NAME[this.gpos]}.`,
        `${T.name} settles the hips and lets ${B.name} carry the weight.`,
        `${T.name} stays tight in ${GPOS_NAME[this.gpos]}; ${B.name} has nowhere to go.`,
        `The clock is ${T.name}'s friend here: ${B.name} can't move.`,
      ]), T.i);
      this.rs(T).totA += 2;
      this.rs(T).totL += 1;
      // A referee quick with the stand-up calls it sooner and more often; a patient one lets the ground work breathe.
      const qs = this.ref?.stand ?? 0;
      if (this.quiet >= (qs > 0.5 ? 4 : qs < -0.5 ? 6 : 5) && this.rng.chance(0.18 * (1 + 0.5 * qs))) this.standUp(`${this.refWho(true)} stands them up for inactivity.`);
      return 6 + this.rng.range(2, 8);
    }
    this.standUp(`${T.name} lets ${B.name} back up.`);
    return 3;
  }

  private standUp(text: string) {
    this.pos = "dist";
    this.fence = -1;
    this.quiet = 0;
    this.say(text);
  }

  /** Arms trapped in the crucifix: the shots come in with nothing to stop them. */
  private trapped = false;

  private gnpStrike(T: Side, B: Side) {
    const kind = this.rng.choose({ punch: 1.3, elbow: this.am ? 0 : (0.35 + techOf(T.f, "elbows") * 0.3) * Math.sqrt(T.fin?.ko.elbow ?? 1), body: 0.35 * T.w.body });
    const gs = GROUND_STRIKES[kind];
    const st = this.rs(T);
    st.sigA++;
    st.totA++;
    if (kind === "body") st.bodyA++;
    else {
      st.headA++;
      // With the arms trapped there's nothing in the way.
      T.onArms += this.trapped ? 0 : ARMS;
      if (T.onArms >= 1) {
        T.onArms--;
        st.sigA++;
        st.totA++;
        st.headA++;
        this.hits?.push({ name: gs.name, zone: "head", landed: false, how: "blocked" });
      }
    }
    this.spend(T, gs.cost * T.w.ease);
    const off = 0.75 * this.e(T, "groundStrikes") + 0.25 * this.e(T, "topControl");
    const dfn = 0.55 * this.e(B, "bottomGame") + 0.45 * this.e(B, "strikeDef");
    // A ground-and-pounder postures up on a fighter who can't tie up from the bottom.
    const known = kind === "elbow" ? Math.max(techOf(T.f, "elbows"), techOf(T.f, "gnp")) : techOf(T.f, "gnp");
    const p = clamp(gs.acc * Math.exp(2 * (off - dfn)) * (0.75 + 0.25 * this.posFactor(this.gpos)) * (B.stun > 0 ? 1.35 : 1) * this.sloppy
      * Math.exp(1.2 * T.tr.gnp * lack(this.e(B, "bottomGame"))) * (1 + 0.04 * known) * (1 + K.craftGnp * T.craft.w) * (this.trapped ? 1.7 : 1) * T.w.acc * B.w.def, 0.12, 0.95);
    if (this.rng.chance(p)) {
      this.hits?.push({ name: gs.name, zone: kind === "body" ? "body" : "head", landed: true, how: "" });
      this.landed(T, B, kind === "body" ? "body" : "head", gs.dmg * (RAW_HIT + known * KNOWN_HIT), gs.ko, gs.name, false, "ground");
    } else this.hits?.push({ name: gs.name, zone: kind === "body" ? "body" : "head", landed: false, how: "blocked" });
  }

  private bottomMove(B: Side, T: Side): number {
    const esc: Record<GPos, number> = { guard: 1.25, half: 1, side: 0.65, mount: 0.38, back: 0.32 };
    const wUp = (B.soft ? 0.95 : 1.28) * B.d.botUp * esc[this.gpos] * (0.5 + B.n.bottomGame * 0.3 + B.n.scrambles * 0.3) * Math.max(0.2, 1 + 0.4 * B.tr.scramble + 0.3 * B.tr.sprawl + 0.6 * B.tr.getup + 0.6 * B.tr.frame + 0.5 * B.tr.pop - 0.4 * B.tr.guard - 0.4 * B.raw.sweep);
    // A passer smothers the guard before it can attack: fewer sweeps and fewer submissions from underneath.
    const wSweep = (this.gpos === "guard" || this.gpos === "half" ? 0.28 * B.d.botSweep : 0.06) * (1 + 0.4 * B.tr.guard + 0.2 * B.tr.scramble + (this.gpos === "half" ? 3.4 : 1.6) * B.raw.sweep) * Math.max(0.3, 1 - 0.3 * T.tr.pass);
    const subs = SUB_BOTTOM[this.gpos];
    // A fighter on top who postures up to punch leaves the arms for the guard player; a
    // rider stays tight and smothers it.
    const postured = this.gAct?.k === "gnp" && this.gAct.i === T.i;
    const guardBonus = 1 + 1.5 * B.tr.guard * (postured ? 1 : 0.15);
    const wSub = subs.length ? this.subMul * SUB_RATE.bottom * this.wary(T) * B.w.sub * BOTTOM_AT[this.gpos] * B.d.botSub * huntBottom(B.tr) * this.tools(B, subs) * (0.1 + this.ce(B, "subs") * 1.3) * guardBonus * Math.max(0.2, 1 - 0.55 * T.tr.ride - 0.35 * T.tr.pass)
      * (1 + 2.5 * subEye(B.tr) * lack(this.e(T, "subDef"))) : 0;
    // A rider stays chest to chest and ties up the wrists: fewer elbows from underneath.
    const wStrike = (this.gpos === "guard" ? 0.3 : this.gpos === "half" ? 0.12 : 0.08) * (1 + 3.5 * B.tr.upStrike) * Math.max(0.5, 1 - 0.3 * T.tr.ride);
    const wTie = 0.25;
    const r = this.rng.next() * (wUp + wSweep + wSub + wStrike + wTie);
    if (r < wUp) {
      this.gAct = { i: B.i, k: "up" };
      this.spend(B, 1.6 + 0.6 * B.d.botWork);
      B.upTries++;
      // What's left of the danger on the way up: less when told to look after the neck and the back, least for a technical stand-up.
      const risk = B.d.botRisk * Math.max(0.2, 1 - 0.75 * B.tr.frame);
      const base: Record<GPos, number> = { guard: 0.56, half: 0.46, side: 0.3, mount: 0.15, back: 0.17 };
      const off = 0.4 * this.e(B, "bottomGame") + 0.42 * this.e(B, "scrambles") + 0.18 * this.e(B, "strength");
      const dfn = 0.8 * this.e(T, "topControl") + 0.2 * this.e(T, "strength");
      // A rider keeps a poor bottom game down; a grappler who knows the style gets up more.
      let p = base[this.gpos] * Math.exp(2.1 * (off - dfn)) * (1 + techOf(B.f, "wallWalk") * 0.08) * (B.stun > 0 ? 0.4 : 1) * (1 - techOf(T.f, "legRide") * 0.05)
        * (1 + 0.45 * B.tr.scramble + 0.4 * B.tr.sprawl + 0.85 * B.tr.getup + (0.7 * B.tr.frame + 0.55 * B.tr.pop) * (1 + 0.9 * lack(this.e(T, "topControl")))) * Math.max(0.3, 1 - 0.12 * T.tr.pass - 0.3 * T.tr.ride - 0.9 * T.tr.gnp - 0.45 * T.tr.weight * (1 - B.sta / 100))
        * Math.exp(-RIDE_HUNT * T.raw.ride * lack(this.e(B, "bottomGame"))) * (1 + K.craftUp * B.craft.g) * (1 - K.craftUpDef * T.craft.w);
      if (this.gpos === "back") p *= 1 - techOf(T.f, "bodyTriangle") * 0.12;
      p = clamp(p, 0.02, 0.75);
      if (this.rng.chance(p)) {
        // A rider mat-returns them on the way up: Khabib's and Islam's speciality.
        if (T.tr.ride > 0.1 && this.rng.chance(clamp(0.38 * T.tr.ride * Math.exp(1.2 * (this.e(T, "topControl") - this.e(B, "scrambles"))) * (1 + 1.5 * lack(this.e(B, "scrambles"))) * Math.max(0.2, 1 - 0.8 * B.tr.pop), 0, 0.5))) {
          this.spend(T, 1.4);
          B.hunted.ride++;
          this.gpos = this.rng.chance(0.55) ? "half" : this.rng.chance(0.6) ? "side" : "back";
          T.gimp[this.round - 1] += 0.5;
          this.quiet = 0;
          this.say(`${B.name} gets to the feet, but ${T.name} mat-returns ${B.f.sex === "F" ? "her" : "him"} straight back down into ${GPOS_NAME[this.gpos]}.`, T.i, false, "td", { body: "td" });
          return 6 + this.rng.range(1, 4);
        }
        // A back-taker waits for the turn: standing up gives up the back.
        if (T.tr.back > 0.1 && this.rng.chance(clamp(T.tr.back * (0.25 * B.tr.getup + 0.14 * B.tr.pop + 0.1 * lack(this.e(B, "scrambles"))) * risk, 0, 0.3))) {
          this.gpos = "back";
          T.gimp[this.round - 1] += 1;
          this.quiet = 0;
          if (T.raw.back + T.raw.scramble > 0.25) B.hunted.back++;
          this.say(`${B.name} turns to stand and ${T.name} takes the back on the way up, then drags ${B.f.sex === "F" ? "her" : "him"} back down!`, T.i, true, "pass");
          return 5 + this.rng.range(1, 4);
        }
        // A submission hunter grabs the neck as the fighter comes up: the guillotine on the stand-up.
        if (T.tr.hunt > 0.3 && this.rng.chance(clamp(0.16 * T.tr.hunt * (0.5 + B.tr.scramble + B.tr.getup + 0.5 * B.tr.pop) * Math.exp(1.2 * (this.e(T, "subs") - this.e(B, "subDef"))) * T.w.neck * risk, 0, 0.3))) {
          this.gAct = { i: T.i, k: "sub", sub: "guillotine" };
          this.subAttempt(T, B, "guillotine", "the stand-up", 1.1);
          return this.over ? 4 : 6 + this.rng.range(2, 5);
        }
        if (B.raw.scramble > 0.3) T.hunted.scramble++;
        if (B.raw.scramble + B.raw.getup + B.raw.frame + B.raw.pop > 0.4) T.hunted.sweep++;
        B.ups++;
        if (this.rng.chance(0.25)) {
          this.pos = "clinch";
          this.ctrl = this.rng.chance(0.6) ? T.i : B.i;
          this.fence = this.rng.chance(0.65) ? B.i : -1;
          this.say(`${B.name} gets back to the feet, but ${this.s[this.ctrl].name} keeps hold.`, B.i);
        } else {
          this.pos = "dist";
          this.fence = -1;
          this.say(this.pickText(B.raw.frame > 0.3
            ? [`${B.name} frames on the hip, posts a hand and stands up square.`, `A technical stand-up from ${B.name}: hips out, one hand down, and up.`, `${B.name} makes the space and gets up, the neck never there to take.`]
            : [`${B.name} scrambles back to the feet.`, `${B.name} wall-walks up.`, `${B.name} gets up.`]), B.i);
        }
        this.quiet = 0;
        return 5 + this.rng.range(1, 5);
      }
      if (this.gpos === "mount" && this.rng.chance(0.2 * risk)) {
        this.gpos = "back";
        this.say(`${B.name} gives up the back trying to escape.`, T.i);
      } else if (T.tr.crucifix > 0.1 && this.gpos !== "guard" && this.rng.chance(clamp(0.3 * T.tr.crucifix * (1 + lack(this.e(B, "bottomGame"))) * risk, 0, 0.4))) {
        // The crucifix: the arms trapped as the fighter turns, and nothing to block the shots with.
        this.gpos = "side";
        T.gimp[this.round - 1] += 1;
        B.hunted.ride++;
        this.say(`${B.name} turns to get up and ${T.name} traps the arms in the crucifix!`, T.i, true, "pass");
        this.trapped = true;
        for (let k = 0; k < 3 && !this.over; k++) this.gnpStrike(T, B);
        this.trapped = false;
        return 6 + this.rng.range(1, 3);
      } else if ((this.gpos === "half" || this.gpos === "side" || this.gpos === "guard") && this.rng.chance((0.06 + techOf(T.f, "backTake") * 0.035 + this.e(T, "scrambles") * 0.04 + T.tr.back * (0.1 + 0.25 * B.tr.getup + 0.14 * B.tr.pop) + 0.15 * T.tr.back * lack(this.e(B, "scrambles"))) * risk)) {
        this.gpos = "back";
        T.gimp[this.round - 1] += 1;
        if (T.raw.back + T.raw.scramble > 0.25) B.hunted.back++;
        this.say(`${B.name} turns to get up and ${T.name} takes the back!`, T.i, true, "pass");
      } else if (B.tr.frame > 0.1 && this.gpos !== "guard" && this.rng.chance(clamp(0.5 * B.tr.frame * Math.exp(1.2 * (this.e(B, "bottomGame") - this.e(T, "topControl"))), 0, 0.6))) {
        // Not up yet, but out of the bad spot: the frames bring the guard back.
        this.gpos = this.gpos === "half" ? "guard" : "half";
        this.quiet = 0;
        this.say(this.pickText([
          `${B.name} frames, gets the hips out and brings the knee back inside: ${GPOS_NAME[this.gpos]} again.`,
          `${B.name} doesn't get up, but the frames make room, and it's back to ${GPOS_NAME[this.gpos]}.`,
        ]), B.i);
      } else if (T.tr.ride > 0.3 && this.rng.chance(0.5)) {
        B.hunted.ride++;
        if (this.logOn && this.crng.chance(0.6)) this.say(this.pickText([`${T.name} rides the hips and flattens ${B.name} out again.`, `${B.name} gets to a knee, but ${T.name} is glued to ${B.f.sex === "F" ? "her" : "his"} hips.`]), T.i);
      } else {
        // Pinned down to be hit: a fighter who holds and strikes from the top finds a poor bottom game.
        if (T.raw.hold + T.raw.gnp + T.raw.weight > 0.6) B.hunted.ride++;
        if (this.logOn && this.crng.chance(0.5))
          this.say(this.pickText([`${B.name} tries to stand, but ${T.name} drags ${B.f.sex === "F" ? "her" : "him"} back down.`, `${B.name} gets to a knee; ${T.name} flattens ${B.f.sex === "F" ? "her" : "him"} out again.`]), T.i);
      }
      return 6 + this.rng.range(1, 6);
    }
    if (r < wUp + wSweep) {
      this.gAct = { i: B.i, k: "sweep" };
      this.spend(B, 1.8);
      const p = clamp(0.1 * Math.exp(2 * (0.55 * this.e(B, "bottomGame") + 0.45 * this.e(B, "scrambles") - this.e(T, "topControl"))) * (1 + 0.15 * B.tr.guard + 0.35 * B.tr.scramble + 1.15 * B.tr.sweep * (1 + 2 * lack(this.e(T, "topControl"))) * (this.quiet > 0 ? 1.3 : 1)) * Math.max(0.3, 1 - 0.45 * T.tr.ride)
        * Math.exp(-0.7 * RIDE_HUNT * T.raw.ride * lack(this.e(B, "bottomGame"))) * (1 + K.craftSweep * B.craft.g) * (1 - K.craftSweepDef * T.craft.g), 0.02, B.tr.sweep > 0 ? 0.5 : 0.4);
      if (this.rng.chance(p)) {
        this.top = B.i;
        // Up on the single leg and over: the sweeper comes out past the legs more often than not.
        this.gpos = this.rng.chance(0.7 - 0.45 * Math.min(1, B.raw.sweep)) ? "guard" : "half";
        this.rs(B).rev++;
        B.gimp[this.round - 1] += 1.1;
        this.quiet = 0;
        if (B.raw.scramble > 0.3) T.hunted.scramble++;
        if (B.raw.scramble + B.raw.getup + B.raw.sweep > 0.4) T.hunted.sweep++;
        this.say(B.raw.sweep > 0.3 ? this.pickText([`${B.name} digs the underhook, comes up on the single leg and ends up on top!`, `${B.name} gets underneath from half guard and sweeps!`]) : `${B.name} sweeps and comes up on top!`, B.i, true, "sweep");
      } else if (this.logOn && this.crng.chance(0.4)) {
        this.say(B.raw.sweep > 0.3 ? this.pickText([`${B.name} has the underhook and comes up on the leg, but ${T.name} keeps the weight down.`, `${B.name} gets underneath and lifts; ${T.name} posts just in time.`]) : `${B.name} looks for a sweep, but ${T.name} stays heavy.`, T.i);
      }
      return 6 + this.rng.range(1, 5);
    }
    if (r < wUp + wSweep + wSub) {
      const sub = this.pickSub(B, subs);
      this.gAct = { i: B.i, k: "sub", sub };
      this.subAttempt(B, T, sub, `bottom ${GPOS_NAME[this.gpos]}`, (1 + 0.3 * B.tr.guard * (postured ? 1 : 0)) * (1 - 0.25 * T.tr.ride));
      return 6 + this.rng.range(2, 7);
    }
    if (r < wUp + wSweep + wSub + wStrike) {
      this.gAct = { i: B.i, k: "strike" };
      const st = this.rs(B);
      st.sigA++;
      st.totA++;
      st.headA++;
      const p = clamp(0.35 * Math.exp(1.2 * (this.e(B, "groundStrikes") - this.e(T, "strikeDef"))) * (1 + 0.4 * B.tr.upStrike * (postured ? 1.5 : 1)) * B.w.acc * T.w.def, 0.1, 0.7);
      if (this.rng.chance(p)) {
        const up = B.tr.upStrike * (1 + (postured ? 0.5 : 0));
        if (up > 0.2 && postured && this.rng.chance(0.4)) this.landed(B, T, "head", 0.8 + 0.4 * up, 0.5, "up-kick", false, "ground");
        else if (this.am) this.landed(B, T, "head", 0.4, 0.2, "punches off the back", false, "ground");
        else this.landed(B, T, "head", (techOf(B.f, "elbows") > 0 ? 0.65 : 0.45) * (1 + 0.5 * up), 0.2 + 0.3 * up, "elbow off the back", false, "ground");
        if (up > 0.2) {
          this.spend(T, 1.2 * up);
          if (B.raw.upStrike > 0.3) T.hunted.ride++;
          // A style built to punish a loose top game finds it here, with every shot that lands off the back.
          if (B.hunts.topControl) T.hunted.sweep++;
        }
      }
      return 4 + this.rng.range(1, 4);
    }
    this.gAct = { i: B.i, k: "tie" };
    this.quiet++;
    if (this.logOn && this.crng.chance(0.3)) this.say(this.pickText([
      `${B.name} ties up ${T.name}'s arms from the bottom.`,
      `${B.name} closes the distance from underneath and holds on.`,
      `${B.name} breaks ${T.name}'s posture down and gives nothing to hit.`,
      `${B.name} has a grip on the wrists, and ${T.name} has to start again.`,
    ]), B.i);
    return 7 + this.rng.range(2, 8);
  }

  /** A fighter with one choke waits for it; one who knows them all always has the next. About 1 for an ordinary pro. */
  private tools(s: Side, list: [string, number][]): number {
    let n = 0;
    for (const [id, base] of list) n += techOf(s.f, SUB_TECH[id]) * Math.min(1, 3 * base);
    return Math.min(1.3, 0.9 + 0.03 * n);
  }

  private pickSub(s: Side, list: [string, number][]): string {
    const w: Record<string, number> = {};
    for (const [id, base] of list) w[id] = base * (s.f.real || s.f.ctrl ? 1 : MADE_PICK[id] ?? 1) * (1 + techOf(s.f, SUB_TECH[id]) * 0.6) * (s.f.tech[SUB_TECH[id]] === undefined && !((s.fin?.sub[id] ?? 1) > 1) ? SUB_TAUGHT[id] ?? 1 : 1) * (id === "heelHook" || id === "kneebar" ? 1 + 2.5 * s.tr.legs : id === "armTriangle" ? 1 + 1.6 * s.tr.weight : 1) * (s.fin?.sub[id] ?? 1);
    return this.rng.choose(w);
  }

  /** How few openings `s` leaves: about 1 for an ordinary fighter, well under it for one who hunts submissions too. */
  private wary(s: Side): number {
    return Math.exp(-SUB_WISE.tries * (this.e(s, "subs") - SUB_WISE.at));
  }

  private subAttempt(att: Side, def: Side, sub: string, from: string, bonus = 1) {
    const st = this.rs(att);
    st.subA++;
    this.spend(att, 2.6);
    this.spend(def, 2.1);
    this.quiet = 0;
    const subName = SUB_NAMES[sub] ?? sub;
    const onTop = this.pos === "ground" && this.top === att.i;
    const posSkill = onTop ? 0.6 * this.e(att, "passing") + 0.4 * this.e(att, "topControl") : this.e(att, "bottomGame");
    const off = 0.6 * this.e(att, "subs") + 0.25 * posSkill + 0.15 * this.e(att, "strength");
    // Staying calm in a choke is half of getting out of it.
    const dfn = 0.65 * this.e(def, "subDef") + 0.13 * this.e(def, "scrambles") + 0.1 * this.e(def, "strength") + 0.12 * this.e(def, "composure") + 0.08 * def.tr.getup + 0.1 * def.tr.frame + 0.04 * def.tr.pop + 0.02 * def.tr.hold + 0.05 * def.tr.scramble + SUB_WISE.taps * (this.e(def, "subs") - SUB_WISE.at);
    const mastery = techOf(att.f, SUB_TECH[sub]);
    let p = 0.54 * this.paced("sub") * (SUB_BASE[sub] ?? 0.12) * Math.exp(4.6 * (off - dfn)) * (1 + mastery * KNOWN_TAP) * (1 - techOf(def.f, SUB_TECH[sub]) * SEEN_TAP) * this.sloppy;
    if (def.stun > 0) p *= 1.6;
    if (def.sta < 25) p *= 1.25;
    if (sub === "rnc" && techOf(att.f, "bodyTriangle") > 0) p *= 1.08;
    if (sub === "rnc") p *= 1 + 0.18 * att.tr.back;
    if (sub === "heelHook" || sub === "kneebar") p *= 1 + 0.1 * att.tr.legs;
    p *= onTop ? 1 + 0.06 * att.tr.pass : 1 + 0.08 * att.tr.guard;
    // Position first: the rare attempt comes when it is really there.
    p *= 1 + 0.25 * att.tr.hold;
    // A submission style finishes a poor defence; one who knows the style finishes more.
    const eye = subEye(att.tr);
    const hole = lack(this.e(def, "subDef"));
    p *= Math.exp(4.0 * eye * hole) * (1 + K.craftSub * att.craft.g) * (1 - K.craftSubDef * def.craft.g) * bonus;
    // A habit of finishing shows most from the back, where most of the sport's submissions come from.
    p = Math.min(0.82, Math.max(p, 0.02) * (onTop && this.gpos === "back" ? att.taps : Math.pow(att.taps, 0.9)));
    if ((eye > 0.35 || att.hunts.subDef) && hole > 0.05) def.hunted.subs++;
    att.gimp[this.round - 1] += 0.6;
    const deep = this.rng.chance(clamp(p * 1.6, 0, 0.95));
    this.say(`${att.name} attacks with ${withA(subName)} from ${from}${deep ? " and it looks tight!" : "."}`, att.i, deep, "sub");
    if (deep) att.gimp[this.round - 1] += 1.4;
    if (this.rng.chance(p)) {
      const label = subName.charAt(0).toUpperCase() + subName.slice(1);
      this.finish(att, "SUB", label);
      this.say(this.pickText([`${def.name} taps! ${att.name} wins by ${subName}.`, `It's over! ${def.name} taps to the ${subName}.`, `${def.name} has to tap. A beautiful ${subName}.`]), att.i, true, "finish", { body: "tap" });
      return;
    }
    // Defended: the position may change.
    this.say(this.pickText([`${def.name} defends and escapes.`, `${def.name} survives the ${subName}.`, `${def.name} pops free.`]), def.i);
    if (this.pos === "ground") {
      if (this.top === att.i) {
        if (this.rng.chance(0.28 * (1.65 - 1.05 * this.e(att, "subs")) * Math.exp(1.4 * (this.e(def, "scrambles") - this.e(att, "scrambles"))) * (1 + 0.3 * att.tr.hunt - 0.4 * att.tr.hold))) {
          this.top = def.i;
          this.gpos = "guard";
          this.say(`${def.name} ends up on top after the scramble.`, def.i);
        } else if (this.gpos === "mount" || this.gpos === "back") {
          if (this.rng.chance(0.35)) this.gpos = this.rng.chance(0.5) ? "half" : "guard";
        }
      } else if (sub === "kimura" && mastery > 0 && this.rng.chance(0.12 * mastery)) {
        this.top = att.i;
        this.gpos = "half";
        st.rev++;
        att.gimp[this.round - 1] += 1;
        this.say(`No tap, but ${att.name} uses the kimura grip to sweep and comes up on top.`, att.i, true, "sweep");
      } else if (this.rng.chance(0.15)) {
        this.pos = "dist";
      } else if ((this.gpos === "guard" || this.gpos === "half") && this.rng.chance(clamp(0.12 + 0.3 * def.tr.pass + 0.2 * def.tr.ride + 0.1 * def.tr.hold, 0, 0.5))) {
        // The guard opens for the attack: a passer or a rider walks around it as it fails.
        this.gpos = this.gpos === "guard" ? "half" : "side";
        this.say(`${def.name} passes to ${GPOS_NAME[this.gpos]} as the ${subName} comes apart.`, def.i);
      }
    } else {
      if (this.rng.chance(0.5)) {
        this.pos = "ground";
        this.gAct = null;
        this.top = def.i;
        this.gpos = "guard";
      }
    }
  }

  // ---------- rounds and judging ----------

  /** The state of both fighters, kept with the round's statistics. */
  /** What kind of fight it was, from how it went. */
  private shape(tA: RoundStat, tB: RoundStat, share: number): FightShape {
    const mins = Math.max(0.5, ((this.endRound - 1) * this.roundSec + this.endTime) / 60);
    const pl = this.placeOf();
    const tot = pl.reduce((a, b) => a + b, 0) || 1;
    const close = (pl[3] + pl[4]) / tot;
    const pace = (tA.sigL + tB.sigL) / mins;
    const hurt = [tA.kd + this.s[0].wobbled, tB.kd + this.s[1].wobbled];
    const tds = tA.tdL + tB.tdL + tA.rev + tB.rev;
    if (this.method !== "DEC" && this.method !== "DRAW" && mins < 2.5) return "quick";
    if (hurt[0] > 0 && hurt[1] > 0 && pace >= 4.5) return "war";
    if (share > 0.78 || share < 0.22) return "blowout";
    if (tds >= 6 && pl[4] / tot < 0.55) return "scramble";
    if (close > 0.5) return "grind";
    if (Math.min(this.s[0].sv, this.s[1].sv) > 0.3 && pace < 6) return "chess";
    if (close < 0.12 && tA.tdA + tB.tdA <= 1) return "kickboxing";
    if (pace >= 8 && hurt[0] + hurt[1] >= 1) return "war";
    return "close";
  }

  private recordCondition() {
    for (const s of this.s) {
      const st = this.rs(s);
      st.hd = Math.round(s.head);
      st.bd = Math.round(s.body);
      st.lg = Math.round(s.legs);
      st.st = Math.round(s.sta);
      st.gd = s.read.map((x) => Math.round(x * 100)) as [number, number, number];
      st.rd = Math.round(s.sv * 100);
    }
  }

  private finishRound() {
    this.recordCondition();
    const r = this.round - 1;
    // Doctor check on a bad cut.
    if (this.round < this.rounds) for (const s of this.s) {
      if (s.cut > 0 && this.rng.chance(ENDS.doctor[Math.min(3, s.cut)])) {
        this.t = this.roundSec;
        this.finish(this.other(s), "TKO", "Doctor stoppage");
        this.endTime = this.roundSec;
        this.say(`The doctor has seen enough of ${s.name}'s cut. The fight is stopped between rounds.`, this.other(s).i, true, "finish");
        this.scoreRound(r);
        return;
      }
    }
    this.scoreRound(r);
    const [A, B] = this.s;
    if (this.logOn) {
      const ja = this.cards[r].filter((j) => j[0] > j[1]).length;
      const jb = this.cards[r].filter((j) => j[1] > j[0]).length;
      this.say(`End of round ${this.round}. ${ja > jb ? A.name : jb > ja ? B.name : "Nobody"} probably took it.`, undefined, true, "round");
    }
    if (this.round >= this.rounds) {
      // A tournament bout can't end level: one more round, and it decides the fight.
      if (this.input.overtime && !this.ot && this.levelOnCards()) {
        this.ot = true;
        this.rounds += 1;
        this.say(`Level on the cards after ${this.round} rounds. Tournament rules: someone has to go through, so it's an extra round, and the judges score that round alone.`, undefined, true, "round");
      } else {
        this.decide();
        return;
      }
    }
    // A corner can save a badly beaten fighter.
    for (const s of this.s) {
      const losing = this.scoreDiff(s) <= -2;
      if (s.head < ENDS.cornerAt && losing && this.rng.chance(ENDS.corner * (this.input.title ? ENDS.cornerBelt : 1))) {
        this.finish(this.other(s), "TKO", "Corner stoppage");
        this.endTime = this.roundSec;
        this.say(`${s.name}'s corner throws in the towel.`, this.other(s).i, true, "finish");
        return;
      }
    }
    // Rest between rounds.
    for (const s of this.s) {
      s.sta = clamp(s.sta + (s.cap - s.sta) * (0.42 + 0.35 * s.n.recovery + 0.06 * (s.cond.breath ?? 0)), 0, s.cap);
      s.cap = Math.max(40, s.cap - 3.5 * (1.25 - s.n.cardio));
      s.head = clamp(s.head + 3 + 5 * s.n.recovery + 2 * (s.cond.lift ?? 0), 0, 100);
      s.stun = 0;
      s.unanswered = 0;
    }
    this.between = true;
  }

  private scoreRound(r: number) {
    const [A, B] = this.s;
    const row: [number, number][] = [];
    // The extra round of a tournament bout has to have a winner on every card.
    const extra = this.ot && r === this.rounds - 1;
    for (const j of this.judges) {
      // Damage, or volume for a judge who counts the strikes; the grappling; the home crowd.
      const effA = A.imp[r] * (1 - j.lean) * (1 - j.vol) + j.vol * JUDGING.vol * A.rs[r].sigL + A.gimp[r] * A.w.hit * (1 + j.lean * 2) + (A.cond.home ? JUDGING.home * j.home : 0);
      const effB = B.imp[r] * (1 - j.lean) * (1 - j.vol) + j.vol * JUDGING.vol * B.rs[r].sigL + B.gimp[r] * B.w.hit * (1 + j.lean * 2) + (B.cond.home ? JUDGING.home * j.home : 0);
      const sd = (0.75 + 0.055 * (effA + effB)) * JUDGING.sd * j.noise * (this.sloppy > 1 ? 1.15 : 1);
      let diff = effA - effB + this.rng.normal(0, sd);
      if (Math.abs(diff) < 0.35) {
        diff += (A.agg[r] - B.agg[r]) * 0.6 + (A.ctl[r] - B.ctl[r]) / 120 + this.rng.normal(0, 0.12);
      }
      if (Math.abs(diff) < 0.02 && !extra) {
        row.push([10, 10]);
        continue;
      }
      const w = diff > 0 ? A : B;
      const we = diff > 0 ? effA : effB;
      const le = diff > 0 ? effB : effA;
      // 10-8: impact, dominance and duration.
      const kd = this.rs(w).kd;
      let p108 = 0;
      if (we > 2.8 * le + 8) p108 = 0.2 + Math.min(0.45, (we - 2.8 * le - 8) * 0.05);
      if (kd >= 2) p108 = Math.max(p108, 0.55);
      if (kd >= 1 && we > 2 * le + 6) p108 = Math.max(p108, 0.35);
      const loser = this.rng.chance(p108 * JUDGING.ten8) ? (we > 4 * le + 16 && kd >= 2 && this.rng.chance(0.3) ? 7 : 8) : 9;
      row.push(w === A ? [10, loser] : [loser, 10]);
    }
    // A point taken away comes off every card.
    for (const j of row) {
      j[0] -= A.ded[r] ?? 0;
      j[1] -= B.ded[r] ?? 0;
    }
    this.cards[r] = row;
  }

  /** Would the scorecards make it a draw now? */
  private levelOnCards(): boolean {
    let aWins = 0;
    let bWins = 0;
    for (let j = 0; j < 3; j++) {
      let a = 0;
      let b = 0;
      for (const r of this.cards) {
        if (!r) continue;
        a += r[j][0];
        b += r[j][1];
      }
      if (a > b) aWins++;
      else if (b > a) bWins++;
    }
    return aWins < 2 && bWins < 2;
  }

  /**
   * After a tournament bout's extra round: that round alone decides it. A card the round
   * leaves level (a point taken away in it) goes against the fighter who lost the point,
   * as IMMAF's rules have it; failing that, to whoever did more in the round.
   */
  private decideExtra() {
    const [A, B] = this.s;
    const r = this.cards.length - 1;
    let aCards = 0;
    for (const [a, b] of this.cards[r]) {
      const da = A.ded[r] ?? 0;
      const db = B.ded[r] ?? 0;
      if (a > b || (a === b && (db > da || (db === da && A.imp[r] + A.gimp[r] >= B.imp[r] + B.gimp[r])))) aCards++;
    }
    this.over = true;
    this.endRound = this.rounds;
    this.endTime = this.roundSec;
    this.winner = aCards >= 2 ? 0 : 1;
    this.method = "DEC";
    this.detail = `${aCards === 3 || aCards === 0 ? "Unanimous" : "Split"}${EXTRA_ROUND}`;
  }

  /** The scorecards: after the last round, or a technical decision when an accidental foul ends the fight late on. */
  private decide(technical = false) {
    if (this.ot && !technical) {
      this.decideExtra();
      return;
    }
    const totals: [number, number][] = [0, 1, 2].map((j) => {
      let a = 0;
      let b = 0;
      for (const r of this.cards) {
        a += r[j][0];
        b += r[j][1];
      }
      return [a, b];
    });
    const aWins = totals.filter(([a, b]) => a > b).length;
    const bWins = totals.filter(([a, b]) => b > a).length;
    const draws = 3 - aWins - bWins;
    this.over = true;
    this.endRound = technical ? this.round : this.rounds;
    this.endTime = technical ? this.t : this.roundSec;
    const tech = technical ? "Technical " : "";
    if (aWins >= 2 || bWins >= 2) {
      this.winner = aWins >= 2 ? 0 : 1;
      this.method = "DEC";
      const verdict = aWins === 3 || bWins === 3 ? "Unanimous" : draws === 1 ? "Majority" : "Split";
      this.detail = technical ? `${tech}${verdict.toLowerCase()}` : verdict;
    } else {
      this.winner = null;
      this.method = "DRAW";
      const d = draws === 3 ? "Unanimous draw" : draws === 2 ? "Majority draw" : "Split draw";
      this.detail = technical ? `${tech}${d.toLowerCase()}` : d;
    }
  }

  /** How likely a fighter is to foul: the aggressive, the undisciplined and the tired. */
  private foulRisk(s: Side): number {
    return clamp(0.55 + 0.7 * s.n.aggression - 0.55 * s.n.discipline + 0.35 * (1 - s.sta / 100), 0.15, 1.6);
  }

  /**
   * A foul in this exchange, about one fight in eight: an eye poke or a low blow on the
   * feet, a knee to the groin or a grab of the fence in the clinch, shots to the back of
   * the head or an illegal knee on the mat. The referee warns first and takes a point for
   * a repeat or a flagrant foul (three points and you're out). A fighter who can't go on
   * after an accidental foul ends the fight: a no contest before the halfway mark, the
   * scorecards after it; a deliberate foul is a disqualification.
   */
  private maybeFoul() {
    if (this.over || this.between) return;
    const rate = this.pos === "ground" ? 0.001 : this.pos === "clinch" ? 0.0011 : 0.0014;
    if (!this.rng.chance(rate)) return;
    const [A, B] = this.s;
    const ra = this.foulRisk(A);
    const rb = this.foulRisk(B);
    const att = this.pos === "ground" ? this.s[this.top] : this.rng.chance(ra / (ra + rb)) ? A : B;
    const def = this.other(att);
    const kinds: [Foul, number][] =
      this.pos === "dist"
        ? [
            [{ what: "Eye poke", line: `${att.name}'s fingers go into ${def.name}'s eye, and the referee calls time.`, hurt: 2, flagrant: 0.1, out: 0.035, intent: 0.05, poke: true }, 0.6],
            [{ what: "Low blow", line: `A kick from ${att.name} lands low. ${def.name} goes down holding the groin, and the referee calls time.`, hurt: 0, flagrant: 0.1, out: 0.02, intent: 0.03, low: true }, 0.4],
          ]
        : this.pos === "clinch"
          ? [
              [{ what: "Knee to the groin", line: `A knee in the clinch from ${att.name} lands low, and time is called.`, hurt: 0, flagrant: 0.1, out: 0.02, intent: 0.03, low: true }, 0.6],
              [{ what: "Grabbing the fence", line: `${att.name} grabs the fence to stay up. The referee steps in.`, hurt: 0, flagrant: 0.15, out: 0, intent: 0 }, 0.4],
            ]
          : [
              [{ what: "Strikes to the back of the head", line: `${att.name} is landing on the back of ${def.name}'s head. The referee stops the action.`, hurt: 3, flagrant: 0.1, out: 0.01, intent: 0.2 }, 0.55],
              [{ what: "Illegal knee", line: `${att.name} drives a knee into the head of a grounded ${def.name}! That's illegal.`, hurt: 14, flagrant: 0.55, out: 0.22, intent: 0.6 }, 0.45],
            ];
    let x = this.rng.next() * kinds.reduce((a, [, wt]) => a + wt, 0);
    let foul = kinds[0][0];
    for (const [k, wt] of kinds) {
      x -= wt;
      if (x <= 0) {
        foul = k;
        break;
      }
    }
    att.fouls++;
    this.say(foul.line, att.i, true, "foul");
    if (foul.hurt) def.head = clamp(def.head - foul.hurt, 0, 100);
    if (foul.hurt >= 10) def.stun = Math.max(def.stun, 4 + this.rng.next() * 4);
    if (foul.poke) def.poked = 25 + this.rng.next() * 40;
    if (foul.out && this.rng.chance(foul.out)) {
      this.foulStop(att, def, foul);
      return;
    }
    if (foul.poke || foul.low) def.fouled = this.round;
    if (foul.poke || foul.low) this.say(`${def.name} takes the time to recover${foul.low ? ", up to the five minutes allowed" : ""}, and they go again.`, def.i, false, "foul");
    // The referee: a warning first, a point for a repeat or a flagrant foul, out after three points.
    const point = this.rng.chance(foul.flagrant) || (att.fouls >= 2 && this.rng.chance(0.8)) || att.fouls >= 3;
    if (!point) {
      this.say(`The referee warns ${att.name}${att.fouls >= 2 ? ": the next one costs a point" : ""}.`, def.i, false, "foul");
      return;
    }
    att.ded[this.round - 1] = (att.ded[this.round - 1] ?? 0) + 1;
    const total = att.ded.reduce((a, b) => a + b, 0);
    this.say(`The referee takes a point from ${att.name}${total > 1 ? `, the ${total === 2 ? "second" : "third"} of the fight` : ""}.`, def.i, true, "foul");
    if (total >= 3) {
      this.finish(def, "DQ", "Repeated fouls");
      this.say(`${att.name} is disqualified for repeated fouls. ${def.name} wins.`, def.i, true, "finish");
    }
  }

  /** A fighter can't go on after a foul: a disqualification if it was deliberate; if not, a no contest early, the scorecards late. */
  private foulStop(att: Side, def: Side, foul: Foul) {
    if (this.rng.chance(foul.intent)) {
      this.finish(def, "DQ", foul.what);
      this.say(`${def.name} can't continue, and the referee rules it deliberate: ${att.name} is disqualified.`, def.i, true, "finish");
      return;
    }
    // Before two rounds of three (three of five) are done it's a no contest; after that, the cards.
    const half = this.rounds >= 5 ? 3 : 2;
    const what = foul.what.toLowerCase();
    if (this.round - 1 < half) {
      this.recordCondition();
      this.over = true;
      this.winner = null;
      this.method = "NC";
      this.detail = `Accidental ${what}`;
      this.endRound = this.round;
      this.endTime = this.t;
      this.say(`${def.name} can't continue after the accidental ${what}. The fight is a no contest.`, undefined, true, "finish");
      return;
    }
    this.recordCondition();
    this.scoreRound(this.round - 1);
    this.decide(true);
    this.say(`${def.name} can't continue after the accidental ${what}. It goes to the scorecards: a technical decision.`, undefined, true, "finish");
  }

  outcome(): FightOutcome {
    const [A, B] = this.s;
    const sum = (s: Side) => {
      const t = blankRound();
      for (const r of s.rs) for (const k of Object.keys(t) as StatKey[]) t[k] += r[k];
      return t;
    };
    const tA = sum(A);
    const tB = sum(B);
    tA.ctrl = Math.round(tA.ctrl);
    tB.ctrl = Math.round(tB.ctrl);
    // Whole seconds of control in the record; the fight itself is left as it is (reading the result changes nothing).
    const whole = (r: RoundStat): RoundStat => ({ ...r, ctrl: Math.round(r.ctrl) });
    // The judges' totals for the scheduled rounds: after an extra round, the draw that forced it
    // (the extra round's own scores are in the round-by-round cards).
    const regular = this.ot ? this.cards.slice(0, this.scheduled) : this.cards;
    const cards: [number, number][] | undefined = this.cards.length
      ? [0, 1, 2].map((j) => {
          let a = 0;
          let b = 0;
          for (const r of regular) {
            if (!r) continue;
            a += r[j][0];
            b += r[j][1];
          }
          return [a, b] as [number, number];
        })
      : undefined;
    const rcards = this.cards.map((r) => r.map(([a, b]) => `${a}-${b}`));
    const impA = A.imp.reduce((x, y) => x + y, 0) + A.gimp.reduce((x, y) => x + y, 0);
    const impB = B.imp.reduce((x, y) => x + y, 0) + B.gimp.reduce((x, y) => x + y, 0);
    const share = impA + impB > 0 ? impA / (impA + impB) : 0.5;
    const perf = (s: 0 | 1): number => {
      const sh = s === 0 ? share : 1 - share;
      let v = 3 + sh * 5;
      if (this.winner === s) v += this.method === "DEC" ? 1 : 2.2 - (this.endRound - 1) * 0.25;
      if (this.winner === 1 - s) v -= 0.6;
      return Math.round(clamp(v, 1, 10) * 10) / 10;
    };
    const kdTot = tA.kd + tB.kd;
    const excitement =
      (tA.sigL + tB.sigL) / (this.endRound * 5 + 4) + kdTot * 2.5 + (tA.subA + tB.subA) * 0.8 +
      (this.method === "DEC" ? (1 - Math.abs(share - 0.5) * 2) * 4 : 3) + A.wobbled + B.wobbled;
    let verdict: BoutResult["verdict"];
    if (this.method === "DEC") verdict = this.detail.toLowerCase().replace("technical ", "").replace(EXTRA_ROUND, "") as BoutResult["verdict"];
    else if (this.method === "DRAW") verdict = "draw";
    return {
      winner: this.winner === null ? null : this.winner === 0 ? "a" : "b",
      method: this.method,
      detail: this.detail,
      round: this.endRound,
      time: Math.round(this.endTime),
      cards,
      rcards,
      verdict,
      jt: this.method === "DEC" || this.method === "DRAW" ? this.judgeLeanings() : undefined,
      ot: this.ot || undefined,
      stats: [tA, tB],
      rounds: A.rs.map((r, k) => [whole(r), whole(B.rs[k])] as [RoundStat, RoundStat]),
      log: this.logOn ? this.log : undefined,
      perf: [perf(0), perf(1)],
      shape: this.shape(tA, tB, share),
      sides: this.s,
      excitement,
    };
  }
}

/** What each kind of fight is called, and a line for it. */
export const FIGHT_SHAPES: Record<FightShape, { name: string; line: string }> = {
  war: { name: "A war", line: "Both stood and traded, and both were hurt." },
  grind: { name: "A grind", line: "Fought on the fence and the mat, minute after minute." },
  chess: { name: "A chess match", line: "Two fighters who had each other worked out: patient, every shot thought through." },
  blowout: { name: "One-way traffic", line: "One fighter had it from start to finish." },
  quick: { name: "Over fast", line: "Over before it really started." },
  kickboxing: { name: "A kickboxing match", line: "On the feet the whole way: almost no clinch, no takedowns." },
  scramble: { name: "A scramble", line: "Takedowns, reversals and get-ups: nobody held a position for long." },
  close: { name: "A close fight", line: "Even most of the way: it could have gone either way." },
};

/** Play a whole fight. */
export function simulate(input: FightInput): FightOutcome {
  return new FightSim(input).run();
}

/** The tail of a decision's detail when a tournament bout went to an extra round ("Unanimous after an extra round"). */
export const EXTRA_ROUND = " after an extra round";

/** A decision's verdict, and the extra round when there was one. */
function splitExtra(detail: string): [string, string] {
  return detail.endsWith(EXTRA_ROUND) ? [detail.slice(0, -EXTRA_ROUND.length), EXTRA_ROUND] : [detail, ""];
}

export function methodText(m: Method, detail: string): string {
  if (m === "DEC") {
    const [v, extra] = splitExtra(detail);
    return `${v} decision${extra}`;
  }
  if (m === "DRAW") return detail;
  if (m === "SUB") return `Submission (${lowDetail(detail)})`;
  if (m === "KO" || m === "TKO") return `${m} (${lowDetail(detail)})`;
  if (m === "NC") return detail ? `No contest (${detail.toLowerCase()})` : "No contest";
  if (m === "DQ") return `Disqualification (${detail.toLowerCase()})`;
  return m;
}

/** The round a fight ended in, short: "R2", or "Extra round" for a tournament bout's extra round. */
export function roundShort(r: { round: number; ot?: boolean }): string {
  return r.ot ? "Extra round" : `R${r.round}`;
}

/** The same in a sentence: "round 2", or "the extra round". */
export function roundWords(r: { round: number; ot?: boolean }): string {
  return r.ot ? "the extra round" : `round ${r.round}`;
}

/** A finish: a knockout or a submission (not a decision, a draw, a no contest or a disqualification). */
export function isFinish(m: Method | undefined): boolean {
  return m === "KO" || m === "TKO" || m === "SUB";
}

/** What stopped a fight: shots to the head, a slam, the body or the legs, the doctor, the corner, an injury, or a submission. */
export type EndKind = "head" | "slam" | "body" | "legs" | "doctor" | "corner" | "injury" | "sub";

/** What stopped the fight, from its method and detail; null when nobody was stopped. What follows from a knockout (the chin, the suspension, the highlight) depends on it. */
export function endKind(m: Method | undefined, detail: string): EndKind | null {
  if (m === "SUB") return "sub";
  if (m !== "KO" && m !== "TKO") return null;
  const d = detail.toLowerCase();
  if (d.includes("injury")) return "injury";
  if (d.includes("doctor")) return "doctor";
  if (d.includes("corner")) return "corner";
  if (d.startsWith("leg kick")) return "legs";
  if (d.includes("body")) return "body";
  return d.includes("slam") ? "slam" : "head";
}

/** A knockout that the chin remembers: shots to the head, or a slam. */
export function hitsTheChin(m: Method | undefined, detail: string): boolean {
  const k = endKind(m, detail);
  return k === "head" || k === "slam";
}

/** A finish worth a highlight and a bonus: not an injury, nor a fight the doctor or a corner stopped. */
export function cleanFinish(m: Method | undefined, detail: string): boolean {
  const k = endKind(m, detail);
  return k !== null && k !== "injury" && k !== "doctor" && k !== "corner";
}

/** A finish's detail inside a sentence: "rear-naked choke", with the names in it kept as names ("Ezekiel choke"). */
export function lowDetail(detail: string): string {
  return /^(Ezekiel|Von Flue|Peruvian)/.test(detail) ? detail : detail.charAt(0).toLowerCase() + detail.slice(1);
}

/** The method in a sentence: "knockout (head kick)", "submission (armbar)", "split decision". */
export function methodPhrase(m: Method, detail: string): string {
  const d = lowDetail(detail);
  if (m === "KO") return `knockout (${d})`;
  if (m === "TKO") return `TKO (${d})`;
  if (m === "SUB") return `submission (${d})`;
  if (m === "DEC") {
    const [v, extra] = splitExtra(d);
    return `${v} decision${extra}`;
  }
  if (m === "DRAW") return d;
  if (m === "NC") return d ? `no contest (${d})` : "no contest";
  if (m === "DQ") return `disqualification (${d})`;
  return m;
}
