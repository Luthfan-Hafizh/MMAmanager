// Fighting styles. Every fighter has three, the way analysts describe real fighters:
// a way of striking, a way of wrestling (getting it down and keeping it there) and a
// way of grappling (what they do on the mat). A counter-puncher who wrestle-boxes and
// grapples for position, not the tap, is Belal Muhammad; a chain wrestler who takes
// the back and chokes is something else. Each style has a mastery from 0 to 100. It
// shapes what a fighter chooses to do and, the better they know it, how well its moves
// work. The attributes say how good a fighter is; the styles say what they go for and
// how often. Mastery grows with experience and with style coaching; a new style can be
// learned, but it starts from the bottom.

import type { AttrKey } from "../model/attributes";
import type { BaseArt } from "./styles";
import type { TechId } from "./techniques";
import type { PlanStyle } from "../engine/plan";
import { STYLE_BALANCE } from "./stylebalance";

export type StrikeStyle =
  | "outBoxer" | "pressure" | "counter" | "slugger" | "peekaboo" | "boxerPuncher"
  | "dutch" | "k1" | "sniper"
  | "khao" | "femur" | "tae" | "mat" | "sok" | "bouk" | "lak" | "nakmuay"
  | "point" | "kyokushin" | "flash" | "sanda"
  | "volume" | "brawler" | "basic"
  | "rangePocket" | "feint" | "late" | "bodySnatcher" | "shell"
  | "adaptive" | "longShort" | "distance"
  | "unorthodox" | "rhythm" | "showman" | "straight" | "powerCounter" | "calfPressure" | "fastStart" | "finisher";
export type WrestleStyle =
  | "chain" | "blast" | "grinder" | "rider" | "wrestleBoxer" | "clincher" | "pounder"
  | "scrambler" | "thrower" | "functional" | "sprawl"
  | "frontHead" | "pacePusher" | "kneeShot" | "slam" | "bodyLock"
  | "timing" | "grips"
  | "escape";
export type GrappleStyle =
  | "subHunter" | "guard" | "backTaker" | "legLocker" | "passer" | "catchWrestler" | "positional" | "getup"
  | "sweeper" | "guillotine" | "elbows"
  | "judoFinisher" | "guardPuller" | "crucifix" | "guardStriker" | "smother"
  | "strategic"
  | "standup";
export type StyleId = StrikeStyle | WrestleStyle | GrappleStyle;
/** The three slots. */
export type StyleKind = "strike" | "wrestle" | "grapple";
export const STYLE_KINDS: StyleKind[] = ["strike", "wrestle", "grapple"];
export const KIND_NAMES: Record<StyleKind, string> = { strike: "Striking", wrestle: "Wrestling", grapple: "Grappling" };

/** What a style does in the cage at full mastery. Each value scales an effect in the engine. */
export interface Traits {
  jab: number; // leads with the jab, and lands it
  headMove: number; // harder to hit with punches
  range: number; // wins the battle for range
  cage: number; // walks opponents onto the fence
  body: number; // invests in the body
  volume: number; // longer combinations, higher pace
  counter: number; // counters more often and harder
  power: number; // heavier punches, a little less accurate
  lowKick: number; // combinations end with a low kick
  blitz: number; // long-range entries land more
  flash: number; // head kicks and spinning attacks
  clinch: number; // seeks the clinch, knees inside
  teep: number; // teeps and body kicks
  read: number; // reads an opponent's patterns quickly
  mix: number; // hard to read: mixes levels and rhythms
  chain: number; // chains takedown attempts
  shot: number; // explosive takedowns from open space
  fence: number; // takedowns and control against the fence
  scramble: number; // gets up and wins scrambles
  gnp: number; // ground and pound
  pass: number; // passes and smothers on top
  ride: number; // keeps them down: rides the hips and mat-returns every attempt to get up
  hunt: number; // goes for the submission: attempts them from everywhere
  hold: number; // position first: holds what it has and rarely risks it for a submission
  getup: number; // wall-walks and stands back up rather than fighting off the back
  guard: number; // attacks off the back
  back: number; // takes the back
  legs: number; // leg locks
  throw: number; // throws from the clinch
  sprawl: number; // stops takedowns and gets up
  elbow: number; // elbows in the pocket and the clinch
  kick: number; // heavy roundhouse kicks to the body and the head
  catch: number; // catches kicks: sweeps the standing leg or punishes
  inside: number; // works inside the reach: short hooks, uppercuts and body shots in the pocket
  late: number; // a quiet first round, then the pace climbs round after round
  // Fight IQ (the thinking styles): what a fighter works out during a fight, and does with it.
  solve: number; // works the opponent out: the reads build up faster, round after round
  trap: number; // shows a look, then counters the answer to it
  adapt: number; // fights at the range that's working, not the one it likes
  timing: number; // takedowns timed off the opponent's strikes: rarely misses, saves the legs
  grips: number; // wins the grips: its throws come off, the opponent's clinch work doesn't
  score: number; // plays the scorecards: holds position when ahead, attacks when behind
  // The mechanics only one style has.
  unread: number; // odd techniques from odd angles: the opponent's film study, drills and reads build slower
  rhythm: number; // stutter steps, hitches and pauses: the opponent's counters miss the timing
  taunt: number; // hands down and talking: the opponent's composure goes, and the attacks get reckless
  straight: number; // the straight down the middle, thrown first: wins the fight for the lead foot
  kopunch: number; // waits for one counter with knockout power: fewer shots, bigger ones
  calf: number; // calf kicks that take the legs, and the feet with them
  early: number; // everything in round 1: the pace and the power early, the tank later
  finish: number; // a hurt opponent is finished: the follow-up comes fast and keeps coming
  knee: number; // knees up the middle in the pocket
  bodyTax: number; // a hurt body throws less: body damage takes the output away
  kneeShot: number; // a knee waiting for the level change: shots from open space are costly
  slam: number; // takedowns that land hard: damage and a stun on the way down
  drain: number; // every shot costs the opponent, even the ones that are stopped
  pull: number; // pulls guard, jumps on a choke: takes it to the mat without a takedown
  throwSub: number; // the submission comes the moment the throw lands
  crucifix: number; // traps an arm on a turtled opponent and strikes what can't be defended
  upStrike: number; // elbows and up-kicks from the bottom: holding this fighter down costs
  // The ones that set the look-alikes apart.
  pin: number; // pins on the fence and works there: the minute is won and the opponent's tank goes with it
  lock: number; // the body lock: needs no shot and no fence, and the hands stay locked for another try
  iron: number; // a body and legs hardened to take it: body shots and low kicks do less
  wade: number; // walks through kicks: they land on the arms, and the hands come in behind them
  stepIn: number; // a kick finds the distance, then the step into the pocket behind it
  threat: number; // the takedown threat: hands that have to be ready for the shot are late to the punch
  roll: number; // the shoulder roll: punches to the head glance off, and the straight comes back down the middle
  brawl: number; // hit, and swings straight back; shakes off what hurts others, and leaves the chin out there
  sweep: number; // the underhook from half guard: sweeps and comes up on top instead of standing up
  weight: number; // all the weight on top: every second under it costs breath
  // The ones who only want up: no submissions from the bottom, no sweeps, back to the feet.
  frame: number; // frames, hips out, up on one hand: the guard comes back from bad spots, and the neck and the back stay safe on the way
  pop: number; // back up before the takedown has settled: the hands peeled off the waist, and no mat return after it
}
export type TraitKey = keyof Traits;

/** What each trait looks like, in plain words, for the pickers and the fighter page. */
export const TRAIT_NAMES: Record<TraitKey, string> = {
  jab: "Jab", headMove: "Head movement", range: "Range control", cage: "Cutting off the cage", body: "Body work",
  volume: "Volume", counter: "Counters", power: "Power punching", lowKick: "Low kicks", blitz: "Blitzing in",
  flash: "Head kicks and spinning", clinch: "Clinch knees", teep: "Teeps", read: "Reading the opponent", mix: "Mixing it up",
  chain: "Chain wrestling", shot: "Explosive shots", fence: "Fence work", scramble: "Scrambles", gnp: "Ground and pound",
  pass: "Passing", ride: "Riding", hunt: "Submission hunting", hold: "Position first", getup: "Getting back up", guard: "Guard attacks", back: "Back takes", legs: "Leg locks", throw: "Throws", sprawl: "Sprawl",
  elbow: "Elbows", kick: "Roundhouse kicks", catch: "Catching kicks", inside: "Inside fighting", late: "Late pace",
  solve: "Solving the opponent", trap: "Setting traps", adapt: "Choosing the range", timing: "Timed takedowns", grips: "Grip fighting", score: "Playing the score",
  unread: "Hard to prepare for", rhythm: "Broken rhythm", taunt: "Getting in their head", straight: "The straight down the middle", kopunch: "Knockout counters",
  calf: "Calf kicks", early: "Fast start", finish: "Finishing the hurt", knee: "Knees up the middle", bodyTax: "Draining the body", kneeShot: "Knees on the shot",
  slam: "Slams", drain: "Draining shots", pull: "Pulling guard", throwSub: "Submission off the throw", crucifix: "The crucifix", upStrike: "Strikes off the back",
  pin: "Pinning on the fence", lock: "Body locks", iron: "A hardened body", wade: "Walking through kicks", stepIn: "Stepping in behind the kick",
  threat: "The takedown threat", roll: "The shoulder roll", brawl: "Swinging back", sweep: "Sweeps", weight: "Weight on top",
  frame: "Frames and stand-ups", pop: "Straight back up",
};

