// The unexpected: things nobody plans for, in fight week, on fight night and in the years
// between. A fire alarm at the fight hotel, a coach stuck at an airport, an opponent in a
// police cell, a broken scale, a catchweight two days out, a main event that falls in your
// lap, a head-butt at the face-off, a storm that moves the card, a lost bag with the
// mouthguard in it, a cornerman without a licence, a shut sauna mid-cut; an accidental foul, a
// call-out in the cage, a fight people won't stop talking about, an old training partner
// with the belt; the first coach gone, a sibling who wants to fight, a league with oil money,
// a legend who wants one more, two promotions' champions meeting, an ex-teammate across the cage, an
// old rival in the gym, a coach's ultimatum.
//
// Every one is a decision, and every answer moves something the fight engine reads: the
// preparation on the night, the weight cut, the corner's eye, the scale, who knows whose
// habits, the next opponent. They draw from their own random stream (`${seed}:${day}:twists`)
// so a world plays out as it did before, and Settings sets how often they come.

import { Rng } from "../core/rng";
import { fmtDate } from "../core/time";
import { capital, clamp, money, plural, withA, chanceOf } from "../core/util";
import { COUNTRY_LIST, countryOf, landOf } from "../data/countries";
import { DIVISIONS, neighbourDivisions, type DivisionId } from "../data/divisions";
import { makeName } from "../data/names";
import { PROMOTIONS, PROMO_IDS, the, type PromoId, The } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Bout, Fact, Fighter, FighterCareer, MMAEvent, Message, TeamRole, World } from "../model/types";
import { endKind, hitsTheChin, simulate } from "../engine/sim";
import { addNews, ageOf, coachOf, firstName, fullName, gymMembers, lastBout, namesInUse, nextId, rankOf, recordText, touch, touchRoster, withRng } from "../world/core";
import { KNOWN_TITLES } from "../world/legacy";
import { cancelBout, callOff, offerFight, orderCard, withdraw } from "../world/matchmaking";
import { isBeltFight } from "../world/belts";
import { leavePromotion } from "../world/market";
import { vacateOne } from "../world/titles";
import { contractFor, pickGym } from "../world/create";
import { generateFighter } from "../world/generate";
import { applyOvrChange, yearlyDecline } from "../world/development";
import { aiScale, weightAllowance } from "../world/results";
import { fightInjuryDef, makeInjury, trainingInjury } from "../data/injuries";
import { notify } from "./inbox";
import { ledger } from "./money";
import { addHeat, addMoment, addPop, rivalsOf, stageMul } from "./rivals";
import { adjustRapport, rapport } from "./promoter";
import { fireStaff, STAFF_ROLES } from "./staff";
import { staffName } from "./people";
import { cutPlayer } from "./job";
import { playerInjured, postponeBout } from "./injury";
import { declineFight } from "./offers";
import { boutLimit, noCut } from "./shortnotice";
import { surpriseOk, surpriseSent } from "./surprise";
import { crowdFor } from "./broadcast";
import { moraleBump, teamTrust } from "./trust";
import { setOdds } from "../world/odds";
import { dropClient } from "./agency";
import { tripMoved } from "./trip";
import { cutOf } from "./share";
import { youOr } from "./clientwords";
import { beltCard, onSeries, sameLevel, staysPut } from "../world/oneseries";

type Side = "a" | "b";
const otherSide = (s: Side): Side => (s === "a" ? "b" : "a");

/** What the unexpected did to one side of a fight. */
export interface TwistEdge {
  /** Preparation on the night, -1..1 (sleep lost, a corner missing, a rattled mind). */
  prep?: number;
  /** Extra weight-cut drain (or less, below zero). */
  cut?: number;
  /** How sharp the corner's eye is, as a share of the head coach's. */
  corner?: number;
  /** Pounds the official scale reads over the truth. */
  scale?: number;
  /** Misses weight whatever the scale says (an opponent who couldn't make it). */
  miss?: boolean;
  /** Knows the other side's habits (an ex-teammate, an old training partner). */
  known?: boolean;
}

/** What a fighter's unexpected events remember. */
export interface TwistState {
  /** The fight that already had its fight-week event: one per fight. */
  bout?: string;
  /** Fights already checked for an ex-teammate across the cage. */
  exChecked?: string[];
  /** When each event last happened, and the ones that happen once in a career. */
  seen?: Record<string, number>;
  once?: string[];
  /** The last event between fights. */
  last?: number;
  /** Everyone the fighter has shared a gym with lately (an ex-teammate is one of these in another gym now). */
  ex?: string[];
  /** Waiting for an arrested opponent: the day the charges are decided, and how. */
  wait?: { opp: string; day: number; stick: boolean };
  /** A one-off fight for the rich new league. */
  cash?: { opp: string; day: number; purse: number; defy: boolean };
  /** Training with an old rival: faster growth until this day. */
  boost?: { until: number; who: string };
  /** Fighters who learned this one's habits, until the day given. */
  knows?: Record<string, number>;
  /** The head coach's nose is out of joint until this day. */
  rift?: number;
  /** Hired coaches the head coach has already had it out with: never twice over the same one. */
  clashed?: string[];
  /** The next fight is for someone: the name. */
  ded?: string;
  /** A legend's comeback against this fighter: who, and the bonus multiplier. */
  legend?: { id: string; mul: number };
  /** A gym mate the fighter cornered: the favour comes back in the next camp, until this day. */
  fav?: { who: string; until: number };
}

const LEAGUE = "Sovereign Fight League";
const LEAGUE_SHORT = "SFL";

/** How often, from Settings: calm, normal or chaos. */
export function twistRate(w: World): number {
  const t = w.career.twists ?? "normal";
  return t === "calm" ? 0.5 : t === "chaos" ? 1.8 : 1;
}

export const TWIST_RATES: { v: "calm" | "normal" | "chaos"; label: string; what: string }[] = [
  { v: "calm", label: "Calm", what: "Half as many surprises: a career mostly about the fights." },
  { v: "normal", label: "Normal", what: "Now and then something nobody planned for: about one fight in four has a twist in fight week." },
  { v: "chaos", label: "Chaos", what: "The sport at its wildest: nearly twice as many fire alarms, arrests, storms and call-outs." },
];

function stateOf(fc: FighterCareer): TwistState {
  return (fc.tw ??= {});
}

function sideOf(b: Bout, f: Fighter): Side {
  return b.a === f.id ? "a" : "b";
}

function edgeOf(b: Bout, side: Side): TwistEdge {
  const tw = (b.tw ??= {});
  return (tw[side] ??= {});
}

function addPrep(b: Bout, side: Side, d: number): void {
  const e = edgeOf(b, side);
  e.prep = clamp((e.prep ?? 0) + d, -0.4, 0.3);
}

/** "you" in a fighter career, the fighter's first name in a manager's. */
function you(w: World, f: Fighter): string {
  return w.career.mode === "manager" ? firstName(f) : "you";
}
function your(w: World, f: Fighter): string {
  return w.career.mode === "manager" ? `${firstName(f)}'s` : "your";
}
/** A verb after "you" (or the fighter's name): you know, Sam knows. */
function vb(w: World, f: Fighter, pl: string, sg: string): string {
  return w.career.mode === "manager" ? `${firstName(f)} ${sg}` : `you ${pl}`;
}
function Vb(w: World, f: Fighter, pl: string, sg: string): string {
  const t = vb(w, f, pl, sg);
  return t[0].toUpperCase() + t.slice(1);
}
function Your(w: World, f: Fighter): string {
  return w.career.mode === "manager" ? `${firstName(f)}'s` : "Your";
}

/** Money in or out: the fighter's in a fighter career; in a manager's, the agency's cut of what comes in and what it pays for on the road. A client's fine is the client's. */
function earn(w: World, f: Fighter, amount: number, what: string, cat: "bonus" | "purse" | "fine" | "travel" | "other"): void {
  if (!amount) return;
  if (w.career.mode === "fighter") ledger(w, { amount, what, cat, fighter: f.id });
  else if (amount > 0) {
    const cut = cutOf(w, f.id);
    ledger(w, { amount: Math.round((amount * cut) / 100), what: `${cut}% of ${fullName(f)}: ${what}`, cat: "commission", fighter: f.id });
  } else if (cat !== "fine") ledger(w, { amount, what: `${fullName(f)}: ${what}`, cat, fighter: f.id });
}

function morale(f: Fighter, fc: FighterCareer, d: number): void {
  moraleBump(f, fc, d);
}

const attr = (f: Fighter, k: keyof Fighter["attrs"]) => Math.round(f.attrs[k] ?? 10);
const yrs = (w: World, f: Fighter) => Math.floor(ageOf(w, f));

function tierOfPromo(p: PromoId | null | undefined): string {
  return p ? PROMOTIONS[p].tier : "amateur";
}

function bigTier(t: string): boolean {
  return t === "major" || t === "league";
}

function showOf(f: Fighter, b?: Bout): number {
  const pu = b?.purses?.[b.a === f.id ? "a" : "b"];
  return pu?.show ?? f.contract?.show ?? 0;
}

/** Everyone the fighter shared a gym with lately, now somewhere else, and the sparring partners who came and went. */
function exMates(w: World, f: Fighter, fc: FighterCareer): Set<string> {
  const ids = new Set([...(stateOf(fc).ex ?? []), ...(fc.room ?? []), ...(fc.mates ?? [])]);
  ids.delete(f.id);
  for (const id of [...ids]) {
    const x = w.fighters[id];
    if (!x || x.gym === f.gym) ids.delete(id);
  }
  return ids;
}

interface Made {
  subject: string;
  from: string;
  body: string;
  facts?: Fact[];
  options: { id: string; label: string; primary?: boolean; danger?: boolean; hint?: string; gain?: boolean; cost?: number }[];
  data?: Record<string, string | number>;
}

function ask(w: World, f: Fighter, id: string, m: Made): Message {
  return notify(w, {
    kind: "life",
    fighter: f.id,
    from: m.from,
    subject: m.subject,
    body: m.body,
    facts: m.facts,
    needs: true,
    actions: m.options.map((o) => ({ id: `tw:${o.id}`, label: o.label, primary: o.primary, danger: o.danger, hint: o.hint, gain: o.gain, ...(o.cost ? { cost: o.cost } : {}) })),
    data: { ...(m.data ?? {}), tw: id },
  });
}

// ======================================================================
// Fight week
// ======================================================================

interface WeekCtx {
  f: Fighter;
  fc: FighterCareer;
  b: Bout;
  ev: MMAEvent;
  opp: Fighter;
  side: Side;
  days: number;
  tier: string;
}

interface WeekDef {
  id: string;
  /** Days before the fight it can happen: first and last. */
  days: [number, number];
  /** Days before the same story can come round again for this fighter (default WEEK_COOLDOWN). */
  cooldown?: number;
  weight: (w: World, c: WeekCtx) => number;
  make: (w: World, rng: Rng, c: WeekCtx) => Made | null;
  resolve: (w: World, rng: Rng, c: WeekCtx, opt: string, data: Record<string, string | number>) => string;
}

/** The fighter's fight, if it is a fight a fight-week story can happen to. */
function weekCtx(w: World, f: Fighter, fc: FighterCareer, boutId?: string): WeekCtx | null {
  const b = w.bouts[boutId ?? f.booked ?? ""];
  if (!b || b.status !== "booked" || b.pending || b.am || b.rtu) return null;
  const ev = w.events[b.ev];
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  if (!ev || !opp || ev.status === "done") return null;
  const tier = PROMOTIONS[b.promo].tier;
  if (tier === "amateur" || tier === "tryout") return null;
  return { f, fc, b, ev, opp, side: sideOf(b, f), days: b.day - w.day, tier };
}

function hotelCost(tier: string): number {
  return tier === "major" ? 2400 : tier === "league" ? 1800 : tier === "regional" ? 700 : 350;
}

// The chances an answer states and the event then rolls: one number for both.
/** Straight back to sleep after a night in the car park. */
const backToSleep = (f: Fighter) => clamp(0.2 + (attr(f, "composure") / 20) * 0.65, 0.2, 0.85);
/** A promotion that lets its new main event stay at three rounds. */
const threeRounds = (w: World, c: WeekCtx) => clamp(0.35 + (rapport(w, c.f.id, c.b.promo) - 50) / 120, 0.1, 0.75);
/** A one-off for somebody else, allowed by the promotion that has the contract. */
function oneOff(w: World, f: Fighter, promo: PromoId): number {
  const r = rapport(w, f.id, promo);
  return r >= 70 ? 1 : clamp((r - 35) / 70, 0.05, 0.8);
}
/** Two coaches talked round by a calm, clever fighter. */
const peace = (f: Fighter) => clamp(0.3 + ((attr(f, "composure") + attr(f, "fightIQ")) / 40) * 0.45, 0.3, 0.75);

/** The same fight-week story doesn't come round twice inside a year. */
const WEEK_COOLDOWN = 365;

