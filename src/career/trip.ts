// The trip to a fight abroad, and when to make it. Nearly everybody flies in for fight week, and
// the promotion pays for it. Crossing half the world, a fighter can go early and settle in instead:
// the body clock moves about an hour a day flying east and an hour and a half flying west, and thin
// air takes about three weeks to get used to. Going early costs hotels and a hired gym, and the last
// hard weeks away from home. Chosen in the fight camp; the head coach asks when it matters.

import { noise } from "../core/rng";
import { fmtDate } from "../core/time";
import { money, plural } from "../core/util";
import { altitudeOf, metres } from "../data/altitude";
import { clockGap } from "../data/clock";
import { countryOf } from "../data/countries";
import { PROMOTIONS } from "../data/promotions";
import type { Bout, Camp, Fighter, Fly, Message, World } from "../model/types";
import { fullName, touch } from "../world/core";
import { notify } from "./inbox";
import { ledger } from "./money";
import { cantPay } from "./bank";

interface Place {
  city: string;
  country: string;
}

export interface Trip {
  /** Where the fighter trains, and the body clock is set. */
  from: Place;
  to: Place;
  abroad: boolean;
  /** The hours the body clock has to move: more than 0 flying east, less flying west. */
  hours: number;
  /** Metres above what the lungs are used to, when it's enough to notice; else 0. */
  high: number;
}

/** Days in the place before the fight, by the choice. */
export const FLY_DAYS: Record<Fly, number> = { week: 5, ten: 10, three: 21 };
export const FLY_NAMES: Record<Fly, string> = { week: "Fight week", ten: "10 days early", three: "3 weeks early" };
/** What going early costs at the top: the team's flights, hotels and a hired gym. The promotion pays for fight week. */
const FLY_COST: Record<Fly, number> = { week: 0, ten: 6000, three: 13000 };
export const FLIES: Fly[] = ["week", "ten", "three"];

/** The four home nations are one island (and a short hop) for a trip. */
const land = (code: string) => (code.startsWith("GB") ? "GB" : code);

/** Where the fighter lives in camp: the gym's city, or the top gym's for a camp there. */
function baseOf(w: World, f: Fighter, camp?: Camp | null): Place {
  const g = (camp?.site === "topgym" && camp.guest ? w.gyms[camp.guest] : undefined) ?? w.gyms[f.gym];
  const country = g?.country ?? f.country;
  return { city: g?.city || (country === f.country ? f.hometown : "") || (countryOf(country).cities?.[0] ?? ""), country };
}

const campFor = (w: World, f: Fighter, b: Bout): Camp | null => {
  const c = w.career.fc[f.id]?.camp;
  return c?.bout === b.id ? c : null;
};

/** The trip a fight asks for: to another country, or up into thin air. Null when there's none, or for an amateur. */
export function tripOf(w: World, f: Fighter, b: Bout): Trip | null {
  const ev = w.events[b.ev];
  if (!ev || b.am || PROMOTIONS[b.promo].tier === "amateur") return null;
  const camp = campFor(w, f, b);
  const from = baseOf(w, f, camp);
  const abroad = land(ev.country) !== land(from.country);
  const up = altitudeOf(ev.city);
  // Up there already: living there, or the camp at altitude.
  const high = camp?.site === "altitude" ? 0 : up - altitudeOf(from.city);
  if (!abroad && high < 500) return null;
  const to = { city: ev.city, country: ev.country };
  return { from, to, abroad, hours: clockGap(from, to), high: high >= 500 ? high : 0 };
}

/** Hours of body clock still to make up after so many days there: an hour a day flying east, an hour and a half flying west. */
export function lagAfter(hours: number, days: number): number {
  return Math.max(0, Math.abs(hours) - Math.max(0, days) * (hours > 0 ? 1 : 1.5));
}

/** How much of the altitude is still felt: all of it in the first week, a tenth after three. */
function airAfter(days: number): number {
  return Math.max(0.1, Math.min(1, 1 - ((days - FLY_DAYS.week) / (FLY_DAYS.three - FLY_DAYS.week)) * 0.9));
}