export type StyleGroup = "Boxing" | "Kickboxing" | "Muay Thai" | "Karate" | "Taekwondo" | "Sanda" | "MMA" | "Wrestling" | "Brazilian jiu-jitsu" | "Sambo" | "Judo" | "Striking";

/** The families in the order the picker shows them. */
export const STRIKE_GROUPS: StyleGroup[] = ["Boxing", "Kickboxing", "Muay Thai", "Karate", "Taekwondo", "Sanda", "MMA"];
export const WRESTLE_GROUPS: StyleGroup[] = ["Wrestling", "Judo", "MMA", "Striking"];
export const GRAPPLE_GROUPS: StyleGroup[] = ["Brazilian jiu-jitsu", "Sambo", "Judo", "Wrestling", "MMA", "Striking"];

export interface StyleDef {
  id: StyleId;
  kind: StyleKind;
  /** Where it sits in the picker: the discipline family. */
  group: StyleGroup;
  name: string;
  /** The discipline it comes from. */
  from: string;
  /** Backgrounds that produce it. */
  arts: BaseArt[];
  desc: string;
  /** What it looks like in a fight, in plain words. */
  how: string[];
  /** The attributes it is built on: how well a fighter fits it, and what coaching it trains. */
  keys: AttrKey[];
  /** Signature techniques; style coaching drills them too. */
  tech: TechId[];
  plan: PlanStyle;
  t: Partial<Traits>;
}

const D = (d: StyleDef) => d;

/** The thinking traits: what makes a style a Fight IQ style. */
export const IQ_TRAITS = ["solve", "trap", "adapt", "timing", "grips", "score"] as const;

/** A thinking style: built on reading the opponent more than on the body (the Fight IQ styles). */
export function thinkingStyle(id: StyleId): boolean {
  const t = FIGHT_STYLES[id]?.t ?? {};
  return IQ_TRAITS.reduce((a, k) => a + (t[k] ?? 0), 0) >= 0.6;
}

