// The other combat sports an MMA fighter can step into for a night: the grappling arts (jiu-jitsu
// in the gi and without it, freestyle wrestling, sport sambo, judo), combat sambo (sambo with
// strikes) and the striking ones (boxing, kickboxing, Muay Thai). Each uses its own part of the
// MMA game, and sharpens that part: a wrestling match feeds the takedowns, a jiu-jitsu match the
// guard and the submissions, sambo the throws and the leg locks, a boxing match the hands.
//
// A promotion's say depends on the risk: grappling is usually fine, anything with strikes rarely
// is (Islam Makhachev was cleared for the combat sambo worlds in 2016; McGregor's boxing match
// was a UFC co-promotion).

import type { AttrKey } from "../model/attributes";
import type { DivisionId } from "./divisions";

export type XSport = "bjj" | "nogi" | "wrestling" | "sambo" | "judo" | "combatSambo" | "boxing" | "kickboxing" | "muaythai";

/** How a promotion sees it: grappling is low risk, combat sambo some, a striking sport a lot. */
export type XRisk = "grappling" | "combat" | "striking";

export interface XSportDef {
  id: XSport;
  name: string;
  /** "a jiu-jitsu match", "a boxing match". */
  match: string;
  risk: XRisk;
  /** The parts of the MMA game it tests, and how much each counts (the weights add to 1). */
  uses: Partial<Record<AttrKey, number>>;
  /** What it sharpens, more than the rest: the attributes a match moves. */
  grows: AttrKey[];
  /** Injury chance for a match, before the opponent and the result. */
  hurt: number;
  /** Fatigue a match leaves. */
  tiring: number;
}

export const XSPORTS: Record<XSport, XSportDef> = {
  bjj: {
    id: "bjj", name: "Jiu-jitsu (gi)", match: "a jiu-jitsu match", risk: "grappling",
    uses: { subs: 0.26, passing: 0.2, bottomGame: 0.2, subDef: 0.16, scrambles: 0.08, strength: 0.05, composure: 0.05 },
    grows: ["subs", "passing", "bottomGame", "subDef"], hurt: 0.04, tiring: 14,
  },
  nogi: {
    id: "nogi", name: "Submission grappling (no-gi)", match: "a no-gi grappling match", risk: "grappling",
    uses: { subs: 0.24, subDef: 0.17, passing: 0.15, bottomGame: 0.13, takedowns: 0.1, scrambles: 0.1, strength: 0.06, cardio: 0.05 },
    grows: ["subs", "subDef", "scrambles", "passing"], hurt: 0.05, tiring: 16,
  },
  wrestling: {
    id: "wrestling", name: "Freestyle wrestling", match: "a freestyle wrestling match", risk: "grappling",
    uses: { takedowns: 0.3, tdd: 0.24, scrambles: 0.14, topControl: 0.1, strength: 0.1, cardio: 0.07, speed: 0.05 },
    grows: ["takedowns", "tdd", "scrambles", "topControl"], hurt: 0.04, tiring: 18,
  },
  sambo: {
    id: "sambo", name: "Sport sambo", match: "a sambo match", risk: "grappling",
    uses: { takedowns: 0.24, clinchControl: 0.18, subs: 0.18, tdd: 0.14, strength: 0.12, subDef: 0.08, scrambles: 0.06 },
    grows: ["takedowns", "clinchControl", "subs", "tdd"], hurt: 0.05, tiring: 16,
  },
  judo: {
    id: "judo", name: "Judo", match: "a judo match", risk: "grappling",
    uses: { clinchControl: 0.3, takedowns: 0.28, tdd: 0.16, strength: 0.12, speed: 0.08, composure: 0.06 },
    grows: ["clinchControl", "takedowns", "tdd"], hurt: 0.04, tiring: 12,
  },
  combatSambo: {
    id: "combatSambo", name: "Combat sambo", match: "a combat sambo fight", risk: "combat",
    uses: { takedowns: 0.16, clinchControl: 0.12, boxing: 0.12, subs: 0.12, groundStrikes: 0.1, tdd: 0.1, power: 0.08, strikeDef: 0.08, chin: 0.06, cardio: 0.06 },
    grows: ["takedowns", "clinchControl", "groundStrikes", "boxing", "subs"], hurt: 0.1, tiring: 22,
  },
  boxing: {
    id: "boxing", name: "Boxing", match: "a boxing match", risk: "striking",
    uses: { boxing: 0.34, footwork: 0.16, strikeDef: 0.14, power: 0.12, counters: 0.1, chin: 0.08, cardio: 0.06 },
    grows: ["boxing", "footwork", "strikeDef", "counters"], hurt: 0.13, tiring: 26,
  },
  kickboxing: {
    id: "kickboxing", name: "Kickboxing", match: "a kickboxing fight", risk: "striking",
    uses: { kicks: 0.24, boxing: 0.24, footwork: 0.12, strikeDef: 0.12, power: 0.1, counters: 0.08, chin: 0.06, cardio: 0.04 },
    grows: ["kicks", "boxing", "strikeDef", "footwork"], hurt: 0.12, tiring: 24,
  },
  muaythai: {
    id: "muaythai", name: "Muay Thai", match: "a Muay Thai fight", risk: "striking",
    uses: { clinchStrikes: 0.22, kicks: 0.22, clinchControl: 0.14, boxing: 0.12, toughness: 0.1, power: 0.08, chin: 0.06, cardio: 0.06 },
    grows: ["clinchStrikes", "kicks", "clinchControl", "toughness"], hurt: 0.13, tiring: 26,
  },
};

