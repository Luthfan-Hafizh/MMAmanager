// The promotions of the world: the UFC at the top, the PFL beside it (MVP from 1
// January 2027), the Contender Series as the tryout, then a regional and a local show
// and an amateur circuit in each of the eight regions. Card numbers and cities are
// approximate, for flavour.

import { dayOf } from "../core/time";
import type { RegionId } from "./countries";
import { DIVISIONS, type DivisionId } from "./divisions";

export type Tier = "amateur" | "local" | "regional" | "tryout" | "league" | "major";

export type PromoId =
  | "ufc"
  | "pfl"
  | "one"
  | "dwcs"
  | "rtu"
  | "lfa"
  | "jungle"
  | "cw"
  | "ksw"
  | "pancrase"
  | "efc"
  | "brave"
  | "eternal"
  | "cffc"
  | "shooto-br"
  | "hexagone"
  | "fen"
  | "shooto"
  | "ares"
  | "uaew"
  | "hex"
  | "am-na"
  | "am-sa"
  | "am-we"
  | "am-ee"
  | "am-ea"
  | "am-af"
  | "am-wa"
  | "am-oc"
  | "immaf"
  | "gamma";

export interface PromoDef {
  id: PromoId;
  name: string;
  short: string;
  tier: Tier;
  region: RegionId | "global";
  prestige: number;
  eventsPerYear: number;
  cardSize: number;
  /** How far ahead a card is booked, in days. */
  lead: number;
  /** Rest a fighter usually gets between fights here, in days. */
  gap: number;
  divisions: DivisionId[];
  rosterPerDiv: number;
  rankSize: number;
  roundSec: number;
  /** Show money for a newcomer and for a top name, in dollars. Win money matches show unless noted. */
  showLow: number;
  showHigh: number;
  firstNumber?: number;
  naming: "ufc" | "numbered" | "city" | "series" | "amateur";
  cities: string[];
  day: number; // weekday of events: 1 Tuesday, 5 Saturday
  /** Fighter levels that this promotion signs from. */
  color: string;
}

const MEN: DivisionId[] = ["FLY", "BW", "FW", "LW", "WW", "MW", "LHW", "HW"];
const ALL: DivisionId[] = [...MEN, "WSW", "WFLY", "WBW"];
const BIG: DivisionId[] = [...MEN, "WSW", "WFLY", "WBW"];
const MID: DivisionId[] = [...MEN, "WSW", "WFLY"];
/** The amateur circuits run every weight, women's bantamweight included (IMMAF's do). */
const AM: DivisionId[] = [...MEN, "WSW", "WFLY", "WBW"];

const D = (p: PromoDef) => p;

/** What a promotion is called: its full name, and the short one the pages and the headlines use. */
export interface Brand {
  name: string;
  short: string;
  /** What its cards are numbered as, when they carry the name of no city ("MVP MMA 2"). */
  cards?: string;
}

/**
 * The PFL and Most Valuable Promotions merged on 30 July 2026. The PFL's last card was PFL Lyon on
 * 19 December 2026; from 1 January 2027 everything runs as MVP. The id stays "pfl" in the data and
 * in every save: one promotion, one roster, one line of champions, under two names.
 */
export const MVP_DAY = dayOf(2027, 0, 1);
const AS_PFL: Brand = { name: "Professional Fighters League", short: "PFL" };
const AS_MVP: Brand = { name: "Most Valuable Promotions", short: "MVP", cards: "MVP MMA" };

/** The day the names are read on: the open world's. With no world open, the day a new one starts. */
let nameDay = -Infinity;

/** The world's day, for the promotions' names: told when a world is opened or made, and as each day begins. */
export function namesOn(day: number | null): void {
  nameDay = day ?? -Infinity;
}

/** What a promotion was called on a day: a belt won in 2026 was the PFL's, one won in 2027 is MVP's. */
export function brandOn(id: PromoId, day: number): Brand {
  return id === "pfl" ? (day >= MVP_DAY ? AS_MVP : AS_PFL) : PROMOTIONS[id];
}