export const FIGHT_STYLES: Record<StyleId, StyleDef> = {
  // ---------- striking ----------
  outBoxer: D({
    id: "outBoxer", kind: "strike", group: "Boxing", name: "Technical boxer", from: "Boxing", arts: ["boxing", "mma", "karate"],
    desc: "Jab, footwork and defence: wins rounds on the outside and makes opponents miss.",
    how: ["Leads with an educated jab", "Head movement and angles: hard to hit clean", "Decides where the fight happens"],
    keys: ["boxing", "footwork", "strikeDef", "speed", "fightIQ"], tech: ["jab", "checkHook", "counterRight"], plan: "boxer",
    t: { jab: 0.7, headMove: 0.55, range: 0.5, read: 0.3 },
  }),
  pressure: D({
    id: "pressure", kind: "strike", group: "Boxing", name: "Pressure fighter", from: "Boxing", arts: ["boxing", "kickboxing", "brawler", "mma"],
    desc: "Walks opponents down, cuts off the cage and breaks them with volume and body shots.",
    how: ["Cuts off the cage", "Long combinations, high pace", "Invests in the body early"],
    keys: ["aggression", "workRate", "cardio", "boxing", "chin"], tech: ["liverShot", "uppercut", "jab"], plan: "pressure",
    t: { cage: 0.7, volume: 0.4, body: 0.4, inside: 0.2 },
  }),
  counter: D({
    id: "counter", kind: "strike", group: "Boxing", name: "Counter-puncher", from: "Boxing", arts: ["boxing", "karate", "kickboxing"],
    desc: "Patient and precise: lets the opponent lead, makes them miss and punishes every entry.",
    how: ["Waits for the opponent to commit", "Counters hard on the miss", "Reads patterns quickly"],
    keys: ["counters", "strikeDef", "speed", "fightIQ", "composure"], tech: ["counterRight", "checkHook"], plan: "counter",
    t: { counter: 0.85, headMove: 0.25, read: 0.4 },
  }),
  slugger: D({
    id: "slugger", kind: "strike", group: "Boxing", name: "Power puncher", from: "Boxing", arts: ["boxing", "brawler", "wrestling"],
    desc: "Every punch thrown to hurt: fewer shots, but any one of them can end it.",
    how: ["Loads up on power shots", "A knockout threat in every exchange", "Gives up some accuracy for it"],
    keys: ["power", "boxing", "chin", "aggression"], tech: ["overhand", "uppercut"], plan: "brawler",
    t: { power: 0.85, inside: 0.15 },
  }),
  dutch: D({
    id: "dutch", kind: "strike", group: "Kickboxing", name: "Dutch kickboxer", from: "Kickboxing", arts: ["kickboxing", "muaythai"],
    desc: "Punching combinations that finish with a hard low kick, thrown going forward.",
    how: ["Every combination ends with a low kick", "Chops the legs round after round", "Comes forward behind the hands"],
    keys: ["kicks", "boxing", "workRate", "power"], tech: ["legKick", "liverShot", "bodyKick"], plan: "kickboxer",
    t: { lowKick: 0.85, volume: 0.25, cage: 0.25, inside: 0.2 },
  }),
  point: D({
    id: "point", kind: "strike", group: "Karate", name: "Point fighter", from: "Karate", arts: ["karate", "taekwondo"],
    desc: "Bladed stance and long range: blitzes in, scores and is gone before the answer comes.",
    how: ["Fights from the end of the range", "Blitzes in and out", "Hard to pin down and hard to read"],
    keys: ["footwork", "speed", "kicks", "counters"], tech: ["superman", "switchKick", "counterRight"], plan: "outfighter",
    t: { blitz: 0.75, range: 0.6, mix: 0.4, counter: 0.3 },
  }),
  flash: D({
    id: "flash", kind: "strike", group: "Taekwondo", name: "Flash kicker", from: "Taekwondo", arts: ["taekwondo", "kickboxing"],
    desc: "Spinning attacks and head kicks from every angle, and feints to set them up: the knee comes up for the body and the kick lands high.",
    how: ["Head kicks and spinning attacks", "Feints with the knee to find the guard", "Uncomfortable in the clinch"],
    keys: ["kicks", "speed", "footwork", "fightIQ"], tech: ["headKick", "spinningBackKick", "questionMark", "switchKick"], plan: "kickboxer",
    t: { flash: 1, mix: 0.6, range: 0.4, solve: 0.15 },
  }),
  khao: D({
    id: "khao", kind: "strike", group: "Muay Thai", name: "Muay Khao (knee fighter)", from: "Muay Thai", arts: ["muaythai"],
    desc: "Grabs the plum and knees the body and the head: breaks opponents in the clinch.",
    how: ["Seeks the plum clinch", "Knees and elbows in close", "Wears opponents down on the fence"],
    keys: ["clinchStrikes", "clinchControl", "strength", "cardio"], tech: ["plumKnees", "elbows"], plan: "muaythai",
    t: { clinch: 0.8, body: 0.2, inside: 0.15 },
  }),
  adaptive: D({
    id: "adaptive", kind: "strike", group: "Boxing", name: "Adaptive boxer", from: "Boxing", arts: ["boxing", "mma", "kickboxing"],
    desc: "Petr Yan's way: measures in the first round, then works the opponent out, and lands more every round as the habits give themselves away.",
    how: ["Measures early, then solves the opponent", "Its reads and its accuracy grow every round", "Sharper in round three than in round one"],
    keys: ["fightIQ", "boxing", "composure", "counters"], tech: ["jab", "counterRight", "liverShot"], plan: "boxer",
    t: { solve: 0.9, read: 0.45, counter: 0.25, body: 0.2 },
  }),
  femur: D({
    id: "femur", kind: "strike", group: "Muay Thai", name: "Muay Femur (technician)", from: "Muay Thai", arts: ["muaythai", "kickboxing"],
    desc: "Timing and balance: the teep keeps anyone walking forward on the end of the leg, kicks go to every level and the counters come off the catch.",
    how: ["Teeps everyone who walks forward", "Kicks to every level, with timing", "Checks kicks and counters"],
    keys: ["kicks", "footwork", "counters", "fightIQ"], tech: ["teep", "bodyKick", "checkKicks", "legKick"], plan: "muaythai",
    t: { teep: 0.9, counter: 0.35, read: 0.45, lowKick: 0.3, catch: 0.25, range: 0.2 },
  }),
  volume: D({
    id: "volume", kind: "strike", group: "MMA", name: "Volume striker", from: "MMA", arts: ["mma", "kickboxing", "boxing"],
    desc: "Constant output to every level: wins rounds on numbers and never lets the opponent settle.",
    how: ["Very high output", "Mixes head, body and legs", "Wins rounds on volume"],
    keys: ["workRate", "cardio", "boxing", "kicks"], tech: ["jab", "calfKick", "bodyKick"], plan: "pressure",
    t: { volume: 1.15, mix: 0.4 },
  }),
  brawler: D({
    id: "brawler", kind: "strike", group: "MMA", name: "Brawler", from: "Street fighting", arts: ["brawler"],
    desc: "Wild, durable and hard to discourage: hit one clean and it swings straight back, shot for shot, and dares the opponent to stay.",
    how: ["Takes one and swings straight back", "Shakes off shots that hurt others", "Defence is an afterthought"],
    keys: ["power", "chin", "heart", "aggression"], tech: ["overhand"], plan: "brawler",
    t: { brawl: 0.8, power: 0.5, inside: 0.3, cage: 0.2, volume: 0.1 },
  }),
  rangePocket: D({
    id: "rangePocket", kind: "strike", group: "Kickboxing", name: "Range-and-pocket striker", from: "Kickboxing", arts: ["kickboxing", "karate", "mma"],
    desc: "Kicks from the outside to find the distance, then steps into the pocket behind the kick and boxes before the opponent has reset.",
    how: ["Kicks to set the range", "Steps in behind the kick with the hands", "Most dangerous as the distance closes"],
    keys: ["kicks", "boxing", "footwork", "speed"], tech: ["switchKick", "checkHook", "uppercut"], plan: "kickboxer",
    t: { stepIn: 0.9, kick: 0.5, inside: 0.35 },
  }),
  feint: D({
    id: "feint", kind: "strike", group: "MMA", name: "Feint-and-strike", from: "MMA", arts: ["mma", "wrestling", "kickboxing"],
    desc: "Sells the takedown with every level change, then punches over the top when the hands drop to defend it.",
    how: ["Level-change feints", "Punches over the defended shot", "Reads the reaction, then commits"],
    keys: ["fightIQ", "power", "speed", "takedowns"], tech: ["overhand", "superman", "doubleLeg"], plan: "wrestleboxer",
    t: { mix: 0.5, power: 0.5, blitz: 0.45, read: 0.2, counter: 0.1 },
  }),
  late: D({
    id: "late", kind: "strike", group: "MMA", name: "Late starter", from: "MMA", arts: ["boxing", "mma", "wrestling"],
    desc: "Spends the first round reading and saving energy, then turns the pace up round after round.",
    how: ["A quiet first round, all reading", "The pace climbs every round", "Strongest when the opponent is tiring"],
    keys: ["cardio", "fightIQ", "recovery", "workRate"], tech: ["jab", "liverShot"], plan: "balanced",
    t: { late: 0.9, read: 0.35, volume: 0.25, headMove: 0.15 },
  }),
  bodySnatcher: D({
    id: "bodySnatcher", kind: "strike", group: "Boxing", name: "Body-snatcher", from: "Boxing", arts: ["boxing", "muaythai", "kickboxing", "mma"],
    desc: "A boxer who goes to the body early and often: a hurt body throws less and moves less, and the head opens up when the hands drop to cover the ribs.",
    how: ["Hooks to the body from the start", "Body damage takes the opponent's output away", "Gets better as the fight goes on"],
    keys: ["boxing", "power", "workRate", "cardio"], tech: ["liverShot", "uppercut", "checkHook"], plan: "pressure",
    t: { body: 0.7, bodyTax: 0.8, inside: 0.3 },
  }),
  shell: D({
    id: "shell", kind: "strike", group: "Boxing", name: "Shoulder-roll defender", from: "Boxing", arts: ["boxing", "mma"],
    desc: "Rolls punches off the lead shoulder and fires the straight back down the middle: even the ones that land glance, and a miss is answered. Little interest in leading, and the raised shoulder leaves the ribs open.",
    how: ["Punches to the head glance off the shoulder", "Answers a miss with the straight down the middle", "Leads little; the body is there to hit"],
    keys: ["strikeDef", "counters", "fightIQ", "speed"], tech: ["counterRight", "checkHook", "jab"], plan: "counter",
    t: { roll: 0.8, counter: 0.3, headMove: 0.2, read: 0.1 },
  }),
  basic: D({
    id: "basic", kind: "strike", group: "MMA", name: "Functional striker", from: "MMA", arts: ["wrestling", "greco", "sambo", "judo", "bjj"],
    desc: "Enough on the feet to get to the grappling: a jab, a right hand and a level change behind them.",
    how: ["Strikes to set up the takedown", "Simple, safe combinations"],
    keys: ["boxing", "aggression"], tech: ["jab", "overhand"], plan: "wrestleboxer",
    t: { jab: 0.25 },
  }),

  peekaboo: D({
    id: "peekaboo", kind: "strike", group: "Boxing", name: "Peek-a-boo", from: "Boxing", arts: ["boxing", "brawler"],
    desc: "High guard, constant head movement and explosive hooks: slips inside and does the damage in the pocket.",
    how: ["Bobs and weaves behind a high guard", "Explodes inside with hooks and uppercuts", "Hard to hit clean, dangerous up close"],
    keys: ["strikeDef", "speed", "power", "boxing"], tech: ["checkHook", "uppercut", "liverShot"], plan: "pressure",
    t: { headMove: 0.6, power: 0.4, cage: 0.35, counter: 0.2, inside: 0.4 },
  }),
  boxerPuncher: D({
    id: "boxerPuncher", kind: "strike", group: "Boxing", name: "Boxer-puncher", from: "Boxing", arts: ["boxing", "mma", "kickboxing"],
    desc: "The complete boxer: a sharp jab to set the range, and the power to end it when the opening comes.",
    how: ["Jabs to set up the right hand", "Sits down on the power shots", "Comfortable at any range"],
    keys: ["boxing", "power", "footwork", "fightIQ"], tech: ["jab", "counterRight", "checkHook"], plan: "boxer",
    t: { jab: 0.45, power: 0.45, counter: 0.3, range: 0.2, inside: 0.15 },
  }),
  k1: D({
    id: "k1", kind: "strike", group: "Kickboxing", name: "K-1 kickboxer", from: "Kickboxing", arts: ["kickboxing", "karate", "muaythai"],
    desc: "Punch-kick combinations, and the knee up the middle in the pocket: a fighter who ducks in or dips the head meets it.",
    how: ["Punch-kick combinations in the pocket", "Straight knees up the middle", "Punishes a fighter who ducks in"],
    keys: ["kicks", "boxing", "speed", "clinchStrikes"], tech: ["legKick", "liverShot", "flyingKnee", "headKick"], plan: "kickboxer",
    t: { volume: 0.4, knee: 0.75, kick: 0.25, lowKick: 0.2, inside: 0.2 },
  }),
  sniper: D({
    id: "sniper", kind: "strike", group: "Kickboxing", name: "Leg-kick sniper", from: "Kickboxing", arts: ["kickboxing", "muaythai", "mma"],
    desc: "Stays at the end of the range and chops the calf and the thigh until the opponent can't stand on that leg.",
    how: ["Calf kicks from the outside", "Takes the lead leg away", "Gone before the counter comes"],
    keys: ["kicks", "footwork", "speed", "fightIQ"], tech: ["calfKick", "legKick", "checkKicks"], plan: "outfighter",
    t: { lowKick: 0.95, range: 0.45, counter: 0.15 },
  }),
  tae: D({
    id: "tae", kind: "strike", group: "Muay Thai", name: "Muay Tae (kicker)", from: "Muay Thai", arts: ["muaythai", "kickboxing"],
    desc: "The kicker: heavy roundhouse kicks to the body, the head and the legs, thrown through with the whole hip.",
    how: ["Roundhouse kicks to every level", "Kicks hard enough to break the guard", "Teeps to keep the distance"],
    keys: ["kicks", "power", "cardio", "footwork"], tech: ["bodyKick", "headKick", "legKick", "teep"], plan: "muaythai",
    t: { kick: 0.85, lowKick: 0.3, teep: 0.3, range: 0.15 },
  }),
  mat: D({
    id: "mat", kind: "strike", group: "Muay Thai", name: "Muay Mat (puncher)", from: "Muay Thai", arts: ["muaythai", "boxing"],
    desc: "The puncher: takes the kick on the arms, walks in behind it and answers with heavy hands, hooks and overhands, with a low kick to close the combination.",
    how: ["Takes kicks on the guard and walks through them", "Every kick thrown at it brings the hands back", "Heavy hooks, and a low kick to finish"],
    keys: ["boxing", "power", "chin", "aggression"], tech: ["overhand", "checkHook", "legKick", "uppercut"], plan: "pressure",
    t: { wade: 0.85, power: 0.65, inside: 0.3, lowKick: 0.3 },
  }),
  sok: D({
    id: "sok", kind: "strike", group: "Muay Thai", name: "Muay Sok (elbow fighter)", from: "Muay Thai", arts: ["muaythai"],
    desc: "The elbow fighter: closes the distance and slices with elbows from every angle, in the pocket and the clinch. Opens cuts.",
    how: ["Elbows from every angle", "Cuts opponents open", "Lives in the pocket and the clinch"],
    keys: ["clinchStrikes", "aggression", "footwork", "strength"], tech: ["elbows", "plumKnees"], plan: "muaythai",
    t: { elbow: 0.95, clinch: 0.4, cage: 0.3 },
  }),
  bouk: D({
    id: "bouk", kind: "strike", group: "Muay Thai", name: "Muay Bouk (aggressor)", from: "Muay Thai", arts: ["muaythai"],
    desc: "The aggressor: marches forward, takes a shot to give one and drags the fight into a war against the fence and in the clinch.",
    how: ["Always walking forward", "Trades to land the heavier shot", "Knees and punches against the fence"],
    keys: ["aggression", "chin", "cardio", "power"], tech: ["plumKnees", "legKick", "overhand"], plan: "pressure",
    t: { cage: 0.7, power: 0.3, clinch: 0.3, volume: 0.2, inside: 0.3 },
  }),
  lak: D({
    id: "lak", kind: "strike", group: "Muay Thai", name: "Muay Lak (the wall)", from: "Muay Thai", arts: ["muaythai", "kickboxing"],
    desc: "The solid one: patient, balanced and hard to hurt. Takes the opponent's best, catches the kicks and sweeps, and fires back.",
    how: ["Patient and composed", "Catches kicks and sweeps the standing leg", "Counters after absorbing"],
    keys: ["chin", "composure", "counters", "toughness"], tech: ["checkKicks", "teep", "counterRight"], plan: "counter",
    t: { counter: 0.55, catch: 0.5, read: 0.35, teep: 0.2 },
  }),
  nakmuay: D({
    id: "nakmuay", kind: "strike", group: "Muay Thai", name: "Complete nak muay", from: "Muay Thai", arts: ["muaythai"],
    desc: "Carlos Prates' way: all eight limbs, at every range. Low kicks and body kicks outside, punches and knees up the middle in the pocket, elbows and the plum in close. Nowhere is safe.",
    how: ["Every weapon at every range", "Low kicks and body kicks outside", "Knees up the middle, elbows and the plum in close"],
    keys: ["kicks", "clinchStrikes", "power", "boxing"], tech: ["legKick", "bodyKick", "elbows", "plumKnees"], plan: "muaythai",
    t: { lowKick: 0.35, kick: 0.3, elbow: 0.4, knee: 0.35, clinch: 0.35, mix: 0.3, power: 0.2, body: 0.2 },
  }),
  kyokushin: D({
    id: "kyokushin", kind: "strike", group: "Karate", name: "Kyokushin (full contact)", from: "Karate", arts: ["karate", "kickboxing"],
    desc: "Full-contact karate, where the face can't be punched: the fists hammer the body, the low kicks come in close, the high kick comes when the hands drop, and the body is hardened to take the same back.",
    how: ["Body punches and low kicks in close", "The high kick when the hands drop", "A body and legs hardened to take the same back"],
    keys: ["kicks", "boxing", "toughness", "cardio"], tech: ["liverShot", "legKick", "bodyKick"], plan: "kickboxer",
    t: { iron: 0.95, lowKick: 0.6, kick: 0.35, body: 0.4, inside: 0.35 },
  }),
  longShort: D({
    id: "longShort", kind: "strike", group: "Kickboxing", name: "Long-and-short kickboxer", from: "Kickboxing", arts: ["kickboxing", "mma", "karate"],
    desc: "Ian Machado Garry's way: kicks and the jab at long range, short combinations to meet the one who closes, and after every round the fight goes to the range that has been paying.",
    how: ["Kicks and jabs at range", "Meets an opponent who closes with the first punch", "Counts what's landing, and takes the fight there"],
    keys: ["fightIQ", "kicks", "boxing", "footwork"], tech: ["jab", "bodyKick", "counterRight"], plan: "kickboxer",
    t: { adapt: 0.9, range: 0.45, solve: 0.35, kick: 0.3, inside: 0.15 },
  }),
  distance: D({
    id: "distance", kind: "strike", group: "Karate", name: "Distance tactician", from: "Karate", arts: ["karate", "kickboxing", "taekwondo"],
    desc: "Lyoto Machida's and Stephen Thompson's way: a step outside the reach, the opponent drawn in, and the straight punch or the kick waiting for them.",
    how: ["Just out of reach", "Draws the opponent in and counters", "Hard to hit cleanly"],
    keys: ["fightIQ", "footwork", "counters", "speed"], tech: ["counterRight", "bodyKick", "headKick"], plan: "outfighter",
    t: { trap: 0.75, range: 0.45, counter: 0.3, solve: 0.3, blitz: 0.15 },
  }),
  sanda: D({
    id: "sanda", kind: "strike", group: "Sanda", name: "Sanda (kick, catch, throw)", from: "Sanda", arts: ["kickboxing"],
    desc: "Chinese kickboxing: kicks and punches from range, and patience: waits for the kick, catches it and decides, the throw or the counter while the leg is held.",
    how: ["Kicks and punches from range", "Catches kicks, then throws or counters", "Punishes the same kick twice"],
    keys: ["kicks", "speed", "clinchControl", "fightIQ"], tech: ["bodyKick", "judoThrow", "trip"], plan: "kickboxer",
    t: { catch: 0.8, kick: 0.25, throw: 0.4, trap: 0.3, range: 0.2 },
  }),

  unorthodox: D({
    id: "unorthodox", kind: "strike", group: "MMA", name: "Unorthodox striker", from: "MMA", arts: ["mma", "kickboxing", "taekwondo", "brawler"],
    desc: "Tony Ferguson's way: spinning elbows, front kicks to the knee and attacks from angles nobody drills for. The opponent's film study and camp come to less, and the reads build slower. It costs a lot of gas.",
    how: ["Spinning elbows and odd angles", "Hard to prepare for and hard to read", "Burns more energy than it should"],
    keys: ["cardio", "workRate", "kicks", "clinchStrikes"], tech: ["elbows", "spinningBackfist", "spinningBackKick"], plan: "pressure",
    t: { unread: 0.85, flash: 0.35, elbow: 0.3, mix: 0.3, volume: 0.2 },
  }),
  rhythm: D({
    id: "rhythm", kind: "strike", group: "MMA", name: "Broken-rhythm striker", from: "MMA", arts: ["mma", "karate", "kickboxing", "boxing"],
    desc: "Sean O'Malley's way: stutter steps, hitches and pauses, never the same beat twice. The opponent's counters come at the wrong moment.",
    how: ["Stutter steps and pauses", "The counters miss the timing", "Hard to time, easy to rush"],
    keys: ["speed", "footwork", "fightIQ", "boxing"], tech: ["jab", "counterRight", "switchKick"], plan: "outfighter",
    t: { rhythm: 0.85, range: 0.35, mix: 0.2, flash: 0.15 },
  }),
  showman: D({
    id: "showman", kind: "strike", group: "MMA", name: "Showman", from: "MMA", arts: ["boxing", "muaythai", "brawler", "mma"],
    desc: "Nick Diaz's and Anderson Silva's way: hands down, talking, inviting the exchange. The opponent's composure goes and the attacks get reckless. A win sells, and it eats more clean shots than it needs to.",
    how: ["Taunts and drops the hands", "Draws reckless attacks into the counter", "Wins bring more hype"],
    keys: ["composure", "strikeDef", "counters", "heart"], tech: ["jab", "checkHook", "counterRight"], plan: "counter",
    t: { taunt: 0.85, headMove: 0.3, counter: 0.3, volume: 0.15 },
  }),
  straight: D({
    id: "straight", kind: "strike", group: "Boxing", name: "Straight-shot sniper", from: "Boxing", arts: ["boxing", "karate", "mma", "kickboxing"],
    desc: "Conor McGregor's left hand, or an orthodox fighter's right: wins the fight for the lead foot and fires the straight down the middle first. Against the opposite stance it's twice as dangerous.",
    how: ["Wins the lead-foot battle", "The straight down the middle, thrown first", "Deadliest against the opposite stance"],
    keys: ["boxing", "speed", "power", "footwork"], tech: ["counterRight", "jab"], plan: "outfighter",
    t: { straight: 0.85, range: 0.35, jab: 0.3, counter: 0.1 },
  }),
  powerCounter: D({
    id: "powerCounter", kind: "strike", group: "Kickboxing", name: "Power counter-striker", from: "Kickboxing", arts: ["kickboxing", "boxing", "muaythai"],
    desc: "Alex Pereira's way: lets the opponent lead and waits for one counter, the left hook, with knockout power behind it. It throws little, so it can lose rounds it isn't finishing.",
    how: ["Waits for the opponent to lead", "One counter, thrown to end it", "Can lose rounds on output"],
    keys: ["power", "counters", "composure", "chin"], tech: ["checkHook", "counterRight", "legKick"], plan: "counter",
    t: { kopunch: 0.85, counter: 0.45, read: 0.2 },
  }),
  calfPressure: D({
    id: "calfPressure", kind: "strike", group: "MMA", name: "Calf-kick pressure", from: "MMA", arts: ["mma", "wrestling", "kickboxing", "brawler"],
    desc: "Justin Gaethje's way: walks forward through the shots to land calf kicks. A hurt leg can't move off the fence, and the fights become wars.",
    how: ["Walks forward behind calf kicks", "Takes the opponent's movement away", "Damage both ways: a war"],
    keys: ["kicks", "chin", "aggression", "power"], tech: ["calfKick", "legKick", "overhand"], plan: "pressure",
    t: { calf: 0.85, cage: 0.4, lowKick: 0.35, power: 0.15 },
  }),
  fastStart: D({
    id: "fastStart", kind: "strike", group: "MMA", name: "Fast starter", from: "MMA", arts: ["mma", "boxing", "brawler", "kickboxing"],
    desc: "Everything in the first round: the pace, the power and the risks. Finishes early or fades. The opposite of the late starter.",
    how: ["All-in in round one", "Power and pace early", "Fades if it doesn't finish"],
    keys: ["aggression", "power", "speed", "workRate"], tech: ["overhand", "jab", "uppercut"], plan: "pressure",
    t: { early: 0.9, volume: 0.25, power: 0.25, blitz: 0.15 },
  }),
  finisher: D({
    id: "finisher", kind: "strike", group: "MMA", name: "Knockdown finisher", from: "MMA", arts: ["mma", "brawler", "boxing", "wrestling"],
    desc: "The killer instinct: a hurt opponent is finished, fast, standing or on the ground, in any round.",
    how: ["Swarms a hurt opponent", "Follows them to the mat", "Rarely lets one off the hook"],
    keys: ["aggression", "power", "groundStrikes", "speed"], tech: ["overhand", "gnp", "uppercut"], plan: "brawler",
    t: { finish: 0.9, power: 0.3, cage: 0.2 },
  }),

  // ---------- wrestling: getting it down, and keeping it there ----------
  chain: D({
    id: "chain", kind: "wrestle", group: "Wrestling", name: "Chain wrestler", from: "Collegiate wrestling", arts: ["wrestling", "mma"],
    desc: "Single into double into a trip: never stops chaining attempts until the takedown comes, then rides and hunts the back.",
    how: ["Chains shot after shot", "Rides and takes the back on top", "A gas tank built for it"],
    keys: ["takedowns", "scrambles", "cardio", "topControl"], tech: ["singleLeg", "doubleLeg", "legRide", "backTake"], plan: "grinder",
    t: { chain: 0.95, ride: 0.3, back: 0.15 },
  }),
  blast: D({
    id: "blast", kind: "wrestle", group: "Wrestling", name: "Power wrestler", from: "Freestyle wrestling", arts: ["wrestling", "sambo", "mma"],
    desc: "Explosive level changes from open space: the double leg that comes out of nowhere, and heavy on top after it.",
    how: ["Explosive doubles from range", "Times the shot under the punches", "Heavy on top after"],
    keys: ["takedowns", "speed", "strength"], tech: ["doubleLeg", "sprawl"], plan: "wrestleboxer",
    t: { shot: 0.85, gnp: 0.2, ride: 0.15 },
  }),
  grinder: D({
    id: "grinder", kind: "wrestle", group: "Wrestling", name: "Cage grinder", from: "Greco-Roman wrestling", arts: ["greco", "wrestling", "judo"],
    desc: "Pins opponents on the fence and never rests there: head under the chin, short shots, knees to the thighs, and the trip when they fight to get off it. Wins the minutes, and empties the tank.",
    how: ["Holds the fence and works there, minute after minute", "Being held there costs the opponent's gas tank", "Trips and drags when they push off"],
    keys: ["clinchControl", "strength", "cardio", "takedowns"], tech: ["bodyLock", "cageWrestling", "trip"], plan: "grinder",
    t: { pin: 0.8, fence: 0.6, cage: 0.35, ride: 0.15 },
  }),
  scrambler: D({
    id: "scrambler", kind: "wrestle", group: "MMA", name: "Scrambler", from: "MMA", arts: ["mma", "wrestling", "bjj"],
    desc: "Never settles on the bottom: wins the scramble, takes the back or gets up.",
    how: ["Gets back up fast", "Wins scrambles", "Turns defence into back takes"],
    keys: ["scrambles", "bottomGame", "speed", "cardio"], tech: ["wallWalk", "backTake"], plan: "balanced",
    t: { scramble: 0.85, back: 0.3 },
  }),
  pounder: D({
    id: "pounder", kind: "wrestle", group: "Wrestling", name: "Ground-and-pounder", from: "Wrestling", arts: ["wrestling", "sambo", "brawler"],
    desc: "Takes it down to hurt: posture, elbows and punches from the top until the referee steps in.",
    how: ["Heavy ground and pound", "Postures up in the guard", "Hunts the finish from on top"],
    keys: ["groundStrikes", "topControl", "power", "strength"], tech: ["gnp", "elbows"], plan: "wrestleboxer",
    t: { gnp: 0.9, ride: 0.2 },
  }),
  timing: D({
    id: "timing", kind: "wrestle", group: "Wrestling", name: "Timing wrestler", from: "Wrestling", arts: ["wrestling", "mma", "karate", "kickboxing"],
    desc: "Georges St-Pierre's way: waits for the punch and goes in under it, so the shot rarely misses and never wastes the legs.",
    how: ["Shoots under the opponent's punches", "Rarely misses, rarely tires", "Few shots out of nothing: it waits for the hands to come"],
    keys: ["fightIQ", "takedowns", "speed", "tdd"], tech: ["doubleLeg", "singleLeg", "jab"], plan: "wrestleboxer",
    t: { timing: 0.9, solve: 0.3, sprawl: 0.25, shot: 0.15 },
  }),
  grips: D({
    id: "grips", kind: "wrestle", group: "Judo", name: "Grip-fighting tactician", from: "Judo", arts: ["judo", "sambo", "greco"],
    desc: "Wins the grips before anything else: its own throws come off, and the opponent's knees and takedowns in the clinch go nowhere.",
    how: ["Wins the grip fight first", "Throws when the grips are right", "Kills the opponent's clinch game"],
    keys: ["fightIQ", "clinchControl", "takedowns", "strength"], tech: ["judoThrow", "trip", "bodyLock"], plan: "grinder",
    t: { grips: 0.9, throw: 0.45, solve: 0.25 },
  }),
  thrower: D({
    id: "thrower", kind: "wrestle", group: "Judo", name: "Thrower", from: "Judo", arts: ["judo", "sambo", "greco"],
    desc: "Trips and hip tosses from the clinch that land straight in side control.",
    how: ["Throws from the clinch", "Lands in dominant positions", "Strong grips and balance"],
    keys: ["clinchControl", "strength", "takedowns"], tech: ["judoThrow", "trip"], plan: "grappler",
    t: { throw: 0.9, fence: 0.2 },
  }),
  rider: D({
    id: "rider", kind: "wrestle", group: "Wrestling", name: "Top-control rider", from: "Wrestling", arts: ["wrestling", "sambo", "mma"],
    desc: "The Dagestani way: takes it down, rides the hips, mat-returns every escape and wears the opponent out on top until something gives.",
    how: ["Rides the hips and mat-returns every escape", "Smothering pressure on top", "Ground and pound to break the will"],
    keys: ["topControl", "takedowns", "strength", "cardio"], tech: ["legRide", "singleLeg", "gnp", "cageWrestling"], plan: "grinder",
    t: { ride: 0.85, chain: 0.45, gnp: 0.25, fence: 0.15 },
  }),
  bodyLock: D({
    id: "bodyLock", kind: "wrestle", group: "Wrestling", name: "Body-lock wrestler", from: "Greco-Roman wrestling", arts: ["greco", "wrestling", "judo", "mma"],
    desc: "Gets inside, locks the hands around the waist and trips, lifts or drags it down, anywhere in the cage: the takedown that needs no shot. Stopped once, the hands stay locked for another, and the landing is often the back.",
    how: ["Locks the hands on the waist: no shot, no fence needed", "Stopped, it goes again before the grip is broken", "Often lands past the guard, or on the back"],
    keys: ["clinchControl", "takedowns", "strength", "topControl"], tech: ["cageWrestling", "singleLeg", "legRide"], plan: "grinder",
    t: { lock: 0.75, throw: 0.25, fence: 0.2, ride: 0.2 },
  }),
  wrestleBoxer: D({
    id: "wrestleBoxer", kind: "wrestle", group: "Wrestling", name: "Wrestle-boxer", from: "Wrestling", arts: ["wrestling", "mma"],
    desc: "The threat of the takedown makes the hands work: an opponent ready for the shot is late to the punch, latest of all right after one, and nobody takes this fighter down either.",
    how: ["The shot is in the opponent's head: the punches land", "Shows the takedown, then goes over the top", "Stuffs takedowns and stays up"],
    keys: ["takedowns", "tdd", "boxing", "speed"], tech: ["doubleLeg", "sprawl", "overhand"], plan: "wrestleboxer",
    t: { threat: 0.8, shot: 0.35, sprawl: 0.35 },
  }),
  clincher: D({
    id: "clincher", kind: "wrestle", group: "Wrestling", name: "Dirty boxer (clinch)", from: "Greco-Roman wrestling", arts: ["greco", "wrestling"],
    desc: "Ties up, pins the opponent on the fence and punches, elbows and knees from the underhooks: the clinch as a weapon, not a rest.",
    how: ["Underhooks and the fence", "Short punches, elbows and knees inside", "Trips when the opponent pushes back"],
    keys: ["clinchControl", "clinchStrikes", "strength", "cardio"], tech: ["cageWrestling", "elbows", "trip"], plan: "grinder",
    t: { fence: 0.55, clinch: 0.45, elbow: 0.2, inside: 0.35 },
  }),
  functional: D({
    id: "functional", kind: "wrestle", group: "MMA", name: "Functional wrestler", from: "MMA", arts: ["mma", "bjj", "judo"],
    desc: "Solid MMA wrestling without a speciality: a single leg when it's there, a sprawl when it isn't, and back to the feet.",
    how: ["Takes the takedown when it's open", "Defends well enough", "Nothing special to plan around"],
    keys: ["takedowns", "tdd", "scrambles"], tech: ["singleLeg", "sprawl"], plan: "balanced",
    t: { chain: 0.22, sprawl: 0.4, scramble: 0.35 },
  }),
  frontHead: D({
    id: "frontHead", kind: "wrestle", group: "Wrestling", name: "Front-headlock wrestler", from: "Wrestling", arts: ["wrestling", "mma", "bjj"],
    desc: "Waits for the shot, snaps the head down and goes around to the back, or chokes.",
    how: ["Snaps down every shot", "Spins behind from the front headlock", "Punishes a fighter who shoots with the head low"],
    keys: ["tdd", "scrambles", "strength", "subs"], tech: ["sprawl", "guillotine", "darce", "backTake"], plan: "grappler",
    t: { sprawl: 0.55, scramble: 0.5, back: 0.35, hunt: 0.15 },
  }),
  pacePusher: D({
    id: "pacePusher", kind: "wrestle", group: "Wrestling", name: "Pace-pusher", from: "Wrestling", arts: ["wrestling", "mma", "sambo"],
    desc: "Merab Dvalishvili's way: shot after shot, round after round, the pace climbing. Even the stuffed shots cost the opponent, and by the third round there's nothing left to stop them with.",
    how: ["Constant shots and re-shots, all fight", "Every stuffed shot still drains the opponent", "Stronger every round"],
    keys: ["cardio", "takedowns", "workRate", "strength"], tech: ["doubleLeg", "singleLeg", "cageWrestling"], plan: "grinder",
    t: { drain: 0.85, late: 0.35, chain: 0.15, shot: 0.15 },
  }),
  sprawl: D({
    id: "sprawl", kind: "wrestle", group: "Striking", name: "Sprawl-and-brawl", from: "Striking", arts: ["boxing", "kickboxing", "muaythai", "karate", "taekwondo", "brawler"],
    desc: "No interest in wrestling: sprawls on the shot, stays off the fence and keeps the fight standing.",
    how: ["Sprawls on every shot", "Stays off the fence", "Keeps the fight standing"],
    keys: ["tdd", "footwork", "strength", "scrambles"], tech: ["sprawl", "wallWalk"], plan: "balanced",
    t: { sprawl: 0.85, getup: 0.3 },
  }),

  kneeShot: D({
    id: "kneeShot", kind: "wrestle", group: "Striking", name: "Knee on the shot", from: "Muay Thai", arts: ["muaythai", "kickboxing", "karate", "boxing", "taekwondo", "brawler"],
    desc: "A striker's answer to wrestling: the knee waits for the level change. A shot from open space can end in a knockout.",
    how: ["Times the knee on the level change", "Open-space shots are costly", "Weak against fence wrestling"],
    keys: ["tdd", "clinchStrikes", "speed", "power"], tech: ["sprawl", "plumKnees", "flyingKnee"], plan: "balanced",
    t: { kneeShot: 0.85, sprawl: 0.4 },
  }),
  slam: D({
    id: "slam", kind: "wrestle", group: "Wrestling", name: "Slam artist", from: "Wrestling", arts: ["wrestling", "greco", "sambo", "mma"],
    desc: "Khamzat Chimaev's way: lifts and slams. Every takedown does damage and can stun, and every one costs a lot of gas.",
    how: ["Lifts and slams from the clinch and the shot", "Takedowns that hurt", "Expensive on the gas tank"],
    keys: ["strength", "takedowns", "clinchControl", "power"], tech: ["bodyLock", "doubleLeg", "gnp"], plan: "grinder",
    t: { slam: 0.85, fence: 0.3, shot: 0.2, gnp: 0.15 },
  }),

  escape: D({
    id: "escape", kind: "wrestle", group: "Wrestling", name: "Escape wrestler", from: "Collegiate wrestling", arts: ["wrestling", "mma", "bjj", "sambo"],
    desc: "Years on the bottom in college wrestling, where getting out scores: taken down, this fighter is already standing back up. Hips away, the hands peeled off the waist, and the takedown has bought nothing but the walk back to the middle.",
    how: ["Back on the feet before the takedown settles", "Peels the hands off the waist: the mat return doesn't come", "Wants up, never a submission from underneath"],
    keys: ["scrambles", "tdd", "strength", "cardio"], tech: ["wallWalk", "sprawl", "singleLeg"], plan: "balanced",
    t: { pop: 0.9, sprawl: 0.25 },
  }),

  // ---------- grappling: what they do on the mat ----------
  subHunter: D({
    id: "subHunter", kind: "grapple", group: "Brazilian jiu-jitsu", name: "Submission hunter", from: "Brazilian jiu-jitsu", arts: ["bjj", "mma", "judo"],
    desc: "Attacks a submission from everywhere: off the back, from the top, in the scramble. Gives up position to get the tap.",
    how: ["A submission attempt in every exchange", "Guillotines, chokes and arm locks from anywhere", "Scrambles into the back"],
    keys: ["subs", "scrambles", "bottomGame", "aggression"], tech: ["guillotine", "rnc", "armbar", "triangle"], plan: "submission",
    t: { hunt: 0.95, guard: 0.4, back: 0.35, scramble: 0.25 },
  }),
  guard: D({
    id: "guard", kind: "grapple", group: "Brazilian jiu-jitsu", name: "Guard player", from: "Brazilian jiu-jitsu", arts: ["bjj"],
    desc: "Dangerous off the back: triangles, armbars and sweeps the moment the opponent gets careless.",
    how: ["Attacks from the bottom", "Triangles, armbars and sweeps", "Happy to fight off the back"],
    keys: ["bottomGame", "subs", "scrambles"], tech: ["triangle", "armbar", "guillotine"], plan: "submission",
    t: { guard: 0.9, hunt: 0.4 },
  }),
  backTaker: D({
    id: "backTaker", kind: "grapple", group: "Brazilian jiu-jitsu", name: "Back-take specialist", from: "Brazilian jiu-jitsu", arts: ["bjj", "mma", "wrestling"],
    desc: "Every scramble ends the same way: hooks in, body triangle, an arm under the chin.",
    how: ["Takes the back in scrambles", "Body triangle and rear-naked choke", "Patient on top"],
    keys: ["scrambles", "subs", "passing"], tech: ["backTake", "bodyTriangle", "rnc"], plan: "submission",
    t: { back: 0.9, hunt: 0.35, scramble: 0.2 },
  }),
  legLocker: D({
    id: "legLocker", kind: "grapple", group: "Sambo", name: "Leg-locker", from: "Sambo", arts: ["sambo", "bjj"],
    desc: "Heel hooks and kneebars from scrambles and the guard: rare in MMA and very dangerous.",
    how: ["Dives on the legs", "Heel hooks from scrambles", "Risky: can give up position"],
    keys: ["subs", "scrambles", "bottomGame"], tech: ["heelHook"], plan: "submission",
    t: { legs: 1, guard: 0.3, hunt: 0.45 },
  }),
  passer: D({
    id: "passer", kind: "grapple", group: "Sambo", name: "Pressure passer", from: "Sambo", arts: ["sambo", "bjj", "judo"],
    desc: "Heavy hips on top: passes the guard, smothers and finishes with arm-triangles and kimuras.",
    how: ["Passes the guard with pressure", "Smothers on top", "Arm-triangles and kimuras"],
    keys: ["passing", "subs", "strength", "cardio"], tech: ["armTriangle", "kimura", "legRide"], plan: "grappler",
    t: { pass: 0.85, hunt: 0.3, gnp: 0.15 },
  }),
  catchWrestler: D({
    id: "catchWrestler", kind: "grapple", group: "Wrestling", name: "Catch wrestler", from: "Catch wrestling", arts: ["wrestling", "sambo"],
    desc: "Catch-as-catch-can: wrestles to the top, then hunts the neck and the legs from there: cranks, kimuras and heel hooks.",
    how: ["Wrestles to the top", "Kimuras and cranks from on top", "Heel hooks when the legs come up"],
    keys: ["subs", "passing", "topControl", "strength"], tech: ["kimura", "heelHook", "singleLeg"], plan: "grappler",
    t: { pass: 0.4, legs: 0.45, ride: 0.3, hunt: 0.35 },
  }),
  positional: D({
    id: "positional", kind: "grapple", group: "MMA", name: "Positional grappler", from: "MMA", arts: ["wrestling", "greco", "sambo", "mma", "judo"],
    desc: "Position before submission: takes the good spots, keeps them and wins the minutes there. Goes for the tap only when it is really there.",
    how: ["Advances position safely", "Rarely risks a position for a submission", "Takes the back and rides it out"],
    keys: ["topControl", "passing", "subDef", "fightIQ"], tech: ["legRide", "backTake", "bodyTriangle"], plan: "grinder",
    t: { hold: 0.95, pass: 0.45, ride: 0.4, back: 0.25 },
  }),
  sweeper: D({
    id: "sweeper", kind: "grapple", group: "Brazilian jiu-jitsu", name: "Half-guard sweeper", from: "Brazilian jiu-jitsu", arts: ["bjj", "judo", "sambo"],
    desc: "Fights from half guard: gets the underhook, comes up on a single leg and ends up on top.",
    how: ["Underhook from half guard", "Sweeps a fighter who lies on top waiting", "Comes up on top rather than standing up"],
    keys: ["bottomGame", "scrambles", "strength", "fightIQ"], tech: ["singleLeg", "kimura", "backTake"], plan: "grappler",
    t: { sweep: 0.85, guard: 0.25, scramble: 0.25 },
  }),
  guillotine: D({
    id: "guillotine", kind: "grapple", group: "Brazilian jiu-jitsu", name: "Front-choke hunter", from: "Brazilian jiu-jitsu", arts: ["bjj", "mma", "wrestling"],
    desc: "Wraps the neck on every shot and every scramble: guillotines, d'arces and arm-in chokes.",
    how: ["Jumps on the neck when the opponent shoots", "Chokes in the scramble", "A takedown can cost the fighter who takes it"],
    keys: ["subs", "tdd", "strength", "scrambles"], tech: ["guillotine", "darce", "armTriangle"], plan: "submission",
    t: { hunt: 0.5, sprawl: 0.3, scramble: 0.2 },
  }),
  elbows: D({
    id: "elbows", kind: "grapple", group: "MMA", name: "Ground elbows", from: "MMA", arts: ["wrestling", "mma", "sambo", "greco"],
    desc: "Holds half guard and guard on top and lands short elbows: cuts, damage and stoppages from the top.",
    how: ["Short elbows from half guard", "Holds the position while it hurts", "Cuts open what it can't finish"],
    keys: ["topControl", "groundStrikes", "power", "strength"], tech: ["gnp", "elbows", "legRide"], plan: "grinder",
    t: { gnp: 0.55, elbow: 0.4, hold: 0.4, pass: 0.15 },
  }),
  smother: D({
    id: "smother", kind: "grapple", group: "Brazilian jiu-jitsu", name: "Top-pressure smotherer", from: "Brazilian jiu-jitsu", arts: ["bjj", "wrestling", "sambo", "mma"],
    desc: "Sean Brady's way on the mat: once on top, the opponent stays there. Chest to chest, heavy hips, every escape shut down, and the arm-triangle when the arms come up.",
    how: ["The weight on top costs the opponent's breath, every second", "The more tired they are, the harder it is to get up", "Arm-triangles when the arms come up"],
    keys: ["topControl", "passing", "strength", "subs"], tech: ["armTriangle", "legRide", "bodyTriangle"], plan: "grinder",
    t: { weight: 0.85, hold: 0.4, ride: 0.35, pass: 0.35, hunt: 0.15 },
  }),
  strategic: D({
    id: "strategic", kind: "grapple", group: "Brazilian jiu-jitsu", name: "Strategic grappler", from: "Brazilian jiu-jitsu", arts: ["bjj", "sambo", "mma", "wrestling"],
    desc: "Islam Makhachev's way on the mat: attacks, holds or stands back up depending on the round and the scorecards, never a wasted minute.",
    how: ["Holds position when ahead", "Attacks the neck when behind", "Stands up when the mat isn't paying"],
    keys: ["fightIQ", "topControl", "subs", "bottomGame"], tech: ["backTake", "kimura", "armTriangle"], plan: "grappler",
    t: { score: 0.9, solve: 0.4, hold: 0.35, hunt: 0.3, getup: 0.25, pass: 0.2 },
  }),
  judoFinisher: D({
    id: "judoFinisher", kind: "grapple", group: "Judo", name: "Judo finisher", from: "Judo", arts: ["judo", "sambo", "bjj"],
    desc: "Throws into the submission: the armbar or the choke comes the moment the throw lands, before the opponent settles. If it misses, the position can go with it.",
    how: ["The submission right off the throw", "Armbars and chokes from the landing", "Can lose the position if it misses"],
    keys: ["subs", "clinchControl", "takedowns", "strength"], tech: ["judoThrow", "armbar", "kimura"], plan: "grappler",
    t: { throwSub: 0.9, throw: 0.3, hunt: 0.3 },
  }),
  guardPuller: D({
    id: "guardPuller", kind: "grapple", group: "Brazilian jiu-jitsu", name: "Guard puller", from: "Brazilian jiu-jitsu", arts: ["bjj", "judo", "sambo"],
    desc: "Charles Oliveira's way on the mat: chooses to go there, even against a striker. Pulls guard, jumps on a guillotine, rolls for a leg.",
    how: ["Pulls guard and jumps on chokes", "Takes the fight down without a takedown", "Attacks from the bottom at once"],
    keys: ["bottomGame", "subs", "scrambles", "composure"], tech: ["guillotine", "triangle", "armbar"], plan: "submission",
    t: { pull: 0.9, guard: 0.4, hunt: 0.35, legs: 0.1 },
  }),
  crucifix: D({
    id: "crucifix", kind: "grapple", group: "MMA", name: "Crucifix specialist", from: "MMA", arts: ["wrestling", "mma", "sambo", "greco"],
    desc: "Jon Jones's way on top: when the opponent turtles to get up, an arm is trapped and the strikes come with nothing to block them. Referee stoppages.",
    how: ["Traps an arm on a turtled opponent", "Strikes that can't be defended", "Punishes fighters who turn to get up"],
    keys: ["topControl", "groundStrikes", "strength", "fightIQ"], tech: ["gnp", "elbows", "legRide"], plan: "grinder",
    t: { crucifix: 0.9, gnp: 0.3, hold: 0.3, back: 0.1 },
  }),
  guardStriker: D({
    id: "guardStriker", kind: "grapple", group: "MMA", name: "Guard striker", from: "MMA", arts: ["mma", "bjj", "muaythai", "wrestling"],
    desc: "Elbows and up-kicks from the bottom: a fighter who takes this one down and just holds pays for every minute.",
    how: ["Elbows and up-kicks off the back", "Makes lying on top cost", "Keeps working to stand"],
    keys: ["bottomGame", "groundStrikes", "clinchStrikes", "toughness"], tech: ["elbows", "wallWalk"], plan: "balanced",
    t: { upStrike: 0.85, guard: 0.25, getup: 0.15 },
  }),
  standup: D({
    id: "standup", kind: "grapple", group: "Brazilian jiu-jitsu", name: "Technical stand-up", from: "Brazilian jiu-jitsu", arts: ["bjj", "mma", "judo"],
    desc: "Jiu-jitsu used to get away: a frame on the hip, the hips out, the guard back, and up on one hand with the neck and the back safe. It is the first thing a white belt learns, and all this fighter wants from the mat.",
    how: ["Frames out of the bad spots and gets the guard back", "Stands up without giving the neck or the back", "Never hunts a submission from underneath"],
    keys: ["bottomGame", "subDef", "scrambles", "fightIQ"], tech: ["wallWalk"], plan: "balanced",
    t: { frame: 0.9 },
  }),
  getup: D({
    id: "getup", kind: "grapple", group: "Striking", name: "Get-up specialist", from: "Striking", arts: ["boxing", "kickboxing", "muaythai", "karate", "taekwondo", "brawler"],
    desc: "No interest in the mat: survives underneath, defends the neck, wall-walks and is back on the feet before the damage is done.",
    how: ["Wall-walks and stands back up", "Defends first, attacks never", "Hard to hold down for long"],
    keys: ["bottomGame", "subDef", "scrambles", "strength"], tech: ["wallWalk"], plan: "balanced",
    t: { getup: 0.9, scramble: 0.3 },
  }),
};

