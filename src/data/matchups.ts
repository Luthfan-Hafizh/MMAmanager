// Matchups. Every style's tools hit a particular defence: elbows inside punish feet that
// can't take an angle out, leg kicks punish legs that can't take them, a chain wrestler
// punishes poor takedown defence. That's what a style hunts, and the engine does the
// hunting (engine/sim.ts); this is the list the screens, the camps' plans and the style
// check read. Then the counters: some styles beat others whatever the attributes, the way
// a counter-puncher feeds on a pressure fighter who walks onto shots.

import type { AttrKey } from "../model/attributes";
import type { StyleId } from "./fightstyles";
import type { FightPlan } from "../engine/plan";
import { COUNTER_EDGE } from "./counteredge";

/** One weak spot a style goes after: the attribute that defends against its tools, and how it shows. */
export interface Hunt {
  attr: AttrKey;
  /** How the style finds it, in a few words: "elbows catch a fighter backing straight out". */
  how: string;
}

/** The weak spot an attribute leaves when it's low, in plain words. */
export const WEAK_WORD: Partial<Record<AttrKey, string>> = {
  footwork: "slow feet",
  cardio: "a small gas tank",
  chin: "a weak chin",
  toughness: "legs and body that can't take kicks",
  clinchControl: "a poor clinch",
  strikeDef: "a leaky guard",
  tdd: "poor takedown defence",
  bottomGame: "a poor bottom game",
  subDef: "poor submission defence",
  fightIQ: "predictable attacks",
  kicks: "sloppy kicks",
  takedowns: "sloppy shots",
  scrambles: "poor scrambling",
  speed: "slow reactions",
  topControl: "a loose top game",
  recovery: "slow to recover when hurt",
  composure: "a short temper",
  counters: "slow counters",
};

