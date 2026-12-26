// The calendar of events. The UFC runs a card most Saturdays (about thirteen
// numbered events and thirty Fight Nights a year), the PFL two a month, the
// Contender Series ten Tuesdays from August, and every region its own shows.

import type { Rng } from "../core/rng";
import { nextDow, ymd, dayOf } from "../core/time";
import { PROMOTIONS, PROMO_IDS, VENUES, type PromoId, RTU_DIVS, brandOn } from "../data/promotions";
import { FIELD_LEAD, champPlans, planKey, roundName } from "./champdates";
import type { MMAEvent, World } from "../model/types";
import { nextId, rankOf } from "./core";
import { fridayLevel, oneCards, seriesName } from "./oneseries";
import { type DivisionId } from "../data/divisions";

const HORIZON = 200;

function winterBreak(day: number, ufc: boolean): boolean {
  const t = ymd(day);
  if (t.m === 11 && t.d >= (ufc ? 20 : 18)) return true;
  if (t.m === 0 && t.d <= (ufc ? 15 : 9)) return true;
  return false;
}

function splitCity(s: string): { city: string; country: string } {
  const [city, country] = s.split(", ");
  return { city, country: country ?? "US" };
}

function venueFor(rng: Rng, city: string, promo: PromoId, numbered: boolean): string {
  const list = VENUES[city];
  if (promo === "ufc" && city === "Las Vegas") return numbered ? "T-Mobile Arena" : "Meta APEX";
  // Drawn whatever the show, so the calendar's dice fall as they always have.
  const famous = list && list.length ? rng.pick(list) : null;
  const p = PROMOTIONS[promo];
  // The Contender Series is filmed at the UFC's own building.
  if (p.tier === "tryout" && city === "Las Vegas") return "Meta APEX";
  if (famous && bigShow(promo)) {
    const v = famous === "Meta APEX" ? list.find((x) => x !== "Meta APEX") : famous;
    if (v) return v;
  }
  return smallVenue(city, promo, famous ? undefined : rng);
}

/** The shows that fill a city's famous arena: the UFC, the PFL, the tryouts and KSW. */
function bigShow(promo: PromoId): boolean {
  const p = PROMOTIONS[promo];
  return p.tier === "major" || p.tier === "league" || p.tier === "tryout" || (p.tier === "regional" && p.prestige >= 50);
}

/** A hall that fits a smaller show (a pick by the city's name when there are no dice to spend). */
function smallVenue(city: string, promo: PromoId, rng?: Rng): string {
  const p = PROMOTIONS[promo];
  if (p.tier === "amateur") return `${city} Sports Hall`;
  if (p.tier === "local") {
    const halls = [`${city} Convention Centre`, `${city} Events Centre`, `${city} Arena`];
    return rng ? rng.pick(halls) : halls[city.length % halls.length];
  }
  return `${city} Arena`;
}

/** The hall a promotion would take in a city: its famous arena for a big show, else one that fits. */
export function hallFor(city: string, promo: PromoId, numbered: boolean): string {
  const list = VENUES[city];
  if (promo === "ufc" && city === "Las Vegas") return numbered ? "T-Mobile Arena" : "Meta APEX";
  const famous = bigShow(promo) ? list?.find((v) => v !== "Meta APEX") : undefined;
  return famous ?? smallVenue(city, promo);
}

/** A planned card goes to another city: the place, the hall, and the name where the show is named for its city. */
export function takeTo(w: World, ev: MMAEvent, city: string, country: string, venue: string): void {
  ev.city = city;
  ev.country = country;
  ev.venue = venue;
  if (cityNamed(ev.promo, ev.day)) ev.name = cityName(w, ev.promo, ev.day, city);
}

/** Cards that carry the name of their city: the PFL's, until it became MVP (which numbers them). */
function cityNamed(id: PromoId, day: number): boolean {
  return PROMOTIONS[id].naming === "city" && !brandOn(id, day).cards;
}