export const STRIKE_STYLES = Object.values(FIGHT_STYLES).filter((s) => s.kind === "strike").map((s) => s.id as StrikeStyle);
export const WRESTLE_STYLES = Object.values(FIGHT_STYLES).filter((s) => s.kind === "wrestle").map((s) => s.id as WrestleStyle);
export const GRAPPLE_STYLES = Object.values(FIGHT_STYLES).filter((s) => s.kind === "grapple").map((s) => s.id as GrappleStyle);
export const KIND_GROUPS: Record<StyleKind, StyleGroup[]> = { strike: STRIKE_GROUPS, wrestle: WRESTLE_GROUPS, grapple: GRAPPLE_GROUPS };

/** A fighter's styles: how they strike, wrestle and grapple, and how well they know each. */
export interface FighterStyle {
  s: StrikeStyle;
  sm: number;
  w: WrestleStyle;
  wm: number;
  g: GrappleStyle;
  gm: number;
  /** Styles learned before and set aside, with the mastery they had. */
  known?: Partial<Record<StyleId, number>>;
}

/** The style in a slot, and how well it is known. */
export function slotOf(st: FighterStyle, kind: StyleKind): { id: StyleId; m: number } {
  return kind === "strike" ? { id: st.s, m: st.sm } : kind === "wrestle" ? { id: st.w, m: st.wm } : { id: st.g, m: st.gm };
}

