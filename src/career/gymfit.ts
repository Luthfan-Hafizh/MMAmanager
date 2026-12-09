// What a gym does for one fighter. The coaches set how fast each session teaches (training.ts);
// here they also set how far the work can go: elite coaching lifts the ceiling a little above the
// talent the fighter was born with. The room matters as much as the coaches: sparring every day
// with a champion, or with ranked fighters at or above your level, makes you better faster than
// a room of beginners. The chemistry with a gym grows over a year, and a move starts it again.
// The manager watches all of it, and says when the gym is holding the fighter back.

import { clamp, money } from "../core/util";
import { ageAt, fmtDate } from "../core/time";
import { ladderOf } from "../data/divisions";
import { ovrOf } from "../model/attributes";
import type { Fact, Fighter, Gym, Message, World } from "../model/types";
import { fullName, gymMembers, isChampion, rankOf, touch } from "../world/core";
import { outlookRoom } from "../world/development";
import { closeMessages, notify } from "./inbox";
import { gymOptions, isElite, joinGym, livesIn, settleDays, type GymOption } from "./moves";
import { oneOnOne } from "./staff";

/** The most the coaching and the room can add to a fighter's ceiling, in overall points. */
export const MAX_LIFT = 4;
/** Coaching above this average starts to lift the ceiling. */
const LIFT_FROM = 66;

export interface Partner {
  f: Fighter;
  /** Their overall against the fighter's. */
  gap: number;
  champ: boolean;
  ranked: boolean;
}

export interface GymFit {
  gym: Gym;
  /** The coaching the fighter gets there: the gym's coaches, or a private coach where better (plus the one-on-one). */
  coaching: number;
  /** The sparring partners near the fighter's weight, best first. */
  partners: Partner[];
  /** How good the room is for this fighter, 0 to about 6. */
  room: number;
  /** Training speed from the room and the chemistry (1 = an ordinary room, settled in). */
  speed: number;
  /** The ceiling's lift: from the coaching, from the room. */
  lift: { coach: number; room: number; total: number };
  /** Settled in, 0 to 1: a year at a gym. */
  chem: number;
}

/** A session's coach at a gym: the gym's own, or the fighter's private coach where better, with the extra a private coach brings. */
export function coachAt(w: World, f: Fighter, g: Gym | undefined, area: "head" | "striking" | "wrestling" | "grappling" | "sc"): number {
  let q = g ? (area === "head" ? g.coaches.head : g.coaches[area]) : 45;
  const own = area === "head" ? undefined : w.career.fc[f.id]?.team?.[area];
  if (own) q = Math.max(q, own) + oneOnOne(own);
  return Math.min(99, q);
}

/** The partners a fighter would spar with at a gym: the same sex, at the weight or one class either side. */
export function partnersAt(w: World, f: Fighter, gymId: string): Partner[] {
  const ladder = ladderOf(f.div);
  const i = ladder.indexOf(f.div);
  const me = ovrOf(f.attrs);
  return gymMembers(w, gymId)
    .filter((x) => x.id !== f.id && x.status === "active" && x.sex === f.sex && Math.abs(ladder.indexOf(x.div) - i) <= 1 && ladder.includes(x.div))
    .map((x) => ({ f: x, gap: ovrOf(x.attrs) - me, champ: isChampion(w, x), ranked: (x.promo === "ufc" || x.promo === "pfl" || x.promo === "one") && (rankOf(w, x) ?? 0) > 0 }))
    .sort((a, b) => Number(b.champ) - Number(a.champ) || b.gap - a.gap)
    .slice(0, 6);
}

/** How much a room of partners gives: a partner at your level or better counts most, a champion more. */
export function roomScore(ps: Partner[]): number {
  let s = 0;
  for (const p of ps) s += clamp((p.gap + 8) / 10, 0, 1.2) + (p.champ ? 0.6 : p.ranked ? 0.25 : 0);
  return Math.round(s * 100) / 100;
}