/** "PFL Chicago", and "PFL Chicago 2" for a second one there that year. */
function cityName(w: World, id: PromoId, day: number, city: string): string {
  const ps = w.promos[id];
  const key = `${ymd(day).y}:${city}`;
  const k = (ps.cityCount[key] ?? 0) + 1;
  ps.cityCount[key] = k;
  return `${brandOn(id, day).short} ${city}${k > 1 ? ` ${k}` : ""}`;
}

/** Saves from before the fix: an amateur open or a local card booked into a famous arena moves to a hall. */
export function fixVenues(w: World): void {
  const famous = new Set(Object.values(VENUES).flat());
  for (const ev of Object.values(w.events)) {
    if (ev.status === "done" || !famous.has(ev.venue) || bigShow(ev.promo)) continue;
    ev.venue = smallVenue(ev.city, ev.promo);
  }
}

export function addEvent(w: World, ev: Omit<MMAEvent, "id" | "bouts" | "status">): MMAEvent {
  const e: MMAEvent = { ...ev, id: nextId(w, "evt"), bouts: [], status: "planned" };
  w.events[e.id] = e;
  w.upcoming.push(e.id);
  return e;
}

export function sortUpcoming(w: World): void {
  w.upcoming.sort((a, b) => w.events[a].day - w.events[b].day);
}

/** Keep every promotion's calendar filled about seven months ahead. */
export function ensureSchedule(w: World, rng: Rng): void {
  let added = false;
  for (const id of PROMO_IDS) {
    const p = PROMOTIONS[id];
    const ps = w.promos[id];
    if (!ps) continue;
    if (id === "dwcs") {
      added = scheduleDwcs(w, rng) || added;
      continue;
    }
    if (id === "rtu") {
      added = scheduleRtu(w) || added;
      continue;
    }
    // ONE's five series, from its own calendar (world/oneseries.ts).
    if (id === "one") {
      added = scheduleOne(w) || added;
      continue;
    }
    // The amateur championships, IMMAF's and GAMMA's, from one plan (world/champdates.ts).
    if (id === "immaf") {
      added = scheduleChamps(w) || added;
      continue;
    }
    if (id === "gamma") continue;
    let guard = 0;
    while (ps.nextEvent <= w.day + HORIZON && guard++ < 60) {
      const day = ps.nextEvent;
      const interval = 365 / p.eventsPerYear;
      if (winterBreak(day, id === "ufc") || (id !== "ufc" && rng.chance(0.06))) {
        ps.nextEvent = nextDow(day + 7, p.day);
        continue;
      }
      createEvent(w, rng, id, day);
      added = true;
      let step = id === "ufc" ? 7 : Math.round(interval * (0.8 + rng.next() * 0.4));
      if (id === "ufc" && rng.chance(9 / 52)) step = 14; // a week off
      ps.nextEvent = nextDow(day + Math.max(5, step), p.day);
    }
  }
  if (added) sortUpcoming(w);
}

function createEvent(w: World, rng: Rng, id: PromoId, day: number): MMAEvent {
  const p = PROMOTIONS[id];
  const ps = w.promos[id];
  if (id === "ufc") {
    const sinceNumbered = day - (ps.cityCount["__lastNumbered"] ?? -999);
    const numbered = sinceNumbered >= 25 && (sinceNumbered >= 35 || rng.chance(0.55));
    let place: string;
    if (numbered) place = rng.chance(0.35) ? "Las Vegas, US" : rng.pick(p.cities.filter((c) => !c.startsWith("Las Vegas")));
    else place = rng.chance(0.55) ? "Las Vegas, US" : rng.pick(p.cities);
    const { city, country } = splitCity(place);
    if (numbered) {
      ps.cityCount["__lastNumbered"] = day;
      const number = ps.counter++;
      return addEvent(w, { promo: id, name: `UFC ${number}`, day, city, country, venue: venueFor(rng, city, id, true), kind: "numbered", number });
    }
    return addEvent(w, { promo: id, name: "UFC Fight Night", day, city, country, venue: venueFor(rng, city, id, false), kind: "fightnight" });
  }
  const place = rng.pick(p.cities);
  const { city, country } = splitCity(place);
  if (cityNamed(id, day)) return addEvent(w, { promo: id, name: cityName(w, id, day, city), day, city, country, venue: venueFor(rng, city, id, false), kind: "standard" });
  const number = ps.counter++;
  if (p.naming === "amateur") {
    return addEvent(w, { promo: id, name: `${p.short} Open ${number}`, day, city, country, venue: venueFor(rng, city, id, false), kind: "amateur", number });
  }
  return addEvent(w, { promo: id, name: `${brandOn(id, day).cards ?? p.short} ${number}`, day, city, country, venue: venueFor(rng, city, id, false), kind: "standard", number });
}

