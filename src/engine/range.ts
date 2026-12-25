// The range battle. On the feet a fight happens at three distances, and then there's
// the clinch: long range (kicks, the jab, the teep), boxing range (straight punches
// and hooks), inside (elbows, uppercuts, short hooks and body shots, inside the reach)
// and the clinch (knees, elbows, short punches, takedowns).
//
// Reach rules at long range. Inside, it turns against a fighter: long punches and
// kicks get jammed. A style built for close range (the elbow fighter, the knee
// fighter, the peek-a-boo boxer) folds the long arms and doesn't mind: elbows and
// knees need no reach, and in the clinch the taller fighter drives the knees up. So
// a long elbow fighter has the best of both, and a short one beats the reach the
// moment it gets inside.
//
// Each fighter wants the fight where they are best, and getting it there is a fight
// of its own: footwork, reach, the jab and the teep keep it long; cutting off the
// cage, head movement and a will to stay in the pocket bring it in, and the way in
// can cost a teep to the chest.

import { clamp } from "../core/util";
import type { Fighter } from "../model/types";
import { FIGHT_STYLES, type StyleId, type Traits } from "../data/fightstyles";
import type { TechId } from "../data/techniques";
import { TRAIT_KEYS, traitsOf } from "../world/fightstyle";
import type { StrikeId } from "./strikes";

export type RangeId = "long" | "mid" | "inside" | "clinch";
export const RANGE_IDS: RangeId[] = ["long", "mid", "inside", "clinch"];
/** The standing ranges in the engine's order (the fight's range 0, 1 and 2). */
export const STANDING: RangeId[] = ["long", "mid", "inside"];

export const RANGE_NAMES: Record<RangeId, string> = { long: "Long range", mid: "Boxing range", inside: "Inside", clinch: "Clinch" };
export const RANGE_SHORT: Record<RangeId, string> = { long: "Long", mid: "Boxing", inside: "Inside", clinch: "Clinch" };
export const RANGE_DESC: Record<RangeId, string> = {
  long: "Kicking range: the jab, the teep and kicks to every level. Reach rules here.",
  mid: "Boxing range: straight punches and hooks. Even for reach: the straight shots gain what the hooks lose.",
  inside: "Inside the reach: elbows, uppercuts, short hooks and body shots. Long punches and kicks get jammed.",
  clinch: "Tied up: knees, elbows, short punches and takedowns. The taller fighter drives the knees up.",
};

/**
 * Thrown with the arm or the leg extended: these need room, and get jammed inside.
 * Low kicks aren't: the Dutch and Kyokushin fighters chop the thigh from close up.
 */
export const LONG_WEAPONS: ReadonlySet<StrikeId> = new Set<StrikeId>([
  "jab", "cross", "overhand", "superman", "spinFist", "bodyKick", "headKick", "switchKick", "teep", "spinKick", "questionMark",
]);
/** Thrown with a bent arm: no reach needed. */
export const SHORT_WEAPONS: ReadonlySet<StrikeId> = new Set<StrikeId>(["hook", "uppercut", "bodyPunch", "elbow"]);

/**
 * The engine's numbers, shared with the screens so what they show is what the fight
 * uses. Accuracy changes multiply a strike's chance to land.
 */
export const RANGE_K = {
  /** Long range: per inch of reach, every strike. */
  reachLong: 0.02,
  /** Boxing range: per inch, the long weapons gain it and the short ones lose it. */
  reachMid: 0.004,
  /** Inside, per inch: what the longer fighter loses with long weapons, and with short ones... */
  jamLong: 0.016,
  jamShort: 0.006,
  /** ...less this share of it for a fighter built for close range (at a full inside rating). */
  fold: 0.75,
  /** Per point of style edge at each range (each rating runs 0 to 1). */
  style: { long: 0.15, mid: 0.12, inside: 0.1, clinch: 0.12 } as Record<RangeId, number>,
  /** Clinch knees: per inch of height. */
  kneeHeight: 0.008,
  /** The fight for the distance: per inch of reach for the one keeping it long... */
  keepReach: 0.01,
  /** ...and per point of each side's rating at keeping it long or bringing it in... */
  control: 0.2,
  /** ...and per step of the closer's tempo dial over normal. */
  tempoPush: 0.12,
  /** The chance of being met on the way in: the base, per point of keeping against getting in, per inch. */
  stopBase: 0.2,
  stopCraft: 0.45,
  stopReach: 0.012,
  /** Whoever just got in throws first this often; whoever kept the range they wanted, this often. */
  first: 0.55,
  keepFirst: 0,
  /** The fight wanders a step this often, whatever anyone wants. */
  drift: 0.2,
  /** The chance of being met on the way in, per step (long range to inside is two of them). */
  stopStep: 0.75,
  /** Backing out: the chance of a shot following, for a fighter built for close range per point of that rating... */
  exitBase: 0.07,
  exitCraft: 0.34,
  /** ...against the footwork of the one backing out (per point over an ordinary 12, as a rate), and how much easier it lands. */
  exitFeet: 3.2,
  exitAcc: 1.25,
  /** Stamina a pressure fighter takes from the one walking backwards, each exchange, and on the fence. */
  pressBack: 0.07,
  pressFence: 0.22,
  /** How much less a fighter leads at a range they don't want, per point of the plan's pull away from it. */
  dislike: 0.3,
  /** Stamina a fighter pays for each exchange they lead, per point of the tempo dial's pace over normal. */
  tempoCost: 1.5,
  /** How much more often a fighter walking forward eats a counter, per point of walking forward (0 to 1.5). */
  walkOnto: 0.25,
  /** What a fighter throws: inside, the short shots per point of the inside rating (and the long ones less), at long range the long ones. */
  pickShort: 0.45,
  pickLongInside: 0.25,
  pickLong: 0.3,
};