/** Set a slot's style and mastery. */
export function setSlot(st: FighterStyle, kind: StyleKind, id: StyleId, m: number): void {
  if (kind === "strike") {
    st.s = id as StrikeStyle;
    st.sm = m;
  } else if (kind === "wrestle") {
    st.w = id as WrestleStyle;
    st.wm = m;
  } else {
    st.g = id as GrappleStyle;
    st.gm = m;
  }
}

export const MASTERY_BANDS: [number, string][] = [
  [85, "Master"],
  [70, "Expert"],
  [50, "Skilled"],
  [30, "Developing"],
  [0, "Novice"],
];
export function masteryName(m: number): string {
  return MASTERY_BANDS.find(([min]) => m >= min)?.[1] ?? "Novice";
}

/**
 * How well a style suits a fighter, 0..100: mostly whether it is built on their
 * strengths (its attributes against their own average), a little on how good
 * those attributes are. A young fighter can fit a style well before mastering it.
 */
/** A style's traits as the fights use them: the values above, balanced so no style is simply better (data/stylebalance.ts). */
/**
 * Two styles that are more together: a throw that ends in a submission, a scramble that ends
 * on the back, knees on the fence. A fighter with both gets the extra, scaled by the lesser
 * mastery of the two (world/fightstyle.ts traitsOf). Shown on the fighter page.
 */