/** What the trip takes off the preparation after so many days there: the clock, the air, and the weeks out of a suitcase. */
export function tripPrep(t: Trip, days: number): number {
  const lag = Math.min(0.28, 0.04 * lagAfter(t.hours, days));
  const air = t.high ? 0.2 * Math.min(1.3, t.high / 2240) * airAfter(days) : 0;
  const away = 0.0025 * Math.max(0, days - FLY_DAYS.week);
  return Math.round((lag + air + away) * -1000) / 1000 || 0;
}

/** Is there still time to go that early? */
export function canFly(k: Fly, left: number): boolean {
  return k === "week" || left >= (k === "ten" ? 7 : 14);
}

/** The choice that leaves the fighter in the best shape, fight week unless going early is worth the trouble. */
export function bestFly(t: Trip, left = 99): Fly {
  let best: Fly = "week";
  for (const k of ["ten", "three"] as Fly[]) {
    if (canFly(k, left) && tripPrep(t, Math.min(left, FLY_DAYS[k])) > tripPrep(t, Math.min(left, FLY_DAYS[best])) + 0.02) best = k;
  }
  return best;
}

/** The bill for going early: less on a smaller show, and the agency's share of it in an agency. */
export function flyCost(w: World, b: Bout, k: Fly): number {
  const t = PROMOTIONS[b.promo].tier;
  const scale = t === "major" ? 1 : t === "league" ? 0.75 : t === "regional" || t === "tryout" ? 0.4 : 0.25;
  return Math.round((FLY_COST[k] * scale * (w.career.mode === "fighter" ? 1 : 0.35)) / 100) * 100;
}

/** The day the team flies: the day it went, or the day the choice says. */
export function flightDay(b: Bout, camp: Camp): number {
  return camp.flew ?? Math.max(camp.start, b.day - FLY_DAYS[camp.fly ?? "week"]);
}

/** The trip's part of the preparation on the night, as chosen. */
export function tripNight(w: World, f: Fighter, b: Bout): number {
  const camp = campFor(w, f, b);
  const t = camp ? tripOf(w, f, b) : null;
  return t && camp ? tripPrep(t, b.day - flightDay(b, camp)) : 0;
}

/** The opponent's trip, in a fight with one of the player's: at the top, most go early when it pays. */
export function theirTrip(w: World, f: Fighter, b: Bout): { trip: Trip; fly: Fly; prep: number } | null {
  const trip = tripOf(w, f, b);
  if (!trip) return null;
  const tier = PROMOTIONS[b.promo].tier;
  const left = b.sub === f.id ? (b.notice ?? 14) : 99;
  const keen = tier === "major" ? 0.75 : tier === "league" ? 0.65 : 0.4;
  const fly = noise(`fly:${b.id}:${f.id}`) < keen ? bestFly(trip, left) : "week";
  return { trip, fly, prep: tripPrep(trip, Math.min(left, FLY_DAYS[fly])) };
}

const hoursText = (h: number) => {
  const n = Math.abs(h);
  return Number.isInteger(n) ? plural(n, "hour") : `${Math.floor(n)} and a half hours`;
};

/** The trip in a line: "Perth is 8 hours off the body clock, and 2,240 metres up". */
export function tripText(t: Trip): string {
  const bits: string[] = [];
  if (t.hours) bits.push(`${hoursText(t.hours)} off the body clock`);
  if (t.high) bits.push(`${metres(t.high)} up`);
  return bits.length ? `${t.to.city} is ${bits.join(" and ")}` : `${t.to.city} keeps the same time as ${t.from.city}`;
}

/** What a choice would leave on the night, in words. */
export function nightText(t: Trip, days: number): string {
  const lag = Math.round(lagAfter(t.hours, days));
  const air = t.high ? airAfter(days) : 0;
  const bits: string[] = [];
  if (lag) bits.push(`the body clock about ${plural(lag, "hour")} out`);
  if (air > 0.6) bits.push(days > 7 ? "the thin air still telling" : "the thin air at its worst");
  return bits.length ? bits.join(", ") : SETTLED;
}

const SETTLED = "settled in by the night";