/** Whose belt a reign was: the name on the day it ended, or today's for one still going. */
export const reignShort = (r: { promo: PromoId; lost?: number }): string => brandOn(r.promo, r.lost ?? nameDay).short;

/** The name the real records before the world use ("won the PFL Lightweight Championship"). */
export const realShort = (id: PromoId): string => brandOn(id, -Infinity).short;

/** Every name a promotion has had, for the search boxes. */
export const namesOf = (id: PromoId): string => (id === "pfl" ? `${AS_MVP.name} ${AS_MVP.short} MMA ${AS_PFL.name} ${AS_PFL.short}` : `${PROMOTIONS[id].name} ${PROMOTIONS[id].short}`);

/** The names that take an article in a sentence: the UFC, the PFL. MVP, ONE, KSW and Cage Warriors don't. */
const ARTICLE = new Set(["UFC", "PFL"]);

/** A promotion in a sentence: "the UFC", "MVP". `day` for what it was called then. */
export function the(id: PromoId, day = nameDay): string {
  if (id === "dwcs") return "the Contender Series";
  // A fighter who has none any more: the sentence still reads.
  const short = brandOn(id, day)?.short;
  if (!short) return "the promotion";
  return ARTICLE.has(short) ? `the ${short}` : short;
}

/** The same at the start of a sentence. */
export function The(id: PromoId, day = nameDay): string {
  const s = the(id, day);
  return s[0].toUpperCase() + s.slice(1);
}

