// The real cards. A new world begins on its snapshot's Monday (world/real.ts startDayOf), and its first months follow the
// UFC's, the PFL's and KSW's real calendars (data/real-cards.json, from Wikipedia's event
// lists and event pages; scripts/build-cards.mjs): the real events on their real dates and in
// their real venues, with the real fights between the roster's fighters booked. Who wins
// is still the game's. A real fight that can't be made when the world begins (a fighter
// already booked on an earlier real card) is tried again when the matchmaker builds that
// card, and the rest of each card is filled as usual. The player's own fighters get no
// bookings from here: their fights come as offers.

import REAL from "../data/real-cards.json";
import { dayOf, ymd } from "../core/time";
import type { DivisionId } from "../data/divisions";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import type { EventKind, Fighter, MMAEvent, World } from "../model/types";
import { addEvent, sortUpcoming } from "./calendar";
import { availableFrom } from "./core";
import { makeBout, orderCard } from "./matchmaking";

interface RealBout {
  a: string;
  b: string;
  div?: string;
  title?: boolean;
}

interface RealEvent {
  promo: string;
  name: string;
  date: string;
  venue: string;
  city: string;
  country: string | null;
  number?: number;
  bouts: RealBout[];
}

const EVENTS: RealEvent[] = (REAL as { events: RealEvent[] }).events;

/** The promotions whose real calendars the world follows. */
const PROMOS: PromoId[] = ["ufc", "pfl", "ksw"];

/** A numbered UFC card comes at least this many days after the last one. */
const NUMBERED_GAP = 25;

function dayOfIso(s: string): number {
  const [y, m, d] = s.split("-").map(Number);
  return dayOf(y, m - 1, d);
}

// By promotion and day: a Fight Night takes its main event's names once its card is made.
const keyOf = (promo: string, day: number) => `${promo}:${day}`;
const BY_KEY = new Map(EVENTS.map((e) => [keyOf(e.promo, dayOfIso(e.date)), e]));
const pairOf = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The real events still ahead of the world, a promotion's, in date order. */
export function realEventsAhead(w: World, promo: PromoId): { e: RealEvent; day: number }[] {
  return EVENTS.filter((e) => e.promo === promo)
    .map((e) => ({ e, day: dayOfIso(e.date) }))
    .filter((x) => x.day >= w.day + 3)
    .sort((x, y) => x.day - y.day);
}

/**
 * A new world's calendar from the real one: each promotion's own events up to its last
 * real one make way for the real events, and the real fights are booked. Returns how
 * many fights were booked.
 */
export function seedRealCards(w: World): number {
  for (const promo of PROMOS) {
    const ps = w.promos[promo];
    const real = realEventsAhead(w, promo);
    if (!ps || !real.length) continue;
    const last = real[real.length - 1].day;
    // The world's own events in that stretch go (a card already holding fights stays).
    for (const id of [...w.upcoming]) {
      const ev = w.events[id];
      if (!ev || ev.promo !== promo || ev.day > last || ev.status !== "planned" || ev.bouts.length) continue;
      delete w.events[id];
      w.upcoming.splice(w.upcoming.indexOf(id), 1);
    }
    for (const { e, day } of real) {
      const number = e.number;
      const kind: EventKind = promo === "ufc" ? (number ? "numbered" : "fightnight") : "standard";
      addEvent(w, { promo, name: e.name, day, city: e.city, country: e.country ?? "US", venue: e.venue || `${e.city} Arena`, kind, number, real: true });
      // The PFL names a card after its city ("PFL Chicago"); a second one there that year is "PFL Chicago 2".
      const city = promo === "pfl" ? /^PFL ([^\d:]+)$/.exec(e.name)?.[1] : undefined;
      if (city) ps.cityCount[`${ymd(day).y}:${city}`] = (ps.cityCount[`${ymd(day).y}:${city}`] ?? 0) + 1;
    }
    if (promo === "ufc") renumber(w, real, last);
    else if (PROMOTIONS[promo].naming === "numbered") numberOn(w, promo, real, last);
  }
  sortUpcoming(w);
  let n = 0;
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (ev?.real) n += bookRealBouts(w, ev);
  }
  return n;
}

/**
 * The UFC's own numbered cards after the real ones carry on from the last real number;
 * one coming too soon after the last real numbered card becomes a Fight Night.
 */