export interface StyleCombo {
  a: StyleId;
  b: StyleId;
  name: string;
  desc: string;
  t: Partial<Traits>;
}

export const STYLE_COMBOS: StyleCombo[] = [
  { a: "thrower", b: "subHunter", name: "Submission off the throw", desc: "The throw lands and the armlock is already on: no time to settle underneath.", t: { throwSub: 0.45, hunt: 0.1 } },
  { a: "judoFinisher", b: "thrower", name: "Ippon and the armbar", desc: "Thrown flat and caught in the same motion.", t: { throwSub: 0.25, throw: 0.15 } },
  { a: "chain", b: "backTaker", name: "Back from the scramble", desc: "Every scramble out of the chain ends with the hooks in.", t: { back: 0.4, scramble: 0.2 } },
  { a: "khao", b: "grinder", name: "Knees on the fence", desc: "Pinned on the cage with no room to turn away from the knees.", t: { clinch: 0.35, fence: 0.2 } },
  { a: "sprawl", b: "guillotine", name: "Sprawl to the choke", desc: "Every stuffed shot leaves the neck there to take.", t: { sprawl: 0.15, hunt: 0.25 } },
  { a: "calfPressure", b: "pressure", name: "Walk them down on one leg", desc: "The calf kicks take the legs that would get them off the fence.", t: { calf: 0.25, cage: 0.2 } },
  { a: "rider", b: "crucifix", name: "Ride to the crucifix", desc: "Every turn to get up hands over an arm.", t: { crucifix: 0.3, ride: 0.15 } },
  { a: "powerCounter", b: "counter", name: "One-punch counter", desc: "Waits for the lead and answers with the one that ends it.", t: { kopunch: 0.25, read: 0.15 } },
  { a: "slam", b: "pounder", name: "Slam and pound", desc: "The slam hurts, and the punches come before the head clears.", t: { slam: 0.25, gnp: 0.2 } },
  { a: "bodyLock", b: "backTaker", name: "Lock to the back", desc: "The hands are already around the waist: one step behind and the hooks are in.", t: { lock: 0.2, back: 0.3 } },
  { a: "wrestleBoxer", b: "feint", name: "Show it, throw it", desc: "Every level change could be the shot, and the punch comes over the top of the answer.", t: { threat: 0.25, mix: 0.2 } },
  { a: "timing", b: "counter", name: "Punch or shot", desc: "Waits for the lead, and the answer is a counter or a takedown: nobody knows which.", t: { timing: 0.2, counter: 0.2 } },
  { a: "pacePusher", b: "volume", name: "Drown them", desc: "Shots and punches without a break: nobody breathes for fifteen minutes.", t: { drain: 0.25, volume: 0.2 } },
  { a: "rider", b: "smother", name: "Nowhere to go", desc: "All the weight on top, and every turn to get up ridden back down.", t: { weight: 0.25, ride: 0.2 } },
  { a: "escape", b: "standup", name: "Never held down", desc: "Up before the takedown settles, and up again from the bad spots when it does.", t: { pop: 0.2, frame: 0.2 } },
];

