// Body clocks: when a fighter's prime comes and how fast the body goes after it.
// Most fighters are at their best from the late twenties to about 32 (the top
// lightweights held their level from 30 to 34), but not all: explosive
// fighters burn early, and the technical ones keep learning into their thirties
// (Islam Makhachev took the welterweight belt at 34, Alexander Volkanovski won
// his back at 36), and a rare few last (Glover Teixeira won the light
// heavyweight title at 42). The clock leans on the way a fighter fights, and for
// the player's own fighters the life they lead moves it: wars and knockouts,
// brutal cuts and months of overtraining bring the fade forward; a nutritionist,
// a strength coach and good habits push it back.

import { hashString } from "../core/rng";
import { clamp, plural } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import type { StyleId } from "../data/fightstyles";
import type { AgingType, Fighter, World } from "../model/types";
import { fightStyle } from "./fightstyle";
import { chinKOs } from "./traits";

export interface ClockDef {
  id: AgingType;
  name: string;
  desc: string;
  /** Years the fade starts later (or earlier) than the usual. */
  shift: number;
  /** How fast the body goes once it does. */
  rate: number;
}

export const CLOCKS: Record<AgingType, ClockDef> = {
  early: { id: "early", name: "Early burner", desc: "Explosive and quick to the top: the prime comes in the mid-to-late twenties, and the speed starts to go at about 30.", shift: -1.5, rate: 1.25 },
  normal: { id: "normal", name: "Standard", desc: "The usual arc: better every year through the twenties, then at the best until about 32.", shift: 0, rate: 1 },
  late: { id: "late", name: "Late bloomer", desc: "Keeps learning into the thirties: the prime runs to about 34, as Makhachev's and Volkanovski's did.", shift: 2, rate: 0.8 },
  durable: { id: "durable", name: "Built to last", desc: "Rare: the body holds into the late thirties. Glover Teixeira won the UFC title at 42.", shift: 3, rate: 0.6 },
};

/** How a style ages: the technical and the controlling last, the explosive and the reckless burn. */
const LEAN: Partial<Record<StyleId, number>> = {
  outBoxer: 1, counter: 1, femur: 1, lak: 0.8, sniper: 0.6, point: 0.6,
  slugger: -1, brawler: -1, flash: -1, bouk: -0.8, pressure: -0.4, kyokushin: -0.4, mat: -0.4,
  passer: 1, chain: 0.8, rider: 0.8, grinder: 0.6, wrestleBoxer: 0.6, clincher: 0.5, catchWrestler: 0.5, positional: 0.7,
  guard: 0.5, backTaker: 0.4, subHunter: 0.4, legLocker: 0.4, thrower: 0.3,
  scrambler: -0.5, sprawl: -0.4, blast: -0.3,
};

/** -1 (built to burn early) to 1 (built to last), from the way the fighter fights. */
export function styleLean(f: Fighter): number {
  const st = fightStyle(f);
  return clamp(((LEAN[st.s] ?? 0) + (LEAN[st.w] ?? 0) + (LEAN[st.g] ?? 0)) / 2, -1, 1);
}

/**
 * A generated fighter's clock: one in five early, half standard, one in five late
 * and one in sixteen built to last, leaned by the way they fight. A fixed draw from
 * the fighter (no draw from the world's random numbers, so the rest of the world
 * comes out the same).
 */
export function rollClock(f: Fighter): AgingType {
  const u = (hashString(`${f.id}:${f.first}:${f.surname}:${f.birth}:clock`) % 100000) / 100000;
  const lean = styleLean(f);
  const weights: [AgingType, number][] = [
    ["early", 0.22 * (1 - 0.5 * lean)],
    ["normal", 0.5],
    ["late", 0.22 * (1 + 0.5 * lean)],
    ["durable", 0.06 * (1 + 0.6 * lean)],
  ];
  const sum = weights.reduce((a, [, x]) => a + x, 0);
  let acc = 0;
  for (const [id, x] of weights) {
    acc += x / sum;
    if (u < acc) return id;
  }
  return "normal";
}

/**
 * A real fighter's clock, from the record as the world began: the snapshot's own
 * read of the decline, except that a champion at 36 or more is built to last
 * (Volkanovski, Shevchenko), a top-five fighter past 33 who reads as standard is a
 * late bloomer, and a champion is never an early burner, nor is anyone still ranked
 * at 30 or more: an early burner's speed goes at about 30, and theirs plainly hasn't
 * (Saint Denis at 30, Oliveira at 36). (It used to make every ranked fighter of 34 or
 * more a late bloomer, and five years on the top fives were full of forty-year-olds.)
 */