const WEEK: WeekDef[] = [
  {
    // E1: the fire alarm at three in the morning.
    id: "fire",
    days: [2, 3],
    weight: (w, c) => (c.ev.city === c.f.hometown ? 0 : 1),
    make: (w, rng, c) => {
      const same = c.ev.city !== c.opp.hometown && rng.chance(0.7);
      const cost = hotelCost(c.tier);
      return {
        subject: "Fire alarm at 3 a.m.",
        from: "The fight hotel",
        body: `3:12 a.m. The fire alarm goes off at the fight hotel in ${c.ev.city}, and the whole building stands in the car park in bathrobes for an hour and a half. False alarm, they think. ${same ? `${c.opp.surname}'s team is out there too, in hoodies, not looking at anyone.` : `${c.opp.surname} is staying somewhere else.`} ${plural(c.days, "day")} to the fight, and sleep this week is preparation.`,
        facts: [
          { k: "Fight in", v: `${plural(c.days, "day")}` },
          { k: "Composure", v: `${attr(c.f, "composure")}/20`, tone: attr(c.f, "composure") >= 14 ? "good" : attr(c.f, "composure") <= 8 ? "warn" : undefined },
          { k: "Another hotel", v: money(cost) },
          { k: "Opponent", v: same ? "Same hotel: losing sleep too" : "Elsewhere" },
        ],
        options: [
          { id: "move", label: `Move to another hotel tonight (${money(cost)})`, primary: true, hint: "Most of the night's sleep is saved." },
          { id: "stay", label: "Go back to bed and try to sleep", hint: `Free. ${chanceOf(backToSleep(c.f))} to drop off again; otherwise heavy legs on fight night.` },
          ...(same ? [{ id: "knock", label: `Make it count: a word with ${c.opp.surname} in the car park`, hint: "Neither camp sleeps. Popularity and bad blood up; the promotion frowns." }] : []),
        ],
        data: { bout: c.b.id, same: same ? 1 : 0, cost },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const same = !!data.same;
      // The opponent, out in the car park with everyone, loses sleep whatever you do.
      if (same) addPrep(c.b, otherSide(c.side), -0.03 * (1.4 - attr(c.opp, "composure") / 20));
      if (opt === "move") {
        earn(w, c.f, -Number(data.cost), "A second hotel in fight week", "travel");
        addPrep(c.b, c.side, -0.01);
        return `A quiet room across town by 5 a.m. Most of the night is saved.${same ? ` ${c.opp.surname} is still in the car park.` : ""}`;
      }
      if (opt === "knock") {
        addPrep(c.b, c.side, -0.03);
        addPrep(c.b, otherSide(c.side), -0.03);
        addHeat(w, c.f, c.opp, 14, "Words in a hotel car park at 3 a.m.");
        addPop(c.f, 1.5 * stageMul(c.f));
        adjustRapport(w, c.f, c.b.promo, -1, "A scene at the fight hotel");
        addNews(w, { kind: "other", promo: c.b.promo, ev: c.ev.id, fighters: [c.f.id, c.opp.id], text: `A fire alarm at the ${c.ev.name} hotel turns into a shouting match between ${fullName(c.f)} and ${fullName(c.opp)} in the car park. A guest filmed it.` });
        return `It's on video by breakfast. Neither of you slept much after that, and the bad blood is up.`;
      }
      if (rng.chance(backToSleep(c.f))) {
        addPrep(c.b, c.side, -0.01);
        return "Out like a light again. A fighter's gift.";
      }
      addPrep(c.b, c.side, -0.05);
      return "Staring at the ceiling until the sun came up. It'll be felt in the legs on fight night.";
    },
  },
  {
    // E2: the coach is stuck at an airport.
    id: "airport",
    days: [2, 5],
    weight: () => 1,
    make: (w, rng, c) => {
      const coach = coachOf(w.gyms[c.f.gym]);
      const hub = rng.pick(["Frankfurt", "Dallas", "Istanbul", "Doha", "Chicago", "Dubai", "Amsterdam"].filter((x) => x !== c.ev.city));
      const team = c.fc.team ?? {};
      const second = (["striking", "wrestling", "grappling"] as const).filter((r) => team[r]).sort((x, y) => (team[y] ?? 0) - (team[x] ?? 0))[0];
      const mate = gymMembers(w, c.f.gym).find((m) => m.id !== c.f.id && m.status === "active");
      const charter = c.tier === "major" ? 18000 : c.tier === "league" ? 12000 : 6000;
      const roleName = second ? STAFF_ROLES.find((r) => r.id === second)!.name.toLowerCase() : "";
      return {
        subject: `${capital(coachOf(w.gyms[c.f.gym], false))} is stuck at the airport`,
        from: coach,
        body: `"The connection in ${hub} is cancelled and they're telling me the morning of the fight, maybe." The head coach works the corner: the calls between rounds and in them. ${plural(c.days, "day")} to go, and somebody has to stand there.`,
        facts: [
          { k: "Fight in", v: `${plural(c.days, "day")}` },
          { k: "Head coach", v: `${w.gyms[c.f.gym]?.coaches.head ?? 55}` },
          ...(second ? [{ k: "Your own coach", v: `${STAFF_ROLES.find((r) => r.id === second)!.name}, ${team[second]}` }] : []),
          { k: "Private flight", v: money(charter) },
        ],
        options: [
          ...(second ? [{ id: "second", label: `The ${roleName} works the corner`, primary: true, hint: "Most of what the head coach would see, from one part of the game." }] : []),
          ...(mate ? [{ id: "mate", label: `${mate.first} ${mate.surname}, a teammate, works the corner`, primary: !second, hint: "Loud and loyal, and sees about half of what the head coach would." }] : []),
          { id: "charter", label: `Charter a private flight (${money(charter)})`, hint: "An 80% chance the coach is there two days early; otherwise on the morning of the fight, jet-lagged." },
          { id: "none", label: "Nobody: the cutman and the plan in the head", hint: attr(c.f, "composure") >= 15 ? "No calls between rounds. A composed fighter can live with that." : "No calls between rounds, and it weighs on the night." },
        ],
        data: { bout: c.b.id, charter, mate: mate?.id ?? "" },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const e = edgeOf(c.b, c.side);
      if (opt === "second") {
        e.corner = 0.85;
        return "A specialist in the corner: the calls come from one part of the game, but they're good ones.";
      }
      if (opt === "mate") {
        e.corner = 0.6;
        addPrep(c.b, c.side, -0.01);
        return "A teammate in the corner: loud, loyal, and seeing about half of what the coach would.";
      }
      if (opt === "charter") {
        earn(w, c.f, -Number(data.charter), "A private flight for the head coach", "travel");
        // Even a charter has to find a slot: one in five lands the morning of the fight.
        if (rng.chance(0.2)) {
          addPrep(c.b, c.side, -0.02);
          return "The charter is delayed too: the coach lands the morning of the fight, jet-lagged, but in the corner.";
        }
        return "The coach lands two days early. Expensive, and worth it.";
      }
      e.corner = 0.35;
      // A composed fighter fights the plan without being told.
      addPrep(c.b, c.side, attr(c.f, "composure") >= 15 ? 0 : -0.03);
      return attr(c.f, "composure") >= 15 ? "Nobody in the corner but the cutman. Composed fighters have done it before." : "Nobody in the corner but the cutman. Between rounds it'll be lonely.";
    },
  },
  {
    // E4: the opponent is arrested.
    id: "arrest",
    days: [3, 8],
    // An opponent in a cell in fight week is a once-in-a-career story, likelier with a wild one.
    cooldown: 1825,
    // Never a real fighter: no invented arrests for real people.
    weight: (w, c) => (c.opp.ctrl || c.opp.real ? 0 : 0.15 + c.opp.pers.controversy / 120),
    make: (w, rng, c) => {
      const charge = rng.pick(["a fight outside a nightclub", "driving at 140 mph on a suspended licence", "an old warrant for unpaid fines", "a scuffle with hotel security", "a disturbance on a flight"]);
      const p = PROMOTIONS[c.b.promo];
      return {
        subject: `${c.opp.surname} has been arrested`,
        from: `${p.short} matchmaker`,
        body: `${fullName(c.opp)} spent last night in a cell after ${charge}. The lawyers say the charges may be dropped, or may not. ${The(p.id)} can find a replacement in the ${plural(c.days, "day")} left, or ${you(w, c.f)} can step off this card and wait for ${c.opp.surname}: the show money is paid either way.`,
        facts: [
          { k: "Fight in", v: `${plural(c.days, "day")}` },
          { k: "Show money", v: money(showOf(c.f, c.b)) },
          { k: "Charges", v: "Undecided", tone: "warn" },
        ],
        options: [
          { id: "replace", label: "Fight whoever they find", primary: true, hint: "A new name at short notice; with nobody free, the fight is off and the show money is paid." },
          { id: "wait", label: `Wait for ${c.opp.surname}: show money now, the fight later`, hint: "Off this card. No win to win, and nothing lost." },
        ],
        data: { bout: c.b.id, opp: c.opp.id, charge },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const opp = c.opp;
      const why = `arrested after ${data.charge}`;
      addNews(w, { kind: "booking", promo: c.b.promo, ev: c.ev.id, fighters: [opp.id, c.f.id], big: bigTier(c.tier), text: `${fullName(opp)} is out of ${c.ev.name}: ${why}.` });
      opp.susp = Math.max(opp.susp || 0, w.day + 30);
      opp.suspWhy = "an arrest";
      if (opt === "replace") {
        withdraw(w, rng, c.b, opp.id, why, { quiet: true });
        return "The matchmaker is ringing round. A new name, or the fight is off and the show money is paid.";
      }
      const show = showOf(c.f, c.b);
      cancelBout(w, c.b, `${fullName(opp)} ${why}`);
      callOff(w, c.b, c.f, `${fullName(opp)} was ${why}.`, 0);
      // callOff pays at the big two; everywhere else the promotion pays this one by hand.
      if (!bigTier(c.tier) && show) earn(w, c.f, show, "Show money (the opponent was arrested)", "purse");
      // On no card until the charges are decided (timers, below, lifts it or makes it stick).
      opp.susp = Math.max(opp.susp, w.day + 120);
      stateOf(c.fc).wait = { opp: opp.id, day: w.day + rng.int(18, 32), stick: rng.chance(0.4) };
      return `Off the card, show money paid. The charges are decided in about a month: if they're dropped, ${opp.surname} is the next fight.`;
    },
  },
  {
    // E5: the official scale is broken. No worry to a fighter with nothing to cut.
    id: "scale",
    days: [2, 2],
    weight: (w, c) => (noCut(c.f, boutLimit(c.b)) ? 0 : 0.9),
    make: (w, rng, c) => {
      const off = Math.round(rng.range(0.6, 1.8) * 10) / 10;
      const told = Math.round(clamp(off + rng.normal(0, 0.25), 0.4, 2) * 10) / 10;
      const limit = boutLimit(c.b);
      const cut = (c.f.walk - limit) / limit;
      return {
        subject: "The official scale is broken",
        from: "The athletic commission",
        body: `The scale at the hotel is out of order: tomorrow's weigh-in is across town, on the commission's backup. Fighters who stepped on it today say it reads about ${told.toFixed(1)} lb heavy. ${cut > 0.12 ? `${Your(w, c.f)} cut is a big one already.` : `${Your(w, c.f)} cut is a comfortable one.`} The limit is ${limit} lb${weightAllowance(c.b) ? ", with the pound allowed" : ", no allowance in a title fight"}.`,
        facts: [
          { k: "Limit", v: `${limit} lb` },
          { k: "Backup scale", v: `About ${told.toFixed(1)} lb heavy (they say)`, tone: "warn" },
          { k: "Walking weight", v: `${Math.round(c.f.walk)} lb` },
        ],
        options: [
          { id: "cut", label: `Cut another ${told.toFixed(1)} lb tonight to be safe`, primary: true, hint: cut > 0.12 ? "Safe on the scale, and hard on the gas tank after a big cut." : "Safe on the scale, for a little of the gas tank." },
          { id: "trust", label: "Trust our own numbers", hint: "Nothing more to cut. If the backup does read heavy, the weight can be missed." },
          { id: "protest", label: "Make the commission check the backup scale", hint: "A 65% chance it's put right overnight; otherwise it stays as it is." },
        ],
        data: { bout: c.b.id, off, told },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const off = Number(data.off);
      const told = Number(data.told);
      const limit = boutLimit(c.b);
      const big = (c.f.walk - limit) / limit > 0.12;
      const me = edgeOf(c.b, c.side);
      const them = edgeOf(c.b, otherSide(c.side));
      if (opt === "protest" && rng.chance(0.65)) {
        adjustRapport(w, c.f, c.b.promo, -1, "Made the commission check its scale");
        return "The commission brings in a technician: the backup is recalibrated overnight. Everyone weighs in true.";
      }
      // The other camp hears the same rumour: half of them cut the extra too.
      if (!c.opp.ctrl) {
        if (rng.chance(0.5)) them.cut = (them.cut ?? 0) + 0.04;
        else them.scale = off;
      }
      if (opt === "cut") {
        me.cut = (me.cut ?? 0) + (big ? 0.08 : 0.04);
        me.scale = Math.max(0, Math.round((off - told) * 10) / 10);
        return big ? "Another hour in the sauna on top of a hard cut. The scale shouldn't be a problem; the gas tank might be." : "An easy extra pound and a half. The scale shouldn't be a problem.";
      }
      me.scale = off;
      return opt === "protest" ? "The commission says its scale is fine. So be it: weigh in on it as it is." : "Our numbers are our numbers. The backup will tell us tomorrow.";
    },
  },
  {
    // E7: a catchweight two days out.
    id: "catchweight",
    days: [2, 3],
    weight: (w, c) => {
      if (c.opp.ctrl || c.b.limit || isBeltFight(c.b)) return 0;
      const limit = boutLimit(c.b);
      // A cut that stalls four to seven pounds out has to be there in the first place.
      if (c.opp.walk - limit < 8) return 0;
      return (c.opp.walk - limit) / limit > 0.1 ? 1.2 : 0.4;
    },
    make: (w, rng, c) => {
      const limit = boutLimit(c.b);
      const extra = limit <= 135 ? 2 : limit <= 170 ? 3 : 4;
      const oppShow = showOf(c.opp, c.b) || showOf(c.f, c.b);
      const share = Math.round((oppShow * 0.2) / 100) * 100;
      return {
        subject: `${c.opp.surname} can't make ${limit}`,
        from: `${c.opp.surname}'s manager`,
        body: `${c.opp.surname}'s cut has stalled ${Math.round(rng.range(4, 7))} lb out, ${plural(c.days, "day")} from the weigh-in. Their side asks for a catchweight of ${limit + extra} lb and offers 20% of ${c.opp.surname}'s purse for the trouble. Say no, and ${c.opp.surname} has to make ${limit}, or miss it, or pull out.`,
        facts: [
          { k: "Catchweight", v: `${limit + extra} lb (${extra} lb over)` },
          { k: "Their offer", v: money(share), tone: "good" },
          { k: "If they come in heavy", v: "A bigger, fresher opponent", tone: "warn" },
        ],
        options: [
          { id: "yes", gain: true, label: `Agree to ${limit + extra} lb for ${money(share)}`, primary: true, hint: `A lighter cut here too, and ${c.opp.surname} comes in bigger and fresher than planned.` },
          { id: "more", gain: true, label: "Agree, for 35% of their purse", hint: `${chanceOf(clamp(0.5 + (rapport(w, c.f.id, c.b.promo) - 50) / 250, 0, 1))} they pay it; otherwise they're held to the weight.` },
          { id: "no", label: `No: ${limit} lb, or no fight`, hint: "A 60% chance they make it, badly drained; otherwise they miss. More bad blood." },
        ],
        data: { bout: c.b.id, extra, share, oppShow },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const limit = boutLimit(c.b);
      const extra = Number(data.extra);
      const me = edgeOf(c.b, c.side);
      const them = edgeOf(c.b, otherSide(c.side));
      const agree = (share: number) => {
        c.b.limit = limit + extra;
        earn(w, c.f, share, `${c.opp.surname}'s share for the catchweight`, "bonus");
        me.cut = (me.cut ?? 0) - 0.03;
        them.cut = (them.cut ?? 0) - 0.1;
        addNews(w, { kind: "booking", promo: c.b.promo, ev: c.ev.id, fighters: [c.f.id, c.opp.id], text: `${fullName(c.f)} vs. ${fullName(c.opp)} at ${c.ev.name} moves to a ${limit + extra} lb catchweight.` });
      };
      if (opt === "yes") {
        agree(Number(data.share));
        return `${limit + extra} lb it is, and ${money(Number(data.share))} from their side. ${c.opp.surname} walks in bigger and fresher than planned.`;
      }
      if (opt === "more") {
        if (rng.chance(0.5 + (rapport(w, c.f.id, c.b.promo) - 50) / 250)) {
          const share = Math.round((Number(data.oppShow) * 0.35) / 100) * 100;
          agree(share);
          return `They grumble, and pay: ${money(share)} for ${limit + extra} lb.`;
        }
      }
      // Hold them to the weight: most get there, drained; some don't.
      addHeat(w, c.f, c.opp, 6, "Held to the weight in fight week");
      if (rng.chance(0.6)) {
        them.cut = (them.cut ?? 0) + 0.15;
        return `${opt === "more" ? "They won't pay 35%. " : ""}${c.opp.surname} goes back in the sauna. They'll make it, and they'll feel it.`;
      }
      them.miss = true;
      return `${opt === "more" ? "They won't pay 35%. " : ""}${c.opp.surname} is going to struggle: the scale decides tomorrow.`;
    },
  },
  {
    // E8: the main event falls out in fight week.
    id: "mainevent",
    days: [3, 8],
    weight: (w, c) => (mainSpot(w, c) ? 1.1 : 0),
    make: (w, rng, c) => {
      const main = mainSpot(w, c);
      if (!main) return null;
      const out = w.fighters[rng.chance(0.5) ? main.a : main.b];
      const p = PROMOTIONS[c.b.promo];
      const cardio = attr(c.f, "cardio");
      return {
        subject: "Main event, in fight week?",
        from: `${p.short} matchmaker`,
        body: `${fullName(out)} is out, and ${c.ev.name} has no main event ${plural(c.days, "day")} before the card. The promotion wants ${your(w, c.f)} fight with ${c.opp.surname} on top: five rounds instead of three, a quarter more money, and the poster. A camp built for fifteen minutes now has to last twenty-five.`,
        facts: [
          { k: "Rounds", v: "3 → 5", tone: "warn" },
          { k: "Cardio", v: `${cardio}/20`, tone: cardio >= 15 ? "good" : cardio <= 10 ? "bad" : undefined },
          { k: "Purse", v: "+25%", tone: "good" },
          { k: "Days to go", v: `${c.days}` },
        ],
        options: [
          { id: "yes", label: "Take it: five rounds", primary: true, hint: `A quarter more money, popularity and the matchmaker's thanks. ${attr(c.f, "cardio") >= 15 ? "The gas tank is built for five." : "Five rounds on a three-round camp costs the gas tank."}` },
          { id: "three", label: "Headline, but keep it at three rounds", hint: `${chanceOf(threeRounds(w, c))} they agree: 15% more money and some popularity.` },
          { id: "no", label: "Stay where we are", hint: "The plan stays the plan. The matchmaker likes it a little less." },
        ],
        data: { bout: c.b.id, main: main.id, out: out.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const main = w.bouts[String(data.main)];
      const out = w.fighters[String(data.out)];
      if (main && main.status === "booked" && out) {
        out.injury = makeInjury(rng, trainingInjury(rng, new Set()), w.day, "training");
        if (out.injury.until < main.day + 14) out.injury.until = main.day + 14;
        cancelBout(w, main, `${fullName(out)} withdrew (injured)`);
      }
      const p = PROMOTIONS[c.b.promo];
      const raise = (k: number) => {
        const pu = c.b.purses?.[c.side];
        if (pu) {
          pu.show = Math.round((pu.show * k) / 100) * 100;
          pu.win = Math.round((pu.win * k) / 100) * 100;
        }
      };
      const top = (three: boolean) => {
        c.b.headline = true;
        if (three) (c.b.tw ??= {}).three = true;
        orderCard(w, c.ev);
        addNews(w, { kind: "booking", promo: c.b.promo, ev: c.ev.id, fighters: [c.f.id, c.opp.id], big: bigTier(c.tier), text: `${fullName(c.f)} vs. ${fullName(c.opp)} is the new main event of ${c.ev.name}${three ? ", kept at three rounds" : ""}, after ${out ? fullName(out) : "the headliner"} withdrew.` });
      };
      if (opt === "yes") {
        top(false);
        raise(1.25);
        addPop(c.f, 3 * stageMul(c.f));
        adjustRapport(w, c.f, c.b.promo, 4, "Headlined on a week's notice");
        // Five rounds on a three-round camp: the gas tank pays, less for the well-conditioned.
        addPrep(c.b, c.side, -0.07 * (1 - attr(c.f, "cardio") / 20));
        addPrep(c.b, otherSide(c.side), -0.07 * (1 - attr(c.opp, "cardio") / 20));
        return `The main event: five rounds, a quarter more money, the poster. ${attr(c.f, "cardio") >= 15 ? "The gas tank is built for it." : "The last two rounds will be new territory."}`;
      }
      if (opt === "three") {
        if (rng.chance(threeRounds(w, c))) {
          top(true);
          raise(1.15);
          addPop(c.f, 2 * stageMul(c.f));
          return `${The(p.id)} agrees: the main event, at three rounds, with 15% more money.`;
        }
        adjustRapport(w, c.f, c.b.promo, -1, "Wanted a three-round main event");
        orderCard(w, c.ev);
        return `${The(p.id)} says main events are five rounds. They move another fight up instead.`;
      }
      adjustRapport(w, c.f, c.b.promo, -2, "Turned down the main event");
      orderCard(w, c.ev);
      return "Another fight goes on top. The plan for three rounds stays the plan.";
    },
  },
  {
    // E11: a head-butt at the face-off.
    id: "headbutt",
    days: [2, 4],
    cooldown: 730,
    weight: (w, c) => (c.opp.ctrl ? 0 : 0.3 + c.opp.pers.controversy / 22),
    make: (w, rng, c) => ({
      subject: `${c.opp.surname} head-butts ${you(w, c.f)} at the face-off`,
      from: "The press conference",
      body: `The face-off at the press conference lasts four seconds: ${fullName(c.opp)} leans in and drives a forehead into ${your(w, c.f)} face. Security pours on stage, the cameras get all of it, and the commission is in the front row.`,
      facts: [
        { k: "Fight in", v: `${plural(c.days, "day")}` },
        { k: "Composure", v: `${attr(c.f, "composure")}/20`, tone: attr(c.f, "composure") >= 13 ? "good" : "warn" },
        { k: "Their temper", v: c.opp.pers.controversy >= 14 ? "Short" : "Usually calm" },
      ],
      options: [
        { id: "shove", label: "Shove back and let them have it", danger: true, hint: `A fine of ${money(Math.max(500, Math.round((showOf(c.f, c.b) * 0.05) / 100) * 100))}. A lot of heat, and popularity with it.` },
        { id: "smile", label: "Smile, and walk off the stage", primary: true, hint: attr(c.f, "composure") >= 13 ? `${c.opp.surname} is the one left rattled. A little popularity.` : "A little popularity, and it stays in the head until the fight." },
        { id: "report", label: "Let security handle it, and file a complaint", hint: `${c.opp.surname} pays the fine. The promotion likes it professional.` },
      ],
      data: { bout: c.b.id },
    }),
    resolve: (w, rng, c, opt) => {
      const fine = Math.max(500, Math.round((showOf(c.f, c.b) * 0.05) / 100) * 100);
      addNews(w, { kind: "other", promo: c.b.promo, ev: c.ev.id, fighters: [c.opp.id, c.f.id], big: bigTier(c.tier), text: `${fullName(c.opp)} head-butts ${fullName(c.f)} at the ${c.ev.name} press conference${opt === "shove" ? ", and it turns into a brawl on stage" : ""}.` });
      if (opt === "shove") {
        earn(w, c.f, -fine, "Commission fine: the brawl at the face-off", "fine");
        addHeat(w, c.f, c.opp, 45, "Brawled at the face-off");
        addPop(c.f, 2 * stageMul(c.f));
        adjustRapport(w, c.f, c.b.promo, -2, "A brawl at the press conference");
        addMoment(w, c.f, "faceoff", `Shoved back after ${c.opp.surname}'s head-butt: a brawl on stage.`, c.opp.id);
        if (attr(c.f, "composure") <= 9) addPrep(c.b, c.side, -0.02);
        return `Both fined (${money(fine)} each). The clip is everywhere, the fight is personal, and the viewing numbers will love it.`;
      }
      if (opt === "smile") {
        addHeat(w, c.f, c.opp, 15, "Head-butted at the face-off");
        addPop(c.f, 1);
        addMoment(w, c.f, "faceoff", `Smiled after ${c.opp.surname}'s head-butt and walked off.`, c.opp.id);
        if (attr(c.f, "composure") >= 13) {
          addPrep(c.b, c.side, 0.03);
          addPrep(c.b, otherSide(c.side), -0.02);
          return `A smile, and gone. ${c.opp.surname} is the one who looks rattled.`;
        }
        addPrep(c.b, c.side, -0.02);
        return `A smile for the cameras, and a long night replaying it in ${your(w, c.f)} head.`;
      }
      addHeat(w, c.f, c.opp, 22, "Head-butted at the face-off");
      adjustRapport(w, c.f, c.b.promo, 1, "Kept it professional");
      return `The commission fines ${c.opp.surname} ${money(fine * 2)}. On the record, and on the tape.`;
    },
  },
  {
    // E12: a storm moves the card.
    id: "storm",
    days: [5, 8],
    weight: (w, c) => (c.ev.real || c.ev.kind === "tournament" || c.ev.kind === "amateur" || c.ev.special || c.ev.home || staysPut(c.ev) ? 0 : 0.5),
    make: (w, rng, c) => {
      const to = stormMove(w, rng, c.ev);
      if (!to) return null;
      const storm = rng.pick(["A severe storm warning", "Flash flooding", "A tropical storm warning", "A city-wide power failure"]);
      const before = crowdFor(w, c.b, c.f).mood;
      const was = { city: c.ev.city, country: c.ev.country };
      c.ev.city = to.city;
      c.ev.country = to.country;
      c.ev.venue = `${to.city} Convention Center`;
      const after = crowdFor(w, c.b, c.f).mood;
      addNews(w, { kind: "booking", promo: c.ev.promo, ev: c.ev.id, big: bigTier(c.tier), text: `${storm} in ${was.city} moves ${c.ev.name} to ${to.city}.` });
      const mood = { home: "Home crowd", warm: "Friendly", cold: "Neutral", hostile: "Hostile" } as const;
      return {
        subject: `${c.ev.name} moves to ${to.city}`,
        from: `${PROMOTIONS[c.ev.promo].short} events`,
        body: `${storm} in ${was.city}: the promotion is moving the whole card to ${to.city}${to.country !== was.country ? `, ${countryOf(to.country).name}` : ""}. Same date, new arena, new crowd.${before === "home" && after !== "home" ? ` The home crowd ${vb(w, c.f, "were", "was")} counting on stays at home.` : after === "home" && before !== "home" ? ` And ${to.city} is ${your(w, c.f)} crowd.` : after === "hostile" ? ` ${to.city} will be shouting for ${c.opp.surname}.` : ""}`,
        facts: [
          { k: "Was", v: `${was.city}, ${countryOf(was.country).name}` },
          { k: "Now", v: `${to.city}, ${countryOf(to.country).name}` },
          { k: "Crowd", v: before === after ? mood[after] : `${mood[before]} → ${mood[after]}`, tone: after === "home" ? "good" : after === "hostile" || before === "home" ? "warn" : undefined },
        ],
        options: [
          { id: "go", label: `Travel with the card to ${to.city}`, primary: true, hint: `New flights and a new hotel: ${money(Math.round(hotelCost(c.tier) * 1.5))}, and a restless fight week.` },
          { id: "later", label: "Ask to be moved to a later card", hint: "The same fight on another date, if they can place it; if not, it's off." },
        ],
        data: { bout: c.b.id },
      };
    },
    resolve: (w, rng, c, opt) => {
      if (opt === "later") {
        adjustRapport(w, c.f, c.b.promo, -1, "Asked off a card moved by a storm");
        return postponeBout(w, rng, c.b, c.f);
      }
      earn(w, c.f, -Math.round(hotelCost(c.tier) * 1.5), `Changed travel: ${c.ev.city}`, "travel");
      addPrep(c.b, c.side, -0.02);
      return `Flights changed, a new hotel, a new arena. ${c.ev.city} it is.`;
    },
  },
  {
    // The airline lost the bag: the shorts, the cup, the wraps and the mouthguard.
    id: "luggage",
    days: [3, 6],
    cooldown: 730,
    weight: (w, c) => (c.ev.country !== c.f.country ? 0.8 : c.ev.city.split(",")[0] === c.f.hometown ? 0 : 0.3),
    make: (w, rng, c) => {
      const courier = c.tier === "major" ? 1200 : c.tier === "league" ? 900 : 500;
      return {
        subject: "The airline lost the bag",
        from: "The team",
        body: `One bag didn't come off the plane in ${c.ev.city.split(",")[0]}: the one with the fight shorts, the cup, the hand wraps and the mouthguard moulded to ${your(w, c.f)} teeth. "Within 48 hours," says the airline, which is what airlines always say. ${plural(c.days, "day")} to the fight.`,
        facts: [
          { k: "Fight in", v: `${plural(c.days, "day")}` },
          { k: "Missing", v: "Mouthguard, cup, wraps, shorts", tone: "warn" },
        ],
        options: [
          { id: "buy", label: `Buy new gear and boil a new mouthguard (${money(250)})`, primary: true, hint: "$250. A new mouthguard is a small distraction on the night." },
          { id: "courier", label: `Courier the spare set from the gym (${money(courier)})`, hint: "Costs more; nothing lost." },
          { id: "wait", label: "Wait for the airline", hint: "Free. A 60% chance the bag comes in time; otherwise a bigger distraction on the night." },
        ],
        data: { bout: c.b.id, courier },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      if (opt === "buy") {
        earn(w, c.f, -250, "New fight gear (lost luggage)", "travel");
        addPrep(c.b, c.side, -0.01);
        return "New gear by the afternoon. The mouthguard feels like someone else's, and it will on the night too.";
      }
      if (opt === "courier") {
        earn(w, c.f, -Number(data.courier), "Courier: the spare fight gear", "travel");
        return "The spare set arrives the next morning. Everything as it should be.";
      }
      if (rng.chance(0.6)) return "The bag turns up at the hotel the day before the weigh-in. Crisis over, for nothing.";
      addPrep(c.b, c.side, -0.03);
      return "The bag never comes. Borrowed shorts, a shop mouthguard boiled in a hotel kettle, the promotion's spare wraps. It's a distraction on the night.";
    },
  },
  {
    // The commission won't license the second in the corner: a form missing from the file.
    id: "licence",
    days: [2, 5],
    cooldown: 730,
    weight: (w, c) => (c.tier === "local" ? 0 : 0.5),
    make: (w, rng, c) => {
      const fee = c.tier === "major" ? 1500 : c.tier === "league" ? 1000 : 400;
      const g = w.gyms[c.f.gym];
      const mate = gymMembers(w, c.f.gym).find((m) => m.id !== c.f.id && m.id !== c.opp.id && m.status === "active" && !m.booked);
      return {
        subject: "No licence for the second in the corner",
        from: "The athletic commission",
        body: `The commission won't license ${your(w, c.f)} second cornerman: a form is missing from the file, and the office that could fix it opens again after the fight. ${capital(coachOf(g, false))} can still work the corner; the second chair stays empty unless something changes. ${plural(c.days, "day")} to go.`,
        facts: [{ k: "Corner", v: "One licence missing", tone: "warn" }],
        options: [
          { id: "rush", label: `Pay an agent to rush the paperwork (${money(fee)})`, primary: true, hint: "A 75% chance the corner is complete; otherwise two in the corner." },
          ...(mate ? [{ id: "mate", label: `${mate.first} ${mate.surname}, a licensed teammate, takes the chair`, hint: "Free. The corner's eye a little less sharp." }] : []),
          { id: "two", label: "Go with two in the corner", hint: "Free. The corner's eye less sharp." },
        ],
        data: { bout: c.b.id, fee, mate: mate?.id ?? "" },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const me = edgeOf(c.b, c.side);
      if (opt === "rush") {
        earn(w, c.f, -Number(data.fee), "A rushed licence for the corner", "other");
        if (rng.chance(0.75)) return "Signed, stamped and laminated by the weigh-in. The corner is complete.";
        me.corner = Math.min(me.corner ?? 1, 0.95);
        return "The fee is paid and the form is still missing. Two in the corner after all.";
      }
      const mate = w.fighters[String(data.mate)];
      if (opt === "mate" && mate) {
        me.corner = Math.min(me.corner ?? 1, 0.97);
        return `${firstName(mate)} takes the second chair: knows the voice, if not every detail of the plan.`;
      }
      me.corner = Math.min(me.corner ?? 1, 0.93);
      return "Two in the corner. The cutman will be shouting instructions too.";
    },
  },
  {
    // The hotel sauna is shut the week of the weigh-in.
    id: "sauna",
    days: [2, 3],
    cooldown: 730,
    weight: (w, c) => ((c.f.walk - boutLimit(c.b)) / boutLimit(c.b) > 0.07 ? 0.7 : 0),
    make: (w, rng, c) => {
      const limit = boutLimit(c.b);
      const left = Math.round(clamp((c.f.walk - limit) * 0.35, 3, 9));
      const cost = c.tier === "major" ? 400 : 150;
      return {
        subject: "The hotel sauna is shut",
        from: "The team",
        body: `The fight hotel's sauna is closed for repairs, the week of the weigh-in. About ${left} lb of water still has to come off to make ${limit} lb, and the cut was planned around that sauna.`,
        facts: [
          { k: "Still to cut", v: `About ${left} lb`, tone: "warn" },
          { k: "Limit", v: `${limit} lb` },
        ],
        options: [
          { id: "gym", label: `A gym's sauna across town (${money(cost)})`, primary: true, hint: "A taxi and the sauna; the cut goes as planned." },
          { id: "bath", label: "Hot baths in the room, the old way", hint: "Free, but the cut takes more out of you." },
          { id: "suit", label: "Sweat suit and the treadmill", hint: "Free; the cut takes a bit more out of you, and the legs feel it." },
        ],
        data: { bout: c.b.id, cost },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const me = edgeOf(c.b, c.side);
      if (opt === "gym") {
        earn(w, c.f, -Number(data.cost), "A sauna across town", "travel");
        me.cut = (me.cut ?? 0) + 0.005;
        return "A taxi across town at midnight and a sauna to yourself. The cut goes as planned.";
      }
      if (opt === "bath") {
        me.cut = (me.cut ?? 0) + 0.03;
        return "Bath after bath, an hour of it. The weight comes off, and it takes more out of you than the sauna would have.";
      }
      me.cut = (me.cut ?? 0) + 0.02;
      addPrep(c.b, c.side, -0.01);
      return "Sweat suit and treadmill, an hour and a half of it. The weight comes off; the legs will remember.";
    },
  },
  {
    // The opponent falls ill in fight week: a bug, the flu, the hotel's buffet.
    id: "oppill",
    days: [4, 6],
    cooldown: 540,
    weight: (w, c) => (c.opp.ctrl ? 0 : 0.5),
    make: (w, rng, c) => {
      const bug = rng.pick(["a stomach bug", "the flu", "food poisoning", "a fever and a chest infection"]);
      const p = PROMOTIONS[c.b.promo];
      const later = isBeltFight(c.b) || c.ev.home === c.f.id ? undefined : laterCard(w, c);
      const he = c.opp.sex === "F" ? "she" : "he";
      return {
        subject: `${c.opp.surname} is ill`,
        from: `${p.short} matchmaker`,
        body: `${fullName(c.opp)} has ${bug}, ${plural(c.days, "day")} out. The camp says ${he}'ll be there; the doctor isn't so sure. Fight a weakened opponent, ask for someone else${later ? `, or move the fight to ${later.name}` : ""}.`,
        facts: [
          { k: "Fight in", v: `${plural(c.days, "day")}` },
          { k: c.opp.surname, v: bug[0].toUpperCase() + bug.slice(1), tone: "warn" },
          { k: "Show money", v: money(showOf(c.f, c.b)) },
        ],
        options: [
          { id: "fight", label: `Fight ${c.opp.surname} as ${he} is`, primary: true, hint: `A drained opponent, short of sleep. If ${he} gets worse, there's no fight.` },
          { id: "replace", label: "Ask for a replacement", hint: "Whoever the matchmaker finds at short notice, or no fight and the show money." },
          ...(later ? [{ id: "move", label: `Move it to ${later.name}`, hint: `${fmtDate(later.day)}: the camp goes on and the purse waits.` }] : []),
        ],
        data: { bout: c.b.id, bug, later: later?.id ?? "" },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const them = edgeOf(c.b, otherSide(c.side));
      const he = c.opp.sex === "F" ? "she" : "he";
      if (opt === "move") {
        const to = moveFight(w, c, String(data.later));
        if (to) return `Moved to ${to.name}, ${fmtDate(to.day)}. ${c.opp.surname} gets well; the camp gets longer.`;
      }
      if (opt === "replace" || (opt === "fight" && rng.chance(0.15))) {
        addNews(w, { kind: "booking", promo: c.b.promo, ev: c.ev.id, fighters: [c.opp.id, c.f.id], big: bigTier(c.tier), text: `${fullName(c.opp)} is out of ${c.ev.name}: ill.` });
        withdraw(w, rng, c.b, c.opp.id, `ill (${data.bug})`, { quiet: true });
        return opt === "replace" ? "The matchmaker is ringing round: a new name, or the fight is off and the show money paid." : `The next morning the doctor says no: ${c.opp.surname} is out. The matchmaker is ringing round.`;
      }
      them.prep = clamp((them.prep ?? 0) - 0.12, -0.4, 0.3);
      them.cut = (them.cut ?? 0) + 0.06;
      return `${c.opp.surname} will be there, ${he} says. Two days in bed and a cut on an empty stomach: whoever walks out won't be at ${he === "she" ? "her" : "his"} best.`;
    },
  },
  {
    // The opponent's visa is held up at the consulate.
    id: "oppvisa",
    days: [4, 8],
    cooldown: 720,
    weight: (w, c) => (c.opp.ctrl || c.opp.country === c.ev.country ? 0 : 0.35),
    make: (w, rng, c) => {
      const p = PROMOTIONS[c.b.promo];
      const he = c.opp.sex === "F" ? "she" : "he";
      const later = isBeltFight(c.b) || c.ev.home === c.f.id ? undefined : laterCard(w, c);
      return {
        subject: `${c.opp.surname}'s visa is held up`,
        from: `${p.short} matchmaker`,
        body: `${fullName(c.opp)}'s visa for ${landOf(c.ev.country)} is stuck at the consulate. If it clears, ${he} lands two days before the weigh-in with jet lag and the cut to finish on the plane; if it doesn't, there's no fight.`,
        facts: [
          { k: "Fight in", v: `${plural(c.days, "day")}` },
          { k: "If it clears", v: `Lands ${fmtDate(c.b.day - 2, { dow: true, year: false })}`, tone: "warn" },
        ],
        options: [
          { id: "wait", label: "Wait for the visa", primary: true, hint: "Most likely a tired opponent. Maybe no opponent." },
          { id: "replace", label: "Ask for a replacement now", hint: "A fresh opponent, at short notice, already in the country." },
          ...(later ? [{ id: "move", label: `Move it to ${later.name}`, hint: `${fmtDate(later.day)}: time for the paperwork.` }] : []),
        ],
        data: { bout: c.b.id, later: later?.id ?? "" },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const them = edgeOf(c.b, otherSide(c.side));
      const he = c.opp.sex === "F" ? "she" : "he";
      if (opt === "move") {
        const to = moveFight(w, c, String(data.later));
        if (to) return `Moved to ${to.name}, ${fmtDate(to.day)}: time for the paperwork.`;
      }
      if (opt === "replace" || (opt === "wait" && rng.chance(0.25))) {
        addNews(w, { kind: "booking", promo: c.b.promo, ev: c.ev.id, fighters: [c.opp.id, c.f.id], big: bigTier(c.tier), text: `${fullName(c.opp)} is out of ${c.ev.name}: visa problems.` });
        withdraw(w, rng, c.b, c.opp.id, "visa problems", { quiet: true });
        return opt === "replace" ? "The matchmaker looks for someone already in the country." : `The consulate says no. ${c.opp.surname} isn't coming; the matchmaker looks for someone already in the country.`;
      }
      them.prep = clamp((them.prep ?? 0) - 0.09, -0.4, 0.3);
      them.cut = (them.cut ?? 0) + 0.07;
      return `The visa clears. ${c.opp.surname} lands two days out, grey in the face, finishing the cut in a hotel bath. ${he === "she" ? "She" : "He"}'ll make it; how much is left is another matter.`;
    },
  },
];

/** The next card of the promotion two to eight weeks after this one, for a fight moved back. */
function laterCard(w: World, c: WeekCtx): MMAEvent | undefined {
  return w.upcoming
    .map((id) => w.events[id])
    .filter((e): e is MMAEvent => !!e && e.promo === c.b.promo && e.status !== "done" && e.id !== c.ev.id && e.day - c.ev.day >= 14 && e.day - c.ev.day <= 56 && !e.rtu && !e.champ && e.kind !== "tournament" && sameLevel(c.ev, e) && (!isBeltFight(c.b) || beltCard(e)))
    .sort((a, b) => a.day - b.day)[0];
}

/** Move a fight to a later card of the same promotion: both sides keep their camps. */
function moveFight(w: World, c: WeekCtx, evId: string): MMAEvent | null {
  const to = w.events[evId];
  if (!to || to.status === "done" || to.promo !== c.b.promo || to.day <= w.day) return null;
  c.b.headline = undefined;
  c.ev.bouts = c.ev.bouts.filter((x) => x !== c.b.id);
  to.bouts.push(c.b.id);
  c.b.ev = to.id;
  c.b.day = to.day;
  tripMoved(w, c.b);
  setOdds(w, c.b);
  orderCard(w, c.ev);
  orderCard(w, to);
  addNews(w, { kind: "booking", promo: c.b.promo, ev: to.id, fighters: [c.f.id, c.opp.id], text: `${fullName(c.f)} vs. ${fullName(c.opp)} moves to ${to.name}.` });
  touch(w);
  return to;
}

/** A gym mate's fight five to three weeks away, at a card the fighter isn't on: the one who might ask for a corner. */
function mateFight(w: World, f: Fighter): { mate: Fighter; b: Bout; ev: MMAEvent } | null {
  if (!f.gym) return null;
  const mine = f.booked ? w.bouts[f.booked] : undefined;
  let best: { mate: Fighter; b: Bout; ev: MMAEvent } | null = null;
  for (const m of gymMembers(w, f.gym)) {
    if (m.id === f.id || m.ctrl || m.status !== "active" || w.career.fighters.includes(m.id) || !m.booked) continue;
    const b = w.bouts[m.booked];
    const ev = b ? w.events[b.ev] : undefined;
    if (!b || !ev || b.status !== "booked" || b.day - w.day < 5 || b.day - w.day > 21) continue;
    if (mine && mine.status === "booked" && Math.abs(mine.day - b.day) < 21) continue;
    if (!best || b.day < best.b.day) best = { mate: m, b, ev };
  }
  return best;
}

/** The main event of the fighter's card in fight week, if it could fall out and the fighter's fight could replace it. */
function mainSpot(w: World, c: WeekCtx): Bout | null {
  const b = c.b;
  if (b.order === 0 || b.order > 3 || isBeltFight(b) || b.headline || b.gp) return null;
  if (c.tier === "local") return null;
  const main = w.bouts[c.ev.bouts[0]];
  if (!main || main.id === b.id || main.status !== "booked" || isBeltFight(main) || main.farewell || main.gp) return null;
  if (w.fighters[main.a]?.ctrl || w.fighters[main.b]?.ctrl) return null;
  return main;
}

/** Where a storm sends a card: another of the promotion's cities, abroad if it travels, else elsewhere at home. */
function stormMove(w: World, rng: Rng, ev: MMAEvent): { city: string; country: string } | null {
  const cityCountry = (city: string) => COUNTRY_LIST.find((x) => x.cities.includes(city))?.code;
  const own = PROMOTIONS[ev.promo].cities.filter((x) => x !== ev.city).map((city) => ({ city, country: cityCountry(city) ?? "" })).filter((x) => x.country);
  const home = countryOf(ev.country).cities.filter((x) => x !== ev.city).map((city) => ({ city, country: ev.country }));
  const pool = rng.chance(0.5) && own.length ? own : home.length ? home : own;
  return pool.length ? rng.pick(pool) : null;
}

/** Each morning: fight-week stories for the fighters with a fight coming, and the ex-teammate across the cage. */
function weekDaily(w: World, rng: Rng, f: Fighter, fc: FighterCareer): void {
  const c = weekCtx(w, f, fc);
  if (!c) return;
  const st = stateOf(fc);
  exMateCheck(w, c);
  if (st.bout === c.b.id || c.days < 2 || c.days > 8 || !surpriseOk(w, f, fc, 10)) return;
  if (!rng.chance(0.045 * twistRate(w))) return;
  const seen = st.seen ?? {};
  const opts = WEEK.filter((d) => c.days >= d.days[0] && c.days <= d.days[1] && (seen[d.id] ?? -99999) + (d.cooldown ?? WEEK_COOLDOWN) <= w.day).map((d) => ({ d, wt: d.weight(w, c) })).filter((x) => x.wt > 0);
  if (!opts.length) return;
  const d = rng.weighted(opts, (x) => x.wt).d;
  const made = d.make(w, rng, c);
  if (!made) return;
  st.bout = c.b.id;
  (st.seen ??= {})[d.id] = w.day;
  surpriseSent(w, fc);
  ask(w, f, d.id, made);
}

// E65: an ex-teammate across the cage.
function exMateCheck(w: World, c: WeekCtx): void {
  const st = stateOf(c.fc);
  if (c.days < 14 || c.days > 70 || (st.exChecked ?? []).includes(c.b.id)) return;
  st.exChecked = [c.b.id, ...(st.exChecked ?? [])].slice(0, 12);
  if (c.opp.ctrl || !exMates(w, c.f, c.fc).has(c.opp.id)) return;
  const them = edgeOf(c.b, otherSide(c.side));
  them.known = true;
  const was = w.gyms[c.opp.gym];
  ask(w, c.f, "exmate", {
    subject: `${c.opp.surname} knows ${your(w, c.f)} game`,
    from: coachOf(w.gyms[c.f.gym]),
    body: `${fullName(c.opp)} used to be in the room with ${you(w, c.f)}${was ? ` and trains at ${was.name} now` : ""}. Hundreds of rounds of sparring: ${c.opp.surname} knows what ${vb(w, c.f, "do", "does")} when tired, which side ${vb(w, c.f, "circle", "circles")} to, the tells before the takedown. ${Vb(w, c.f, "know", "knows")} theirs too. ${plural(c.days, "day")} to the fight.`,
    facts: [
      { k: "Opponent", v: `${fullName(c.opp)}, ${recordText(c.opp)}` },
      { k: "Habits", v: "Known to both camps", tone: "warn" },
      { k: "Fight in", v: `${plural(c.days, "day")}` },
    ],
    options: [
      { id: "change", label: "Change everything: a new game for this one", hint: "They've prepared for somebody who won't be there; a new plan is a little less sharp on the night", primary: true },
      { id: "stick", label: "Stick to what works: they still have to stop it", hint: "As sharp as the camp makes it, against a camp that has seen it all" },
      ...(c.days >= 21 ? [{ id: "out", label: "Ask for a different opponent", hint: "The fight is off and the matchmaker isn't pleased; the next offer is somebody else" }] : []),
    ],
    data: { bout: c.b.id },
  });
}

function resolveExmate(w: World, rng: Rng, c: WeekCtx, opt: string): string {
  const them = edgeOf(c.b, otherSide(c.side));
  if (opt === "change") {
    them.known = false;
    addPrep(c.b, c.side, -0.04);
    return "A new game plan, drilled from scratch. They know the old one; the new one is less sharp. That's the trade.";
  }
  if (opt === "out") {
    adjustRapport(w, c.f, c.b.promo, -4, "Asked off a fight with an ex-teammate");
    withdraw(w, rng, c.b, c.f.id, "asked for a different opponent", { quiet: true });
    const fc = c.fc;
    fc.camp = null;
    return "The matchmaker isn't pleased, but takes it off the table. The next offer will be somebody else.";
  }
  return "Same game. They know it's coming; they still have to stop it.";
}

// ======================================================================
// Between fights
// ======================================================================

interface LifeCtx {
  f: Fighter;
  fc: FighterCareer;
  tier: string;
  rank: number | null;
}

interface LifeDef {
  id: string;
  once?: boolean;
  cooldown: number;
  weight: (w: World, c: LifeCtx) => number;
  make: (w: World, rng: Rng, c: LifeCtx) => Made | null;
  resolve: (w: World, rng: Rng, c: LifeCtx, opt: string, data: Record<string, string | number>) => string;
}

/**
 * A champions' deal: a region's local promotion and its regional one agree that their champions
 * at the weight should meet. The local champion leaves the local belt behind and moves up as the
 * regional champion's mandatory challenger; the local show runs on and fills its belt again. A
 * fight the local champion still has booked at the old promotion is off (leaveMerged): they never
 * fight for the belt they left behind. (The id stays "merger" for older saves.)
 */
function mergerPartner(w: World, f: Fighter): { promo: PromoId; champ: Fighter } | null {
  if (!f.promo) return null;
  const p = PROMOTIONS[f.promo];
  if ((p.tier !== "regional" && p.tier !== "local") || w.promos[f.promo].champs[f.div] !== f.id) return null;
  const want = p.tier === "regional" ? "local" : "regional";
  for (const q of PROMO_IDS) {
    const qd = PROMOTIONS[q];
    if (q === f.promo || qd.tier !== want || qd.region !== p.region || !qd.divisions.includes(f.div)) continue;
    const id = w.promos[q]?.champs[f.div];
    const ch = id ? w.fighters[id] : null;
    if (ch && ch.status === "active" && !ch.ctrl && !ch.booked && ch.promo === q) return { promo: q, champ: ch };
  }
  return null;
}

/** A fight booked at a promotion (an offer waiting for an answer counts). */
function bookedAt(w: World, f: Fighter, promo: PromoId): Bout | null {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  return b && b.status === "booked" && b.promo === promo ? b : null;
}

/**
 * The local champion leaves for the regional promotion: a fight still booked at the old one (the
 * belt's next defence, made a fight for the vacant title when the belt went) is off, with a
 * replacement for the opponent if one can be found; an offer there lapses. What the player is told.
 */
function leaveMerged(w: World, rng: Rng, mover: Fighter, small: PromoId, big: PromoId): string {
  const b = bookedAt(w, mover, small);
  if (!b) return "";
  const vs = w.fighters[b.a === mover.id ? b.b : b.a];
  const ev = w.events[b.ev];
  if (b.pending) declineFight(w, b.pending, false, "moved");
  else withdraw(w, rng, b, mover.id, `moving up to ${the(big)}`);
  if (mover.booked === b.id) mover.booked = null;
  const fc = w.career.fc[mover.id];
  if (fc?.camp?.bout === b.id) fc.camp = null;
  return vs ? ` The fight with ${vs.surname} at ${ev?.name ?? PROMOTIONS[small].short} is off.` : "";
}

/**
 * A retired great who could be talked into one more: one of the promotion's own (the stage of the
 * last fight; at the UFC, its former champions too), so a UFC legend comes back at the UFC and not
 * to fight someone at ONE. At the fighter's weight, or from the one below, moving up: never
 * cutting down at that age.
 */
export function comebackLegend(w: World, f: Fighter): Fighter | null {
  const home = f.promo;
  if (!home) return null;
  const near = new Set([f.div, neighbourDivisions(f.div).down].filter(Boolean));
  const ufcChamps = new Set(w.promos.ufc?.reigns.filter((r) => !r.interim).map((r) => r.fighter) ?? []);
  const ours = (x: Fighter) => {
    const stage = lastBout(w, x)?.promo ?? x.prior?.promo ?? null;
    return stage === home || (home === "ufc" && (ufcChamps.has(x.id) || !!KNOWN_TITLES[x.id]));
  };
  let best: Fighter | null = null;
  for (const x of Object.values(w.fighters)) {
    if (x.status !== "retired" || x.ctrl || x.sex !== f.sex || !near.has(x.div) || x.id === w.career.retiredFighter) continue;
    // Up one for the comeback at most, from where the legend started out (a bantamweight who
    // retired a featherweight doesn't come back a lightweight).
    if (DIVISIONS[f.div].order - DIVISIONS[x.home ?? x.div].order > 1) continue;
    if (x.retired === undefined || w.day - x.retired < 365 || ageOf(w, x) > 45) continue;
    if ((x.legacy ?? 0) < 50 && !(x.reigns > 0 && x.pop >= 45)) continue;
    if (!ours(x)) continue;
    if (!best || (x.legacy ?? 0) + x.pop > (best.legacy ?? 0) + best.pop) best = x;
  }
  return best;
}

/** The best-known fighter at the weight in another big promotion, for the rich league's one-off. */
function leagueOpponent(w: World, f: Fighter): Fighter | null {
  const o = ovrOf(f.attrs);
  return (
    Object.values(w.fighters)
      .filter((x) => x.status === "active" && !x.ctrl && !x.booked && x.div === f.div && x.promo && x.promo !== f.promo && bigTier(PROMOTIONS[x.promo].tier) && Math.abs(ovrOf(x.attrs) - o) <= 7 && (x.injury?.until ?? 0) < w.day)
      .sort((a, b) => b.pop - a.pop)[0] ?? null
  );
}

/** A past opponent, or someone with bad blood, now training elsewhere and not about to fight the fighter. */
function oldRival(w: World, f: Fighter): Fighter | null {
  const n = neighbourDivisions(f.div);
  const near = new Set([f.div, n.up, n.down].filter(Boolean));
  const ids = new Set<string>(rivalsOf(w, f).map((r) => r.f.id));
  for (const id of f.bouts.slice(-12)) {
    const b = w.bouts[id];
    if (b?.status === "done") ids.add(b.a === f.id ? b.b : b.a);
  }
  const o = ovrOf(f.attrs);
  const pool = [...ids].map((id) => w.fighters[id]).filter((x): x is Fighter => !!x && x.status === "active" && !x.ctrl && x.gym !== f.gym && near.has(x.div) && Math.abs(ovrOf(x.attrs) - o) <= 8);
  const booked = f.booked ? w.bouts[f.booked] : null;
  return pool.filter((x) => !booked || (booked.a !== x.id && booked.b !== x.id)).sort((a, b) => b.pop - a.pop)[0] ?? null;
}

const AGENCIES = ["Apex Fight Management", "Northstar Athletes", "Ironhand Sports", "Prime Corner Agency", "Blackbelt Talent Group"];

/** Manager mode only: the agency's own surprises. */
const managing = (w: World) => w.career.mode === "manager";

const LIFE: LifeDef[] = [
  {
    // Manager mode: a rival agency calls a client.
    id: "rivalagency",
    cooldown: 300,
    weight: (w, c) => (managing(w) && w.career.fighters.length >= 2 && c.f.rec.w >= 3 && c.f.pop >= 12 ? 0.7 : 0),
    make: (w, rng, c) => {
      const rival = rng.pick(AGENCIES);
      const cut = cutOf(w, c.f.id);
      const bonus = Math.max(1500, Math.round((Math.max(showOf(c.f), 8000) * 0.15) / 500) * 500);
      return {
        subject: `${rival} wants ${firstName(c.f)}`,
        from: `${c.f.first} ${c.f.surname}`,
        body: `${fullName(c.f)} calls: ${rival} has been in touch, promising bigger fights and a smaller cut than your ${cut}%. ${firstName(c.f)} hasn't said yes, and wants to hear what you'll do.`,
        facts: [
          { k: "Your cut", v: `${cut}%` },
          { k: "Morale", v: String(Math.round(c.f.morale)), tone: c.f.morale < 45 ? "warn" : undefined },
        ],
        options: [
          { id: "bonus", label: `A bonus to stay: ${money(bonus)}`, primary: true, hint: "Paid by the agency. The client stays, and knows the agency values them." },
          { id: "talk", label: "Sit down and talk", hint: "Free. A happy client stays after a real conversation; an unhappy one may not." },
          { id: "let", label: "Let them go", danger: true, hint: "No fight over it. One fewer client." },
        ],
        data: { rival, bonus },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const rival = String(data.rival);
      if (opt === "bonus") {
        ledger(w, { amount: -Number(data.bonus), what: `${fullName(c.f)}: a bonus to stay`, cat: "manager", fighter: c.f.id });
        morale(c.f, c.fc, 4);
        return `${firstName(c.f)} stays, and tells ${rival} so. The bonus helps; being asked to stay helps more.`;
      }
      if (opt === "talk" && rng.chance(clamp(0.35 + c.f.morale / 100, 0.3, 0.92))) {
        morale(c.f, c.fc, 2);
        return `A long dinner. ${firstName(c.f)} stays: "You've been there since the start. I'm not going anywhere."`;
      }
      dropClient(w, c.f);
      return opt === "let" ? `${firstName(c.f)} signs with ${rival}. A handshake, no hard feelings.` : `${firstName(c.f)} listens, thanks you, and signs with ${rival} the next week.`;
    },
  },
  {
    // Manager mode: a client asks for an advance on the next purse.
    id: "advance",
    cooldown: 365,
    weight: (w, c) => (managing(w) && w.career.money > 4000 && c.f.rec.w + c.f.rec.l >= 2 ? 0.6 : 0),
    make: (w, rng, c) => {
      const why = rng.pick(["a family bill at home", "rent that's two months behind", "a car that finally died", "a sister's wedding", "a medical bill for a parent"]);
      const amount = Math.round(clamp(Math.max(showOf(c.f), 5000) * 0.3, 1500, 25000) / 250) * 250;
      return {
        subject: `${firstName(c.f)} asks for an advance`,
        from: `${c.f.first} ${c.f.surname}`,
        body: `${fullName(c.f)} needs ${money(amount)} for ${why}, and asks the agency to front it against the next purse. It's awkward to ask; ${c.f.sex === "F" ? "she" : "he"} wouldn't if there were another way.`,
        facts: [
          { k: "Asks for", v: money(amount) },
          { k: "Agency bank", v: money(w.career.money) },
        ],
        options: [
          { id: "pay", label: `Pay it: ${money(amount)}`, primary: true, hint: "The agency's money, written off. Loyalty you can't buy any other way." },
          { id: "half", label: `Half: ${money(Math.round(amount / 2))}`, hint: "Something, not everything." },
          { id: "no", label: "Say no", hint: "Business is business. It will be remembered." },
        ],
        data: { amount },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const amount = Number(data.amount);
      if (opt === "pay") {
        ledger(w, { amount: -amount, what: `${fullName(c.f)}: an advance`, cat: "manager", fighter: c.f.id });
        morale(c.f, c.fc, 5);
        return `The money goes out the same day. ${firstName(c.f)} doesn't say much on the phone, and doesn't have to.`;
      }
      if (opt === "half") {
        ledger(w, { amount: -Math.round(amount / 2), what: `${fullName(c.f)}: half an advance`, cat: "manager", fighter: c.f.id });
        morale(c.f, c.fc, 1);
        return `Half of it. ${firstName(c.f)} says thanks, and finds the rest somewhere.`;
      }
      morale(c.f, c.fc, -4);
      return `"Understood." A short call. ${firstName(c.f)} finds the money elsewhere, and remembers who didn't help.`;
    },
  },
  {
    // Manager mode: the agency's paperwork. A licence renewal never reached the commission.
    id: "paperwork",
    cooldown: 400,
    weight: (w, c) => {
      if (!managing(w)) return 0;
      const b = c.f.booked ? w.bouts[c.f.booked] : undefined;
      return b && b.status === "booked" && !b.pending && b.day - w.day >= 14 && b.day - w.day <= 45 ? 0.5 : 0;
    },
    make: (w, rng, c) => {
      const b = w.bouts[c.f.booked!];
      const fee = PROMOTIONS[b.promo].tier === "major" ? 3000 : PROMOTIONS[b.promo].tier === "league" ? 1800 : 600;
      return {
        subject: `${firstName(c.f)}'s licence: the renewal never arrived`,
        from: "The athletic commission",
        body: `The commission has no licence renewal for ${fullName(c.f)}: the form never left the agency's office. The fight is ${plural(b.day - w.day, "day")} away. An express renewal costs ${money(fee)} and clears in a week; the normal way is free and usually in time.`,
        facts: [
          { k: "Fight in", v: `${plural(b.day - w.day, "day")}` },
          { k: "Express fee", v: money(fee) },
        ],
        options: [
          { id: "express", label: `Express renewal: ${money(fee)}`, primary: true, hint: "Done in a week. Nothing to worry about." },
          { id: "normal", label: "File it the normal way", hint: "Free. Usually in time; if not, a fine and a rushed fight week." },
        ],
        data: { fee },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const fee = Number(data.fee);
      if (opt === "express") {
        ledger(w, { amount: -fee, what: `${fullName(c.f)}: express licence renewal`, cat: "manager", fighter: c.f.id });
        return "Filed by courier; the licence clears in six days. Lesson learned in the office.";
      }
      if (rng.chance(0.7)) return "The renewal comes through with ten days to spare. Close enough.";
      ledger(w, { amount: -fee * 2, what: `${fullName(c.f)}: late licence fine`, cat: "manager", fighter: c.f.id });
      c.f.sharp = clamp(c.f.sharp - 4, 0, 100);
      morale(c.f, c.fc, -2);
      return `It clears two days before the weigh-in, with ${withA(money(fee * 2))} fine and a week of ${firstName(c.f)}'s camp spent on the phone instead of the mats.`;
    },
  },
  {
    // A gym mate's fight: will you work the corner? The head coach takes both.
    id: "cornermate",
    cooldown: 150,
    weight: (w, c) => (mateFight(w, c.f) ? 0.9 : 0),
    make: (w, rng, c) => {
      const x = mateFight(w, c.f);
      if (!x) return null;
      const away = x.ev.city !== c.f.hometown;
      const days = away ? 4 : 2;
      const cost = away ? Math.round(hotelCost(tierOfPromo(x.b.promo)) / 2 / 50) * 50 : 0;
      return {
        subject: `${firstName(x.mate)} wants ${you(w, c.f)} in the corner`,
        from: `${x.mate.first} ${x.mate.surname}`,
        body: `${fullName(x.mate)} fights at ${x.ev.name} in ${x.ev.city} on ${fmtDate(x.b.day, { dow: true, year: false })} and asks ${you(w, c.f)} to work the corner with the coach: ${away ? "four days on the road" : "the weigh-in and the night"}, away from ${your(w, c.f)} own training.`,
        facts: [
          { k: "Training lost", v: `${plural(days, "day")}`, tone: "warn" },
          ...(cost ? [{ k: "Travel", v: money(cost) }] : []),
          { k: "Opponent", v: (() => { const o = w.fighters[x.b.a === x.mate.id ? x.b.b : x.b.a]; return o ? `${fullName(o)}, ${recordText(o)}` : "?"; })() },
        ],
        options: [
          { id: "go", label: "Work the corner", primary: true, cost, hint: `${plural(days, "day")} of training lost${cost ? ` and ${money(cost)}` : ""}. The gym remembers who shows up.` },
          { id: "video", label: "Send a message instead", hint: "No time lost. It isn't the same." },
          { id: "no", label: "Stay and train", hint: "Your own work first." },
        ],
        data: { mate: x.mate.id, bout: x.b.id, days, cost },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const mate = w.fighters[String(data.mate)];
      if (!mate) return "";
      if (opt === "go") {
        const days = Number(data.days);
        c.f.sharp = clamp(c.f.sharp - days * 1.5, 0, 100);
        if (Number(data.cost)) earn(w, c.f, -Number(data.cost), `To ${mate.surname}'s corner`, "travel");
        morale(c.f, c.fc, 3);
        teamTrust(w, c.f, 2, `Cornered ${mate.surname}`);
        stateOf(c.fc).fav = { who: mate.id, until: w.day + 240 };
        addMoment(w, c.f, "life", `Worked ${mate.surname}'s corner at ${w.events[w.bouts[String(data.bout)]?.ev ?? ""]?.name ?? "a card"}.`, mate.id);
        return `In the corner with the coach, the water bottle and the stool. ${firstName(mate)} won't forget it: next camp, ${mate.sex === "F" ? "she" : "he"}'s the first in the room for ${your(w, c.f)} rounds.`;
      }
      if (opt === "video") {
        morale(c.f, c.fc, -1);
        return `A video from the gym: "Go get ${mate.sex === "F" ? "her" : "him"}." ${firstName(mate)} sends a thumbs-up. It isn't the same, and both know it.`;
      }
      return `${firstName(mate)} understands: the work comes first. The coach goes alone.`;
    },
  },
  {
    // E31: the first coach dies.
    id: "firstcoach",
    once: true,
    cooldown: 99999,
    weight: (w, c) => (c.f.rec.w + c.f.rec.l >= 6 && yrs(w, c.f) >= 24 ? 0.7 : 0),
    make: (w, rng, c) => {
      const n = makeName(rng, countryOf(c.f.country).culture, "M");
      const name = `${n.first} ${n.last}`;
      const age = rng.int(61, 79);
      return {
        subject: `${name} has died`,
        from: c.f.hometown,
        body: `${name}, who ran the little gym in ${c.f.hometown} and taught ${you(w, c.f)} to throw a jab at sixteen, has died at ${age}. ${rng.pick(["He never missed a fight on television.", "He still had the first pair of gloves.", "He told everyone in town about every win."])} The funeral is next week.`,
        facts: [
          { k: "First coach", v: name },
          { k: "Morale", v: `${Math.round(c.f.morale)}` },
          ...(c.f.booked && !w.bouts[c.f.booked]?.pending ? [{ k: "Next fight", v: `${Math.max(0, (w.bouts[c.f.booked]?.day ?? w.day) - w.day)} days` }] : []),
        ],
        options: [
          { id: "dedicate", label: "Dedicate the next fight to him", primary: true, hint: "Morale up. A win would mean more, and a loss would hurt more." },
          { id: "away", label: "Two weeks at home, for the family", hint: "Rested and lighter in the head; some sharpness lost." },
          { id: "train", label: "Go to the funeral, then straight back to work", hint: "A touch sharper, and morale well down." },
        ],
        data: { name },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const name = String(data.name);
      addMoment(w, c.f, "life", `Lost ${name}, the first coach.`);
      if (opt === "dedicate") {
        stateOf(c.fc).ded = name;
        morale(c.f, c.fc, 3);
        addNews(w, { kind: "other", fighters: [c.f.id], text: `${fullName(c.f)} dedicates the next fight to ${name}, the coach who started it all in ${c.f.hometown}.` });
        return `The next fight is for ${name}. It will mean more, and weigh more: a win would be something special, a loss heavy.`;
      }
      if (opt === "away") {
        c.f.fatigue = clamp(c.f.fatigue - 25, 0, 100);
        c.f.sharp = clamp(c.f.sharp - 10, 0, 100);
        morale(c.f, c.fc, 6);
        const b = c.f.booked ? w.bouts[c.f.booked] : null;
        if (b && b.status === "booked" && b.day - w.day <= 21) addPrep(b, sideOf(b, c.f), -0.03);
        return "Two weeks with the family and the old gym. Rested, a little rusty, and lighter in the head.";
      }
      morale(c.f, c.fc, -6);
      c.f.sharp = clamp(c.f.sharp + 2, 0, 100);
      return "Back in the gym the day after the funeral. The work helps; the grief waits.";
    },
  },
  {
    // E36: a younger sibling wants to fight.
    id: "sibling",
    once: true,
    cooldown: 99999,
    weight: (w, c) => (yrs(w, c.f) >= 21 && yrs(w, c.f) <= 36 ? 0.6 : 0),
    make: (w, rng, c) => {
      const n = makeName(rng, countryOf(c.f.country).culture, c.f.sex);
      const age = clamp(yrs(w, c.f) - rng.int(2, 7), 18, 30);
      const kin = c.f.sex === "F" ? "sister" : "brother";
      return {
        subject: `${Your(w, c.f)} ${kin} wants to fight`,
        from: `${n.first} ${c.f.surname}`,
        body: `${n.first}, ${age}, has been training in secret for a year and wants to do this properly: amateur fights, then pro. "I've watched every one of your fights. I'm ready." Bringing family into the gym is a commitment; telling them no is too.`,
        facts: [
          { k: kin[0].toUpperCase() + kin.slice(1), v: `${n.first} ${c.f.surname}, ${age}` },
          { k: "Experience", v: "A year of training, no fights" },
        ],
        options: [
          { id: "gym", label: `Bring ${n.first} to ${your(w, c.f)} gym`, primary: true, hint: "Morale up. A new amateur in the family, and in the room." },
          { id: "away", label: `Find ${n.first} a good gym of their own`, hint: "A little morale. A new amateur in the family, somewhere else." },
          { id: "no", label: `Tell ${n.first} to finish school first`, hint: "Morale down a touch. No fight career, for now." },
        ],
        data: { first: n.first, age, kin },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const first = String(data.first);
      if (opt === "no") {
        morale(c.f, c.fc, -2);
        return `${first} isn't happy, but listens. For now.`;
      }
      const n = neighbourDivisions(c.f.div);
      const div = rng.pick([c.f.div, c.f.div, n.down ?? c.f.div, n.up ?? c.f.div]) as DivisionId;
      const ovr = clamp(rng.normal(48, 4), 40, 57);
      const s = generateFighter(rng, { id: nextId(w, "f"), country: c.f.country, div, ovr, age: Number(data.age), day: w.day, taken: namesInUse(w) });
      s.first = first;
      s.surname = c.f.surname;
      s.fam = c.f.fam;
      s.hometown = c.f.hometown;
      s.gym = opt === "gym" ? c.f.gym : pickGym(w, rng, c.f.country, ovr).id;
      s.promo = null;
      s.contract = null;
      s.amateur = true;
      s.lastFight = null;
      s.pop = Math.round(clamp(c.f.pop * 0.25, 2, 20));
      s.tags = [...(s.tags ?? []), `sibling:${c.f.id}`];
      w.fighters[s.id] = s;
      touchRoster(w, s);
      morale(c.f, c.fc, opt === "gym" ? 4 : 2);
      addMoment(w, c.f, "life", `${data.kin === "sister" ? "Sister" : "Brother"} ${first} started training${opt === "gym" ? " in the same gym" : ""}.`, s.id);
      addNews(w, { kind: "signing", fighters: [s.id, c.f.id], text: `Another ${c.f.surname}: ${fullName(s)}, ${fullName(c.f)}'s ${data.kin}, starts an amateur career at ${w.gyms[s.gym]?.name ?? "a local gym"}.` });
      return opt === "gym" ? `${first} is in the room from Monday: a family name to live up to, and someone to look after.` : `${first} starts at ${w.gyms[s.gym]?.name ?? "a gym nearby"}: their own name to make.`;
    },
  },
  {
    // E46: the rich new league wants one fight.
    id: "league",
    cooldown: 540,
    weight: (w, c) => (c.f.booked || (c.f.injury?.until ?? 0) > w.day || (!bigTier(c.tier) && c.f.pop < 45) || !leagueOpponent(w, c.f) ? 0 : 0.5),
    make: (w, rng, c) => {
      const opp = leagueOpponent(w, c.f);
      if (!opp) return null;
      const per = (c.f.contract?.show ?? c.fc.lastDeal?.show ?? 20000) + (c.f.contract?.win ?? c.fc.lastDeal?.win ?? 20000);
      const purse = Math.max(100000, Math.round((per * 3) / 5000) * 5000);
      const excl = !!c.f.promo && bigTier(c.tier) && !!c.f.contract;
      const promo = c.f.promo ? PROMOTIONS[c.f.promo] : null;
      return {
        subject: `${LEAGUE}: one fight, ${money(purse)}`,
        from: `${LEAGUE} (${LEAGUE_SHORT})`,
        body: `A new league with a sovereign fund behind it is building its first card, and wants ${you(w, c.f)} against ${fullName(opp)} (${recordText(opp)}) in five weeks: three rounds, ${money(purse)} guaranteed, three times ${your(w, c.f)} usual night. It goes on the league's own record, not the official one.${excl ? ` ${promo!.short} has ${you(w, c.f)} under an exclusive contract and doesn't like the competition: fight without permission and the relationship suffers, and ${promo!.short} may freeze ${you(w, c.f)} out for good.` : ""}`,
        facts: [
          { k: "Purse", v: money(purse), tone: "good" },
          { k: "Opponent", v: `${fullName(opp)}, ${recordText(opp)}` },
          { k: "When", v: "In five weeks" },
          ...(excl ? [{ k: `${promo!.short} matchmaker`, v: `${rapport(w, c.f.id, c.f.promo)}/100`, tone: "warn" as const }] : []),
        ],
        options: [
          { id: "take", gain: true, label: `Take the money${excl ? ", permission or not" : ""}`, primary: !excl, danger: excl, hint: excl ? `${money(purse)} in five weeks. ${The(promo!.id)} will be furious, and the matchmaker won't forget it.` : `${money(purse)} in five weeks. No contract stands in the way.` },
          ...(excl ? [{ id: "ask", label: `Ask ${promo!.short} for permission`, primary: true, hint: `${chanceOf(oneOff(w, c.f, promo!.id))} of a yes, this once. A no ends the offer.` }] : []),
          { id: "no", label: "Turn it down", hint: excl ? "The matchmaker notices the loyalty." : "Nothing changes." },
        ],
        data: { opp: opp.id, purse, excl: excl ? 1 : 0 },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const purse = Number(data.purse);
      const opp = w.fighters[String(data.opp)];
      const st = stateOf(c.fc);
      const promo = c.f.promo;
      if (opt === "no") {
        if (data.excl) adjustRapport(w, c.f, promo, 2, `Turned down the ${LEAGUE_SHORT}`);
        return `The ${LEAGUE_SHORT} moves on to the next name.${data.excl ? ` ${The(promo!)} noticed the loyalty.` : ""}`;
      }
      if (opt === "ask") {
        const p = oneOff(w, c.f, promo!);
        if (p >= 1 || rng.chance(p)) {
          adjustRapport(w, c.f, promo, -4, `Allowed ${withA(LEAGUE_SHORT)} one-off`);
          st.cash = { opp: opp.id, day: w.day + 35, purse, defy: false };
          return `${The(promo!)} says yes, this once, through gritted teeth. The ${LEAGUE_SHORT} fight is in five weeks.`;
        }
        adjustRapport(w, c.f, promo, -1, `Asked to fight for the ${LEAGUE_SHORT}`);
        return `${The(promo!)} says no. The ${LEAGUE_SHORT} offer is gone.`;
      }
      if (data.excl) adjustRapport(w, c.f, promo, -20, `Fought for the ${LEAGUE_SHORT} without permission`);
      st.cash = { opp: opp.id, day: w.day + 35, purse, defy: !!data.excl };
      addNews(w, { kind: "booking", fighters: [c.f.id, opp.id], big: true, text: `${fullName(c.f)} signs to face ${fullName(opp)} on the first ${LEAGUE} card${data.excl ? `, without ${the(promo!)}'s blessing` : ""}.` });
      return `Signed: ${money(purse)} in five weeks.${data.excl ? ` ${The(promo!)} is furious.` : ""}`;
    },
  },
  {
    // E50: a legend comes back.
    id: "legend",
    once: true,
    cooldown: 99999,
    weight: (w, c) => (!c.f.booked && bigTier(c.tier) && ((c.rank !== null && c.rank <= 15) || c.f.pop >= 40) && comebackLegend(w, c.f) ? 0.5 : 0),
    make: (w, rng, c) => {
      const lg = comebackLegend(w, c.f);
      if (!lg || !c.f.promo) return null;
      const age = yrs(w, lg);
      const years = Math.max(1, Math.round((w.day - (lg.retired ?? w.day)) / 365));
      return {
        subject: `${fullName(lg)} wants one more, against ${you(w, c.f)}`,
        from: `${PROMOTIONS[c.f.promo].short} matchmaker`,
        body: `${fullName(lg)} (${recordText(lg)}${lg.reigns ? `, ${lg.reigns === 1 ? "a former champion" : `${lg.reigns} title reigns`}` : ""}) has been retired ${years} year${years === 1 ? "" : "s"} and is ${age} now, and wants a comeback fight, against ${you(w, c.f)}. It would sell like nothing else on the calendar. It's also the fight with the most to lose: beat a legend and some say "an old man"; lose to one and nobody forgets.`,
        facts: [
          { k: "Legend", v: `${fullName(lg)}, ${age}` },
          { k: "Out of the cage", v: `${years} year${years === 1 ? "" : "s"}` },
          { k: "Bonus", v: "Paid on top of the purse", tone: "good" },
          { k: "Lose", v: "Popularity hit", tone: "bad" },
        ],
        options: [
          { id: "yes", label: "Accept: the legend's comeback is against us", primary: true, hint: "A bonus of a little more than the show money, win or lose. A loss would cost a lot of popularity." },
          { id: "price", label: "Ask for double the bonus first", hint: "A 55% chance they pay it; otherwise the comeback is off." },
          { id: "no", label: "Let the legend rest", hint: "A little popularity, for the respect." },
        ],
        data: { legend: lg.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const lg = w.fighters[String(data.legend)];
      if (!lg || lg.status !== "retired" || !c.f.promo) return "The legend changed their mind.";
      if (opt === "no") {
        addPop(c.f, 1);
        addNews(w, { kind: "other", fighters: [c.f.id, lg.id], text: `${fullName(c.f)} turns down a fight with the retired ${fullName(lg)}: "Let the legend rest."` });
        return "Respect, and a lot of disappointed fans. The legend stays retired.";
      }
      let mul = 1;
      if (opt === "price") {
        if (!rng.chance(0.55)) {
          addPop(c.f, -1);
          addNews(w, { kind: "other", fighters: [lg.id], text: `${fullName(lg)}'s comeback talks collapse over money.` });
          return "The legend's people say no: they don't negotiate up from a favour. It's off.";
        }
        mul = 2;
      }
      unretire(w, rng, lg, c.f);
      c.fc.callout = { target: lg.id, until: w.day + 200, ok: true };
      stateOf(c.fc).legend = { id: lg.id, mul };
      addHeat(w, c.f, lg, 10, "The legend's comeback");
      const offered = offerNamed(w, rng, c.f, lg);
      addNews(w, { kind: "signing", promo: c.f.promo, fighters: [lg.id, c.f.id], big: true, text: `${fullName(lg)} comes out of retirement at ${yrs(w, lg)} to fight ${fullName(c.f)}.` });
      return `The legend is back${offered ? ": the fight offer is in Messages" : ", and the matchmaker is building a card around it"}.${mul > 1 ? " Double the bonus, agreed." : ""}`;
    },
  },
  {
    // E45: two promotions make a deal, and their champions meet.
    id: "merger",
    cooldown: 730,
    weight: (w, c) => (mergerPartner(w, c.f) ? 0.8 : 0),
    make: (w, rng, c) => {
      const m = mergerPartner(w, c.f);
      if (!m || !c.f.promo) return null;
      const mineBig = PROMOTIONS[c.f.promo].tier === "regional";
      const P = PROMOTIONS[mineBig ? c.f.promo : m.promo];
      const Q = PROMOTIONS[mineBig ? m.promo : c.f.promo];
      // Moving over with a fight still booked at home: it's off if the answer is yes.
      const clash = mineBig ? null : bookedAt(w, c.f, c.f.promo);
      const vs = clash ? w.fighters[clash.a === c.f.id ? clash.b : clash.a] : undefined;
      const clashText = clash && vs ? ` Taking it means pulling out of the fight with ${fullName(vs)} at ${w.events[clash.ev]?.name ?? "the booked card"} (${fmtDate(clash.day)}).` : "";
      return {
        subject: `${Q.short} and ${P.short} make a deal`,
        from: `${P.short} promoter`,
        body: `${Q.name} and ${P.name} have made a deal: their two ${DIVISIONS[c.f.div].name.toLowerCase()} champions meet. ${mineBig ? `${fullName(m.champ)} (${recordText(m.champ)}) leaves the ${Q.short} belt behind and moves up as ${your(w, c.f)} mandatory challenger.` : `${Vb(w, c.f, "leave", "leaves")} the ${Q.short} belt behind and ${w.career.mode === "manager" ? "moves" : "move"} up, straight in as ${P.short}${P.short.endsWith("s") ? "'" : "'s"} mandatory challenger against ${fullName(m.champ)} (${recordText(m.champ)}).`} The promoter wants it next: champion against champion for the ${P.short} belt, and the biggest regional fight of the year. ${Q.short} carries on and crowns a new champion.${clashText}`,
        facts: [
          { k: "Their champion", v: `${fullName(m.champ)}, ${recordText(m.champ)}` },
          { k: "Overall", v: `${Math.round(ovrOf(m.champ.attrs))} vs ${Math.round(ovrOf(c.f.attrs))}` },
          { k: "Stakes", v: `The ${P.short} belt, champion against champion` },
          ...(clash && vs ? [{ k: "Booked", v: `${vs.surname}, ${fmtDate(clash.day)}: off if you take it`, tone: "warn" as const }] : []),
        ],
        options: [
          { id: "unify", label: "Take the champions' fight", primary: true, hint: "Popularity up, and the bigger belt on the line." },
          { id: "money", label: "Take it, for a champion's signing bonus", hint: "The same fight, with a 55% chance of a bonus; otherwise the promoter is a little annoyed." },
          { id: "no", label: "Defend against our own contenders instead", hint: "The promoter is annoyed, and the fans call it a duck." },
        ],
        data: { promo: m.promo, champ: m.champ.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const q = String(data.promo) as PromoId;
      const ch = w.fighters[String(data.champ)];
      if (!ch || !c.f.promo || ch.status !== "active" || ch.promo !== q) return "The deal fell apart before anyone signed.";
      if (opt === "no") {
        adjustRapport(w, c.f, c.f.promo, -4, "Turned down the champions' fight");
        addPop(c.f, -1);
        addNews(w, { kind: "other", promo: c.f.promo, fighters: [c.f.id, ch.id], text: `The ${PROMOTIONS[q].short}-${PROMOTIONS[c.f.promo].short} champions' fight stalls: ${fullName(c.f)} turns down ${fullName(ch)}.` });
        return "The deal stalls. The promoter is annoyed, and the fans are calling it a duck.";
      }
      if (opt === "money") {
        if (rng.chance(0.55)) {
          const bonus = Math.max(3000, Math.round((showOf(c.f) * 0.6) / 500) * 500);
          earn(w, c.f, bonus, "Unification signing bonus", "bonus");
        } else adjustRapport(w, c.f, c.f.promo, -2, "Held out for a signing bonus");
      }
      const d = c.f.div;
      // The local champion moves up to the regional promotion, as its mandatory challenger.
      const mineBig = PROMOTIONS[c.f.promo].tier === "regional";
      const big = mineBig ? c.f.promo : q;
      const small = mineBig ? q : c.f.promo;
      const mover = mineBig ? ch : c.f;
      const holder = mineBig ? c.f : ch;
      vacateOne(w, mover, small, d, "moved");
      const off = leaveMerged(w, rng, mover, small, big);
      mover.promo = big;
      mover.contract = contractFor(big, mover, w.day, rng, { rank: 1, fights: 3 });
      mover.joined = 0;
      touchRoster(w, mover);
      w.promos[big].contender[d] = mover.id;
      c.fc.callout = { target: ch.id, until: w.day + 180, ok: true };
      addPop(c.f, 2 * stageMul(c.f));
      const offered = offerNamed(w, rng, c.f, ch);
      addNews(w, { kind: "signing", promo: big, fighters: [mover.id, holder.id], big: true, text: `${PROMOTIONS[small].short} champion ${fullName(mover)} moves up to ${PROMOTIONS[big].name} for a champion-against-champion fight with ${fullName(holder)} for the ${DIVISIONS[d].name.toLowerCase()} title.` });
      if (offered) return `It's on: champion against champion, and the fight offer is in Messages.${off}`;
      return mineBig ? `It's on: champion against champion. ${ch.surname} is the mandatory challenger now.` : `${Vb(w, c.f, "are", "is")} the mandatory ${PROMOTIONS[big].short} challenger now: the old ${PROMOTIONS[small].short} champion against ${ch.surname}.${off}`;
    },
  },
  {
    // E66: an old rival as a training partner.
    id: "rivalcamp",
    cooldown: 540,
    weight: (w, c) => (oldRival(w, c.f) ? 0.7 : 0),
    make: (w, rng, c) => {
      const r = oldRival(w, c.f);
      if (!r) return null;
      const g = w.gyms[r.gym];
      return {
        subject: `${r.surname} wants to train together`,
        from: fullName(r),
        body: `"No hard feelings. You're the best training partner I could get at this level and I'm the best you could get." ${fullName(r)} (${recordText(r)}) invites ${you(w, c.f)} to ${g ? g.name : "their gym"} for six weeks. Two fighters at this level pushing each other grow fast. And six weeks in a room is six weeks of ${r.surname} learning ${your(w, c.f)} habits, for if you ever meet again.`,
        facts: [
          { k: "Partner", v: `${fullName(r)}, ${DIVISIONS[r.div].name}` },
          { k: "Growth", v: "+15% for six weeks", tone: "good" },
          { k: "Your habits", v: "Theirs to read for two years", tone: "warn" },
        ],
        options: [
          { id: "camp", label: "Six weeks together", primary: true, hint: "Faster growth for six weeks, and the feud cools. Each learns the other's game for the next meeting." },
          { id: "once", label: "One session, for the cameras", hint: "Popularity and a little sharpness; the feud heats up." },
          { id: "no", label: "No thanks", hint: "Nothing changes." },
        ],
        data: { who: r.id },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const r = w.fighters[String(data.who)];
      if (!r) return "";
      const st = stateOf(c.fc);
      if (opt === "no") return `${r.surname} shrugs. Rivals, then.`;
      if (opt === "once") {
        addPop(c.f, 2 * stageMul(c.f));
        addHeat(w, c.f, r, 8, "A heated session in front of the cameras");
        (st.knows ??= {})[r.id] = w.day + 365;
        c.f.sharp = clamp(c.f.sharp + 3, 0, 100);
        return "One hard session, filmed. It got heated, the clip did numbers, and both of you learned something.";
      }
      st.boost = { until: w.day + 42, who: r.id };
      (st.knows ??= {})[r.id] = w.day + 730;
      addHeat(w, c.f, r, -25);
      morale(c.f, c.fc, 3);
      addMoment(w, c.f, "life", `Six weeks of training with old rival ${fullName(r)}.`, r.id);
      return `Six weeks with ${r.surname}: the best rounds of the year. The growth will show; so will ${r.surname}'s notes, if you ever meet again.`;
    },
  },
  {
    // E71: the head coach's ultimatum.
    id: "ultimatum",
    cooldown: 1095,
    weight: (w, c) => clashWeight(w, c),
    make: (w, rng, c) => {
      const role = clashRole(w, c);
      if (!role) return null;
      const team = c.fc.team ?? {};
      const coach = coachOf(w.gyms[c.f.gym]);
      const rn = STAFF_ROLES.find((r) => r.id === role)!.name.toLowerCase();
      const p = c.fc.staff?.[role];
      if (p) (stateOf(c.fc).clashed ??= []).push(p.id);
      return {
        subject: `${coach}: "Me, or the ${rn}"`,
        from: coach,
        body: `${coach} has had enough of the ${rn} ${you(w, c.f)} brought in${p ? `, ${staffName(p)}` : ""}: "Two voices in one camp is no voice. They change what I teach, they talk in your ear between my rounds. It's me or them." The ${rn} says the work speaks for itself. Whoever goes won't go quietly.`,
        facts: [
          { k: "Head coach", v: `${coach}, ${w.gyms[c.f.gym]?.coaches.head ?? 55}` },
          { k: STAFF_ROLES.find((r) => r.id === role)!.name, v: `${p ? `${staffName(p)}, ` : ""}${team[role]}${p ? `, ${p.temper === "fiery" ? "fiery" : "calm"}, ego ${p.ego}` : ""}` },
          { k: "Composure + fight IQ", v: `${attr(c.f, "composure") + attr(c.f, "fightIQ")}/40` },
        ],
        options: [
          { id: "head", label: `Keep ${coach}: the ${rn} goes`, primary: true, hint: `The ${rn} leaves, maybe for a rival's corner with all they know.` },
          { id: "spec", label: `Keep the ${rn}, and tell ${coach} it stays that way`, hint: "The head coach gives less for six months, in the gym and in the corner." },
          { id: "room", label: "Get them both in a room and sort it out", hint: `${chanceOf(peace(c.f))} both stay and it works; otherwise the ${rn} leaves and the head coach is cold for three months.` },
        ],
        data: { role, coach },
      };
    },
    resolve: (w, rng, c, opt, data) => {
      const role = String(data.role) as keyof NonNullable<FighterCareer["team"]>;
      const coach = String(data.coach);
      const rn = STAFF_ROLES.find((r) => r.id === role)?.name.toLowerCase() ?? "coach";
      const st = stateOf(c.fc);
      const leaves = (): string => {
        fireStaff(w, c.f, role);
        // Where the specialist goes: to a rival's camp, with what they know.
        const rv = rivalsOf(w, c.f).filter((x) => x.f.gym !== c.f.gym).sort((a, b) => b.r.heat - a.r.heat)[0];
        if (rv) {
          (st.knows ??= {})[rv.f.id] = w.day + 540;
          return ` The ${rn} turns up at ${w.gyms[rv.f.gym]?.name ?? "a rival gym"} a week later, in ${rv.f.surname}'s corner, with everything they know about ${you(w, c.f)}.`;
        }
        return ` The ${rn} is gone by Monday.`;
      };
      if (opt === "head") {
        morale(c.f, c.fc, 1);
        return `${coach} it is.${leaves()}`;
      }
      if (opt === "spec") {
        st.rift = w.day + 180;
        morale(c.f, c.fc, -3);
        return `The ${rn} stays. ${coach} stays too, but colder: less attention in the gym and a duller eye in the corner for a while.`;
      }
      if (rng.chance(peace(c.f))) {
        morale(c.f, c.fc, 4);
        return "Two hours, a lot of shouting, and a handshake: each runs their own part of camp. It works.";
      }
      st.rift = w.day + 90;
      return `It goes badly.${leaves()} ${coach} hasn't forgotten it either.`;
    },
  },
];

/**
 * The coach the head coach could clash with, if any: the best hired one (not the nutritionist),
 * at a gym whose head coach isn't a real person (no made-up words for a real coach), with them
 * long enough to step on toes, and not one they've had it out with already.
 */
function clashRole(w: World, c: LifeCtx): TeamRole | null {
  if (w.career.mode !== "fighter") return null;
  const g = w.gyms[c.f.gym];
  if (!g || g.real || g.owner) return null;
  const team = c.fc.team ?? {};
  // Not a head coach of your own: he runs the camp, there's no second voice to clash with.
  const role = (Object.keys(team) as TeamRole[]).filter((k) => k !== "nutrition" && k !== "head" && k !== "scout").sort((x, y) => (team[y] ?? 0) - (team[x] ?? 0))[0];
  const p = role ? c.fc.staff?.[role] : undefined;
  if (!role || !p) return null;
  if (w.day - (p.since ?? w.day) < 120) return null;
  if ((stateOf(c.fc).clashed ?? []).includes(p.id)) return null;
  return role;
}

/**
 * How likely the clash: only with friction. A fiery temper, a big ego, and a coach as good as the
 * head coach (a second voice the room listens to) each add to it; a calm, modest hire never clashes.
 */
function clashWeight(w: World, c: LifeCtx): number {
  const role = clashRole(w, c);
  const p = role ? c.fc.staff?.[role] : undefined;
  if (!role || !p) return 0;
  const head = w.gyms[c.f.gym]?.coaches.head ?? 55;
  const score = (p.temper === "fiery" ? 1 : 0) + (p.ego >= 13 ? 1 : 0) + (p.q >= head - 3 ? 1 : 0);
  return p.temper !== "fiery" && p.ego < 13 ? 0 : [0, 0.06, 0.2, 0.4][score];
}

const LIFE_BY = Object.fromEntries(LIFE.map((d) => [d.id, d]));
const WEEK_BY = Object.fromEntries(WEEK.map((d) => [d.id, d]));

function lifeCtx(w: World, f: Fighter, fc: FighterCareer): LifeCtx {
  return { f, fc, tier: tierOfPromo(f.promo), rank: rankOf(w, f) };
}

/** The promised fight, offered now: the next fitting card of the fighter's promotion five weeks to five months out (a numbered UFC card for the UFC). */
function offerNamed(w: World, rng: Rng, f: Fighter, opp: Fighter): boolean {
  if (!f.promo || f.booked || opp.booked || opp.promo !== f.promo) return false;
  const pref = (e: MMAEvent) => (beltCard(e) ? 0 : 1);
  const ev = w.upcoming
    .map((id) => w.events[id])
    .filter((e): e is MMAEvent => !!e && e.promo === f.promo && e.status !== "done" && e.day - w.day >= 35 && e.day - w.day <= 150 && e.kind !== "tournament" && !e.rtu && !e.champ && onSeries(w, f, e))
    .sort((a, b) => pref(a) - pref(b) || a.day - b.day)[0];
  return !!ev && !!offerFight(w, rng, ev, f, opp);
}

/** Bring a retired legend back for the fight: older and slower for the years away, at the fighter's weight and promotion. */
function unretire(w: World, rng: Rng, lg: Fighter, f: Fighter): void {
  const age = ageOf(w, lg);
  const away = (w.day - (lg.retired ?? w.day)) / 365;
  const loss = yearlyDecline(lg, age) * Math.min(3, away);
  if (loss > 0) applyOvrChange(lg, -loss, rng);
  lg.status = "active";
  lg.retired = undefined;
  lg.injury = null;
  lg.fatigue = 0;
  lg.sharp = 45;
  lg.booked = null;
  lg.div = f.div;
  lg.promo = f.promo;
  lg.contract = contractFor(f.promo!, lg, w.day, rng, { rank: null, fights: 2 });
  lg.joined = 0;
  lg.pop = Math.max(lg.pop, 60);
  touchRoster(w, lg);
}

/** Mondays: something between the fights, now and then. */
function lifeWeekly(w: World, rng: Rng, f: Fighter, fc: FighterCareer): void {
  const st = stateOf(fc);
  // Who has been in the gym with the fighter: the ex-teammates of later years.
  st.ex = [...new Set([...gymMembers(w, f.gym).filter((m) => m.id !== f.id).map((m) => m.id), ...(st.ex ?? [])])].slice(0, 80);
  if (!surpriseOk(w, f, fc) || w.day - (st.last ?? -999) < 42) return;
  const b = f.booked ? w.bouts[f.booked] : null;
  if (b && b.status === "booked" && b.day - w.day <= 10) return;
  if (!rng.chance(0.06 * twistRate(w))) return;
  const c = lifeCtx(w, f, fc);
  const seen = (st.seen ??= {});
  const opts = LIFE.filter((d) => !(d.once && (st.once ?? []).includes(d.id)) && (seen[d.id] ?? -99999) + d.cooldown <= w.day)
    .map((d) => ({ d, wt: d.weight(w, c) }))
    .filter((x) => x.wt > 0);
  if (!opts.length) return;
  const d = rng.weighted(opts, (x) => x.wt).d;
  const made = d.make(w, rng, c);
  if (!made) return;
  st.last = w.day;
  seen[d.id] = w.day;
  if (d.once) (st.once ??= []).push(d.id);
  surpriseSent(w, fc);
  ask(w, f, d.id, made);
}

// ======================================================================
// Timers: the charges decided, the league's night
// ======================================================================

function timers(w: World, rng: Rng, f: Fighter, fc: FighterCareer): void {
  const st = stateOf(fc);
  if (st.wait && st.wait.day <= w.day) {
    const opp = w.fighters[st.wait.opp];
    const stick = st.wait.stick;
    st.wait = undefined;
    if (opp) {
      if (stick) {
        opp.susp = w.day + 300;
        opp.suspWhy = "a criminal conviction";
        if (opp.promo) {
          const next = opp.booked ? w.bouts[opp.booked] : undefined;
          addNews(w, { kind: "release", promo: opp.promo, fighters: [opp.id], text: `${fullName(opp)} is convicted and released by ${the(opp.promo)}.` });
          leavePromotion(w, opp, "vacated");
          // Off any card they had been put on meanwhile, too.
          if (next?.status === "booked") withdraw(w, rng, next, opp.id, "convicted");
        }
        notify(w, { kind: "info", fighter: f.id, from: "The matchmaker", subject: `${opp.surname}: the charges stick`, body: `${fullName(opp)} is convicted and out of the sport for most of a year. The wait was for nothing: the matchmaker is looking for ${your(w, f)} next fight.` });
      } else {
        opp.susp = w.day;
        opp.suspWhy = undefined;
        if (f.promo && opp.promo === f.promo) fc.callout = { target: opp.id, until: w.day + 180, ok: true };
        addNews(w, { kind: "other", fighters: [opp.id], text: `Charges against ${fullName(opp)} are dropped.` });
        notify(w, { kind: "info", fighter: f.id, from: "The matchmaker", subject: `${opp.surname}: charges dropped`, body: `The charges against ${fullName(opp)} are dropped. The fight that fell through is the next one the matchmaker makes.` });
      }
    }
  }
  if (st.cash && st.cash.day <= w.day) leagueNight(w, rng, f, fc);
}

/** The rich league's one-off: a real fight in the engine, off the official record. */
function leagueNight(w: World, rng: Rng, f: Fighter, fc: FighterCareer): void {
  const cash = stateOf(fc).cash!;
  stateOf(fc).cash = undefined;
  const opp = w.fighters[cash.opp];
  if (f.status !== "active" || (f.injury?.until ?? 0) > w.day || !opp || opp.status !== "active") {
    notify(w, { kind: "info", fighter: f.id, from: LEAGUE, subject: `The ${LEAGUE_SHORT} card is off`, body: `${(f.injury?.until ?? 0) > w.day ? `${Your(w, f)} injury` : "The opponent's withdrawal"} sinks the ${LEAGUE_SHORT} fight. No fight, no purse.` });
    return;
  }
  const o = simulate({ a: f, b: opp, rounds: 3, roundSec: 300, div: f.div, seed: rng.int(1, 2 ** 31 - 1), tier: 4, condA: { rust: 0, cut: 0.1, prep: 0.05 }, condB: { rust: 0, cut: 0.1, prep: 0 } });
  const won = o.winner === "a";
  const lost = o.winner === "b";
  const bonus = won ? Math.round(cash.purse * 0.25) : 0;
  earn(w, f, cash.purse + bonus, `${LEAGUE_SHORT}: purse${bonus ? " and win bonus" : ""} against ${opp.surname}`, "purse");
  f.fatigue = clamp(f.fatigue + 25, 0, 100);
  addPop(f, (won ? 4 : 1) * stageMul(f));
  if (lost && hitsTheChin(o.method, o.detail)) {
    f.dmg += 6;
    f.susp = Math.max(f.susp || 0, w.day + 45);
  } else if (lost && endKind(o.method, o.detail) === "injury") {
    const def = fightInjuryDef(rng, o.sides[0], o.detail);
    if (def) playerInjured(w, rng, f, def, "fight", `in the ${LEAGUE_SHORT} fight`);
  }
  const how = o.method === "DEC" ? "decision" : o.method === "SUB" ? `submission in round ${o.round}` : o.method === "NC" ? "no contest" : `${o.method} in round ${o.round}`;
  const text = won ? `${fullName(f)} beats ${fullName(opp)} by ${how} on the first ${LEAGUE} card.` : lost ? `${fullName(opp)} beats ${fullName(f)} by ${how} on the first ${LEAGUE} card.` : `${fullName(f)} and ${fullName(opp)} fight to a ${o.method === "NC" ? "no contest" : "draw"} on the first ${LEAGUE} card.`;
  addNews(w, { kind: "result", fighters: [f.id, opp.id], big: true, text });
  let after = "";
  if (cash.defy && f.promo && bigTier(PROMOTIONS[f.promo].tier)) {
    if (rng.chance(rapport(w, f.id, f.promo) < 35 ? 0.6 : 0.3)) {
      cutPlayer(w, f, `fought for the ${LEAGUE_SHORT} without permission`);
      after = ` ${The(f.promo)} releases ${you(w, f)} the next morning: a free agent, with the money${won ? ` and an ${LEAGUE_SHORT} win` : ""} to show for it.`;
    } else after = ` ${The(f.promo)} grumbles, and keeps ${you(w, f)}. This time.`;
  }
  notify(w, { kind: "result", fighter: f.id, from: LEAGUE, subject: `${LEAGUE_SHORT}: ${won ? "a win" : lost ? "a loss" : o.method === "NC" ? "no contest" : "a draw"} against ${opp.surname}`, body: `${won ? `${youOr(w, f)} beat ${fullName(opp)} by ${how}` : lost ? `${fullName(opp)} beat ${youOr(w, f, false)} by ${how}` : `${youOr(w, f)} and ${fullName(opp)} fought to a ${o.method === "NC" ? "no contest" : "draw"}`} on the first ${LEAGUE} card. ${money(cash.purse + bonus)} paid; it stays off the official record.${after}`, facts: [{ k: "Purse", v: money(cash.purse + bonus), tone: "good" }, { k: "Result", v: won ? "Win" : lost ? "Loss" : "No decision" }] });
}

// ======================================================================
// After the card: fouls, call-outs, wars, a friend with the belt
// ======================================================================

/** The end of a card the player's fighters were on, or watched: what fight night left behind. */
export function twistsAfterEvent(w: World, ev: MMAEvent): void {
  const rng = new Rng(`${w.seed}:${w.day}:${ev.id}:twists`);
  const done = ev.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b && b.status === "done" && !!b.res);
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc) continue;
    const b = done.find((x) => x.a === id || x.b === id);
    if (b) afterOwnFight(w, rng, f, fc, b, ev, done);
    else if (f.promo === ev.promo && f.status === "active") friendWithBelt(w, rng, f, fc, done, ev);
  }
}

function afterOwnFight(w: World, rng: Rng, f: Fighter, fc: FighterCareer, b: Bout, ev: MMAEvent, done: Bout[]): void {
  const st = stateOf(fc);
  const r = b.res!;
  const side = sideOf(b, f);
  const opp = w.fighters[b[otherSide(side)]];
  const won = r.winner === side;
  const lost = r.winner === otherSide(side);
  const rate = twistRate(w);
  // The dedication.
  if (st.ded) {
    const name = st.ded;
    st.ded = undefined;
    if (won) {
      addPop(f, 3 * stageMul(f));
      morale(f, fc, 8);
      addMoment(w, f, "life", `Won for ${name}, the first coach, and pointed at the sky.`);
      addNews(w, { kind: "other", promo: b.promo, ev: ev.id, fighters: [f.id], text: `${fullName(f)} wins at ${ev.name} and dedicates it to ${name}, the coach who started it all.` });
    } else if (lost) morale(f, fc, -12);
  }
  // The legend's comeback.
  if (st.legend && opp && opp.id === st.legend.id) {
    const mul = st.legend.mul;
    st.legend = undefined;
    const extra = Math.round((showOf(f, b) * 1.2 * mul) / 500) * 500;
    if (extra) earn(w, f, extra, `A bonus from the promotion: the legend's comeback`, "bonus");
    if (lost) {
      addPop(f, -6 * stageMul(f));
      morale(f, fc, -10);
      addNews(w, { kind: "upset", promo: b.promo, ev: ev.id, fighters: [opp.id, f.id], big: true, text: `${fullName(opp)}, at ${yrs(w, opp)}, rolls back the years and beats ${fullName(f)}. The internet is not kind to the loser.` });
    } else if (won) {
      addPop(f, 3 * stageMul(f));
      addNews(w, { kind: "result", promo: b.promo, ev: ev.id, fighters: [f.id, opp.id], big: true, text: `${fullName(f)} spoils ${fullName(opp)}'s comeback. The legend says that's it, for good this time.` });
    }
    if (won || rng.chance(0.5)) {
      opp.status = "retired";
      opp.retired = w.day;
      opp.booked = null;
      leavePromotion(w, opp, "retired");
    }
  }
  if (!opp) return;
  // E14: an accidental foul ended it: run it back?
  if (r.method === "NC" && /accidental/i.test(r.detail)) {
    ask(w, f, "foulnc", {
      subject: "No contest: run it back?",
      from: `${PROMOTIONS[b.promo].short} matchmaker`,
      body: `An accidental foul ended ${your(w, f)} fight with ${opp.surname} before anything was settled. The show money is paid. The matchmaker can make it again straight away, or ${you(w, f)} can move on to someone else.`,
      facts: [{ k: "Result", v: "No contest (accidental foul)" }, { k: "Opponent", v: `${fullName(opp)}, ${recordText(opp)}` }],
      options: [
        { id: "run", label: "Run it back", primary: true, hint: `${opp.surname} becomes the name asked for, for seven months. The matchmaker likes it.` },
        { id: "move", label: "Move on", hint: "Nothing changes: the next offer is whoever fits." },
      ],
      data: { opp: opp.id },
    });
    return;
  }
  // E20: a war people won't stop talking about.
  const s = r.stats;
  if (s && r.method !== "NC" && b.promo && PROMOTIONS[b.promo].tier !== "amateur" && w.day - (st.seen?.war ?? -9999) > 300) {
    const sig = s[0].sigL + s[1].sigL;
    const bothDown = s[0].kd > 0 && s[1].kd > 0;
    const long = r.round >= 3 || (r.method === "DEC" && b.rounds >= 3);
    if ((bothDown && r.round >= 2) || (long && sig >= 150) || (r.bonus?.includes("fotn") && sig >= 110)) {
      if (rng.chance(Math.min(0.95, 0.7 * rate))) return warNight(w, f, fc, b, opp, ev, sig, bothDown);
    }
  }
  // E16: someone on the card calls the winner out.
  if (won && w.day - (st.seen?.callout ?? -9999) > 150) {
    const n = neighbourDivisions(b.div);
    const near = new Set([b.div, n.up, n.down].filter(Boolean));
    const callers = done
      .filter((x) => x.id !== b.id && x.res?.winner && near.has(x.div))
      .map((x) => w.fighters[x.res!.winner === "a" ? x.a : x.b])
      .filter((x): x is Fighter => !!x && !x.ctrl && x.gym !== f.gym && x.pop >= 18 && x.promo === f.promo);
    const caller = callers.sort((a, c) => c.pop + c.pers.controversy - (a.pop + a.pers.controversy))[0];
    if (caller && rng.chance(Math.min(0.9, 0.45 * rate))) {
      (st.seen ??= {}).callout = w.day;
      const other = caller.div !== f.div;
      ask(w, f, "callout", {
        subject: `${caller.surname} calls ${you(w, f)} out`,
        from: ev.name,
        body: `Two fights later, ${fullName(caller)} wins too, grabs the microphone and points at ${you(w, f)} in the crowd: "${f.surname}! You and me${other ? `, at ${DIVISIONS[f.div].name.toLowerCase()}` : ""}. Let's give them a real fight." The arena roars; the cameras want ${your(w, f)} face.`,
        facts: [
          { k: "Caller", v: `${fullName(caller)}, ${recordText(caller)}` },
          { k: "Rank", v: rankOf(w, caller) === null ? "Unranked" : rankOf(w, caller) === 0 ? "Champion" : `#${rankOf(w, caller)}` },
          { k: "Popularity", v: `${Math.round(caller.pop)}` },
        ],
        options: [
          { id: "accept", label: "Accept on the spot", primary: true, hint: other ? "Some popularity. It's another weight, so the promotion has to want it." : "Some popularity, and the matchmaker looks to make it." },
          { id: "laugh", label: "Laugh it off", hint: "A little popularity, and no fight comes of it." },
          { id: "fire", label: "Fire back: make it personal", hint: "More popularity, and bad blood that sells the fight if it's ever made." },
        ],
        data: { caller: caller.id },
      });
    }
  }
}

function warNight(w: World, f: Fighter, fc: FighterCareer, b: Bout, opp: Fighter, ev: MMAEvent, sig: number, bothDown: boolean): void {
  (stateOf(fc).seen ??= {}).war = w.day;
  const tier = PROMOTIONS[b.promo].tier;
  const bonus = tier === "major" ? 50000 : tier === "league" ? 30000 : tier === "regional" ? 5000 : 1500;
  earn(w, f, bonus, "The promotion's bonus for the war", "bonus");
  addPop(f, 3 * stageMul(f));
  opp.pop = clamp(opp.pop + 3, 0, 100);
  addNews(w, { kind: "bonus", promo: b.promo, ev: ev.id, fighters: [f.id, opp.id], big: true, text: `${fullName(f)} vs. ${fullName(opp)} is already being called the fight of the year: ${sig} significant strikes${bothDown ? ", both down" : ""}. ${The(b.promo)} gives both an extra ${money(bonus)}.` });
  ask(w, f, "war", {
    subject: "The fight of the year?",
    from: `${PROMOTIONS[b.promo].short}`,
    body: `${your(w, f)[0].toUpperCase() + your(w, f).slice(1)} fight with ${opp.surname} is everywhere: ${sig} significant strikes${bothDown ? ", both fighters down" : ""}, and the arena on its feet for all of it. The promotion adds ${money(bonus)} for each of you, and the rematch is the first thing every journalist asks about.`,
    facts: [
      { k: "Strikes landed", v: `${sig}` },
      { k: "Extra bonus", v: money(bonus), tone: "good" },
      { k: "Result", v: b.res!.winner === sideOf(b, f) ? "Won" : b.res!.winner ? "Lost" : "Draw" },
    ],
    options: [
      { id: "run", label: "Do it again", primary: true, hint: "The promotion likes it, and looks to book the rematch." },
      { id: "respect", label: `Thank ${opp.surname}, and move on`, hint: "A little popularity, and less bad blood between the two." },
    ],
    data: { opp: opp.id },
  });
}

// E73: an old training partner wins the belt at the fighter's weight.
function friendWithBelt(w: World, rng: Rng, f: Fighter, fc: FighterCareer, done: Bout[], ev: MMAEvent): void {
  const ex = exMates(w, f, fc);
  for (const b of done) {
    if (b.div !== f.div || !isBeltFight(b) || !b.res?.winner) continue;
    const side = b.res.winner;
    if (!/won/i.test(b.res.belt?.[side] ?? "")) continue;
    const ch = w.fighters[b[side]];
    if (!ch || !ex.has(ch.id) || w.promos[ev.promo].champs[f.div] !== ch.id) continue;
    if (!rng.chance(Math.min(1, 0.8 * twistRate(w)))) return;
    ask(w, f, "friendbelt", {
      subject: `${ch.surname} is the champion`,
      from: fullName(ch),
      body: `${fullName(ch)}, who shared a room and a thousand rounds with ${you(w, f)}, wins the ${PROMOTIONS[ev.promo].short} ${DIVISIONS[f.div].name.toLowerCase()} title at ${ev.name}. The first message on the phone that night is from ${firstName(ch)}. ${f.surname === ch.surname ? "" : "The second, from a journalist: "}"Would you fight your old partner for the belt?"`,
      facts: [
        { k: "Champion", v: `${fullName(ch)}, ${recordText(ch)}` },
        { k: "Your rank", v: rankOf(w, f) === null ? "Unranked" : `#${rankOf(w, f)}` },
      ],
      options: [
        { id: "fight", label: "Yes: the belt comes first", primary: true, hint: `Calls ${ch.surname} out for eight months. Bad blood that sells it, and morale down a touch.` },
        { id: "both", label: "Business in the cage, friends after", hint: `Calls ${ch.surname} out for eight months, with no bad blood. Morale down a little.` },
        { id: "never", label: "Never: not against a friend", hint: `Morale up. No fight with ${ch.surname} for two years, the belt included.` },
      ],
      data: { champ: ch.id },
    });
    return;
  }
}

// ======================================================================
// The game's hooks
// ======================================================================

/** Daily, from advance: fight-week stories, the timers, and on Mondays the stories between fights. */
export function twistsDaily(w: World, monday: boolean): void {
  const rng = new Rng(`${w.seed}:${w.day}:twists`);
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active") continue;
    timers(w, rng, f, fc);
    weekDaily(w, rng, f, fc);
    if (monday) lifeWeekly(w, rng, f, fc);
  }
}

/** The answer to an unexpected event. */
export function answerTwist(w: World, m: Message, action: string): string {
  const id = String(m.data?.tw ?? "");
  const opt = action.slice(3);
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!f || !fc) return "";
  const data = m.data ?? {};
  const text = withRng(w, (rng) => {
    const wd = WEEK_BY[id];
    if (wd || id === "exmate") {
      const c = weekCtx(w, f, fc, String(data.bout ?? ""));
      if (!c) return "The fight is off anyway.";
      return wd ? wd.resolve(w, rng, c, opt, data) : resolveExmate(w, rng, c, opt);
    }
    const ld = LIFE_BY[id];
    if (ld) return ld.resolve(w, rng, lifeCtx(w, f, fc), opt, data);
    return resolveAfter(w, f, fc, id, opt, data);
  });
  touch(w);
  return text;
}

function resolveAfter(w: World, f: Fighter, fc: FighterCareer, id: string, opt: string, data: Record<string, string | number>): string {
  if (id === "foulnc" || id === "war") {
    const opp = w.fighters[String(data.opp)];
    if (!opp) return "";
    if (opt === "run") {
      fc.callout = { target: opp.id, until: w.day + 220, ok: true };
      if (f.promo) adjustRapport(w, f, f.promo, 1, "Wants the rematch");
      addNews(w, { kind: "booking", fighters: [f.id, opp.id], text: `${fullName(f)} and ${fullName(opp)} both want the rematch.` });
      return "Both sides want it. The matchmaker is already looking at dates.";
    }
    if (id === "war") {
      addPop(f, 1);
      addHeat(w, f, opp, -20);
      return `A hug in the cage, and a message after. Respect, and a fight people will rewatch for years.`;
    }
    return "On to someone new.";
  }
  if (id === "callout") {
    const t = w.fighters[String(data.caller)];
    if (!t) return "";
    if (opt === "laugh") {
      addPop(f, 1);
      return "A grin and a shrug for the cameras. Not every call gets an answer.";
    }
    if (opt === "accept") {
      if (t.div === f.div && t.promo === f.promo) fc.callout = { target: t.id, until: w.day + 200, ok: true };
      addHeat(w, f, t, 10, "Accepted a call-out in the cage");
      addPop(f, 2 * stageMul(f));
      addMoment(w, f, "callout", `Accepted ${t.surname}'s call-out on the spot.`, t.id);
      return t.div === f.div ? `"Any time." The matchmaker heard it, and so did everyone else.` : `"Any time." It's at another weight, so it needs the promotion to want it, but it's on the record.`;
    }
    addHeat(w, f, t, 40, "Fired back at a call-out");
    addPop(f, 3 * stageMul(f));
    if (t.div === f.div && t.promo === f.promo) fc.callout = { target: t.id, until: w.day + 260 };
    addMoment(w, f, "callout", `Fired back at ${t.surname} in the cage. It's personal now.`, t.id);
    return "It's personal now, and personal sells. When it happens, it'll be bigger for the wait.";
  }
  if (id === "friendbelt") {
    const ch = w.fighters[String(data.champ)];
    if (!ch) return "";
    if (opt === "never") {
      fc.passed = [...(fc.passed ?? []).filter((x) => x.opp !== ch.id), { opp: ch.id, promo: ch.promo ?? (f.promo as PromoId), until: w.day + 730 }];
      morale(f, fc, 3);
      addMoment(w, f, "life", `Won't fight ${ch.surname}, an old training partner and the champion.`, ch.id);
      return `Said in public: never against ${firstName(ch)}. The way to a belt goes around ${ch.surname}, or another weight.`;
    }
    fc.callout = { target: ch.id, until: w.day + 240 };
    if (opt === "fight") {
      addHeat(w, f, ch, 25, "The belt comes before the friendship");
      morale(f, fc, -3);
      return `${firstName(ch)} reads it and doesn't reply. The friendship is on hold; the title shot is the goal.`;
    }
    morale(f, fc, -1);
    return `${firstName(ch)} calls back: "Same. Business in there, beers after." If the rankings say so, it happens.`;
  }
  return "";
}

/** What the unexpected adds to a fighter's night: preparation and the weight cut. */
export function twistEdge(w: World, b: Bout, f: Fighter): { prep: number; cut: number } {
  const e = b.tw?.[sideOf(b, f)];
  const fc = w.career.fc[f.id];
  let prep = e?.prep ?? 0;
  // A fight dedicated to someone: more heart on the night.
  if (fc?.tw?.ded && f.ctrl) prep += 0.05;
  // A gym mate cornered: the favour comes back as the best rounds of the camp.
  const fav = fc?.tw?.fav;
  if (fav && fav.until > b.day && w.fighters[fav.who]?.gym === f.gym && f.ctrl) prep += 0.02;
  return { prep, cut: e?.cut ?? 0 };
}

/** How sharp the corner is on the night, as a share of the head coach's eye. */
export function twistCorner(w: World, b: Bout, side: Side): number {
  const f = w.fighters[b[side]];
  const fc = f ? w.career.fc[f.id] : undefined;
  return (b.tw?.[side]?.corner ?? 1) * ((fc?.tw?.rift ?? 0) > w.day ? 0.75 : 1);
}

/** Training growth this week: faster with an old rival in the room, slower with the head coach's nose out of joint. */
export function twistGrowth(w: World, fc: FighterCareer): number {
  const st = fc.tw;
  if (!st) return 1;
  return ((st.boost?.until ?? 0) > w.day ? 1.15 : 1) * ((st.rift ?? 0) > w.day ? 0.93 : 1);
}

/** The other side knows this fighter's habits: an ex-teammate, an old training partner, a coach who left. */
export function twistKnown(w: World, b: Bout, me: Fighter): boolean {
  const opp = b.a === me.id ? b.b : b.a;
  if (b.tw?.[b.a === me.id ? "b" : "a"]?.known) return true;
  return (w.career.fc[me.id]?.tw?.knows?.[opp] ?? 0) > w.day;
}

/** The scale: what a broken one adds to a reading, and a weight an opponent just couldn't make. */
export function twistScale(b: Bout, side: Side): { add: number; miss: boolean } {
  const e = b.tw?.[side];
  return { add: e?.scale ?? 0, miss: !!e?.miss };
}

/** The opponent's reading on a broken scale (or a weight they couldn't make), for the weigh-in. */
export function twistOppScale(w: World, rng: Rng, b: Bout, side: Side): { weight: number; miss: boolean } | undefined {
  const t = twistScale(b, side);
  if (!t.add && !t.miss) return undefined;
  const f = w.fighters[b[side]];
  const r = aiScale(rng, b, f);
  const limit = boutLimit(b) + weightAllowance(b);
  if (t.miss && !r.miss) return { weight: Math.round((limit + 0.4 + rng.next() * 2.5) * 10) / 10, miss: true };
  const weight = Math.round((r.weight + t.add) * 10) / 10;
  return { weight, miss: weight > limit };
}

/** For the checks: every event, and a way to make one now. */
export const TWIST_IDS = [...WEEK.map((d) => d.id), ...LIFE.map((d) => d.id)];

export function forceTwist(w: World, f: Fighter, id: string): Message | null {
  const fc = w.career.fc[f.id];
  if (!fc) return null;
  return withRng(w, (rng) => {
    const wd = WEEK_BY[id];
    if (wd) {
      const c = weekCtx(w, f, fc);
      if (!c || wd.weight(w, c) <= 0) return null;
      const made = wd.make(w, rng, c);
      return made ? ask(w, f, id, made) : null;
    }
    const ld = LIFE_BY[id];
    if (!ld) return null;
    const c = lifeCtx(w, f, fc);
    if (ld.weight(w, c) <= 0) return null;
    const made = ld.make(w, rng, c);
    return made ? ask(w, f, id, made) : null;
  });
}