export const PROMOTIONS: Record<PromoId, PromoDef> = {
  ufc: D({
    id: "ufc", name: "Ultimate Fighting Championship", short: "UFC", tier: "major", region: "global", prestige: 100,
    eventsPerYear: 43, cardSize: 13, lead: 70, gap: 120, divisions: ALL, rosterPerDiv: 0, rankSize: 15, roundSec: 300,
    showLow: 12000, showHigh: 750000, firstNumber: 335, naming: "ufc",
    cities: ["Las Vegas, US", "Las Vegas, US", "Las Vegas, US", "Las Vegas, US", "Abu Dhabi, AE", "London, GB-ENG", "Paris, FR", "Perth, AU", "Sydney, AU", "Rio de Janeiro, BR", "São Paulo, BR", "Mexico City, MX", "Toronto, CA", "Edmonton, CA", "Nashville, US", "Newark, US", "New York, US", "Miami, US", "Houston, US", "Salt Lake City, US", "Denver, US", "Baku, AZ", "Shanghai, CN", "Macau, CN", "Kansas City, US", "Atlanta, US", "Boston, US", "Philadelphia, US", "Riyadh, SA", "Doha, QA"],
    day: 5, color: "#d7263d",
  }),
  pfl: D({
    id: "pfl", tier: "league", region: "global", prestige: 72,
    get name() { return brandOn("pfl", nameDay).name; },
    get short() { return brandOn("pfl", nameDay).short; },
    eventsPerYear: 24, cardSize: 11, lead: 63, gap: 98, divisions: ["FLY", "BW", "FW", "LW", "WW", "MW", "LHW", "HW", "WFLY", "WBW"], rosterPerDiv: 26, rankSize: 10, roundSec: 300,
    // As the PFL a card is named for its city; as MVP they're numbered, on from MVP MMA 1 (Rousey vs.
    // Carano, 16 May 2026): world/calendar.ts cardName.
    showLow: 10000, showHigh: 400000, firstNumber: 2, naming: "city",
    cities: ["Dubai, AE", "Riyadh, SA", "Madrid, ES", "Paris, FR", "Lyon, FR", "Brussels, BE", "Belfast, GB-NIR", "Chicago, US", "Nashville, US", "Sioux Falls, US", "Orlando, US", "Atlanta, US", "Cape Town, ZA", "Lagos, NG", "Johannesburg, ZA", "Abu Dhabi, AE", "Pittsburgh, US", "Charlotte, US", "Dublin, IE", "Milan, IT"],
    day: 5, color: "#c8a24a",
  }),
  one: D({
    id: "one", name: "ONE Championship", short: "ONE", tier: "league", region: "global", prestige: 66,
    eventsPerYear: 20, cardSize: 11, lead: 63, gap: 110, divisions: ["FLY", "BW", "FW", "LW", "WW", "MW", "LHW", "HW", "WSW", "WFLY"], rosterPerDiv: 18, rankSize: 5, roundSec: 300,
    showLow: 8000, showHigh: 350000, firstNumber: 175, naming: "numbered",
    cities: ["Bangkok, TH", "Bangkok, TH", "Bangkok, TH", "Singapore, SG", "Singapore, SG", "Manila, PH", "Jakarta, ID", "Tokyo, JP", "Kuala Lumpur, MY", "Lusail, QA", "Denver, US", "Seoul, KR"],
    day: 5, color: "#3a7bd5",
  }),
  dwcs: D({
    id: "dwcs", name: "Dana White's Contender Series", short: "DWCS", tier: "tryout", region: "global", prestige: 60,
    eventsPerYear: 10, cardSize: 5, lead: 42, gap: 0, divisions: ALL, rosterPerDiv: 0, rankSize: 0, roundSec: 300,
    showLow: 5000, showHigh: 5000, firstNumber: 11, naming: "series", cities: ["Las Vegas, US"], day: 1, color: "#7a8597",
  }),
  rtu: D({
    id: "rtu", name: "Road to UFC", short: "Road to UFC", tier: "tryout", region: "global", prestige: 55,
    eventsPerYear: 3, cardSize: 8, lead: 42, gap: 0, divisions: ["FLY", "BW", "FW", "LW"], rosterPerDiv: 0, rankSize: 0, roundSec: 300,
    showLow: 6000, showHigh: 6000, naming: "series", cities: ["Shanghai, CN"], day: 4, color: "#b91c1c",
  }),
  // Regional
  lfa: D({ id: "lfa", name: "Legacy Fighting Alliance", short: "LFA", tier: "regional", region: "na", prestige: 46, eventsPerYear: 22, cardSize: 10, lead: 56, gap: 84, divisions: BIG, rosterPerDiv: 13, rankSize: 10, roundSec: 300, showLow: 2000, showHigh: 12000, firstNumber: 248, naming: "numbered", cities: ["Sioux Falls, US", "Minneapolis, US", "Phoenix, US", "Houston, US", "Shawnee, US", "Commerce, US", "Charlotte, US", "Denver, US", "Prior Lake, US", "Belo Horizonte, BR"], day: 4, color: "#3b82f6" }),
  jungle: D({ id: "jungle", name: "Jungle Fight", short: "Jungle Fight", tier: "regional", region: "sa", prestige: 36, eventsPerYear: 10, cardSize: 10, lead: 56, gap: 84, divisions: BIG, rosterPerDiv: 13, rankSize: 10, roundSec: 300, showLow: 1500, showHigh: 8000, firstNumber: 156, naming: "numbered", cities: ["São Paulo, BR", "Rio de Janeiro, BR", "Curitiba, BR", "Belém, BR", "Manaus, BR", "Lima, PE", "Buenos Aires, AR"], day: 5, color: "#22c55e" }),
  cw: D({ id: "cw", name: "Cage Warriors", short: "Cage Warriors", tier: "regional", region: "we", prestige: 46, eventsPerYear: 18, cardSize: 10, lead: 56, gap: 84, divisions: BIG, rosterPerDiv: 13, rankSize: 10, roundSec: 300, showLow: 2000, showHigh: 12000, firstNumber: 216, naming: "numbered", cities: ["London, GB-ENG", "Manchester, GB-ENG", "Glasgow, GB-SCT", "Dublin, IE", "Belfast, GB-NIR", "Newport, GB-WLS", "Rome, IT", "Copenhagen, DK", "Paris, FR", "Liverpool, GB-ENG"], day: 5, color: "#ef4444" }),
  ksw: D({ id: "ksw", name: "KSW", short: "KSW", tier: "regional", region: "ee", prestige: 50, eventsPerYear: 11, cardSize: 10, lead: 56, gap: 98, divisions: BIG, rosterPerDiv: 13, rankSize: 10, roundSec: 300, showLow: 3000, showHigh: 40000, firstNumber: 124, naming: "numbered", cities: ["Warsaw, PL", "Gdańsk, PL", "Łódź, PL", "Kraków, PL", "Gliwice, PL", "Szczecin, PL", "Liberec, CZ", "Paris, FR", "Zagreb, HR"], day: 5, color: "#eab308" }),
  pancrase: D({ id: "pancrase", name: "Pancrase", short: "Pancrase", tier: "regional", region: "ea", prestige: 36, eventsPerYear: 10, cardSize: 10, lead: 56, gap: 84, divisions: MID, rosterPerDiv: 13, rankSize: 10, roundSec: 300, showLow: 1500, showHigh: 9000, firstNumber: 361, naming: "numbered", cities: ["Tokyo, JP", "Tokyo, JP", "Osaka, JP", "Yokohama, JP", "Seoul, KR", "Shanghai, CN", "Manila, PH", "Ulaanbaatar, MN"], day: 6, color: "#a855f7" }),
  efc: D({ id: "efc", name: "Extreme Fighting Championship", short: "EFC", tier: "regional", region: "af", prestige: 32, eventsPerYear: 8, cardSize: 10, lead: 56, gap: 91, divisions: MID, rosterPerDiv: 13, rankSize: 10, roundSec: 300, showLow: 1200, showHigh: 7000, firstNumber: 128, naming: "numbered", cities: ["Johannesburg, ZA", "Cape Town, ZA", "Durban, ZA", "Pretoria, ZA", "Lagos, NG", "Kinshasa, CD"], day: 5, color: "#f97316" }),
  brave: D({ id: "brave", name: "Brave Combat Federation", short: "Brave CF", tier: "regional", region: "wa", prestige: 40, eventsPerYear: 10, cardSize: 10, lead: 56, gap: 91, divisions: MID, rosterPerDiv: 13, rankSize: 10, roundSec: 300, showLow: 2000, showHigh: 15000, firstNumber: 101, naming: "numbered", cities: ["Manama, BH", "Isa Town, BH", "Riyadh, SA", "Abu Dhabi, AE", "Amman, JO", "Istanbul, TR", "Mumbai, IN", "Almaty, KZ"], day: 5, color: "#14b8a6" }),
  eternal: D({ id: "eternal", name: "Eternal MMA", short: "Eternal MMA", tier: "regional", region: "oc", prestige: 32, eventsPerYear: 10, cardSize: 10, lead: 56, gap: 84, divisions: MID, rosterPerDiv: 13, rankSize: 10, roundSec: 300, showLow: 1200, showHigh: 7000, firstNumber: 96, naming: "numbered", cities: ["Gold Coast, AU", "Brisbane, AU", "Sydney, AU", "Perth, AU", "Melbourne, AU", "Auckland, NZ", "Adelaide, AU"], day: 5, color: "#06b6d4" }),
  // Local
  cffc: D({ id: "cffc", name: "Cage Fury FC", short: "CFFC", tier: "local", region: "na", prestige: 20, eventsPerYear: 12, cardSize: 9, lead: 49, gap: 63, divisions: MID, rosterPerDiv: 13, rankSize: 0, roundSec: 300, showLow: 600, showHigh: 4000, firstNumber: 157, naming: "numbered", cities: ["Philadelphia, US", "Atlantic City, US", "Newark, US", "Lancaster, US", "Hollywood, US", "Bensalem, US"], day: 5, color: "#64748b" }),
  "shooto-br": D({ id: "shooto-br", name: "Shooto Brasil", short: "Shooto Brasil", tier: "local", region: "sa", prestige: 16, eventsPerYear: 10, cardSize: 9, lead: 49, gap: 63, divisions: MID, rosterPerDiv: 13, rankSize: 0, roundSec: 300, showLow: 400, showHigh: 2500, firstNumber: 131, naming: "numbered", cities: ["Rio de Janeiro, BR", "Niterói, BR", "São Paulo, BR", "Brasília, BR", "Fortaleza, BR"], day: 5, color: "#64748b" }),
  hexagone: D({ id: "hexagone", name: "Hexagone MMA", short: "Hexagone", tier: "local", region: "we", prestige: 18, eventsPerYear: 9, cardSize: 9, lead: 49, gap: 63, divisions: MID, rosterPerDiv: 13, rankSize: 0, roundSec: 300, showLow: 600, showHigh: 3500, firstNumber: 50, naming: "numbered", cities: ["Paris, FR", "Lyon, FR", "Marseille, FR", "Nice, FR", "Lille, FR", "Brussels, BE", "Geneva, CH"], day: 5, color: "#64748b" }),
  fen: D({ id: "fen", name: "Fight Exclusive Night", short: "FEN", tier: "local", region: "ee", prestige: 18, eventsPerYear: 10, cardSize: 9, lead: 49, gap: 63, divisions: MID, rosterPerDiv: 13, rankSize: 0, roundSec: 300, showLow: 600, showHigh: 4000, firstNumber: 61, naming: "numbered", cities: ["Wrocław, PL", "Lubin, PL", "Ostróda, PL", "Szczecin, PL", "Warsaw, PL", "Poznań, PL"], day: 5, color: "#64748b" }),
  shooto: D({ id: "shooto", name: "Professional Shooto", short: "Shooto", tier: "local", region: "ea", prestige: 16, eventsPerYear: 12, cardSize: 9, lead: 49, gap: 63, divisions: MID, rosterPerDiv: 13, rankSize: 0, roundSec: 300, showLow: 400, showHigh: 2500, firstNumber: 1, naming: "numbered", cities: ["Tokyo, JP", "Osaka, JP", "Nagoya, JP", "Sendai, JP", "Okinawa, JP"], day: 6, color: "#64748b" }),
  ares: D({ id: "ares", name: "Ares Fighting Championship", short: "Ares FC", tier: "local", region: "af", prestige: 16, eventsPerYear: 8, cardSize: 9, lead: 49, gap: 70, divisions: MID, rosterPerDiv: 11, rankSize: 0, roundSec: 300, showLow: 500, showHigh: 3000, firstNumber: 41, naming: "numbered", cities: ["Dakar, SN", "Abidjan, CI", "Casablanca, MA", "Douala, CM", "Lagos, NG"], day: 5, color: "#64748b" }),
  uaew: D({ id: "uaew", name: "UAE Warriors", short: "UAE Warriors", tier: "local", region: "wa", prestige: 18, eventsPerYear: 9, cardSize: 9, lead: 49, gap: 70, divisions: MID, rosterPerDiv: 11, rankSize: 0, roundSec: 300, showLow: 600, showHigh: 4000, firstNumber: 66, naming: "numbered", cities: ["Abu Dhabi, AE", "Abu Dhabi, AE", "Dubai, AE", "Al Ain, AE"], day: 5, color: "#64748b" }),
  hex: D({ id: "hex", name: "Hex Fight Series", short: "Hex FS", tier: "local", region: "oc", prestige: 14, eventsPerYear: 9, cardSize: 9, lead: 49, gap: 70, divisions: MID, rosterPerDiv: 11, rankSize: 0, roundSec: 300, showLow: 400, showHigh: 2500, firstNumber: 36, naming: "numbered", cities: ["Melbourne, AU", "Melbourne, AU", "Sydney, AU", "Auckland, NZ", "Adelaide, AU"], day: 5, color: "#64748b" }),
  // Amateur circuits
  "am-na": D({ id: "am-na", name: "IMMAF North America", short: "IMMAF NA", tier: "amateur", region: "na", prestige: 6, eventsPerYear: 8, cardSize: 10, lead: 28, gap: 49, divisions: AM, rosterPerDiv: 10, rankSize: 0, roundSec: 180, showLow: 0, showHigh: 0, naming: "amateur", cities: ["Las Vegas, US", "Denver, US", "Toronto, CA", "Monterrey, MX", "Orlando, US"], day: 6, color: "#475569" }),
  "am-sa": D({ id: "am-sa", name: "IMMAF South America", short: "IMMAF SA", tier: "amateur", region: "sa", prestige: 6, eventsPerYear: 8, cardSize: 10, lead: 28, gap: 49, divisions: AM, rosterPerDiv: 10, rankSize: 0, roundSec: 180, showLow: 0, showHigh: 0, naming: "amateur", cities: ["São Paulo, BR", "Rio de Janeiro, BR", "Lima, PE", "Santiago, CL", "Bogotá, CO"], day: 6, color: "#475569" }),
  "am-we": D({ id: "am-we", name: "IMMAF Western Europe", short: "IMMAF WE", tier: "amateur", region: "we", prestige: 6, eventsPerYear: 8, cardSize: 10, lead: 28, gap: 49, divisions: AM, rosterPerDiv: 10, rankSize: 0, roundSec: 180, showLow: 0, showHigh: 0, naming: "amateur", cities: ["Birmingham, GB-ENG", "Dublin, IE", "Paris, FR", "Stockholm, SE", "Amsterdam, NL"], day: 6, color: "#475569" }),
  "am-ee": D({ id: "am-ee", name: "IMMAF Eastern Europe", short: "IMMAF EE", tier: "amateur", region: "ee", prestige: 6, eventsPerYear: 8, cardSize: 10, lead: 28, gap: 49, divisions: AM, rosterPerDiv: 10, rankSize: 0, roundSec: 180, showLow: 0, showHigh: 0, naming: "amateur", cities: ["Prague, CZ", "Warsaw, PL", "Tbilisi, GE", "Almaty, KZ", "Belgrade, RS"], day: 6, color: "#475569" }),
  "am-ea": D({ id: "am-ea", name: "IMMAF Asia", short: "IMMAF Asia", tier: "amateur", region: "ea", prestige: 6, eventsPerYear: 8, cardSize: 10, lead: 28, gap: 49, divisions: AM, rosterPerDiv: 10, rankSize: 0, roundSec: 180, showLow: 0, showHigh: 0, naming: "amateur", cities: ["Tokyo, JP", "Seoul, KR", "Ulaanbaatar, MN", "Manila, PH", "Bangkok, TH"], day: 6, color: "#475569" }),
  "am-af": D({ id: "am-af", name: "IMMAF Africa", short: "IMMAF Africa", tier: "amateur", region: "af", prestige: 6, eventsPerYear: 7, cardSize: 10, lead: 28, gap: 56, divisions: AM, rosterPerDiv: 9, rankSize: 0, roundSec: 180, showLow: 0, showHigh: 0, naming: "amateur", cities: ["Johannesburg, ZA", "Lagos, NG", "Casablanca, MA", "Dakar, SN"], day: 6, color: "#475569" }),
  "am-wa": D({ id: "am-wa", name: "IMMAF Middle East", short: "IMMAF ME", tier: "amateur", region: "wa", prestige: 6, eventsPerYear: 7, cardSize: 10, lead: 28, gap: 56, divisions: AM, rosterPerDiv: 9, rankSize: 0, roundSec: 180, showLow: 0, showHigh: 0, naming: "amateur", cities: ["Abu Dhabi, AE", "Amman, JO", "Manama, BH", "Istanbul, TR"], day: 6, color: "#475569" }),
  "am-oc": D({ id: "am-oc", name: "IMMAF Oceania", short: "IMMAF Oceania", tier: "amateur", region: "oc", prestige: 6, eventsPerYear: 7, cardSize: 10, lead: 28, gap: 56, divisions: AM, rosterPerDiv: 9, rankSize: 0, roundSec: 180, showLow: 0, showHigh: 0, naming: "amateur", cities: ["Gold Coast, AU", "Auckland, NZ", "Sydney, AU"], day: 6, color: "#475569" }),
  // The championships above the circuits (world/championships.ts): each circuit's own every
  // year (the circuit's top four), IMMAF's world championships in November (national teams)
  // and GAMMA's, the other world federation's, in October. No cards of their own: the
  // brackets make them. Host cities are for flavour.
  immaf: D({
    id: "immaf", name: "IMMAF Championships", short: "IMMAF", tier: "amateur", region: "global", prestige: 12,
    eventsPerYear: 0, cardSize: 0, lead: 21, gap: 0, divisions: AM, rosterPerDiv: 0, rankSize: 0, roundSec: 180,
    showLow: 0, showHigh: 0, naming: "series", cities: ["Abu Dhabi, AE", "Manama, BH", "Belgrade, RS", "Las Vegas, US"], day: 2, color: "#0e7490",
  }),
  gamma: D({
    id: "gamma", name: "GAMMA World Championships", short: "GAMMA", tier: "amateur", region: "global", prestige: 10,
    eventsPerYear: 0, cardSize: 0, lead: 21, gap: 0, divisions: AM, rosterPerDiv: 0, rankSize: 0, roundSec: 180,
    showLow: 0, showHigh: 0, naming: "series", cities: ["Astana, KZ", "Sofia, BG", "Tbilisi, GE", "Bishkek, KG"], day: 4, color: "#7c3aed",
  }),
};