/** Where ONE's calendar has been put on the world's to. */
const ONE_TO = "one:to";

/**
 * ONE's next cards, by the calendar (world/oneseries.ts). A save from before the five series has its
 * numbered cards still without fights taken off, and the series begin four weeks on, so nobody booked
 * loses a fight and the first cards have time to be made.
 */
function scheduleOne(w: World): boolean {
  const ps = w.promos.one;
  let from = ps.cityCount[ONE_TO];
  if (from === undefined) {
    const old = w.upcoming.filter((id) => w.events[id]?.promo === "one" && !w.events[id].series);
    for (const id of old) {
      if (w.events[id].bouts.length || w.events[id].home) continue;
      delete w.events[id];
      w.upcoming.splice(w.upcoming.indexOf(id), 1);
    }
    from = w.day + (old.length || w.day > w.start ? 27 : 1);
    // Its roster was all one: those not up to the main roster yet go on Friday Fights, or there'd be nobody for it.
    for (const f of Object.values(w.fighters)) {
      if (f.promo !== "one" || f.status !== "active" || f.ctrl || !f.contract || f.contract.friday) continue;
      if (fridayLevel(f) && rankOf(w, f) === null && ps.champs[f.div] !== f.id && ps.interim[f.div] !== f.id) f.contract.friday = true;
    }
  }
  const to = w.day + HORIZON;
  if (from >= to) return false;
  ps.cityCount[ONE_TO] = to;
  // A night of the old kind that already has its fights keeps the day.
  const taken = new Set(w.upcoming.map((id) => w.events[id]).filter((e) => e.promo === "one" && !e.series).map((e) => e.day));
  const cards = oneCards(from + 1, to).filter((c) => !taken.has(c.day));
  for (const c of cards) {
    const number = c.n ?? ps.counter++;
    addEvent(w, { promo: "one", name: seriesName(c.series, number), day: c.day, city: c.city, country: c.country, venue: c.venue, kind: "standard", number, series: c.series });
  }
  return cards.length > 0;
}

/** The Contender Series: ten Tuesday nights from the first week of August. */
function scheduleDwcs(w: World, rng: Rng): boolean {
  const ps = w.promos.dwcs;
  const y = ymd(w.day).y;
  let added = false;
  for (const year of [y, y + 1]) {
    const key = `season:${year}`;
    if (ps.cityCount[key]) continue;
    const first = nextDow(dayOf(year, 7, 1), 1);
    if (first + 70 < w.day) {
      ps.cityCount[key] = 1;
      continue;
    }
    if (first > w.day + HORIZON) continue;
    ps.cityCount[key] = 1;
    const season = year - 2016;
    for (let k = 0; k < 10; k++) {
      const day = first + k * 7;
      if (day < w.day + 3) continue;
      addEvent(w, {
        promo: "dwcs",
        name: `Contender Series S${season}, Week ${k + 1}`,
        day,
        city: "Las Vegas",
        country: "US",
        venue: "Meta APEX",
        kind: "tryout",
        number: k + 1,
      });
      added = true;
    }
  }
  return added;
}