/** The competitions: one-night superfights, tournaments, and the championships of each year. */
export type XCompKind = "superfight" | "invitational" | "tournament" | "worlds" | "crossover";

export interface XComp {
  id: string;
  name: string;
  sport: XSport;
  kind: XCompKind;
  /** Rounds to win in a bracket (3 for eight entrants); 1 for a single match. */
  rounds: number;
  city: string;
  country: string;
  /** Run by a promotion: approved without asking for its own fighters, and the only place two of them can meet. */
  own?: "ufc" | "one";
  /** Open to that promotion's fighters only (ONE's striking cards). */
  only?: boolean;
  /** Prize money for the winner (a tournament) or the purse (a superfight), at an ordinary level. */
  purse: number;
}

/** The championships with a date in the year: month (0-11) and the day of the month it starts. */
export interface XYearly extends XComp {
  month: number;
  day: number;
  /** Every second year only, in even (0) or odd (1) years. */
  every2?: 0 | 1;
  /** How good the fighter must be at the sport to be asked (0-20). */
  bar: number;
}

export const YEARLY: XYearly[] = [
  { id: "ibjjf-worlds", name: "World Jiu-Jitsu Championship (IBJJF)", sport: "bjj", kind: "worlds", rounds: 3, city: "Long Beach", country: "US", purse: 0, month: 4, day: 29, bar: 14.5 },
  { id: "adcc", name: "ADCC Submission Fighting World Championship", sport: "nogi", kind: "worlds", rounds: 3, city: "Las Vegas", country: "US", purse: 10000, month: 7, day: 16, every2: 0, bar: 15.5 },
  { id: "sambo-worlds", name: "World Sambo Championships (FIAS)", sport: "sambo", kind: "worlds", rounds: 3, city: "Astana", country: "KZ", purse: 0, month: 10, day: 7, bar: 13 },
  { id: "csambo-worlds", name: "World Combat Sambo Championships (FIAS)", sport: "combatSambo", kind: "worlds", rounds: 3, city: "Astana", country: "KZ", purse: 0, month: 10, day: 9, bar: 13 },
  { id: "judo-worlds", name: "Judo World Championships", sport: "judo", kind: "worlds", rounds: 3, city: "Budapest", country: "HU", purse: 0, month: 5, day: 13, bar: 15 },
];

/** Invitations that come up through the year, by sport. */
export const INVITATIONALS: XComp[] = [
  { id: "fpi", name: "UFC Fight Pass Invitational", sport: "nogi", kind: "superfight", rounds: 1, city: "Las Vegas", country: "US", own: "ufc", purse: 15000 },
  { id: "ufcbjj", name: "UFC BJJ", sport: "nogi", kind: "invitational", rounds: 3, city: "Las Vegas", country: "US", own: "ufc", purse: 25000 },
  { id: "one-grappling", name: "ONE Fight Night: submission grappling", sport: "nogi", kind: "superfight", rounds: 1, city: "Bangkok", country: "TH", own: "one", purse: 20000 },
  { id: "one-muaythai", name: "ONE Fight Night: Muay Thai", sport: "muaythai", kind: "superfight", rounds: 1, city: "Bangkok", country: "TH", own: "one", only: true, purse: 30000 },
  { id: "one-kickboxing", name: "ONE Fight Night: kickboxing", sport: "kickboxing", kind: "superfight", rounds: 1, city: "Singapore", country: "SG", own: "one", only: true, purse: 30000 },
  { id: "wno", name: "Who's Number One (Flograppling)", sport: "nogi", kind: "superfight", rounds: 1, city: "Austin", country: "US", purse: 12000 },
  { id: "craig-jones", name: "Craig Jones Invitational", sport: "nogi", kind: "invitational", rounds: 3, city: "Las Vegas", country: "US", purse: 40000 },
  { id: "polaris", name: "Polaris Pro Grappling", sport: "nogi", kind: "superfight", rounds: 1, city: "London", country: "GB", purse: 8000 },
  { id: "bjj-stars", name: "BJJ Stars", sport: "bjj", kind: "superfight", rounds: 1, city: "São Paulo", country: "BR", purse: 8000 },
  { id: "raf", name: "Real American Freestyle (RAF)", sport: "wrestling", kind: "superfight", rounds: 1, city: "Cleveland", country: "US", purse: 30000 },
  { id: "flo-wrestling", name: "Flowrestling Bout at the Garden", sport: "wrestling", kind: "superfight", rounds: 1, city: "New York", country: "US", purse: 15000 },
  { id: "sambo-cup", name: "President's Cup of Sambo", sport: "sambo", kind: "invitational", rounds: 3, city: "Moscow", country: "RU", purse: 6000 },
  { id: "csambo-cup", name: "International Combat Sambo Cup", sport: "combatSambo", kind: "invitational", rounds: 3, city: "Tashkent", country: "UZ", purse: 8000 },
  { id: "glory", name: "GLORY Kickboxing", sport: "kickboxing", kind: "superfight", rounds: 1, city: "Rotterdam", country: "NL", purse: 60000 },
  { id: "rws", name: "Rajadamnern World Series", sport: "muaythai", kind: "superfight", rounds: 1, city: "Bangkok", country: "TH", purse: 25000 },
];