/** The place the choice leaves from and the days there, for the camp's facts. */
export function flyText(camp: Camp, t: Trip, b: Bout): string {
  const days = b.day - flightDay(b, camp);
  if (camp.flew !== undefined) return `In ${t.to.city} since ${fmtDate(camp.flew, { year: false })}`;
  return camp.fly && camp.fly !== "week" ? `${FLY_NAMES[camp.fly]}, on ${fmtDate(b.day - days, { year: false })}` : "Normal fight week";
}

/** On the plane: the day is kept, and an early trip paid for. */
function takeOff(w: World, f: Fighter, b: Bout, camp: Camp): void {
  let k = camp.fly ?? "week";
  const ev = w.events[b.ev];
  const cost = flyCost(w, b, k);
  const no = k === "week" ? null : cantPay(w, cost);
  if (no) {
    // The money has gone elsewhere since it was planned: in for fight week, like most.
    k = camp.fly = "week";
    if (w.career.mode === "fighter") notify(w, { kind: "camp", fighter: f.id, ref: b.id, from: "Head coach", subject: "We fly in for fight week after all", body: `${no} The early trip to ${ev?.city ?? "the fight"} is off, and the promotion's tickets are for fight week.` });
    if (b.day - w.day > FLY_DAYS.week) return;
  }
  camp.flew = w.day;
  if (k === "week") return;
  const t = tripOf(w, f, b);
  if (cost) ledger(w, { amount: -cost, what: `${w.career.mode === "fighter" ? "Flying out early" : `Share of ${fullName(f)}'s early trip`}: ${ev?.city ?? "the fight"}`, cat: "travel", fighter: f.id });
  if (!t || w.career.mode !== "fighter") return;
  const days = b.day - w.day;
  notify(w, {
    kind: "camp",
    fighter: f.id,
    ref: b.id,
    from: "Head coach",
    subject: `Landed in ${t.to.city}`,
    body: `${plural(days, "day")} to fight night, and the team is in ${t.to.city} already: rooms, a hired gym, and everybody on local time. ${t.high ? "The first sessions up here will hurt. That's what the weeks are for." : "By fight week the body will know what day it is."}`,
    facts: [
      { k: "Fight night", v: `${fmtDate(b.day)}, ${nightText(t, days)}`, tone: "good" },
      { k: "Paid", v: cost ? money(cost) : "Nothing" },
    ],
  });
}

/** The choice of when to fly. Past the day it needs, the team is on today's plane. */
export function chooseFly(w: World, f: Fighter, b: Bout, k: Fly): string {
  const camp = campFor(w, f, b);
  const t = camp ? tripOf(w, f, b) : null;
  if (!camp || !t) return "There's no trip to plan.";
  if (camp.flew !== undefined) return `The team is in ${t.to.city} already.`;
  const left = b.day - w.day;
  if (!canFly(k, left)) return "Too late to go that early.";
  const no = k === "week" ? null : cantPay(w, flyCost(w, b, k));
  if (no) return no;
  camp.fly = k;
  const text = k === "week" ? `Flying in for fight week, on ${fmtDate(b.day - FLY_DAYS.week, { year: false })}.` : left <= FLY_DAYS[k] ? `On today's plane to ${t.to.city}: ${plural(left, "day")} there before the fight.` : `Flying to ${t.to.city} on ${fmtDate(b.day - FLY_DAYS[k], { year: false })}: ${nightText(t, FLY_DAYS[k])}.`;
  for (const m of w.inbox) {
    if (m.ref !== b.id || m.done || !m.actions?.some((a) => a.id === "fly:week")) continue;
    m.done = text;
    m.needs = false;
    m.read = true;
  }
  if (k !== "week" && left <= FLY_DAYS[k]) takeOff(w, f, b, camp);
  touch(w);
  return text;
}

/** "fly:week", "fly:ten" or "fly:three", from the head coach's question. */
export function answerFly(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const b = m.ref ? w.bouts[m.ref] : undefined;
  if (!f || !b || b.status !== "booked") return "That fight is no longer on.";
  return chooseFly(w, f, b, action.slice(4) as Fly);
}

/** The fight is on another night, maybe in another city: the trip is planned afresh, and a team already there flies home. */
export function tripMoved(w: World, b: Bout): void {
  for (const id of [b.a, b.b]) {
    const camp = w.career.fc[id]?.camp;
    if (!camp || camp.bout !== b.id) continue;
    camp.fly = undefined;
    camp.flew = undefined;
    camp.flyAsked = undefined;
  }
  for (const m of w.inbox) {
    if (m.ref !== b.id || !m.needs || m.done || !m.actions?.some((a) => a.id.startsWith("fly:"))) continue;
    m.needs = false;
    m.done = "The fight has moved";
    m.read = true;
  }
}

/** A fight signed: the camp knows there's a trip, so the old surprise about the time zone (career/life.ts) has nothing left to ask. */
export function planTrip(w: World, f: Fighter, b: Bout): void {
  const fc = w.career.fc[f.id];
  if (!fc || !tripOf(w, f, b)) return;
  fc.life = fc.life ?? { last: -999, seen: {} };
  fc.life.seen.travel = Math.max(fc.life.seen.travel ?? -99999, b.day);
}

/** Four weeks out the head coach asks, when going early would tell on the night. */
const ASK_AT = 28;

/** Each day: the question about a trip that matters, and the plane when its day comes. */
export function tripDaily(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const b = f?.booked ? w.bouts[f.booked] : undefined;
    if (!f || !b || b.status !== "booked" || b.pending) continue;
    const camp = campFor(w, f, b);
    if (!camp || camp.flew !== undefined) continue;
    const t = tripOf(w, f, b);
    if (!t) continue;
    const left = b.day - w.day;
    if (w.day >= flightDay(b, camp) && left <= FLY_DAYS[camp.fly ?? "week"]) {
      takeOff(w, f, b, camp);
      continue;
    }
    if (w.career.mode === "fighter" && camp.fly === undefined && !camp.flyAsked && left <= ASK_AT) {
      camp.flyAsked = true;
      const best = bestFly(t, left);
      if (best !== "week") askTrip(w, f, b, t, best, left);
    }
  }
}

function askTrip(w: World, f: Fighter, b: Bout, t: Trip, best: Fly, left: number): void {
  const ev = w.events[b.ev];
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const theirs = opp ? theirTrip(w, opp, b) : null;
  const shown = FLIES.filter((k) => canFly(k, left));
  const rank = (k: Fly) => (k === best ? 0 : k === "week" ? 2 : 1);
  const label = (k: Fly) => (k === "week" ? "Normal fight week" : `${left <= FLY_DAYS[k] ? `Fly now, ${plural(left, "day")} early` : `Fly out ${FLY_NAMES[k].toLowerCase()}`} (${money(flyCost(w, b, k))})`);
  notify(w, {
    kind: "camp",
    fighter: f.id,
    ref: b.id,
    from: "Head coach",
    needs: true,
    subject: `When do we fly to ${t.to.city}?`,
    body: `${tripText(t)}. Fly in for fight week, as most do, and it's ${nightText(t, Math.min(left, FLY_DAYS.week))}. ${t.high && best === "three" ? "Thin air takes about three weeks to get used to." : "A body clock moves about an hour a day."} Going early means hotels and a hired gym out of our own pocket. I'd go ${left <= FLY_DAYS[best] ? "now" : FLY_NAMES[best].toLowerCase()}.`,
    facts: [
      { k: "The fight", v: `${ev?.name ?? "Fight night"}, ${fmtDate(b.day)}, ${t.to.city}` },
      ...(opp ? [{ k: opp.surname, v: theirs ? `Has a trip too: ${theirs.trip.hours ? `${hoursText(theirs.trip.hours)} off the body clock` : theirs.trip.high ? "up from sea level" : "no time difference"}` : `Lives and trains in ${countryOf(t.to.country).name}` }] : []),
    ],
    actions: [...shown]
      .sort((x, y) => rank(x) - rank(y))
      .map((k) => ({ id: `fly:${k}`, label: label(k), primary: k === best, hint: `On the night: ${nightText(t, Math.min(left, FLY_DAYS[k]))}.${k === "week" ? " The promotion pays." : ""}` })),
  });
}