export function realClock(age: number, rank: number | null, decline: number): AgingType {
  let c: AgingType = decline > 1.12 ? "early" : decline < 0.92 ? "late" : "normal";
  if (rank === 0 && age >= 36) return "durable";
  if (c === "early" && (rank === 0 || (rank !== null && age >= 30))) c = "normal";
  if (rank !== null && rank <= 5 && age >= 33 && c === "normal") c = "late";
  return c;
}

/** The player's own created fighter: never an early burner, a late bloomer when the style lasts, built to last when picked. */
export function createdClock(f: Fighter): AgingType {
  if (f.hid.lasting) return "durable";
  return styleLean(f) >= 0.35 ? "late" : "normal";
}

/** How the clock takes each part of the body: early burners lose the speed first; late bloomers keep the mind sharp. */
export function clockWeight(f: Fighter, attr: string): number {
  const c = f.hid.aging;
  if (c === "early") return attr === "speed" ? 1.3 : attr === "recovery" ? 1.2 : attr === "cardio" ? 1.15 : 1;
  if (c === "late" || c === "durable") return attr === "speed" ? 0.85 : attr === "recovery" ? 0.9 : attr === "fightIQ" || attr === "composure" ? 1.5 : 1;
  return 1;
}

export interface LongevityFactor {
  label: string;
  years: number;
}

/** What is moving the player's fighter's prime, in years (negative: the fade comes sooner). */
export function longevityFactors(w: World, f: Fighter): LongevityFactor[] {
  const out: LongevityFactor[] = [];
  const fc = w.career.fc[f.id];
  const kos = chinKOs(f);
  if (kos > 0) out.push({ label: `${kos} knockout loss${kos === 1 ? "" : "es"}`, years: -Math.min(1.5, kos * 0.25) });
  const limit = DIVISIONS[f.div].limit;
  const cut = f.walk / limit - 1;
  if (f.div !== "HW" && cut > 0.15) out.push({ label: `A brutal cut (${Math.round(cut * 100)}% of the limit)`, years: -1 });
  else if (f.div !== "HW" && cut > 0.12) out.push({ label: `A hard cut (${Math.round(cut * 100)}% of the limit)`, years: -0.5 });
  const hard = fc?.hardWeeks ?? 0;
  if (hard >= 6) out.push({ label: `${plural(hard, "week")} overtrained`, years: -Math.min(1, Math.floor(hard / 6) * 0.1) });
  if ((fc?.team?.nutrition ?? 0) > 0) out.push({ label: "A nutritionist", years: 0.4 });
  if ((fc?.team?.sc ?? 0) > 0) out.push({ label: "A strength and conditioning coach", years: 0.3 });
  if (f.pers.professionalism >= 15) out.push({ label: "A professional's habits", years: 0.3 });
  else if (f.pers.professionalism <= 7) out.push({ label: "Careless habits", years: -0.3 });
  return out;
}

/** The player's fighter's prime, moved by the life they lead (kept on the fighter, read by the aging). */
export function updateLongevity(w: World, f: Fighter): void {
  const years = longevityFactors(w, f).reduce((a, x) => a + x.years, 0);
  f.hid.lon = Math.round(clamp(years, -2.5, 1) * 100) / 100;
}

/**
 * The clock as the player can see it: their own fighters and the well-known (real,
 * or ranked in the UFC or the PFL) as they are; the rest a scout's read, right
 * about three times in four, else a neighbouring clock.
 */
export function clockRead(w: World, f: Fighter): { clock: ClockDef; sure: boolean } {
  const known = f.ctrl || f.real || ((f.promo === "ufc" || f.promo === "pfl" || f.promo === "one") && (w.promos[f.promo]?.ranks[f.div] ?? []).includes(f.id));
  if (known) return { clock: CLOCKS[f.hid.aging], sure: true };
  const u = (hashString(`${f.id}:read`) % 1000) / 1000;
  if (u < 0.75) return { clock: CLOCKS[f.hid.aging], sure: false };
  const next: Record<AgingType, AgingType> = { early: "normal", normal: u < 0.875 ? "early" : "late", late: "normal", durable: "late" };
  return { clock: CLOCKS[next[f.hid.aging]], sure: false };
}