/** What each style hunts. The plain styles hunt nothing in particular. */
export const HUNTS: Record<StyleId, Hunt[]> = {
  // Striking
  outBoxer: [{ attr: "footwork", how: "the jab and the angles pick apart a fighter too slow to close the distance" }],
  pressure: [
    { attr: "cardio", how: "walking a fighter backwards drains the tank: going backwards costs more than coming forward" },
    { attr: "footwork", how: "cuts off the cage, and only footwork gets a fighter off the fence" },
  ],
  counter: [{ attr: "fightIQ", how: "reads predictable attacks and counters every one" }],
  slugger: [{ attr: "chin", how: "every punch is thrown to end it" }],
  peekaboo: [{ attr: "chin", how: "slips inside and lands the hooks that end fights" }],
  boxerPuncher: [{ attr: "chin", how: "sets up the right hand with the jab" }],
  dutch: [{ attr: "toughness", how: "combinations end with a low kick that takes the legs" }],
  k1: [{ attr: "cardio", how: "long combinations to every level at a high pace" }],
  sniper: [{ attr: "footwork", how: "calf kicks find a planted lead leg from range" }],
  khao: [{ attr: "clinchControl", how: "grabs the neck and knees a fighter who can't fight the clinch" }],
  femur: [{ attr: "fightIQ", how: "the teep and the counters read predictable attacks" }],
  tae: [{ attr: "toughness", how: "heavy body kicks break a body that can't take them" }],
  mat: [{ attr: "chin", how: "walks through shots to land the big ones" }],
  sok: [
    { attr: "footwork", how: "elbows catch a fighter who backs straight out of close range" },
    { attr: "strikeDef", how: "elbows cut through a leaky guard inside" },
  ],
  bouk: [{ attr: "cardio", how: "never stops coming forward" }],
  lak: [{ attr: "kicks", how: "catches a sloppy kick and punishes it" }],
  nakmuay: [
    { attr: "clinchControl", how: "knees and elbows punish a fighter who can't win the clinch" },
    { attr: "toughness", how: "low kicks and body kicks every round add up" },
  ],
  kyokushin: [{ attr: "toughness", how: "body shots and low kicks wear down a fighter who can't take them" }],
  point: [{ attr: "speed", how: "blitzes in faster than a slow fighter can react" }],
  flash: [{ attr: "strikeDef", how: "head kicks find a low guard" }],
  sanda: [{ attr: "kicks", how: "catches a sloppy kick and dumps the kicker" }],
  volume: [{ attr: "cardio", how: "the pace never drops, and a small gas tank can't keep up" }],
  brawler: [{ attr: "chin", how: "trades until somebody drops" }],
  basic: [],
  rangePocket: [{ attr: "footwork", how: "the kicks find the range, then the boxing catches a fighter too slow to get out of the pocket" }],
  unorthodox: [{ attr: "fightIQ", how: "nothing comes from where a predictable fighter expects it" }],
  rhythm: [{ attr: "counters", how: "the broken timing gives a counter-puncher nothing to time" }],
  showman: [{ attr: "composure", how: "the taunts pull a hot-headed fighter into the wild exchanges" }],
  straight: [{ attr: "strikeDef", how: "the straight shot splits a leaky guard down the middle" }],
  powerCounter: [{ attr: "chin", how: "waits for the fighter coming forward and lands the one that ends it" }],
  calfPressure: [{ attr: "toughness", how: "calf kicks take the legs a fighter can't protect" }],
  fastStart: [{ attr: "strikeDef", how: "the first two minutes are a storm, and a leaky guard doesn't survive it" }],
  finisher: [{ attr: "recovery", how: "once a fighter is hurt there's no time to recover" }],
  feint: [{ attr: "speed", how: "punches over the top before slow hands come back up from defending the shot" }],
  late: [{ attr: "cardio", how: "takes over the later rounds against a fighter who has nothing left" }],
  bodySnatcher: [{ attr: "toughness", how: "body shots break a body that can't take them" }],
  shell: [{ attr: "fightIQ", how: "rolls the predictable punch and counters it" }],
  adaptive: [{ attr: "fightIQ", how: "learns a predictable fighter's habits round by round and lands more every round" }],
  longShort: [{ attr: "footwork", how: "picks the range that's working, and slow feet can't take it somewhere else" }],
  distance: [{ attr: "fightIQ", how: "draws a predictable fighter in and counters the way in" }],
  // Wrestling
  chain: [{ attr: "tdd", how: "doesn't stop at one shot, or two" }],
  blast: [{ attr: "tdd", how: "explodes through a double leg from the outside" }],
  grinder: [{ attr: "clinchControl", how: "pins a fighter on the fence who can't win the underhooks" }],
  scrambler: [{ attr: "scrambles", how: "wins every scramble and takes the back" }],
  pounder: [{ attr: "bottomGame", how: "postures up and punishes a fighter who can't work off the back" }],
  thrower: [{ attr: "clinchControl", how: "throws a fighter who clinches without the control to stop it" }],
  timing: [{ attr: "fightIQ", how: "shoots under the punches of a fighter who throws the same way every time" }],
  grips: [{ attr: "clinchControl", how: "wins the grips against a fighter who can't fight hands, then throws" }],
  rider: [{ attr: "bottomGame", how: "rides the hips and drags a fighter back down every time" }],
  wrestleBoxer: [{ attr: "tdd", how: "shows the shot until the hands go down for it, then punches over the top" }],
  clincher: [{ attr: "clinchControl", how: "dirty boxing on the fence against a fighter who can't tie up" }],
  functional: [],
  sprawl: [{ attr: "takedowns", how: "sprawls on a sloppy shot and punishes it" }],
  kneeShot: [{ attr: "takedowns", how: "a sloppy shot walks into the knee" }],
  slam: [{ attr: "toughness", how: "every takedown is a slam that hurts" }],
  bodyLock: [{ attr: "clinchControl", how: "locks the hands on a fighter who can't break the grip" }],
  frontHead: [{ attr: "takedowns", how: "snaps down a sloppy shot and goes around to the back" }],
  pacePusher: [{ attr: "cardio", how: "shot after shot drains a fighter with a small tank" }],
  escape: [{ attr: "topControl", how: "is standing again the moment a loose grip gives" }],
  // Grappling
  subHunter: [{ attr: "subDef", how: "attacks the neck and the arms from everywhere" }],
  guard: [{ attr: "subDef", how: "triangles and armbars from the back against a fighter who postures up careless" }],
  backTaker: [{ attr: "scrambles", how: "takes the back the moment a fighter turns to get up" }],
  legLocker: [{ attr: "subDef", how: "finds the legs in every scramble" }],
  passer: [{ attr: "bottomGame", how: "passes the guard of a fighter who can't keep it" }],
  catchWrestler: [{ attr: "subDef", how: "cranks and locks from on top" }],
  positional: [{ attr: "bottomGame", how: "holds a fighter down who can't get out" }],
  getup: [],
  standup: [{ attr: "topControl", how: "frames out from under a fighter who can't hold the top" }],
  strategic: [{ attr: "subDef", how: "attacks the neck when the round needs it, and poor defence pays" }],
  sweeper: [{ attr: "topControl", how: "sweeps a fighter who can't hold the top" }],
  guillotine: [{ attr: "takedowns", how: "chokes a fighter who shoots with the head low" }],
  elbows: [{ attr: "bottomGame", how: "elbows a fighter who can't work off the back" }],
  judoFinisher: [{ attr: "subDef", how: "the throw lands straight into the armlock" }],
  guardPuller: [{ attr: "subDef", how: "pulls guard and attacks the neck and the arms" }],
  crucifix: [{ attr: "bottomGame", how: "traps the arms of a fighter who turtles and hits an open face" }],
  smother: [{ attr: "bottomGame", how: "pins a fighter who has no way out from underneath" }, { attr: "cardio", how: "the weight on top empties a small gas tank" }],
  guardStriker: [{ attr: "topControl", how: "elbows and up-kicks from the bottom punish a loose top game" }],
};

/**
 * Where a counter happens: at range, in the pocket, in the clinch or on the mat. It holds only
 * as long as the fight goes there, so whoever controls that range decides how much it's worth.
 */
export type Zone = "long" | "pocket" | "clinch" | "mat";

/** The attributes that win the fight for a range: who keeps it there, or takes it away. */
export const ZONE_CONTROL: Record<Zone, AttrKey[]> = {
  long: ["footwork", "speed"],
  pocket: ["footwork", "aggression"],
  clinch: ["clinchControl", "strength"],
  mat: ["takedowns", "topControl"],
};

export const ZONE_NAMES: Record<Zone, string> = { long: "at range", pocket: "in the pocket", clinch: "in the clinch", mat: "on the mat" };

/** Numeric plan dials an answer can ask for. */
type Dial = "tempo" | "risk" | "range" | "kicks" | "counter" | "takedowns" | "clinch";

/**
 * What the countered side can do about it: a game plan that takes the counter's tools away.
 * A plan with every dial here set that way blunts the counter to about half (world/fightstyle.ts).
 */
