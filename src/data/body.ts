// The body: height, reach, build and walking weight, and what each one does.
//
// Like the player builders in NBA 2K and the body types in EA UFC, the frame
// moves points between attributes rather than adding any: the overall stays the
// same, the fighter changes shape. Height trades strength for footwork; reach wins
// at range and costs a little in the pocket (in the fight engine); a build trades
// the gas tank against power, or speed against a chin and a base; and the walking
// weight is the oldest bargain in the sport, size on fight night against a harder
// cut, which drains the cardio and the chin and risks missing weight.

import { clamp } from "../core/util";
import { DIVISIONS, typicalWalk, type DivisionId } from "./divisions";
import type { AttrKey } from "../model/attributes";

export type Build = "lean" | "athletic" | "muscular" | "stocky";

export const BUILD_IDS: Build[] = ["lean", "athletic", "muscular", "stocky"];

export interface BuildDef {
  name: string;
  /** One line for the picker. */
  sub: string;
  desc: string;
  /** How the walking weight sits against the division's usual, as a share of the limit. */
  walk: number;
  /** Attribute points moved, before the overall is set (they sum to about zero). */
  mods: Partial<Record<AttrKey, number>>;
}

export const BUILDS: Record<Build, BuildDef> = {
  lean: {
    name: "Lean",
    sub: "Gas tank and speed",
    desc: "Wiry and light: a deep gas tank, quick hands and fast recovery between rounds, at the cost of strength in the clinch and some pop in the punches. Walks around lighter, so the cut is easy.",
    walk: -0.025,
    mods: { cardio: 1.2, recovery: 0.6, speed: 0.6, strength: -1.0, power: -0.8, toughness: -0.3, chin: -0.3 },
  },
  athletic: {
    name: "Athletic",
    sub: "Balanced",
    desc: "The usual fighter's frame: nothing given up, nothing extra.",
    walk: 0,
    mods: {},
  },
  muscular: {
    name: "Muscular",
    sub: "Power and strength",
    desc: "Dense muscle: heavy hands and strength on the fence and on top, but muscle burns oxygen, so the gas tank and the recovery suffer. Walks around heavier: a bigger cut.",
    walk: 0.025,
    mods: { strength: 1.2, power: 0.9, cardio: -1.1, recovery: -0.5, speed: -0.5 },
  },
  stocky: {
    name: "Stocky",
    sub: "Chin and base",
    desc: "Thick through the neck and the hips: a chin, a body that takes punishment and a base that's hard to take down, but slower feet and less snap in the kicks.",
    walk: 0.015,
    mods: { chin: 0.9, toughness: 0.6, tdd: 0.5, strength: 0.4, speed: -0.8, footwork: -0.8, kicks: -0.4, cardio: -0.4 },
  },
};

/**
 * Heavyweight has a limit and no weight: anything over the light heavyweights' 205 is one, and
 * nobody has to be near the top. The real ones whose articles give a weigh-in run from 224 to 265
 * (data/heavyweights.json); on the smaller shows they get lighter. Past 265 there is a cut to make,
 * like everybody else's.
 */
export const HEAVY_RANGE: [number, number] = [206, 285];

/**
 * What ten pounds more does to a heavyweight, and ten fewer the other way round: the light ones are
 * quick and don't tire, the heavy ones are strong, hit hard and are harder to move. Neither side is
 * the better one: at the same overall they win about as often as each other, as the real ones do
 * (scripts/check-engine.ts).
 */
export const HEAVY_TEN: Partial<Record<AttrKey, number>> = {
  strength: 0.6, power: 0.25, chin: 0.1, toughness: 0.1, clinchControl: 0.15, topControl: 0.15,
  speed: -0.5, footwork: -0.35, cardio: -0.5, recovery: -0.2, workRate: -0.15,
};

/** What a heavyweight's body does to the attributes when it is this many pounds heavier (or lighter, under nothing). */
export function heavyEffects(lb: number): Partial<Record<AttrKey, number>> {
  return Object.fromEntries((Object.entries(HEAVY_TEN) as [AttrKey, number][]).map(([k, v]) => [k, (v * lb) / 10]));
}

