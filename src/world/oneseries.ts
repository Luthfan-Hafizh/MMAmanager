// ONE Championship's calendar and who is on which of its cards (data/series.ts has the five series).
// The calendar goes by the date alone, so any world has the same one: up to June 2027 it is ONE's own
// (onefc.com/events lists the cards in order with their halls; the days follow from the Fridays), and
// from there it carries on the way ONE runs its year. A newcomer below the main roster's level signs
// for Friday Fights and wins the way up from there.

import { dayOf, nextDow, ymd } from "../core/time";
import { clamp } from "../core/util";
import { hashString } from "../core/rng";
import { PROMOTIONS } from "../data/promotions";
import { FRIDAY_GAP, MAIN_DEAL, ONE_MAIN, ONE_SERIES, type SeriesId } from "../data/series";
import { ovrOf } from "../model/attributes";
import type { Bout, Contract, Fighter, MMAEvent, World } from "../model/types";
import { addNews, fullName, rankOf } from "./core";

// ---------- the calendar ----------

interface Hall {
  venue: string;
  city: string;
  country: string;
}

const LUMPINEE: Hall = { venue: "Lumpinee Stadium", city: "Bangkok", country: "TH" };
const EBARA: Hall = { venue: "Ebara Wave Arena Ota", city: "Tokyo", country: "JP" };
const BUNTAI: Hall = { venue: "Yokohama Buntai", city: "Yokohama", country: "JP" };
const GLION: Hall = { venue: "GLION Arena", city: "Kobe", country: "JP" };
const ARIAKE: Hall = { venue: "Ariake Arena", city: "Tokyo", country: "JP" };
const ASPIRE: Hall = { venue: "Aspire Dome", city: "Doha", country: "QA" };
const IMPACT: Hall = { venue: "Impact Arena", city: "Bangkok", country: "TH" };
const KALLANG: Hall = { venue: "Singapore Indoor Stadium", city: "Singapore", country: "SG" };
const BALL: Hall = { venue: "Ball Arena", city: "Denver", country: "US" };
const SAITAMA: Hall = { venue: "Saitama Super Arena", city: "Saitama", country: "JP" };

export interface OneCard extends Hall {
  day: number;
  series: SeriesId;
  /** Its number in the series; the numbered cards count on from the world's own (promos.one.counter). */
  n?: number;
}

const iso = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return dayOf(y, m - 1, d);
};

/** Friday Fights 181, the first after the world begins: a Friday. The Inner Circle is on the same night, 140 numbers behind. */
const FIRST_FRIDAY = iso("2026-12-04");
const FIRST_NUMBER = 181;
const INNER_BEHIND = 140;
/** The last day of ONE's own list: Friday Fights 204. */
const LISTED_TO = iso("2027-06-18");

/** ONE's own list, but for the Fridays: the monthly nights, Japan and the numbered card. */
const LISTED: [string, SeriesId, number | undefined, Hall][] = [
  ["2026-12-02", "samurai", 6, BUNTAI],
  ["2026-12-19", "fightnight", 50, LUMPINEE],
  ["2027-01-16", "samurai", 7, EBARA],
  ["2027-01-30", "fightnight", 51, LUMPINEE],
  ["2027-02-06", "samurai", 8, BUNTAI],
  ["2027-02-20", "fightnight", 52, LUMPINEE],
  ["2027-03-06", "fightnight", 53, LUMPINEE],
  ["2027-03-20", "samurai", 9, EBARA],
  ["2027-03-26", "numbered", undefined, ASPIRE],
  ["2027-04-10", "fightnight", 54, LUMPINEE],
  ["2027-04-17", "samurai", 10, GLION],
  ["2027-04-29", "samurai", 11, BUNTAI],
  ["2027-05-08", "fightnight", 55, LUMPINEE],
  ["2027-06-12", "samurai", 12, BUNTAI],
];

/** Fridays with no card at Lumpinee: the turn of the year, and the Thai new year once ONE's own list is over. */
function noFriday(day: number): boolean {
  const t = ymd(day);
  if ((t.m === 11 && t.d >= 19) || (t.m === 0 && t.d <= 15)) return true;
  return day > LISTED_TO && t.m === 3 && t.d >= 12 && t.d <= 18;
}

/** The numbered cards of a year after the listed ones: where and when. */
function numberedOf(year: number): { day: number; hall: Hall }[] {
  const at = (list: Hall[]) => list[year % list.length];
  return [
    { day: nextDow(dayOf(year, 2, 25), 4), hall: ASPIRE },
    { day: nextDow(dayOf(year, 6, 3), 5), hall: at([BALL, KALLANG, IMPACT]) },
    { day: nextDow(dayOf(year, 8, 19), 5), hall: at([ARIAKE, SAITAMA]) },
    { day: nextDow(dayOf(year, 10, 14), 5), hall: at([IMPACT, KALLANG]) },
  ];
}