export interface Answer {
  /** In the corner's words: "lead with the jab and feint before walking in". */
  how: string;
  /** Dials at least this high, or at most this low. */
  min?: Partial<Record<Dial, number>>;
  max?: Partial<Record<Dial, number>>;
  /** Settings that must be just so. */
  is?: Partial<Pick<FightPlan, "defense" | "top" | "bottom" | "cage" | "jab" | "checkLegs" | "inside" | "target">>;
}

/**
 * A style that has the better of another: not a law, a lean. It needs the attributes to work,
 * it holds only as long as the fight stays where it lives, it fades as the other side adjusts
 * between rounds, and a game plan built to answer it takes half of it away.
 */
export interface Counter {
  a: StyleId;
  b: StyleId;
  why: string;
  zone: Zone;
  /** What the countering fighter needs for it to work: at 12 it holds as written, less blunts it. */
  needs: AttrKey[];
  /** The countered side's way out. */
  answer: Answer;
  /**
   * How much harder the counter's own tools work in the matchup: its style's traits count
   * (1 + edge × how much holds) times (world/fightstyle.ts withCounters). Tuned so each wins
   * about 56% between fighters who differ only in these two styles (scripts/tune-counters.ts).
   */
  edge: number;
  /** The full three styles for each side, when the plain ones won't show it (the mat needs takedowns). */
  kitA?: [StyleId, StyleId, StyleId];
  kitB?: [StyleId, StyleId, StyleId];
}

type C = Omit<Counter, "edge">;
const MAT_A = (w: StyleId, g: StyleId): [StyleId, StyleId, StyleId] => ["basic", w, g];