export const PROMO_IDS = Object.keys(PROMOTIONS) as PromoId[];

/** The amateur championships' promotions: no rosters and no cards of their own. */
export const CHAMP_PROMOS = new Set<PromoId>(["immaf", "gamma"]);

/** The eight amateur circuits (the championships aside). */
export const CIRCUITS: PromoId[] = (Object.keys(PROMOTIONS) as PromoId[]).filter((id) => PROMOTIONS[id].tier === "amateur" && PROMOTIONS[id].region !== "global");

/** Road to UFC's brackets (world/roadtoufc.ts). */
export const RTU_DIVS: DivisionId[] = ["FLY", "BW", "FW", "LW"];

/**
 * The UFC's month-to-month signings fill each division to 96% of its real size
 * (641 of 668), leaving room for the Contender Series contracts handed out every
 * autumn whatever the room: the roster rises with them and settles back through
 * the year, at about 620-660.
 */
export const UFC_FILL = 0.96;

/** How many fighters a promotion keeps at a weight. */
export function rosterTarget(promo: PromoId, d: DivisionId): number {
  const p = PROMOTIONS[promo];
  if (promo === "ufc") return Math.round(DIVISIONS[d].ufc * UFC_FILL);
  if (promo === "pfl") return DIVISIONS[d].sex === "F" ? 14 : 22;
  if (promo === "one") return DIVISIONS[d].sex === "F" ? 12 : 18;
  return Math.round(p.rosterPerDiv * (DIVISIONS[d].sex === "F" ? 0.6 : 1));
}