/** The big boxing night, for the stars only. */
export const CROSSOVER: XComp = { id: "boxing-crossover", name: "Boxing crossover", sport: "boxing", kind: "crossover", rounds: 1, city: "Las Vegas", country: "US", purse: 0 };

/**
 * Real names at the top of the other sports, as opponents: [name, sport they're known for,
 * weight class nearest theirs, level on the 1-20 scale at that sport, country]. The level
 * is at the sport itself, not at MMA: Gordon Ryan in a no-gi match is a 19.5.
 */
export const XNAMES: [string, XSport, DivisionId, number, string][] = [
  ["Gordon Ryan", "nogi", "LHW", 19.6, "US"],
  ["Kade Ruotolo", "nogi", "LW", 18.6, "US"],
  ["Tye Ruotolo", "nogi", "WW", 18.6, "US"],
  ["Mica Galvão", "bjj", "LW", 18.8, "BR"],
  ["Nicholas Meregali", "bjj", "LHW", 18.7, "BR"],
  ["Felipe Pena", "nogi", "LHW", 18.2, "BR"],
  ["Giancarlo Bodoni", "nogi", "MW", 18.3, "US"],
  ["Craig Jones", "nogi", "MW", 17.8, "AU"],
  ["Lachlan Giles", "nogi", "WW", 17.6, "AU"],
  ["Mikey Musumeci", "nogi", "FLY", 18.8, "US"],
  ["Diogo Reis", "nogi", "BW", 17.6, "BR"],
  ["Gabriel Sousa", "nogi", "WW", 17.5, "BR"],
  ["Victor Hugo", "bjj", "HW", 17.8, "BR"],
  ["Ffion Davies", "nogi", "WFLY", 18.2, "GB"],
  ["Adele Fornarino", "nogi", "WSW", 17.6, "AU"],
  ["Gabi Garcia", "bjj", "WBW", 17.4, "BR"],
  ["Kyle Dake", "wrestling", "LW", 19.0, "US"],
  ["David Taylor", "wrestling", "WW", 18.7, "US"],
  ["Jordan Burroughs", "wrestling", "WW", 18.0, "US"],
  ["Kyle Snyder", "wrestling", "LHW", 18.9, "US"],
  ["Gable Steveson", "wrestling", "HW", 19.0, "US"],
  ["Zavur Uguev", "wrestling", "BW", 18.8, "RU"],
  ["Abdulrashid Sadulaev", "wrestling", "LHW", 19.5, "RU"],
  ["Hassan Yazdani", "wrestling", "MW", 18.9, "IR"],
  ["Helen Maroulis", "wrestling", "WSW", 18.4, "US"],
  ["Tamyra Mensah-Stock", "wrestling", "WBW", 18.2, "US"],
  ["Rodtang Jitmuangnon", "muaythai", "FLY", 19.0, "TH"],
  ["Superbon Singha Mawynn", "kickboxing", "FW", 18.8, "TH"],
  ["Tawanchai PK Saenchai", "muaythai", "FW", 18.8, "TH"],
  ["Rico Verhoeven", "kickboxing", "HW", 18.9, "NL"],
  ["Jake Paul", "boxing", "LHW", 13.5, "US"],
  ["Tommy Fury", "boxing", "LHW", 13.8, "GB"],
];

/** The countries where sambo is a national sport: a fighter from one can be called to the team. */
export const SAMBO_NATIONS = new Set(["RU", "KZ", "UZ", "KG", "TJ", "TM", "AZ", "GE", "AM", "BY", "UA", "MN", "BG", "LT", "LV", "EE", "MD", "RS", "FR", "IT", "ES", "VE"]);

/** A competition's name inside a sentence: "at the World Sambo Championships", "at BJJ Stars". */
export const theComp = (name: string): string =>
  name === CROSSOVER.name ? "the boxing crossover" : /\b(?:Championships?|Invitational|Cup|Series|Garden)\b/.test(name) ? `the ${name}` : name;