/** What a gym does for the fighter: now (the fighter's own gym), or if they moved there. */
export function gymFit(w: World, f: Fighter, gymId = f.gym): GymFit {
  const g = w.gyms[gymId];
  const fc = w.career.fc[f.id];
  const coaching = Math.round((coachAt(w, f, g, "head") * 2 + coachAt(w, f, g, "striking") + coachAt(w, f, g, "wrestling") + coachAt(w, f, g, "grappling") + coachAt(w, f, g, "sc")) / 6);
  const partners = g ? partnersAt(w, f, g.id) : [];
  const room = roomScore(partners);
  // A year to be settled in, longer abroad (career/moves.ts settleDays); a gym from before the
  // chemistry was counted is home already.
  const here = gymId === f.gym;
  const chem = here ? (fc?.gymSince === undefined ? 1 : clamp((w.day - fc.gymSince) / settleDays(w, f, g), 0, 1)) : 0;
  const speed = (0.94 + Math.min(room, 5) * 0.03) * (0.97 + 0.05 * chem);
  const coach = clamp((coaching - LIFT_FROM) / 7, 0, 2.5);
  const fromRoom = clamp(room * 0.3, 0, 1.5);
  return { gym: g, coaching, partners, room, speed, chem, lift: { coach: round1(coach), room: round1(fromRoom), total: round1(Math.min(MAX_LIFT, coach + fromRoom)) } };
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** The ceiling training works toward: the talent, and what the coaching and the room add to it. */
export function ceilingOf(w: World, f: Fighter, fit = gymFit(w, f)): number {
  return f.hid.pot + fit.lift.total;
}

/** What a move would change, for the gym browser and the manager's advice. */
export interface GymCompare {
  opt: GymOption;
  fit: GymFit;
  /** Training speed against now, as a share (0.12 = 12% faster). */
  growth: number;
  /** Ceiling against now, in overall points. */
  ceiling: number;
  /** The purse cut against now, in points. */
  fee: number;
}

/** The speed of a week's work at a gym, as training.ts weighs it: the coaching per session, the facilities, the room. */
function pace(fit: GymFit): number {
  const fac = fit.gym ? 0.8 + fit.gym.facilities / 250 : 0.9;
  return (0.55 + fit.coaching / 110) * fac * fit.speed;
}

export function compareGym(w: World, f: Fighter, opt: GymOption, now = gymFit(w, f)): GymCompare {
  const fit = gymFit(w, f, opt.g.id);
  return {
    opt,
    fit,
    growth: Math.round((pace(fit) / pace(now) - 1) * 100) / 100,
    ceiling: round1(fit.lift.total - now.lift.total),
    fee: opt.g.fee - (w.gyms[f.gym]?.fee ?? 0),
  };
}

/**
 * The best moves open to a fighter: gyms that would likely take them, they can pay for, and that
 * do more. None from an elite camp: nobody tells a fighter at one that the gym holds them back.
 */
export function betterGyms(w: World, f: Fighter, n = 3): GymCompare[] {
  if (isElite(w.gyms[f.gym])) return [];
  const now = gymFit(w, f);
  const cash = w.career.mode === "fighter" ? w.career.money : Infinity;
  return gymOptions(w, f)
    .filter((o) => o.chance >= 0.35 && o.cost <= cash)
    .map((o) => compareGym(w, f, o, now))
    // Only a clear step up is worth the move: a year of chemistry is lost. Abroad it has to be
    // clearer still: the weeks of settling in, the homesickness, a year and a half to feel at home.
    // A fighter already living abroad changes rooms in that country like one at home.
    .filter((c) => (c.opt.g.country === f.country || c.opt.g.country === livesIn(w, f) ? c.growth >= 0.15 || c.ceiling >= 2 : c.growth >= 0.25 || c.ceiling >= 2.5))
    .sort((a, b) => score(b) - score(a))
    .slice(0, n);
}

/** How the manager ranks a move: the speed and the ceiling, less the cost of living a long way from home. */
function score(c: GymCompare): number {
  return c.growth * 10 + c.ceiling - (c.opt.settle - 4) * 0.25;
}

/** How long a manager waits before saying it again. */
const ADVICE_EVERY = 365;
/** After a move the manager leaves the new gym alone this long: the chemistry takes a year to build. */
const SETTLE = 540;

/**
 * Monthly: the manager looks at the gym. A fighter with growing left to do, in a room that holds
 * them back, hears about the gyms that would do more, and can move from the message.
 */
export function gymAdviceMonthly(w: World): void {
  // A new career gets a few months in its first gym before the manager judges it.
  if (w.day - w.start < 120) return;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active" || f.amateur) continue;
    if (fc.gymAdvice !== undefined && w.day - fc.gymAdvice < ADVICE_EVERY) continue;
    if (fc.adapt) continue;
    if (fc.gymSince !== undefined && w.day - fc.gymSince < SETTLE) continue;
    // Only while there is still something to build.
    if (outlookRoom(f, w.day) < 1.5 && ageAt(f.birth, w.day) > 29) continue;
    const b = f.booked ? w.bouts[f.booked] : null;
    if (b && b.status === "booked" && b.day - w.day < 35) continue;
    const best = betterGyms(w, f);
    if (!best.length) continue;
    fc.gymAdvice = w.day;
    adviseGym(w, f, best);
  }
}