/**
 * The places in a division's rankings: the promotion's number, as deep as the
 * division can fill with a few fighters to spare (the champion, new arrivals). A
 * regional women's division of eight ranks a top five; everywhere else the full list.
 */
export function rankSizeOf(promo: PromoId, d: DivisionId): number {
  const p = PROMOTIONS[promo];
  if (!p.rankSize) return 0;
  return Math.min(p.rankSize, Math.max(5, rosterTarget(promo, d) - 3));
}

/** A promotion's level by tier: its fighters' mean overall and spread. */
const TIER_LEVEL: Partial<Record<Tier, [number, number]>> = {
  regional: [62, 5],
  local: [54, 5],
  amateur: [46, 4.5],
  league: [67, 5],
};

/** A promotion's level: its fighters' mean overall and spread, by tier and prestige. */
export function levelOf(promo: PromoId): [number, number] | null {
  const p = PROMOTIONS[promo];
  const lvl = TIER_LEVEL[p.tier];
  if (!lvl) return null;
  const prestigeShift = (p.prestige - (p.tier === "regional" ? 40 : p.tier === "local" ? 17 : 6)) * 0.12;
  return [lvl[0] + prestigeShift, lvl[1]];
}

export const TIER_RANK: Record<Tier, number> = { amateur: 0, local: 1, regional: 2, tryout: 3, league: 4, major: 5 };

