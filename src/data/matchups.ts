// Matchups. Every style's tools hit a particular defence: elbows inside punish feet that
// can't take an angle out, leg kicks punish legs that can't take them, a chain wrestler
// punishes poor takedown defence. That's what a style hunts, and the engine does the
// hunting (engine/sim.ts); this is the list the screens, the camps' plans and the style
// check read. Then the counters: some styles beat others whatever the attributes, the way
// a counter-puncher feeds on a pressure fighter who walks onto shots.

import type { AttrKey } from "../model/attributes";
import type { StyleId } from "./fightstyles";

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
  kyokushin: [{ attr: "toughness", how: "body shots and low kicks wear down a fighter who can't take them" }],
  point: [{ attr: "speed", how: "blitzes in faster than a slow fighter can react" }],
  flash: [{ attr: "strikeDef", how: "head kicks find a low guard" }],
  sanda: [{ attr: "kicks", how: "catches a sloppy kick and dumps the kicker" }],
  volume: [{ attr: "cardio", how: "the pace never drops, and a small gas tank can't keep up" }],
  brawler: [{ attr: "chin", how: "trades until somebody drops" }],
  basic: [],
  // Wrestling
  chain: [{ attr: "tdd", how: "doesn't stop at one shot, or two" }],
  blast: [{ attr: "tdd", how: "explodes through a double leg from the outside" }],
  grinder: [{ attr: "clinchControl", how: "pins a fighter on the fence who can't win the underhooks" }],
  scrambler: [{ attr: "scrambles", how: "wins every scramble and takes the back" }],
  pounder: [{ attr: "bottomGame", how: "postures up and punishes a fighter who can't work off the back" }],
  thrower: [{ attr: "clinchControl", how: "throws a fighter who clinches without the control to stop it" }],
  rider: [{ attr: "bottomGame", how: "rides the hips and drags a fighter back down every time" }],
  wrestleBoxer: [{ attr: "tdd", how: "strikes to set up the shot" }],
  clincher: [{ attr: "clinchControl", how: "dirty boxing on the fence against a fighter who can't tie up" }],
  functional: [],
  sprawl: [{ attr: "takedowns", how: "sprawls on a sloppy shot and punishes it" }],
  // Grappling
  subHunter: [{ attr: "subDef", how: "attacks the neck and the arms from everywhere" }],
  guard: [{ attr: "subDef", how: "triangles and armbars from the back against a fighter who postures up careless" }],
  backTaker: [{ attr: "scrambles", how: "takes the back the moment a fighter turns to get up" }],
  legLocker: [{ attr: "subDef", how: "finds the legs in every scramble" }],
  passer: [{ attr: "bottomGame", how: "passes the guard of a fighter who can't keep it" }],
  catchWrestler: [{ attr: "subDef", how: "cranks and locks from on top" }],
  positional: [{ attr: "bottomGame", how: "holds a fighter down who can't get out" }],
  getup: [],
};

/** A style that beats another whatever the attributes, and why. Kits fill the other slots (plain when not given). */
export interface Counter {
  a: StyleId;
  b: StyleId;
  why: string;
  /**
   * How much harder the counter's own tools work in this matchup: its style's traits count
   * (1 + edge) times (world/fightstyle.ts withCounters). Measured so each counter wins about
   * 60% between fighters who differ only in these two styles (npm run check:styles).
   */
  edge: number;
  /** The full three styles for each side, when the plain ones won't show it (the mat needs takedowns). */
  kitA?: [StyleId, StyleId, StyleId];
  kitB?: [StyleId, StyleId, StyleId];
}

export const COUNTERS: Counter[] = [
  { a: "counter", b: "pressure", edge: 1.59, why: "a pressure fighter walks onto the counters" },
  { a: "outBoxer", b: "counter", edge: 0.39, why: "the jab gives a counter-puncher nothing to counter, and the rounds go to the busier man" },
  { a: "pressure", b: "flash", edge: 0.92, why: "kicks need room, and a fighter on the fence has none" },
  { a: "tae", b: "outBoxer", edge: 1.41, why: "at range a kick outreaches the jab" },
  { a: "peekaboo", b: "tae", edge: 0.74, why: "inside, the kicks have no room and the hooks do" },
  { a: "sniper", b: "pressure", edge: 1.38, why: "calf kicks take the legs a pressure fighter walks forward on" },
  { a: "chain", b: "flash", edge: 1.82, why: "a kicker stands on one leg: the wrestler times the shot on the kick" },
  { a: "sprawl", b: "chain", edge: 0.24, why: "every stuffed shot is punished on the way back up" },
  { a: "thrower", b: "khao", edge: 0.1, why: "a knee fighter who grabs the neck gives up the hips for the throw" },
  { a: "guard", b: "pounder", edge: 1.04, why: "posturing up for the punches leaves the arms for the armbar and the triangle", kitA: ["basic", "functional", "guard"], kitB: ["basic", "pounder", "positional"] },
  { a: "rider", b: "guard", edge: 1.11, why: "a rider stays tight and smothers the guard before it can attack", kitA: ["basic", "rider", "positional"], kitB: ["basic", "functional", "guard"] },
  { a: "backTaker", b: "getup", edge: 0.1, why: "turning to stand up gives up the back", kitA: ["basic", "chain", "backTaker"], kitB: ["basic", "functional", "getup"] },
];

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
