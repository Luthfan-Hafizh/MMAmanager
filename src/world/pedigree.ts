// A background at the top of another combat sport: the Olympic wrestler, the world sambo
// champion, the IBJJF black-belt world champion. It opens doors in MMA the way it does
// in real life: no long amateur career needed, the regional promotions sign straight to a
// pro debut, and a world-level medallist draws the bigger promotions' interest early.

import type { Rng } from "../core/rng";
import { clamp } from "../core/util";
import type { BaseArt } from "../data/styles";
import type { AttrKey } from "../model/attributes";
import type { Fighter, Medal, Pedigree, PedigreeLevel, PedigreeSport } from "../model/types";
import { medalPoints } from "./amateur";

export const LEVEL_NAME: Record<PedigreeLevel, string> = {
  national: "National champion",
  continental: "Continental medallist",
  world: "World medallist",
  olympic: "Olympian",
};

const SPORT: Record<PedigreeSport, string> = {
  wrestling: "wrestling",
  judo: "judo",
  sambo: "sambo",
  boxing: "boxing",
  bjj: "jiu-jitsu",
  kickboxing: "kickboxing",
  muaythai: "Muay Thai",
  taekwondo: "taekwondo",
  karate: "karate",
};

/** The sport a base art comes from, for a pedigree (none for MMA from the start or a brawler). */
export function sportOfArt(art: BaseArt): PedigreeSport | null {
  if (art === "greco" || art === "wrestling") return "wrestling";
  if (art === "mma" || art === "brawler") return null;
  return art;
}

/** "Olympian in wrestling (bronze)", "World medallist in sambo (gold)", "National champion in judo". */
export function pedigreeText(p: Pedigree): string {
  const medal = p.medal && p.level !== "national" ? ` (${p.medal})` : "";
  return `${LEVEL_NAME[p.level]} in ${SPORT[p.sport]}${medal}`;
}

/** How much a pedigree counts for, 0..1 (an Olympic or world gold at the top). */
export function pedigreeWeight(p?: Pedigree): number {
  if (!p) return 0;
  const base = { national: 0.15, continental: 0.3, world: 0.55, olympic: 0.8 }[p.level];
  return clamp(base + (p.medal === "gold" ? 0.12 : p.medal === "silver" ? 0.06 : 0), 0, 1);
}

/** A world-level background (a world medal or the Olympics): turns pro without an amateur career. */
export function elitePedigree(p?: Pedigree): boolean {
  return !!p && (p.level === "world" || p.level === "olympic");
}

/** What a new professional's amateur career and background are worth to a promotion, 0..1. */
export function prospectValue(f: Fighter, year: number): number {
  const medals = (f.medals ?? []).filter((m: Medal) => m.year > year - 4).reduce((s, m) => s + medalPoints(m), 0);
  return clamp(medals / 80 + pedigreeWeight(f.pedigree) * 0.6, 0, 1);
}

/** An amateur the regional show signs straight to a pro debut: a world medal, a circuit title, or an elite background. */
export function straightToRegional(f: Fighter, year: number, age: number): boolean {
  if (!f.amateur || age < 18) return false;
  const big = (f.medals ?? []).some((m) => m.year > year - 3 && (m.kind === "worlds" || m.kind === "gamma" || (m.kind === "continental" && m.color === "gold")));
  return big || elitePedigree(f.pedigree);
}

/** A rare background for a new amateur: about one in seventy, mostly national level. */
export function rollPedigree(rng: Rng, f: Fighter): Pedigree | null {
  const sport = sportOfArt(f.base);
  if (!sport || !rng.chance(0.014)) return null;
  const r = rng.next();
  const level: PedigreeLevel = r < 0.6 ? "national" : r < 0.88 ? "continental" : r < 0.98 ? "world" : "olympic";
  const medal = level === "national" ? "gold" : rng.pick(["gold", "silver", "bronze", "bronze"] as const);
  return { sport, level, medal };
}

/** The attributes a background in a sport has built. */
const BUILT: Record<PedigreeSport, AttrKey[]> = {
  wrestling: ["takedowns", "tdd", "clinchControl", "topControl", "strength"],
  judo: ["takedowns", "clinchControl", "tdd", "scrambles"],
  sambo: ["takedowns", "subs", "topControl", "clinchControl"],
  boxing: ["boxing", "strikeDef", "footwork", "power"],
  bjj: ["subs", "subDef", "bottomGame", "scrambles"],
  kickboxing: ["kicks", "boxing", "strikeDef", "footwork"],
  muaythai: ["kicks", "clinchStrikes", "boxing", "toughness"],
  taekwondo: ["kicks", "footwork", "speed"],
  karate: ["footwork", "kicks", "strikeDef", "speed"],
};

/** A created fighter's pedigree: points in what the sport built (more for a higher level). */
export function applyPedigree(f: Fighter, p: Pedigree): void {
  f.pedigree = p;
  const add = { national: 0.8, continental: 1.2, world: 1.6, olympic: 2 }[p.level];
  for (const k of BUILT[p.sport]) f.attrs[k] = clamp(f.attrs[k] + add, 1, 20);
}