const HEAVY_WORDS: [AttrKey, string][] = [["speed", "speed"], ["cardio", "cardio"], ["footwork", "footwork"], ["strength", "strength"], ["power", "power"], ["chin", "chin"]];

/** What so many pounds more (or fewer) do to a heavyweight, in words: "speed +0.9, cardio +0.9 and footwork +0.7, for strength −1.2, power −0.6 and chin −0.3". */
export function heavyTrade(lb: number): string {
  const e = heavyEffects(lb);
  const list = (up: boolean) => {
    const l = HEAVY_WORDS.filter(([k]) => (up ? e[k]! >= 0.05 : e[k]! <= -0.05)).map(([k, n]) => `${n} ${up ? "+" : "−"}${Math.abs(e[k]!).toFixed(1)}`);
    return l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : (l[0] ?? "");
  };
  const [up, down] = [list(true), list(false)];
  return up && down ? `${up}, for ${down}` : "";
}

/**
 * A heavyweight's walking weight from one normal draw: around `mean`, a little more for the tall ones.
 * As drawn for the world's own (243, 14): one in ten under 225, about as many at 260 and over, and one
 * in twenty who has to cut to make 265.
 */
export function heavyWalk(height: number, z: number, mean = 243, sd = 14): number {
  return Math.round(clamp(mean + (height - DIVISIONS.HW.height) * 2 + z * sd, HEAVY_RANGE[0] + 1, HEAVY_RANGE[1] - 1));
}

/** Pounds a build sits over or under the division's usual walking weight: more of them at heavyweight, where nothing has to come off. */
export function buildPounds(d: DivisionId, build: Build): number {
  if (d === "HW") return { lean: -18, athletic: 0, muscular: 14, stocky: 12 }[build];
  return BUILDS[build].walk * DIVISIONS[d].limit;
}

/** The walking weights a fighter can carry at this division (lb). */
export function walkRange(d: DivisionId): [number, number] {
  const def = DIVISIONS[d];
  if (d === "HW") return HEAVY_RANGE;
  return def.sex === "F" ? [Math.round(def.limit * 1.03), Math.round(def.limit * 1.17)] : [Math.round(def.limit * 1.04), Math.round(def.limit * 1.19)];
}

/** Where a build walks around at this division. */
export function defaultWalk(d: DivisionId, build: Build): number {
  const [lo, hi] = walkRange(d);
  return Math.round(Math.min(hi, Math.max(lo, typicalWalk(d) + buildPounds(d, build))));
}

/**
 * The attribute points the body moves, before the overall is set: what the
 * generator applies, and what the creation screen shows. Taller means more
 * footwork and less strength; every pound over the division's usual walking
 * weight is strength on the night (at heavyweight it is a whole kind of fighter,
 * heavyEffects); a build moves its own points.
 */
export function bodyEffects(d: DivisionId, height: number, walk: number, build?: Build): Partial<Record<AttrKey, number>> {
  const def = DIVISIONS[d];
  const tall = (height - def.height) / 3;
  const over = walk - typicalWalk(d);
  const e: Partial<Record<AttrKey, number>> = d === "HW" ? heavyEffects(over) : { strength: over / (def.limit * 0.03) };
  e.strength = (e.strength ?? 0) - tall * 0.6;
  e.footwork = (e.footwork ?? 0) + tall * 0.3;
  if (build) for (const [k, v] of Object.entries(BUILDS[build].mods) as [AttrKey, number][]) e[k] = (e[k] ?? 0) + v;
  return e;
}

/**
 * How hard the cut is from this walking weight over a full camp, as the weigh-in
 * reads it (career/camp.ts): the share over the limit, times ten, less the camp.
 */
export function cutDifficulty(d: DivisionId, walk: number): { lb: number; pct: number; label: "none" | "easy" | "normal" | "hard" | "brutal" } {
  const limit = DIVISIONS[d].limit;
  const lb = Math.max(0, walk - limit);
  const pct = lb / limit;
  // The usual cut is about 12% (11% for the women): a normal one. The weigh-in starts
  // to bite past 14%, and past 17% a miss or a drained night gets likely.
  const label = pct < 0.02 ? "none" : pct < 0.08 ? "easy" : pct < 0.14 ? "normal" : pct < 0.17 ? "hard" : "brutal";
  return { lb, pct, label };
}