const WEB: C[] = [
  // ---- Striking ----
  { a: "counter", b: "pressure", zone: "pocket", needs: ["counters", "fightIQ"], why: "a pressure fighter walks onto the counters", answer: { how: "lead with the jab and feint before walking in", is: { jab: true }, max: { tempo: 1 } } },
  { a: "outBoxer", b: "counter", zone: "long", needs: ["boxing", "footwork"], why: "the jab gives a counter-puncher nothing to counter, and the rounds go to the busier fighter", answer: { how: "stop waiting: lead and take the rounds", max: { counter: 0 } } },
  { a: "pressure", b: "flash", zone: "pocket", needs: ["cardio", "footwork"], why: "kicks need room, and a fighter on the fence has none", answer: { how: "circle off the fence before setting up the kicks", is: { defense: "move" } } },
  { a: "tae", b: "outBoxer", zone: "long", needs: ["kicks"], why: "at range a kick outreaches the jab", answer: { how: "close the distance and box inside", min: { range: 1 } } },
  { a: "peekaboo", b: "tae", zone: "pocket", needs: ["speed", "strikeDef"], why: "inside, the kicks have no room and the hooks do", answer: { how: "keep moving and kick on the way out", is: { defense: "move" }, max: { range: -1 } } },
  { a: "sniper", b: "pressure", zone: "long", needs: ["kicks", "footwork"], why: "calf kicks take the legs a pressure fighter walks forward on", answer: { how: "check the kicks on the way in", is: { checkLegs: true } } },
  { a: "pressure", b: "rangePocket", zone: "pocket", needs: ["cardio"], why: "walking a range striker down leaves no room to set the distance", answer: { how: "move off the line instead of standing in the pocket", is: { defense: "move" } } },
  { a: "pressure", b: "rhythm", zone: "pocket", needs: ["cardio", "footwork"], why: "on the fence there's no room for the rhythm changes", answer: { how: "wait for them to come in and counter it", min: { counter: 1 } } },
  { a: "pressure", b: "point", zone: "pocket", needs: ["cardio", "footwork"], why: "a point fighter needs space to blitz in and out", answer: { how: "set the pace yourself instead of backing up", min: { tempo: 1 } } },
  { a: "rhythm", b: "counter", zone: "long", needs: ["speed", "fightIQ"], why: "the broken rhythm gives the counter nothing to time", answer: { how: "lead instead of waiting for a timing that never comes", max: { counter: 0 } } },
  { a: "powerCounter", b: "pressure", zone: "pocket", needs: ["counters", "power"], why: "every step forward walks into the counter right hand", answer: { how: "lead with the jab and come in behind the feints", is: { jab: true } } },
  { a: "powerCounter", b: "brawler", zone: "pocket", needs: ["counters", "power"], why: "the wild swings open up the shortest punch in the building", answer: { how: "tighten up: fewer wild swings", max: { risk: 0 } } },
  { a: "powerCounter", b: "calfPressure", zone: "pocket", needs: ["counters", "power"], why: "the step in for the calf kick takes the counter right on the chin", answer: { how: "feint the kick first and slow the walk forward", max: { tempo: 0 } } },
  { a: "volume", b: "powerCounter", zone: "pocket", needs: ["cardio", "workRate"], why: "a fighter who waits for the one shot loses every round on output", answer: { how: "throw more and wait less", max: { counter: 1 }, min: { tempo: 0 } } },
  { a: "outBoxer", b: "powerCounter", zone: "long", needs: ["boxing", "footwork"], why: "the jab never comes close enough to counter", answer: { how: "lead and press: make them come to you", max: { counter: 0 } } },
  { a: "calfPressure", b: "distance", zone: "pocket", needs: ["kicks", "cardio"], why: "the calf kicks take away the legs the distance game stands on", answer: { how: "check the calf kicks", is: { checkLegs: true } } },
  { a: "calfPressure", b: "straight", zone: "pocket", needs: ["kicks", "cardio"], why: "without a lead leg there's nothing to throw the straight shot off", answer: { how: "check the calf kicks", is: { checkLegs: true } } },
  { a: "sniper", b: "straight", zone: "long", needs: ["kicks", "footwork"], why: "the leg kick lands before the straight shot can reach", answer: { how: "check the leg and step in behind the jab", is: { checkLegs: true } } },
  { a: "sniper", b: "boxerPuncher", zone: "long", needs: ["kicks", "footwork"], why: "a pure boxer can't reach a leg kicker who stays long", answer: { how: "check the leg kicks", is: { checkLegs: true } } },
  { a: "fastStart", b: "late", zone: "pocket", needs: ["power", "aggression"], why: "the late starter may never get to the late rounds", answer: { how: "start behind a high guard", is: { defense: "guard" } } },
  { a: "fastStart", b: "adaptive", zone: "pocket", needs: ["power", "aggression"], why: "there's no time to work out a fighter who's all over you from the bell", answer: { how: "start behind a high guard and survive the storm", is: { defense: "guard" } } },
  { a: "outBoxer", b: "fastStart", zone: "long", needs: ["footwork", "boxing"], why: "the storm hits nothing, and the fast starter has nothing left after", answer: { how: "pace it: save some for after the first round", max: { tempo: 1 } } },
  { a: "bodySnatcher", b: "fastStart", zone: "pocket", needs: ["boxing", "power"], why: "body shots take the air out of the fast start", answer: { how: "pace it, and keep the elbows down", max: { tempo: 1 } } },
  { a: "outBoxer", b: "showman", zone: "long", needs: ["boxing", "footwork"], why: "the jab wins the rounds while the showman poses", answer: { how: "stop posing and lead", max: { counter: 0 } } },
  { a: "showman", b: "slugger", zone: "pocket", needs: ["composure", "strikeDef"], why: "the taunts draw the wild swing, and the slick defence makes it miss", answer: { how: "stay calm: no wild swings", max: { risk: 0 } } },
  { a: "finisher", b: "showman", zone: "pocket", needs: ["power"], why: "the showman's hands are down when the finisher lands", answer: { how: "hands up: no posing", is: { defense: "guard" } } },
  { a: "counter", b: "unorthodox", zone: "pocket", needs: ["counters", "fightIQ"], why: "the wild entries leave the chin open", answer: { how: "fewer wild entries", max: { risk: 0 } } },
  { a: "unorthodox", b: "adaptive", zone: "pocket", needs: ["speed", "fightIQ"], why: "there's no pattern for the reader to read", answer: { how: "stop reading and make them fight your fight", max: { counter: 0 } } },
  { a: "unorthodox", b: "longShort", zone: "pocket", needs: ["speed", "fightIQ"], why: "the strikes come from angles the range game doesn't cover", answer: { how: "keep it simple: the jab, and stay long", is: { jab: true } } },
  { a: "straight", b: "slugger", zone: "long", needs: ["boxing", "speed"], why: "straight shots get there before the wide ones", answer: { how: "lead with the jab and come in behind it", is: { jab: true } } },
  { a: "dutch", b: "slugger", zone: "pocket", needs: ["kicks", "boxing"], why: "combinations end on a leg that can't take it", answer: { how: "check the low kicks", is: { checkLegs: true } } },
  { a: "lak", b: "dutch", zone: "pocket", needs: ["strikeDef", "toughness"], why: "the wall checks every low kick and counters", answer: { how: "box behind the jab instead of kicking into the wall", is: { jab: true } } },
  { a: "lak", b: "bouk", zone: "pocket", needs: ["strikeDef", "counters"], why: "the aggressor walks into a wall that counters", answer: { how: "feint and pace it", max: { tempo: 1 } } },
  { a: "flash", b: "lak", zone: "long", needs: ["kicks", "speed"], why: "a head kick goes over the top of the wall", answer: { how: "lead instead of waiting behind the guard", max: { counter: 0 } } },
  { a: "k1", b: "peekaboo", zone: "pocket", needs: ["clinchStrikes", "kicks"], why: "the knee up the middle meets the head ducking in", answer: { how: "stay out of knee range", max: { range: 0 } } },
  { a: "femur", b: "k1", zone: "long", needs: ["kicks", "fightIQ"], why: "the teep stops the forward combinations before they start", answer: { how: "fake the entry and come in on an angle", min: { tempo: 0 }, max: { range: 0 } } },
  { a: "femur", b: "khao", zone: "long", needs: ["kicks", "fightIQ"], why: "the teep keeps a knee fighter out of the clinch they need", answer: { how: "walk through the teep behind a high guard", is: { defense: "guard" } } },
  { a: "lak", b: "femur", zone: "clinch", needs: ["clinchControl", "strength"], why: "the wall catches the teep and dumps the kicker", answer: { how: "no teeps: punches only", max: { kicks: 0 } } },
  { a: "boxerPuncher", b: "volume", zone: "pocket", needs: ["power", "boxing"], why: "volume throws without fear, and the right hand makes it pay", answer: { how: "keep it long and busy", max: { range: -1 } } },
  { a: "bouk", b: "sniper", zone: "pocket", needs: ["cardio", "aggression"], why: "the leg kicker never gets the range to kick", answer: { how: "stand and counter the way in", min: { counter: 2 } } },
  { a: "mat", b: "flash", zone: "pocket", needs: ["power", "chin"], why: "walks through the kicks to land the big punches", answer: { how: "keep moving, don't stand and kick", is: { defense: "move" } } },
  { a: "tae", b: "mat", zone: "long", needs: ["kicks"], why: "the kicks keep a puncher out of punching range", answer: { how: "walk through the kicks behind a high guard", is: { defense: "guard" } } },
  { a: "nakmuay", b: "boxerPuncher", zone: "long", needs: ["kicks"], why: "low kicks and knees take a pure boxer's legs and body", answer: { how: "close the distance and wrestle", max: { range: 0 } } },
  { a: "sok", b: "peekaboo", zone: "pocket", needs: ["clinchStrikes"], why: "the elbows cut the slip inside", answer: { how: "stay out of elbow range", max: { range: 0 } } },
  { a: "point", b: "sok", zone: "long", needs: ["speed", "footwork"], why: "an elbow fighter never gets close enough", answer: { how: "let them come and counter the blitz", min: { counter: 1 } } },
  { a: "kyokushin", b: "volume", zone: "pocket", needs: ["toughness", "power"], why: "walks through the volume and breaks the body", answer: { how: "keep it long", max: { range: -1 } } },
  { a: "sanda", b: "kyokushin", zone: "clinch", needs: ["clinchControl", "kicks"], why: "the body kick gets caught and the kicker thrown", answer: { how: "punches only: give nothing to catch", max: { kicks: -1 } } },
  { a: "sanda", b: "tae", zone: "clinch", needs: ["clinchControl", "kicks"], why: "every kick is a chance to catch and throw", answer: { how: "kick less: give nothing to catch", max: { kicks: 0 } } },
  { a: "rangePocket", b: "sniper", zone: "pocket", needs: ["boxing", "footwork"], why: "steps inside the leg kick and boxes", answer: { how: "check the kicks and make the boxer pay for stepping in", is: { checkLegs: true } } },
  { a: "feint", b: "shell", zone: "pocket", needs: ["fightIQ", "speed"], why: "the feints draw the shoulder roll, and the real shot comes after", answer: { how: "lead instead of waiting to roll", max: { counter: 0 } } },
  { a: "khao", b: "shell", zone: "clinch", needs: ["clinchControl"], why: "in the clinch there is no distance for the shoulder roll", answer: { how: "frame off and never stand in the clinch", max: { clinch: -2 } } },
  { a: "shell", b: "brawler", zone: "pocket", needs: ["strikeDef", "counters"], why: "the wild shots roll off the shoulder and the counter comes back", answer: { how: "tighten up and jab", max: { risk: 0 } } },
  { a: "slugger", b: "shell", zone: "pocket", needs: ["power", "aggression"], why: "power gets through the shoulder roll", answer: { how: "stay long, out of power range", max: { range: -2 } } },
  { a: "late", b: "bouk", zone: "pocket", needs: ["cardio", "chin"], why: "the aggressor empties the tank and the late starter takes over", answer: { how: "pace it", max: { tempo: 1 } } },
  { a: "adaptive", b: "feint", zone: "pocket", needs: ["fightIQ"], why: "the reader sees through the feints", answer: { how: "fewer feints, more real shots", max: { risk: 0 } } },
  { a: "longShort", b: "kyokushin", zone: "long", needs: ["footwork", "kicks"], why: "never stands where the full-contact fighter wants to trade", answer: { how: "come forward behind the jab", is: { jab: true } } },
  { a: "distance", b: "bouk", zone: "long", needs: ["footwork", "counters"], why: "draws the aggressor in and counters the way in", answer: { how: "feint the way in", max: { tempo: 1 } } },
  { a: "point", b: "late", zone: "long", needs: ["speed"], why: "a blitzer banks the early rounds before the late starter wakes up", answer: { how: "start faster", min: { tempo: 1 } } },
  { a: "outBoxer", b: "bodySnatcher", zone: "long", needs: ["footwork", "boxing"], why: "the jab keeps a body-snatcher too far away to dig", answer: { how: "get inside behind the jab", is: { jab: true } } },
  // ---- Striking meets wrestling ----
  { a: "chain", b: "flash", zone: "mat", needs: ["takedowns"], why: "a kicker stands on one leg: the wrestler times the shot on the kick", answer: { how: "kick less, and only off the punches", max: { kicks: 0 } } },
  // Measured with an average striker on the wrestler's side: the plain one starts eleven points behind the feinter.
  { a: "chain", b: "feint", zone: "mat", needs: ["takedowns"], why: "a real shot is no feint: the wrestler finishes what the feinter only shows", answer: { how: "defend the shot first", is: { defense: "tdd" } }, kitA: ["longShort", "chain", "positional"] },
  { a: "thrower", b: "khao", zone: "clinch", needs: ["clinchControl", "strength"], why: "a knee fighter who grabs the neck gives up the hips for the throw", answer: { how: "knee from the long clinch, hips back", max: { clinch: 1 } } },
  { a: "blast", b: "sanda", zone: "mat", needs: ["takedowns", "strength"], why: "a real wrestler's shot is no kick to catch", answer: { how: "keep it long and defend the shot", is: { defense: "tdd" } } },
  // ---- Wrestling ----
  { a: "sprawl", b: "chain", zone: "mat", needs: ["tdd", "strength"], why: "every stuffed shot is punished on the way back up", answer: { how: "fewer shots, set up with strikes", max: { takedowns: 2 } } },
  { a: "sprawl", b: "pacePusher", zone: "mat", needs: ["tdd", "cardio"], why: "every stuffed shot is punished on the way back up", answer: { how: "fewer shots, set up with strikes", max: { takedowns: 3 } } },
  { a: "frontHead", b: "chain", zone: "mat", needs: ["clinchControl", "scrambles"], why: "every shot ends in a front headlock", answer: { how: "set up the shot with strikes", max: { takedowns: 2 } } },
  { a: "wrestleBoxer", b: "frontHead", zone: "pocket", needs: ["boxing"], why: "strikes instead of shooting: there's no shot to snap down", answer: { how: "shoot first instead of waiting", min: { takedowns: 3 } } },
  { a: "wrestleBoxer", b: "timing", zone: "pocket", needs: ["boxing", "tdd"], why: "shows the shot first, so the timing wrestler goes under a punch that never came", answer: { how: "lead and shoot off your own strikes", max: { counter: -1 } } },
  { a: "pacePusher", b: "grinder", zone: "mat", needs: ["cardio"], why: "shoots from open space and never gives the clinch the grinder needs", answer: { how: "pace it", max: { tempo: 0 } } },
  { a: "kneeShot", b: "blast", zone: "pocket", needs: ["clinchStrikes", "tdd"], why: "the knee meets the shot coming in", answer: { how: "set up the shot with strikes", max: { takedowns: 2 } } },
  { a: "grinder", b: "kneeShot", zone: "clinch", needs: ["clinchControl"], why: "on the fence there's no space for the knee", answer: { how: "stay off the fence", is: { defense: "move" } } },
  { a: "timing", b: "kneeShot", zone: "mat", needs: ["takedowns", "fightIQ"], why: "the timing shot comes when the knee can't", answer: { how: "fight from range: make them shoot from far out", max: { range: -1 } } },
  { a: "slam", b: "grips", zone: "mat", needs: ["strength", "takedowns"], why: "power breaks the grips and the slam ends the grip fight", answer: { how: "stay out of the clinch", max: { clinch: 0 } } },
  { a: "scrambler", b: "slam", zone: "mat", needs: ["scrambles"], why: "lands on the feet, or on the back", answer: { how: "fewer, surer takedowns, and hold them", max: { takedowns: 2 } } },
  { a: "clincher", b: "wrestleBoxer", zone: "clinch", needs: ["clinchControl", "clinchStrikes"], why: "ties up the hands on the fence", answer: { how: "never stand in the clinch", max: { clinch: -2 } } },
  { a: "bodyLock", b: "sprawl", zone: "clinch", needs: ["clinchControl", "takedowns"], why: "there's no shot to sprawl on: the takedown comes from the body lock", answer: { how: "stay off the fence and out of the clinch", max: { clinch: -1 } } },
  { a: "smother", b: "sweeper", zone: "mat", needs: ["topControl", "strength"], why: "chest to chest, there's no underhook to come up on", answer: { how: "get up early instead of playing half guard", is: { bottom: "getup" } } },
  { a: "guardStriker", b: "smother", zone: "mat", needs: ["groundStrikes"], why: "lying heavy on top means eating elbows from the bottom", answer: { how: "strike on top instead of holding", is: { top: "gnp" } } },
  { a: "rider", b: "scrambler", zone: "mat", needs: ["topControl"], why: "stays heavy and never gives the scramble", answer: { how: "get up early instead of scrambling", is: { bottom: "getup" } } },
  { a: "blast", b: "thrower", zone: "mat", needs: ["takedowns", "speed"], why: "shoots from open space before there's a clinch to throw from", answer: { how: "defend the shot first", is: { defense: "tdd" } } },
  { a: "thrower", b: "grinder", zone: "clinch", needs: ["clinchControl", "strength"], why: "the fence clinch gives the hip toss", answer: { how: "fewer clinches, more shots", max: { clinch: 0 } } },
  // ---- Grappling ----
  { a: "guard", b: "pounder", zone: "mat", needs: ["bottomGame", "subs"], why: "posturing up for the punches leaves the arms for the armbar and the triangle", answer: { how: "stay tight and pass instead of posturing", is: { top: "control" } }, kitA: MAT_A("functional", "guard"), kitB: MAT_A("pounder", "positional") },
  { a: "rider", b: "guard", zone: "mat", needs: ["topControl"], why: "a rider stays tight and smothers the guard before it can attack", answer: { how: "get back up instead of playing guard", is: { bottom: "getup" } }, kitA: MAT_A("rider", "positional"), kitB: MAT_A("functional", "guard") },
  { a: "guard", b: "elbows", zone: "mat", needs: ["bottomGame", "subs"], why: "posturing up for the elbows leaves the arms for the armbar and the triangle", answer: { how: "stay tight and pass instead", is: { top: "control" } }, kitA: MAT_A("functional", "guard"), kitB: MAT_A("chain", "elbows") },
  { a: "passer", b: "sweeper", zone: "mat", needs: ["passing"], why: "a pressure passer flattens the half guard before the underhook comes", answer: { how: "get up instead of sweeping", is: { bottom: "getup" } }, kitA: MAT_A("chain", "passer"), kitB: MAT_A("functional", "sweeper") },
  { a: "positional", b: "guillotine", zone: "mat", needs: ["topControl"], why: "keeps the head up and the position: there's no neck to wrap", answer: { how: "get up and hunt the neck in the scramble", is: { bottom: "getup" } }, kitA: MAT_A("chain", "positional"), kitB: MAT_A("functional", "guillotine") },
  { a: "backTaker", b: "getup", zone: "mat", needs: ["scrambles"], why: "turning to stand up gives up the back", answer: { how: "play guard instead of turning", is: { bottom: "guard" } }, kitA: MAT_A("chain", "backTaker"), kitB: MAT_A("functional", "getup") },
  { a: "guardPuller", b: "sprawl", zone: "mat", needs: ["bottomGame", "subs"], why: "the sprawl is no use against someone who wants the bottom", answer: { how: "stay out of grabbing range", max: { clinch: -1 } }, kitA: MAT_A("functional", "guardPuller"), kitB: MAT_A("sprawl", "getup") },
  { a: "guardPuller", b: "kneeShot", zone: "mat", needs: ["bottomGame", "subs"], why: "there's no shot to knee: they pull guard", answer: { how: "stand back up out of the guard", is: { bottom: "getup" } }, kitA: MAT_A("functional", "guardPuller"), kitB: MAT_A("kneeShot", "positional") },
  { a: "pounder", b: "guardPuller", zone: "mat", needs: ["groundStrikes", "power"], why: "pulling guard under a puncher means taking punches", answer: { how: "get back up instead of pulling", is: { bottom: "getup" } }, kitA: MAT_A("pounder", "positional"), kitB: MAT_A("functional", "guardPuller") },
  { a: "crucifix", b: "getup", zone: "mat", needs: ["topControl", "groundStrikes"], why: "turning to stand up hands over the arms for the crucifix", answer: { how: "play guard instead of turning", is: { bottom: "guard" } }, kitA: MAT_A("chain", "crucifix"), kitB: MAT_A("functional", "getup") },
  { a: "crucifix", b: "guardStriker", zone: "mat", needs: ["topControl", "groundStrikes"], why: "pinned arms throw no elbows", answer: { how: "get up instead of striking", is: { bottom: "getup" } }, kitA: MAT_A("chain", "crucifix"), kitB: MAT_A("functional", "guardStriker") },
  { a: "guard", b: "crucifix", zone: "mat", needs: ["bottomGame", "subs"], why: "the crucifix needs a turtle, and the guard player never turns", answer: { how: "stay tight on top and pass", is: { top: "control" } }, kitA: MAT_A("functional", "guard"), kitB: MAT_A("chain", "crucifix") },
  { a: "guardStriker", b: "rider", zone: "mat", needs: ["groundStrikes"], why: "riding a fighter who strikes from the bottom costs blood", answer: { how: "posture and pound instead of riding", is: { top: "gnp" } }, kitA: MAT_A("functional", "guardStriker"), kitB: MAT_A("rider", "positional") },
  { a: "guardStriker", b: "positional", zone: "mat", needs: ["groundStrikes"], why: "holding still on top means eating elbows from the bottom", answer: { how: "posture and pound instead of holding", is: { top: "gnp" } }, kitA: MAT_A("functional", "guardStriker"), kitB: MAT_A("chain", "positional") },
  { a: "elbows", b: "guardStriker", zone: "mat", needs: ["groundStrikes"], why: "the elbows from the top are shorter and harder", answer: { how: "get up instead of trading from the bottom", is: { bottom: "getup" } }, kitA: MAT_A("chain", "elbows"), kitB: MAT_A("functional", "guardStriker") },
  { a: "grips", b: "judoFinisher", zone: "clinch", needs: ["clinchControl"], why: "the grips are won before the throw can come", answer: { how: "stay out of the grip fight", max: { clinch: 0 } }, kitA: ["basic", "grips", "positional"], kitB: ["basic", "thrower", "judoFinisher"] },
  { a: "judoFinisher", b: "clincher", zone: "clinch", needs: ["clinchControl", "subs"], why: "every clinch is a throw, and every throw an armlock", answer: { how: "stay out of the clinch", max: { clinch: 0 } }, kitA: ["basic", "functional", "judoFinisher"], kitB: ["basic", "clincher", "positional"] },
  { a: "subHunter", b: "scrambler", zone: "mat", needs: ["subs"], why: "every scramble gives a neck or an arm", answer: { how: "hold the bottom position instead of scrambling", is: { bottom: "guard" } }, kitA: MAT_A("chain", "subHunter"), kitB: ["basic", "scrambler", "positional"] },
  { a: "positional", b: "subHunter", zone: "mat", needs: ["topControl", "subDef"], why: "holds the position without giving an arm", answer: { how: "take the position before hunting the sub", is: { top: "control" } }, kitA: MAT_A("chain", "positional"), kitB: MAT_A("chain", "subHunter") },
  { a: "scrambler", b: "backTaker", zone: "mat", needs: ["scrambles"], why: "comes out the other side of the scramble before the hooks are in", answer: { how: "hold the position before taking the back", is: { top: "control" } }, kitA: ["basic", "scrambler", "positional"], kitB: MAT_A("chain", "backTaker") },
  { a: "legLocker", b: "passer", zone: "mat", needs: ["subs", "bottomGame"], why: "a passer's legs are in reach", answer: { how: "control the hips before passing", is: { top: "control" } }, kitA: MAT_A("functional", "legLocker"), kitB: MAT_A("chain", "passer") },
  { a: "catchWrestler", b: "legLocker", zone: "mat", needs: ["subs", "subDef"], why: "knows the leg locks and cranks back from on top", answer: { how: "get up instead of diving for legs", is: { bottom: "getup" } }, kitA: MAT_A("chain", "catchWrestler"), kitB: MAT_A("functional", "legLocker") },
  { a: "sweeper", b: "catchWrestler", zone: "mat", needs: ["bottomGame"], why: "cranking from on top gives up the sweep", answer: { how: "hold the position instead of cranking", is: { top: "control" } }, kitA: MAT_A("functional", "sweeper"), kitB: MAT_A("chain", "catchWrestler") },
  { a: "strategic", b: "guardPuller", zone: "mat", needs: ["fightIQ", "topControl"], why: "takes the top and the rounds from a fighter who gives them away", answer: { how: "get up and wrestle for the top", is: { bottom: "getup" } }, kitA: MAT_A("chain", "strategic"), kitB: MAT_A("functional", "guardPuller") },
  { a: "getup", b: "strategic", zone: "mat", needs: ["scrambles"], why: "back on the feet before the strategist can bank the round", answer: { how: "hold the position instead of taking it down again", is: { top: "control" } }, kitA: MAT_A("sprawl", "getup"), kitB: MAT_A("chain", "strategic") },
  { a: "standup", b: "smother", zone: "mat", needs: ["bottomGame", "scrambles"], why: "the frames are in before the chest comes down, and there's no weight to carry", answer: { how: "strike from the top instead of lying on it", is: { top: "gnp" } }, kitA: MAT_A("functional", "standup"), kitB: MAT_A("chain", "smother") },
  { a: "pounder", b: "standup", zone: "mat", needs: ["groundStrikes", "power"], why: "a frame pushes the hips away, and that's the room a punch needs", answer: { how: "tie up underneath instead of framing", is: { bottom: "balanced" } }, kitA: MAT_A("pounder", "positional"), kitB: MAT_A("functional", "standup") },
  { a: "escape", b: "rider", zone: "mat", needs: ["scrambles", "strength"], why: "the hands are peeled off the waist, and there's nothing left to ride", answer: { how: "fewer, surer takedowns, and strike on top", max: { takedowns: 2 } }, kitA: ["basic", "escape", "positional"], kitB: ["basic", "rider", "positional"] },
  { a: "backTaker", b: "escape", zone: "mat", needs: ["scrambles"], why: "a wrestler stands up with the back turned, and the hooks are in before the feet are", answer: { how: "use the fence and stay square", is: { defense: "tdd" } }, kitA: MAT_A("chain", "backTaker"), kitB: ["basic", "escape", "positional"] },
  { a: "guillotine", b: "blast", zone: "mat", needs: ["subs"], why: "the head-down shot hands over the neck", answer: { how: "fewer shots, set up with strikes", max: { takedowns: 2 } }, kitA: MAT_A("sprawl", "guillotine"), kitB: MAT_A("blast", "positional") },
];