export const TIER_NAME: Record<Tier, string> = {
  amateur: "Amateur",
  local: "Local",
  regional: "Regional",
  tryout: "Tryout",
  league: "World league",
  major: "Major",
};

export function promo(id: PromoId): PromoDef {
  return PROMOTIONS[id];
}

export function promoFor(region: RegionId, tier: Tier): PromoDef | undefined {
  return PROMO_IDS.map((id) => PROMOTIONS[id]).find((p) => p.tier === tier && p.region === region);
}

/** The regions next door, nearest first: where a fighter goes when nobody at home runs the weight. */
const NEXT_DOOR: Record<RegionId, RegionId[]> = {
  na: ["sa", "we", "ee"],
  sa: ["na", "we", "ee"],
  we: ["ee", "na", "sa"],
  ee: ["we", "na", "sa"],
  ea: ["oc", "na", "ee", "we", "sa"],
  af: ["we", "ee", "sa", "na"],
  wa: ["ee", "we", "na", "sa"],
  oc: ["ea", "na", "we", "ee", "sa"],
};

/**
 * Where a fighter of this weight fights on a stage: the home region's show if it runs the weight, the
 * nearest one that does, and with none anywhere the stage above, the same way. (No local show runs
 * women's bantamweight: the first pro fight there is at a regional one.)
 */