/** Fight Night's Saturday and SAMURAI's in each month after the listed ones: the first on or after this day of it. */
const FIGHT_NIGHT_FROM = [23, 13, 12, 8, 8, 12, 12, 10, 8, 9, 3, 13];
const SAMURAI_FROM = [15, 22, 19, 24, 22, 22, 22, 22, 27, 22, 22, 1];
const JAPAN = [EBARA, BUNTAI, ARIAKE, GLION];

const cal: OneCard[] = [];
/** The calendar is worked out up to here, in whole years. */
let year = 2026;
let friday = FIRST_NUMBER;
let nights = 55;
let samurai = 12;

/** The cards of the next year, in the order of the days. */
function nextYear(): void {
  const list: OneCard[] = [];
  const from = dayOf(year, 0, 1);
  const to = dayOf(year + 1, 0, 1);
  for (const [d, series, n, hall] of LISTED) {
    const day = iso(d);
    if (day >= from && day < to) list.push({ day, series, n, ...hall });
  }
  if (to > LISTED_TO) {
    for (const x of numberedOf(year)) if (x.day > LISTED_TO) list.push({ day: x.day, series: "numbered", ...x.hall });
    for (let m = 0; m < 12; m++) {
      const fn = nextDow(dayOf(year, m, FIGHT_NIGHT_FROM[m]), 5);
      const sam = nextDow(dayOf(year, m, SAMURAI_FROM[m]), 5);
      if (fn > LISTED_TO) list.push({ day: fn, series: "fightnight", n: ++nights, ...LUMPINEE });
      if (sam > LISTED_TO) list.push({ day: sam, series: "samurai", n: ++samurai, ...JAPAN[samurai % JAPAN.length] });
    }
  }
  const big = new Set(list.filter((x) => x.series === "numbered").map((x) => x.day));
  for (let day = Math.max(FIRST_FRIDAY, nextDow(from, 4)); day < to; day += 7) {
    // A numbered card on the Friday has the night to itself.
    if (noFriday(day) || big.has(day)) continue;
    const n = friday++;
    list.push({ day, series: "friday", n, ...LUMPINEE });
    // The Inner Circle is every week too; the weeks with MMA on it are the ones the game shows.
    if (n % 2) list.push({ day, series: "inner", n: n - INNER_BEHIND, ...LUMPINEE });
  }
  cal.push(...list.sort((a, b) => a.day - b.day));
  year++;
}

/** ONE's cards from one day to another, both included. */
export function oneCards(from: number, to: number): OneCard[] {
  while (dayOf(year, 0, 1) <= to) nextYear();
  return cal.filter((x) => x.day >= from && x.day <= to);
}

/** About how many cards of a series there are in a year. */
export function seriesAYear(id: SeriesId): number {
  return oneCards(dayOf(2028, 0, 1), dayOf(2028, 11, 31)).filter((x) => x.series === id).length;
}

export const seriesName = (id: SeriesId, n: number): string => `${ONE_SERIES[id].name} ${n}`;

// ---------- the card ----------

/** How many fights go on a card: a series' own, a numbered UFC card's thirteen, else the promotion's usual. */
export function cardSizeOf(ev: Pick<MMAEvent, "id" | "promo" | "kind" | "series">): number {
  if (ev.series) {
    const [lo, hi] = ONE_SERIES[ev.series].fights;
    return lo + (hashString(`${ev.id}:size`) % (hi - lo + 1));
  }
  return ev.kind === "numbered" ? 13 : PROMOTIONS[ev.promo].cardSize;
}

/** How far ahead a card's fights are made, in days. */
export const leadOf = (ev: Pick<MMAEvent, "promo" | "series">): number => (ev.series ? ONE_SERIES[ev.series].lead : PROMOTIONS[ev.promo].lead);

/** A card a belt can be fought for on: the UFC's numbered ones, and every one of ONE's but Friday Fights. */
export const beltCard = (ev: Pick<MMAEvent, "promo" | "kind" | "series">): boolean => (ev.promo !== "ufc" || ev.kind === "numbered") && ev.series !== "friday";

/** One of the promotion's big nights: a numbered UFC card, or a numbered ONE. */
export const bigCard = (ev: Pick<MMAEvent, "kind" | "series">): boolean => ev.kind === "numbered" || ev.series === "numbered";