/** The combinations a fighter's styles make. */
const comboMemo = new Map<string, StyleCombo[]>();

/** The combinations a fighter's three styles make (the same list, kept, for the same three). */
export function combosOf(st: { s: StyleId; w: StyleId; g: StyleId }): StyleCombo[] {
  const key = `${st.s}|${st.w}|${st.g}`;
  let out = comboMemo.get(key);
  if (!out) {
    const have = [st.s, st.w, st.g];
    out = STYLE_COMBOS.filter((c) => have.includes(c.a) && have.includes(c.b));
    comboMemo.set(key, out);
  }
  return out;
}

const traitMemo = new Map<StyleId, { b: number; t: Partial<Traits> }>();

/** A style's traits after the balance (data/stylebalance.ts). Kept, and read again if the balance changes (the tuning scripts). Never changed by the caller. */
export function styleTraits(id: StyleId): Partial<Traits> {
  const b = STYLE_BALANCE[id] ?? 1;
  const t = FIGHT_STYLES[id].t;
  if (b === 1) return t;
  const m = traitMemo.get(id);
  if (m && m.b === b) return m.t;
  const out: Partial<Traits> = {};
  for (const k of Object.keys(t) as TraitKey[]) out[k] = Math.round((t[k] ?? 0) * b * 1000) / 1000;
  traitMemo.set(id, { b, t: out });
  return out;
}