export function promoWith(region: RegionId, tier: "amateur" | "local" | "regional", div: DivisionId): PromoDef | undefined {
  for (const r of [region, ...NEXT_DOOR[region]]) {
    const p = promoFor(r, tier);
    if (p?.divisions.includes(div)) return p;
  }
  return tier === "amateur" ? promoWith(region, "local", div) : tier === "local" ? promoWith(region, "regional", div) : undefined;
}

/** The world league that calls a fighter of this weight: ONE first from Asia, Oceania and the Middle East, MVP (the PFL until 2027) first from the rest, and only one that runs the weight. */
export function leagueWith(region: RegionId, div: DivisionId, first: PromoId = ["ea", "oc", "wa"].includes(region) ? "one" : "pfl"): PromoId | undefined {
  const order: PromoId[] = first === "one" ? ["one", "pfl"] : ["pfl", "one"];
  return order.find((id) => PROMOTIONS[id].divisions.includes(div));
}

/** Title fights are five rounds in professional MMA; amateur and tryout bouts are three. */
export function roundsFor(p: PromoDef, title: boolean, main: boolean): number {
  if (p.tier === "amateur" || p.tier === "tryout") return 3;
  if (title) return 5;
  if (main && (p.tier === "major" || p.tier === "league")) return 5;
  return 3;
}