/** A card that never leaves its hall: ONE's nights at Lumpinee and in Japan. */
export const staysPut = (ev: Pick<MMAEvent, "series">): boolean => !!ev.series && ev.series !== "numbered";

/** Two cards on the same level, for a fight moved from one to the other: Friday Fights with Friday Fights, the rest with the rest. */
export const sameLevel = (a: Pick<MMAEvent, "series"> | undefined, b: Pick<MMAEvent, "series">): boolean => (a?.series === "friday") === (b.series === "friday");

/** A name for the late show: ranked, holding a belt, or known. */
const innerName = (w: World, f: Fighter): boolean => rankOf(w, f) !== null || f.pop >= 25;

/** Whether a fighter belongs on this card: those on a Friday Fights deal there, the main roster on the other four. */
export function onSeries(w: World, f: Fighter, ev: Pick<MMAEvent, "series">): boolean {
  if (!ev.series) return true;
  if (ev.series === "friday" || f.contract?.friday) return ev.series === "friday" && !!f.contract?.friday;
  return ev.series !== "inner" || innerName(w, f);
}

/**
 * Whether the matchmaker thinks of the player's fighter for this card: the same rule, and the main
 * roster is spread over its series. Someone from Japan is on every SAMURAI card they're fit for.
 */
export function offeredOn(w: World, f: Fighter, ev: Pick<MMAEvent, "id" | "series">): boolean {
  if (!onSeries(w, f, ev)) return false;
  const turn = hashString(`${ev.id}:${f.id}`) % 6;
  if (ev.series === "inner") return turn < 2;
  if (ev.series === "samurai") return f.country === "JP" || turn < 3;
  return true;
}

/** The rest between fights at a promotion: shorter on Friday Fights, where the next card is a week away. */
export const gapOf = (f: Fighter, gap: number): number => (f.contract?.friday ? Math.min(gap, FRIDAY_GAP) : gap);

// ---------- the way up ----------

/** Not yet the main roster's level, and nothing behind them that says otherwise: ONE's deal is for Friday Fights. */
export function fridayLevel(f: Fighter): boolean {
  return ovrOf(f.attrs) < ONE_MAIN && f.reigns === 0 && f.pop < 30 && f.promo !== "ufc" && f.promo !== "pfl";
}

/** Whether a deal at ONE would be for Friday Fights: a newcomer's, and still so for whoever is on one. The main roster stays the main roster. */
export function fridayDeal(f: Fighter): boolean {
  if (f.promo === "one" && f.contract && !f.contract.friday) return false;
  return fridayLevel(f);
}

/** Wins in a row on ONE's cards. */
export function oneRun(w: World, f: Fighter): number {
  let n = 0;
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b?.res || b.promo !== "one") break;
    if ((b.res.winner === "a" ? b.a : b.res.winner === "b" ? b.b : null) !== f.id) break;
    n++;
  }
  return n;
}

/** What wins the main-roster contract: three in a row, two with the last one finished, or a first-round finish by someone close to the level. */
export function earnsMain(w: World, f: Fighter, b: Bout, finish: boolean): boolean {
  const run = oneRun(w, f);
  return run >= 3 || (finish && (run >= 2 || (b.res?.round === 1 && ovrOf(f.attrs) >= ONE_MAIN - 1.5)));
}

/** The contract itself: four fights, worth US$100,000 over them if they're all won, or a quarter more a fight than the Friday deal had grown to. */
export function mainDeal(old: Contract, day: number): Contract {
  const s = Math.max(MAIN_DEAL / 8, Math.round((old.show * 1.25) / 100) * 100);
  return { ...old, friday: undefined, fights: 4, left: 4, show: s, win: s, escal: 2500, start: day, end: day + 730 };
}

/** After Friday Fights: the winners who earned it move up. The player's is told by the career (career/onepath.ts). */
export function fridayContracts(w: World, ev: MMAEvent, done: Bout[], finish: (b: Bout) => boolean, mine: (f: Fighter, b: Bout) => void): void {
  if (ev.series !== "friday") return;
  for (const b of done) {
    const f = b.res?.winner ? w.fighters[b.res.winner === "a" ? b.a : b.b] : null;
    if (!f?.contract?.friday || f.contract.promo !== "one" || !earnsMain(w, f, b, finish(b))) continue;
    if (f.ctrl) {
      mine(f, b);
      continue;
    }
    f.contract = mainDeal(f.contract, w.day);
    f.pop = clamp(f.pop + 3, 0, 100);
    addNews(w, { kind: "signing", promo: "one", ev: ev.id, fighters: [f.id], text: `${fullName(f)} wins a US$100,000 main-roster contract on ${ev.name}.` });
  }
}