/** How good a fighter's style is at each range, and at winning the distance, each 0..1. */
export interface RangeProfile {
  long: number;
  mid: number;
  inside: number;
  clinch: number;
  /** Keeping it long: the jab, the teep, the footwork of a range fighter. */
  keep: number;
  /** Bringing it in: cutting off the cage, slipping the jab, a will to stay in the pocket. */
  close: number;
}

const c01 = (v: number) => clamp(v, 0, 1);

/**
 * What the styles (at their mastery) and the techniques make of each range. The
 * attributes do their own work in the engine; this is the craft on top of them.
 * Under amateur rules there are no elbows, so they count for nothing.
 */
export function rangeProfile(f: Fighter, traits: Traits = traitsOf(f), noElbows = false): RangeProfile {
  const t = noElbows ? { ...traits, elbow: 0 } : traits;
  const k = f.tech;
  const elbows = noElbows ? 0 : k.elbows ?? 0;
  return {
    long: c01(0.6 * t.range + 0.5 * t.teep + 0.45 * t.kick + 0.35 * t.jab + 0.3 * t.blitz + 0.35 * t.flash + 0.15 * t.lowKick + 0.15 * t.stepIn + 0.2 * t.adapt
      + 0.04 * (k.teep ?? 0) + 0.03 * (k.jab ?? 0) + 0.015 * ((k.bodyKick ?? 0) + (k.headKick ?? 0) + (k.switchKick ?? 0))),
    mid: c01(0.45 * t.counter + 0.35 * t.jab + 0.35 * t.power + 0.3 * t.volume + 0.3 * t.lowKick + 0.25 * t.mix + 0.2 * t.read + 0.3 * t.roll + 0.45 * t.stepIn + 0.2 * t.threat
      + 0.03 * ((k.counterRight ?? 0) + (k.checkHook ?? 0) + (k.overhand ?? 0)) + 0.015 * ((k.calfKick ?? 0) + (k.legKick ?? 0))),
    inside: c01(0.9 * t.inside + 0.75 * t.elbow + 0.25 * t.body + 0.2 * t.power + 0.2 * t.clinch + 0.15 * t.headMove + 0.3 * t.brawl + 0.2 * t.wade + 0.15 * t.iron + 0.15 * t.roll
      + 0.05 * (elbows + (k.uppercut ?? 0)) + 0.04 * (k.liverShot ?? 0)),
    clinch: c01(1.0 * t.clinch + 0.25 * t.elbow + 0.45 * t.fence + 0.4 * t.throw + 0.15 * t.catch + 0.1 * t.inside + 0.4 * t.pin + 0.45 * t.lock
      + 0.06 * (k.plumKnees ?? 0) + 0.03 * (elbows + (k.cageWrestling ?? 0) + (k.bodyLock ?? 0) + (k.judoThrow ?? 0)) + 0.02 * (k.trip ?? 0)),
    keep: c01(0.55 * t.range + 0.4 * t.teep + 0.3 * t.jab + 0.2 * t.counter + 0.15 * t.blitz + 0.2 * t.kick + 0.04 * (k.teep ?? 0) + 0.03 * (k.jab ?? 0)),
    close: c01(0.5 * t.cage + 0.35 * t.headMove + 0.45 * t.inside + 0.4 * t.clinch + 0.2 * t.elbow + 0.15 * t.volume + 0.35 * t.wade + 0.3 * t.stepIn + 0.25 * t.brawl + 0.2 * t.roll + 0.25 * t.lock),
  };
}