/** UFC numbered-event venues (and a few for the rest), by city. */
export const VENUES: Record<string, string[]> = {
  "Las Vegas": ["T-Mobile Arena", "Meta APEX"],
  "New York": ["Madison Square Garden"],
  "Newark": ["Prudential Center"],
  "Abu Dhabi": ["Etihad Arena"],
  London: ["The O2"],
  Paris: ["Accor Arena"],
  Perth: ["RAC Arena"],
  Sydney: ["Qudos Bank Arena"],
  "Rio de Janeiro": ["Farmasi Arena"],
  "São Paulo": ["Ibirapuera Gymnasium"],
  "Mexico City": ["Arena CDMX"],
  Toronto: ["Scotiabank Arena"],
  Edmonton: ["Rogers Place"],
  Nashville: ["Bridgestone Arena"],
  Miami: ["Kaseya Center"],
  Houston: ["Toyota Center"],
  "Salt Lake City": ["Delta Center"],
  Denver: ["Ball Arena"],
  Baku: ["Baku Crystal Hall"],
  Shanghai: ["Shanghai Indoor Stadium"],
  Macau: ["Galaxy Arena"],
  "Kansas City": ["T-Mobile Center"],
  Atlanta: ["State Farm Arena"],
  Boston: ["TD Garden"],
  Philadelphia: ["Wells Fargo Center"],
  Riyadh: ["Kingdom Arena"],
  Doha: ["Lusail Sports Arena"],
  Dubai: ["Coca-Cola Arena"],
  Madrid: ["Movistar Arena"],
  Warsaw: ["PGE Narodowy"],
  Gdańsk: ["Ergo Arena"],
  Tokyo: ["Korakuen Hall", "Tachikawa Stage Garden"],
  Manama: ["Khalifa Sports City"],
};