function renumber(w: World, real: { e: RealEvent; day: number }[], last: number): void {
  const ps = w.promos.ufc;
  const nums = real.filter((x) => x.e.number);
  if (!nums.length) return;
  let next = Math.max(...nums.map((x) => x.e.number!)) + 1;
  let lastDay = nums[nums.length - 1].day;
  const own = w.upcoming
    .map((id) => w.events[id])
    .filter((ev) => ev && ev.promo === "ufc" && !ev.real && ev.day > last && ev.kind === "numbered")
    .sort((a, b) => a.day - b.day);
  for (const ev of own) {
    if (ev.day - lastDay < NUMBERED_GAP) {
      ev.kind = "fightnight";
      ev.name = "UFC Fight Night";
      delete ev.number;
      if (ev.city === "Las Vegas") ev.venue = "Meta APEX";
      continue;
    }
    ev.number = next++;
    ev.name = `UFC ${ev.number}`;
    lastDay = ev.day;
  }
  ps.counter = next;
  ps.cityCount["__lastNumbered"] = lastDay;
}

/**
 * A promotion that numbers every card (KSW 124, 125): its own cards after the real ones carry
 * on from the last real number, and one that would come too soon after it isn't run.
 */
function numberOn(w: World, promo: PromoId, real: { e: RealEvent; day: number }[], last: number): void {
  const p = PROMOTIONS[promo];
  const ps = w.promos[promo];
  const nums = real.map((x) => x.e.number ?? 0);
  let next = Math.max(...nums, 0) + 1;
  if (next === 1) return;
  const soon = last + Math.round((365 / p.eventsPerYear) * 0.6);
  for (const id of [...w.upcoming]) {
    const ev = w.events[id];
    if (!ev || ev.promo !== promo || ev.real || ev.day <= last) continue;
    if (ev.day < soon && !ev.bouts.length) {
      delete w.events[id];
      w.upcoming.splice(w.upcoming.indexOf(id), 1);
      continue;
    }
    ev.number = next++;
    ev.name = `${p.short} ${ev.number}`;
  }
  ps.counter = next;
}

/** Free for a real fight on this card: active there, unbooked, fit and rested, and not the player's. */
function freeFor(w: World, f: Fighter, ev: MMAEvent): boolean {
  if (f.status !== "active" || f.booked || f.ctrl || f.promo !== ev.promo) return false;
  if (f.contract && f.contract.left <= 0) return false;
  if (availableFrom(f) > ev.day - 3) return false;
  // Back from a fight in the game: a month at least between the two. A last fight from
  // before the world began is the snapshot's (often a guess): the real card knows better.
  return f.lastFight === null || f.lastFight < w.start || ev.day - f.lastFight >= 28;
}

/**
 * A real card's fights not made yet, booked where both fighters are free for them. A pair
 * that was made once (and perhaps fell through) isn't made again. Returns how many were booked.
 */
export function bookRealBouts(w: World, ev: MMAEvent): number {
  if (!ev.real) return 0;
  const card = BY_KEY.get(keyOf(ev.promo, ev.day));
  if (!card) return 0;
  const divs = PROMOTIONS[ev.promo].divisions;
  let n = 0;
  for (const rb of card.bouts) {
    const a = w.fighters[rb.a];
    const b = w.fighters[rb.b];
    if (!a || !b) continue;
    const made = ev.bouts.some((id) => {
      const x = w.bouts[id];
      return !!x && ((x.a === a.id && x.b === b.id) || (x.a === b.id && x.b === a.id));
    });
    if (made || !freeFor(w, a, ev) || !freeFor(w, b, ev)) continue;
    const div = (rb.div ?? a.div) as DivisionId;
    if (!divs.includes(div)) continue;
    // A real title fight is for the belt if one of them holds it here, for the vacant belt
    // if nobody does, and an eliminator if somebody else does (world/belts.ts).
    makeBout(w, ev, a, b, rb.title ? "title" : "regular", { div });
    n++;
  }
  if (n) orderCard(w, ev);
  return n;
}

/**
 * A taken-over fighter's own real fight: the first real card ahead with a bout of theirs
 * whose opponent is free for it. The player's fighters get no bookings, so this comes to
 * them as their first offer (world/create.ts): Adesanya is offered his own main event.
 */
export function realFightFor(w: World, f: Fighter): { ev: MMAEvent; opp: Fighter; title: boolean } | null {
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (!ev?.real || ev.promo !== f.promo) continue;
    const card = BY_KEY.get(keyOf(ev.promo, ev.day));
    const rb = card?.bouts.find((b) => b.a === f.id || b.b === f.id);
    if (!rb) continue;
    const opp = w.fighters[rb.a === f.id ? rb.b : rb.a];
    if (!opp || !freeFor(w, opp, ev) || (rb.div && rb.div !== f.div)) return null;
    return { ev, opp, title: !!rb.title };
  }
  return null;
}

/** A real card's billing: each real pair's place on it (0 the main event), by the pair's ids. */
export function realBilling(ev: MMAEvent): Map<string, number> | null {
  if (!ev.real) return null;
  const card = BY_KEY.get(keyOf(ev.promo, ev.day));
  if (!card) return null;
  return new Map(card.bouts.map((b, i) => [pairOf(b.a, b.b), i]));
}

export { pairOf };