/** A style on its own at full mastery, with its signature techniques drilled: what the style picker shows. */
export function styleRangeProfile(id: StyleId): RangeProfile {
  const st = FIGHT_STYLES[id];
  const t = {} as Traits;
  for (const k of TRAIT_KEYS) t[k] = st.t[k] ?? 0;
  const tech: Partial<Record<TechId, number>> = {};
  st.tech.forEach((x, i) => (tech[x] = i >= 2 ? 1 : 2));
  return rangeProfile({ tech } as Fighter, t);
}

/** Where a profile is at its best: the highest rating (inside and the clinch first on a tie). */
export function homeRange(rp: RangeProfile): RangeId {
  let best: RangeId = "inside";
  for (const r of ["clinch", "long", "mid"] as RangeId[]) if (rp[r] > rp[best] + 1e-9) best = r;
  return best;
}

/** What a fighter's styles bring to a range, in a few words. */
const CRAFT: Record<RangeId, [keyof Traits, string][]> = {
  long: [["teep", "the teep"], ["kick", "the kicks"], ["range", "footwork at range"], ["jab", "the jab"], ["flash", "head kicks"], ["blitz", "blitzing in"], ["stepIn", "kicks to step in behind"]],
  mid: [["counter", "counters"], ["power", "power"], ["volume", "volume"], ["lowKick", "low kicks"], ["jab", "the jab"], ["mix", "mixing it up"], ["roll", "the shoulder roll"], ["stepIn", "the step in behind the kick"], ["threat", "the takedown threat"]],
  inside: [["elbow", "elbows"], ["inside", "short hooks and uppercuts"], ["clinch", "knees in close"], ["body", "body shots"], ["headMove", "slipping inside"], ["brawl", "swinging back"], ["wade", "walking through kicks"]],
  clinch: [["clinch", "the plum and knees"], ["fence", "fence work"], ["throw", "throws"], ["elbow", "elbows"], ["catch", "catching kicks"], ["lock", "the body lock"], ["pin", "pinning on the fence"]],
};

/** A fighter's craft at a range in a few words, strongest first (no elbows under amateur rules). */
export function craftWords(f: Fighter, r: RangeId, n = 2, am = false): string[] {
  const t = traitsOf(f);
  return CRAFT[r]
    .filter(([k]) => !(am && k === "elbow"))
    .map(([k, w]) => [t[k], w] as [number, string])
    .filter(([v]) => v >= 0.15)
    .sort((a, b) => b[0] - a[0])
    .slice(0, n)
    .map(([, w]) => w);
}

/** A fighter as the range battle sees them: the craft, the reach and the height. */
export interface RangeSide {
  rp: RangeProfile;
  reach: number;
  height: number;
}

export function rangeSide(f: Fighter, rp: RangeProfile = rangeProfile(f)): RangeSide {
  return { rp, reach: f.reach, height: f.height };
}

/** Inside, the share of short weapons a fighter throws: more for one built for it. */
export const shortShare = (rp: RangeProfile) => 0.45 + 0.35 * rp.inside;

/** What folding the arms takes back of the jam, 0..fold. */
export const foldOf = (rp: RangeProfile) => RANGE_K.fold * rp.inside;

/** Inside, how much accuracy the jam takes from the longer fighter's usual mix of shots (0 for the shorter one). */
export function jamOf(me: RangeSide, opp: RangeSide): number {
  const reach = clamp(me.reach - opp.reach, 0, 8);
  if (reach <= 0) return 0;
  const s = shortShare(me.rp);
  return reach * (s * RANGE_K.jamShort + (1 - s) * RANGE_K.jamLong) * (1 - foldOf(me.rp));
}

/** A's accuracy at a range against B, as a multiplier. */
function accAt(a: RangeSide, b: RangeSide, r: RangeId): number {
  const reach = clamp(a.reach - b.reach, -8, 8);
  const style = 1 + RANGE_K.style[r] * (a.rp[r] - b.rp[r]);
  if (r === "long") return style * (1 + reach * RANGE_K.reachLong);
  // At boxing range the straight shots gain what the hooks lose: about even for reach.
  if (r === "mid") return style;
  if (r === "inside") return style * (1 - jamOf(a, b));
  // Knees are about half of what's thrown in the clinch.
  return style * (1 + 0.5 * RANGE_K.kneeHeight * clamp(a.height - b.height, -8, 8));
}

export type RangeEdges = Record<RangeId, number>;

/** Where A has the edge: at each range, A's accuracy over B's, less one (0.12 is 12% more). */
export function rangeEdges(a: RangeSide, b: RangeSide): RangeEdges {
  const out = {} as RangeEdges;
  for (const r of RANGE_IDS) out[r] = accAt(a, b, r) / accAt(b, a, r) - 1;
  return out;
}