/**
 * A style is only as good as what it's built on: its traits run up to 15% stronger for a
 * fighter whose attributes fit it perfectly, and up to 15% weaker for one they don't fit.
 */
export function fitMul(fit: number): number {
  return 0.85 + 0.3 * Math.max(0, Math.min(100, fit)) / 100;
}

/** The average of all the attributes, as styleFit reads it (summed in the object's own order). */
export function attrMean(attrs: Record<AttrKey, number>): number {
  let s = 0;
  let n = 0;
  for (const k in attrs) {
    s += attrs[k as AttrKey];
    n++;
  }
  return s / n;
}

/** `all`: the attribute average, when the caller has it already. */
export function styleFit(attrs: Record<AttrKey, number>, id: StyleId, all = attrMean(attrs)): number {
  const st = FIGHT_STYLES[id];
  const keys = st.keys.reduce((a, k) => a + attrs[k], 0) / st.keys.length;
  return Math.round(Math.max(0, Math.min(100, 50 + (keys - all) * 10 + (keys - 12) * 2)));
}

/**
 * The road most fighters from each background take into MMA: a collegiate wrestler
 * comes in a functional striker, a chain wrestler and a positional grappler (Belal
 * Muhammad, Merab Dvalishvili), a black belt a functional wrestler and a submission hunter.
 */
export const USUAL_STYLES: Record<BaseArt, Record<StyleKind, StyleId>> = {
  wrestling: { strike: "basic", wrestle: "chain", grapple: "positional" },
  greco: { strike: "basic", wrestle: "grinder", grapple: "positional" },
  sambo: { strike: "basic", wrestle: "rider", grapple: "catchWrestler" },
  judo: { strike: "basic", wrestle: "thrower", grapple: "passer" },
  bjj: { strike: "basic", wrestle: "functional", grapple: "subHunter" },
  boxing: { strike: "outBoxer", wrestle: "sprawl", grapple: "getup" },
  kickboxing: { strike: "dutch", wrestle: "sprawl", grapple: "getup" },
  muaythai: { strike: "femur", wrestle: "sprawl", grapple: "getup" },
  karate: { strike: "point", wrestle: "sprawl", grapple: "getup" },
  taekwondo: { strike: "flash", wrestle: "sprawl", grapple: "getup" },
  mma: { strike: "volume", wrestle: "functional", grapple: "backTaker" },
  brawler: { strike: "brawler", wrestle: "sprawl", grapple: "getup" },
};

/** Styles a background produces, in order of how natural they are. */
export function stylesForArt(art: BaseArt, kind: StyleKind): StyleId[] {
  return Object.values(FIGHT_STYLES)
    .filter((s) => s.kind === kind && s.arts.includes(art))
    .sort((a, b) => a.arts.indexOf(art) - b.arts.indexOf(art))
    .map((s) => s.id);
}