function adviseGym(w: World, f: Fighter, best: GymCompare[]): Message {
  const fc = w.career.fc[f.id];
  const now = gymFit(w, f);
  const g = w.gyms[f.gym];
  const team = w.career.mode === "fighter" && !fc?.manager;
  const manager = w.career.mode === "manager" ? (w.career.agency?.name ?? "The agency") : fc?.manager ? (fc.manager.person ?? fc.manager.name) : "Your team";
  const I = team ? "We" : "I";
  const you = w.career.mode === "manager" ? fullName(f) : "you";
  const pct = (v: number) => `${v >= 0 ? "+" : ""}${Math.round(v * 100)}%`;
  const why: string[] = [];
  if (now.coaching < 66) why.push(`the coaching averages ${now.coaching}`);
  if (now.room < 2) why.push(now.partners.length ? `nobody in the room pushes ${w.career.mode === "manager" ? f.first : "you"} at ${f.div === now.partners[0]?.f.div ? "the weight" : "this level"}` : "there's nobody to spar with at the weight");
  const top = best[0];
  const lines = best.map((c) => `${c.opt.g.name} (${c.opt.g.city || c.opt.g.country}): training ${pct(c.growth)}, ceiling ${c.ceiling >= 0 ? "+" : ""}${c.ceiling}${c.fit.partners.some((p) => p.champ) ? ", a champion in the room" : c.fit.partners.length ? `, ${c.fit.partners.length} partners near the weight` : ""}, ${money(c.opt.cost)} to move, ${c.opt.g.fee}% of purses${c.opt.g.country !== f.country ? `, abroad (${c.opt.settle} weeks to settle in)` : ""}, ${Math.round(c.opt.chance * 100)}% they say yes`);
  const facts: Fact[] = [
    { k: "Now", v: `${g?.name ?? "No gym"}: coaching ${now.coaching}, ${now.partners.length} partners near the weight` },
    { k: "Best move", v: `${top.opt.g.name}: training ${pct(top.growth)}, ceiling ${top.ceiling >= 0 ? "+" : ""}${top.ceiling}`, tone: "good" },
  ];
  return notify(w, {
    kind: "training",
    fighter: f.id,
    from: manager,
    subject: `${g?.name ?? "The gym"} is holding ${w.career.mode === "manager" ? f.surname : "you"} back`,
    body: `${I}'ve been looking at where ${you} train${w.career.mode === "manager" ? "s" : ""}. ${why.length ? `At ${g?.name ?? "the gym"} ${why.join(", and ")}. ` : ""}There's more to get out of ${w.career.mode === "manager" ? "this talent" : "your talent"} somewhere else:\n\n${lines.join("\n")}\n\nThe gym decides, not ${team ? "us" : "me"}: the good rooms turn down plenty who ask, and a no stands for six months. A move costs a few weeks of settling in, longer abroad, and the chemistry with a gym takes a year to build again, so it should be the right one. Or stay, and ${team ? "we'll" : "I'll"} leave it for a year.`,
    facts,
    ref: `gym:${w.day}`,
    actions: [
      ...best.slice(0, 2).map((c, i) => ({ id: `gym:join:${c.opt.g.id}`, label: `Ask ${c.opt.g.name}`, primary: i === 0 })),
      { id: "gym:stay", label: `Stay at ${g?.name ?? "the gym"}` },
    ],
  });
}

/** The answer to the manager's advice. */
export function answerGym(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  if (!f) return "";
  if (action === "gym:stay") {
    if (m.ref) closeMessages(w, m.ref, "Stayed");
    touch(w);
    return `${f.surname} stays at ${w.gyms[f.gym]?.name ?? "the gym"}.`;
  }
  const id = action.slice("gym:join:".length);
  const r = joinGym(w, f, id);
  // A no from one room: the others are on the Training page, under Gym.
  return r.includes("passed") ? `${r} The other gyms are on the Training page, under Gym.` : r;
}

/** For the gym page: the ceiling and the room in a line. */
export function fitText(w: World, f: Fighter, fit = gymFit(w, f)): string {
  const parts: string[] = [];
  parts.push(fit.lift.total > 0 ? `Ceiling +${fit.lift.total} (coaching +${fit.lift.coach}, room +${fit.lift.room})` : "No lift to the ceiling: the coaching and the room are ordinary");
  parts.push(`training ${fit.speed >= 1 ? "+" : ""}${Math.round((fit.speed - 1) * 100)}% from the room${fit.chem < 1 ? ` (settled in ${Math.round(fit.chem * 100)}%, since ${fmtDate(w.career.fc[f.id]?.gymSince ?? w.day)})` : ""}`);
  return parts.join(" · ");
}