/** Every counter, with its edge as tuned (scripts/tune-counters.ts writes them). */
export const COUNTERS: Counter[] = WEB.map((c) => ({ ...c, edge: COUNTER_EDGE[`${c.a}>${c.b}`] ?? 0.8 }));

type PlanDials = Pick<FightPlan, "tempo" | "risk" | "range" | "kicks" | "counter" | "takedowns" | "clinch" | "defense" | "top" | "bottom" | "cage" | "jab" | "checkLegs" | "inside" | "target">;

/** Whether a plan answers a counter: every dial it asks for set that way. */
export function answers(p: PlanDials, a: Answer): boolean {
  for (const [k, v] of Object.entries(a.min ?? {})) if ((p[k as Dial] ?? 0) < (v as number)) return false;
  for (const [k, v] of Object.entries(a.max ?? {})) if ((p[k as Dial] ?? 0) > (v as number)) return false;
  for (const [k, v] of Object.entries(a.is ?? {})) if ((p[k as keyof PlanDials] ?? false) !== v) return false;
  return true;
}

/** The plan with a counter's answer worked in: the dials it asks for, nothing else. */
export function withAnswer<P extends PlanDials>(p: P, a: Answer): P {
  const q: Record<string, unknown> = { ...p };
  for (const [k, v] of Object.entries(a.min ?? {})) if ((q[k] as number) < (v as number)) q[k] = v;
  for (const [k, v] of Object.entries(a.max ?? {})) if ((q[k] as number) > (v as number)) q[k] = v;
  for (const [k, v] of Object.entries(a.is ?? {})) q[k] = v;
  return q as unknown as P;
}

/** The weak spots the style check measures: one style each, the attribute it should punish most. */
export const HUNT_CHECKS: { style: StyleId; attr: AttrKey }[] = [
  { style: "sok", attr: "footwork" },
  { style: "khao", attr: "clinchControl" },
  { style: "pressure", attr: "cardio" },
  { style: "dutch", attr: "toughness" },
  { style: "slugger", attr: "chin" },
  { style: "outBoxer", attr: "footwork" },
  { style: "counter", attr: "fightIQ" },
  { style: "chain", attr: "tdd" },
  { style: "rider", attr: "bottomGame" },
  { style: "subHunter", attr: "subDef" },
];

/** The styles that counter this one, and the ones it counters. */
export function countersOf(id: StyleId): { beats: Counter[]; beatenBy: Counter[] } {
  return { beats: COUNTERS.filter((c) => c.a === id), beatenBy: COUNTERS.filter((c) => c.b === id) };
}

/** The styles that hunt an attribute. */
export function huntersOf(attr: AttrKey): StyleId[] {
  return (Object.keys(HUNTS) as StyleId[]).filter((id) => HUNTS[id].some((h) => h.attr === attr));
}