/**
 * How a reach compares on the real UFC and PFL rosters (reach minus height: the
 * median is +1.5", nine in ten are between -1" and +5", the longest +9").
 */
export function apeBand(ape: number): { label: string; note: string; tone: "" | "good" | "gold" | "short" } {
  if (ape >= 7) return { label: "Freakish", note: 'Top 1%: Jon Jones is +8.5", Sergei Pavlovich +9".', tone: "gold" };
  if (ape >= 5.5) return { label: "Very long", note: 'Top 5%, like Kevin Holland (+6").', tone: "good" };
  if (ape >= 3.5) return { label: "Long", note: "Longer than most fighters of that height.", tone: "good" };
  if (ape >= 0) return { label: "Average", note: 'The UFC median is +1.5".', tone: "" };
  if (ape >= -1) return { label: "Short", note: "Shorter than most fighters of that height.", tone: "short" };
  return { label: "Very short", note: "The bottom 2% of the UFC.", tone: "short" };
}

/**
 * How a frame, the height and the reach, sits among a division's: 0 is its average, and one in ten
 * is under about -0.7. Nobody on the October 2026 welterweight roster is under -1.25 (a 5'9"
 * fighter with a 69" reach); Ilia Topuria, 5'7" with a 69" reach, would be at -1.6 there.
 */
export function frameFit(f: { height: number; reach: number }, d: DivisionId): number {
  const def = DIVISIONS[d];
  return (0.5 * (f.height - def.height)) / 3 + (0.5 * (f.reach - def.reach)) / 3.5;
}

/** Under this a frame is too short for a division to be sent there: among the shortest few who fight at it. */
export const TOO_SHORT = -0.9;

/** How short a frame is for a division, 0 where it fits to 1.2: from 1, almost nobody that size fights there. */
export function shortFor(f: { height: number; reach: number }, d: DivisionId): number {
  return clamp((-0.3 - frameFit(f, d)) / 0.9, 0, 1.2);
}

/** Points of speed it costs to carry a division's weight on a frame all the way short for it (shortFor of 1). */
export const DRAG = 2.7;
/** What goes with each point of speed: the extra weight slows the feet and empties the tank. */
const CARRYING: Partial<Record<AttrKey, number>> = { speed: 1, footwork: 0.5, cardio: 0.35 };
/** What being the small man costs there, on a frame all the way short: bigger opponents are harder to take down, to hold and to hurt, and they hit harder. */
const GIVING_SIZE: Partial<Record<AttrKey, number>> = { strength: 2, takedowns: 1.9, tdd: 1.9, clinchControl: 1.9, topControl: 1.5, power: 1.5, chin: 1 };

/** Take the cost of a short frame off the attributes (or give it back, with numbers under nothing): `drag` points of speed and what goes with them, `small` shares of the size given away. */
export function payFrame(a: Record<AttrKey, number>, drag: number, small: number): void {
  for (const [k, v] of Object.entries(CARRYING) as [AttrKey, number][]) a[k] = clamp(a[k] - v * drag, 1, 20);
  for (const [k, v] of Object.entries(GIVING_SIZE) as [AttrKey, number][]) a[k] = clamp(a[k] - v * small, 1, 20);
}

/**
 * How a fighter's size reads at a division: walking under the weight its fighters usually carry
 * (undersized), within it, or over. A frame built for a lighter division and bulked into the
 * bottom of this one is still the small man. The pounds given away are against the middle.
 */
export function sizeAt(f: { walk: number; frame?: number }, d: DivisionId, walk = f.walk): { kind: "small" | "fine" | "big"; give: number } {
  const [lo, hi] = walkRange(d);
  const mid = (lo + hi) / 2;
  // Nobody is the wrong size for heavyweight: the pounds are in the attributes (HEAVY_TEN).
  if (d === "HW") return { kind: "fine", give: Math.round(typicalWalk(d) - walk) };
  if (walk < lo || (f.frame !== undefined && f.frame < lo && walk < lo + (hi - lo) * 0.3)) return { kind: "small", give: Math.round(mid - walk) };
  if (walk > hi) return { kind: "big", give: Math.round(mid - walk) };
  return { kind: "fine", give: Math.round(mid - walk) };
}