/** What getting inside is worth: the edge in there, and the clinch it leads to. */
const insideValue = (e: RangeEdges) => e.inside + 0.6 * Math.max(0, e.clinch);

/** Where one fighter has the edge on another, as the engine works it out at the bell (no elbows under amateur rules). */
export function edgesFor(me: Fighter, opp: Fighter, am = false): RangeEdges {
  return rangeEdges(rangeSide(me, rangeProfile(me, traitsOf(me), am)), rangeSide(opp, rangeProfile(opp, traitsOf(opp), am)));
}

/** The standing range to fight at: the biggest edge, and boxing range when nothing stands out. */
export function bestRange(e: RangeEdges): "long" | "mid" | "inside" {
  // Inside is also the way to the clinch: a knee fighter wants to be close.
  const inside = insideValue(e);
  if (inside > e.mid + 0.03 && inside >= e.long) return "inside";
  if (e.long > e.mid + 0.03 && e.long > inside) return "long";
  return "mid";
}

/**
 * The plan's range (-2 long .. 2 in the pocket) and clinch (-2 avoid .. 2 seek) a camp
 * would set from the edges, starting from what the style likes.
 */
export function rangeDials(e: RangeEdges, range: number, clinch: number): { range: number; clinch: number } {
  const best = bestRange(e);
  let r = range;
  if (best === "inside") r = insideValue(e) - e.mid > 0.1 ? 2 : Math.max(range, 1);
  else if (best === "long") r = e.long - e.mid > 0.1 ? -2 : Math.min(range, -1);
  else if (range === 2 && e.inside < e.mid) r = 1;
  else if (range === -2 && e.long < e.mid) r = -1;
  let c = clinch;
  if (e.clinch > 0.08) c = Math.min(2, Math.max(c, 0) + 1);
  else if (e.clinch < -0.1) c = Math.max(-2, Math.min(c, 0) - 1);
  return { range: r, clinch: c };
}

/** How a plan's range dial (-2..2) reads on the feet: the longer fighter drifts long, and "Get inside!" commits. */
export const WANT = { perDial: 0.5, perInch: -0.04, inside: 0.6, long: -0.35, close: 0.45 };

/** Where a plan takes the fight on the feet, as the engine reads it. */
export function planRange(dial: number, reachDiff: number, inside = false): "long" | "mid" | "inside" {
  const pref = dial * WANT.perDial + reachDiff * WANT.perInch + (inside ? WANT.inside : 0);
  return pref < WANT.long ? "long" : pref > WANT.close ? "inside" : "mid";
}

/** The plan's range dial that takes the fight to a range with this reach difference: the gentlest one that does. */
export function dialFor(target: "long" | "mid" | "inside", reachDiff: number): number {
  const order = target === "inside" ? [1, 2] : target === "long" ? [-1, -2] : [0, 1, -1];
  return order.find((d) => planRange(d, reachDiff) === target) ?? order[order.length - 1];
}

/**
 * The fight for the distance when one wants it closer than the other: the closer's
 * score against the keeper's, from footwork as the engine reads it (0..1) plus the
 * craft and the reach. Above 0 the closer is likelier to get it there.
 */
export function distanceScore(fwCloser: number, fwKeeper: number, closer: RangeSide, keeper: RangeSide, hold: "long" | "mid" = "long"): number {
  const c = fwCloser + RANGE_K.control * closer.rp.close;
  const k = fwKeeper + RANGE_K.control * keepAt(keeper.rp, hold) + RANGE_K.keepReach * clamp(keeper.reach - closer.reach, -8, 8);
  return c - k;
}

/** Holding the fight at a range: long range is the jab and the teep; boxing range is also the combinations that keep a pressure fighter honest. */
export const keepAt = (rp: RangeProfile, hold: "long" | "mid") => (hold === "long" ? rp.keep : Math.max(rp.keep, 0.5 * (rp.keep + rp.mid)));

/** The chance the closer wins a moment of the fight for the distance. */
export const closerWins = (score: number) => clamp(0.5 + score * 1.2, 0.15, 0.85);

/** Coming in past a fighter who wants it long: the chance of being met with something on the way. */
export function stopChance(closer: RangeSide, keeper: RangeSide): number {
  const reach = clamp(keeper.reach - closer.reach, -8, 8);
  return clamp(RANGE_K.stopBase + RANGE_K.stopCraft * (keeper.rp.keep - 0.6 * closer.rp.close) + RANGE_K.stopReach * reach, 0.05, 0.45);
}