/** Road to UFC: the opening round over a Friday and Saturday from mid-May, the semifinals on a Saturday from late August, both in Shanghai. */
function scheduleRtu(w: World): boolean {
  const ps = w.promos.rtu;
  if (!ps) return false;
  const y = ymd(w.day).y;
  let added = false;
  for (const year of [y, y + 1]) {
    const key = `season:${year}`;
    if (ps.cityCount[key]) continue;
    const first = nextDow(dayOf(year, 4, 15), 4);
    // Too late for this year's field: the next season it is.
    if (first < w.day + 60) {
      ps.cityCount[key] = 1;
      continue;
    }
    if (first > w.day + HORIZON) continue;
    ps.cityCount[key] = 1;
    const season = year - 2021;
    const semis = nextDow(dayOf(year, 7, 20), 5);
    const nights: [number, number, DivisionId[], string][] = [
      [first, 0, RTU_DIVS.slice(0, 2), "Opening Round, Night 1"],
      [first + 1, 0, RTU_DIVS.slice(2, 4), "Opening Round, Night 2"],
      [semis, 1, RTU_DIVS, "Semifinals"],
    ];
    for (const [day, round, divs, label] of nights) {
      addEvent(w, { promo: "rtu", name: `Road to UFC Season ${season}: ${label}`, day, city: "Shanghai", country: "CN", venue: "UFC Performance Institute Shanghai", kind: "tournament", number: season, rtu: { year, round, divs } });
      added = true;
    }
  }
  return added;
}

/**
 * The amateur championships of this year and the next: each circuit's weekend, GAMMA's and
 * IMMAF's world championships. One left too late for its field to be named waits a year.
 */
function scheduleChamps(w: World): boolean {
  const ps = w.promos.immaf;
  if (!ps || !w.promos.gamma) return false;
  const y = ymd(w.day).y;
  let added = false;
  for (const year of [y, y + 1]) {
    for (const p of champPlans(year)) {
      const key = planKey(p);
      if (ps.cityCount[key]) continue;
      if (p.days[0] - FIELD_LEAD[p.kind] < w.day + 7) {
        ps.cityCount[key] = 1;
        continue;
      }
      if (p.days[0] > w.day + HORIZON) continue;
      ps.cityCount[key] = 1;
      p.days.forEach((day, round) => {
        addEvent(w, {
          promo: p.promo,
          name: `${p.title}: ${roundName(p.days.length, round)}`,
          day,
          city: p.city,
          country: p.country,
          venue: p.kind === "continental" ? `${p.city} Sports Hall` : `${p.city} Arena`,
          kind: "tournament",
          number: p.year,
          champ: { year: p.year, kind: p.kind, circuit: p.circuit, round, rounds: p.days.length },
        });
        added = true;
      });
    }
  }
  return added;
}

export function eventsOn(w: World, day: number): MMAEvent[] {
  const out: MMAEvent[] = [];
  for (const id of w.upcoming) {
    const e = w.events[id];
    if (e.day === day) out.push(e);
    else if (e.day > day) break;
  }
  return out;
}

export function upcomingOf(w: World, promo?: PromoId, limit = 50): MMAEvent[] {
  const out: MMAEvent[] = [];
  for (const id of w.upcoming) {
    const e = w.events[id];
    if (promo && e.promo !== promo) continue;
    out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

export function markDone(w: World, ev: MMAEvent): void {
  ev.status = "done";
  const i = w.upcoming.indexOf(ev.id);
  if (i >= 0) w.upcoming.splice(i, 1);
}

/** Billing sections: numbered UFC cards 5 main card / 4 prelims / early prelims; others 5-6 main card. */
export function cardSection(ev: MMAEvent, index: number): "Main card" | "Prelims" | "Early prelims" {
  const n = ev.bouts.length;
  if (ev.kind === "numbered") {
    if (index < 5) return "Main card";
    if (index < 9) return "Prelims";
    return "Early prelims";
  }
  const main = ev.kind === "fightnight" || (ev.series && ev.series !== "numbered") ? 6 : ev.kind === "tryout" || ev.kind === "tournament" ? n : 5;
  return index < main ? "Main card" : "Prelims";
}
