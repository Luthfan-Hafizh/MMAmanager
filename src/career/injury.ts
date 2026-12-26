// Injuries in a career: what the doctor says, and the decisions that follow.
// Hurt in camp, a fighter can fight through it (if it's the kind that can be
// fought through, and nearly healed), ask the promotion to postpone (it moves
// most main events, about half the rest), or pull out. One that heals in time
// but eats the camp, a concussion above all, can be asked about too: there a no
// leaves the fight where it is. A champion facing
// months out decides whether to keep the belt, and the promotion makes an
// interim title, or to vacate it, with a title shot waiting when fit.

import type { Rng } from "../core/rng";
import { fmtDate } from "../core/time";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, The } from "../data/promotions";
import { defOf, hurtOnNight, makeInjury, SEVERITY_TEXT, type InjuryDef } from "../data/injuries";
import type { Bout, Fact, Fighter, Injury, Message, MMAEvent, World } from "../model/types";
import { addNews, beltsOf, beltsText, fullName, isChampion, signedFight } from "../world/core";
import { orderCard, withdraw } from "../world/matchmaking";
import { setOdds } from "../world/odds";
import { vacate } from "../world/titles";
import { homeLeft } from "./homenight";
import { notify } from "./inbox";
import { adjustRapport } from "./promoter";
import { plural, withA, chanceOf } from "../core/util";
import { piLine } from "./rehab";
import { tripMoved } from "./trip";
import { beltCard, sameLevel } from "../world/oneseries";

/** "Torn ACL" in a sentence: "torn ACL". */
export function lc(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** An injury somebody has: "a torn ACL", "an orbital fracture", "bruised ribs". */
export function aHurt(name: string): string {
  return /ribs$/i.test(name) ? lc(name) : withA(lc(name));
}

function weeksOf(days: number): string {
  const wk = Math.max(0, Math.round(days / 7));
  if (wk >= 9) {
    const mo = Math.round(days / 30.4);
    return `${mo} month${mo === 1 ? "" : "s"}`;
  }
  return `${wk || 1} week${wk === 1 || wk === 0 ? "" : "s"}`;
}

/** The doctor's facts about an injury. */
export function injuryFacts(w: World, inj: Injury): Fact[] {
  const d = defOf(inj);
  const left = inj.until - w.day;
  return [
    { k: "Injury", v: inj.name + (inj.aggravated ? " (made worse)" : "") },
    { k: "Severity", v: `${SEVERITY_TEXT[d.sev]}${inj.surgery ? ", needs surgery" : ""}`, tone: d.sev >= 3 ? "bad" : d.sev === 2 ? "warn" : undefined },
    { k: "Treatment", v: d.treat },
    { k: "Fight-ready", v: `${fmtDate(inj.until)} (${weeksOf(left)})`, tone: left > 112 ? "bad" : left > 42 ? "warn" : undefined },
    { k: "Training meanwhile", v: `${d.limits} About ${Math.round(d.train * 100)}% of a normal week counts.` },
  ];
}

export const AREA_TEXT: Record<string, string> = {
  hand: "the hands: punching power and the boxing",
  knee: "the knee: kicks, footwork and wrestling",
  leg: "the legs: kicks, movement and takedowns",
  shoulder: "the shoulder: wrestling, grappling and the jab",
  arm: "the arm: grappling and clinch work",
  body: "the body: cardio, strength and toughness",
  back: "the back: strength, cardio and wrestling",
  head: "the head: the chin and composure",
};

/**
 * Healed in time, but at the camp's expense: a concussion whenever it comes, a fortnight or less
 * of full training left, or anything moderate with under four weeks left after it.
 */
function eatsTheCamp(inj: Injury, bout: Bout): boolean {
  const clear = bout.day - inj.until;
  return inj.id === "concussion" || clear < 14 || (defOf(inj).sev >= 2 && clear < 28);
}

/** A player's fighter is hurt: tell them everything, and ask what needs asking. */
export function playerInjured(w: World, rng: Rng, f: Fighter, def: InjuryDef, from: Injury["from"], where = "in training"): Injury {
  const inj = makeInjury(rng, def, w.day, from);
  if (f.injury && f.injury.until > inj.until) {
    // Already out longer with something else: this only adds to it.
    f.injury.until += Math.round((inj.until - w.day) * 0.3);
    const how = `You picked up ${aHurt(def.name)}${/ in sparring$/.test(def.name) && where === "in training" ? "" : ` ${where}`} on top of the ${lc(f.injury.name)}.`;
    const next = signedFight(w, f);
    // The night may be out of reach now, whatever was decided about the first one.
    if (next && f.injury.until > next.day - 3) {
      for (const m of w.inbox) if (m.kind === "injury" && m.ref === next.id && m.needs && !m.done) m.done = "Overtaken by a second injury.";
      askHurt(w, rng, f, next, `Another setback: ${lc(def.name)}`, how);
    } else notify(w, { kind: "injury", fighter: f.id, from: "Team doctor", subject: `Another setback: ${lc(def.name)}`, body: `${how} Fight-ready now ${fmtDate(f.injury.until)}.`, facts: injuryFacts(w, f.injury) });
    return f.injury;
  }
  f.injury = inj;
  const facts = injuryFacts(w, inj);
  const bout = signedFight(w, f);
  // "Concussion in sparring" says where by itself.
  if (/ in sparring$/.test(def.name) && where === "in training") where = "";
  const hurtIt = `${aHurt(def.name)}${where ? ` ${where}` : ""}`;
  if (bout && inj.until > bout.day - 3) {
    askHurt(w, rng, f, bout, `Hurt in camp: ${lc(def.name)}`, `You suffered ${hurtIt}, ${plural(bout.day - w.day, "day")} before ${w.events[bout.ev]?.name}. ${def.treat}`, piLine(w, f));
  } else if (bout && eatsTheCamp(inj, bout)) {
    const ev = w.events[bout.ev];
    const days = bout.day - w.day;
    const clear = bout.day - inj.until;
    const later = laterDate(w, bout, inj.until);
    const head = inj.id === "concussion";
    const actions = [{ id: "camp-on", label: "Carry on with the camp", primary: !later || (!head && clear >= 21), hint: clear < 7 ? "No full training before the fight: less sharp on the night." : `${plural(Math.max(1, Math.round(clear / 7)), "week")} of full training before the fight: less sharp on the night.` }];
    const ask = later ? [{ id: "camp-later", label: "Ask to postpone", primary: head || clear < 21, hint: `${chanceOf(laterChance(w, bout, inj))} of ${later.name}, ${fmtDate(later.day)}${ev?.home === f.id ? `, in ${later.city} and not at home` : ""}. A no changes nothing.` }] : [];
    notify(w, {
      kind: "injury",
      fighter: f.id,
      ref: bout.id,
      from: "Team doctor",
      subject: `Injury in camp: ${lc(def.name)}`,
      body: `You picked up ${hurtIt}, ${plural(days, "day")} before ${ev?.name}. ${def.treat} ${def.limits} It should heal ${plural(clear, "day")} before the fight, so the fight can stand, on what's left of the camp. ${head ? "A head injury isn't one to rush: the commission wants a doctor's clearance, and nobody will think less of you for asking for time. " : ""}${later ? "You can carry on, ask the promotion for a later date (a no leaves the fight where it is), or pull out." : "There's no later card to ask for: carry on, or pull out."}${piLine(w, f)}`,
      facts: [
        ...facts,
        { k: "Fight night", v: `${ev?.name}, ${fmtDate(bout.day)} (${plural(days, "day")})` },
        ...(later ? [] : [{ k: "Postponing", v: "There's no later card to move it to" }]),
      ],
      needs: true,
      actions: [...actions, ...ask, { id: "pull-out", label: "Pull out", primary: false, danger: true, hint: PULL_OUT }],
    });
  } else if (bout) {
    notify(w, {
      kind: "injury",
      fighter: f.id,
      from: "Team doctor",
      subject: `Injury in camp: ${lc(def.name)}`,
      body: `You picked up ${hurtIt}. It will heal ${Math.round((bout.day - inj.until) / 7) || 1} week${Math.round((bout.day - inj.until) / 7) === 1 ? "" : "s"} before the fight; the camp loses some work.${piLine(w, f)}`,
      facts,
    });
  } else {
    notify(w, { kind: "injury", fighter: f.id, from: "Team doctor", subject: `Injury: ${lc(def.name)}`, body: `You picked up ${hurtIt}. ${def.treat}${piLine(w, f)}`, facts });
  }
  if (inj.until - w.day >= LONG_OUT && isChampion(w, f)) champDecision(w, f, inj);
  return inj;
}

/** Out this many days, there's no later card to ask for, and a champion's belt comes into it. */
const LONG_OUT = 110;

/**
 * A fight the injury won't be healed for: through it, a later date, or out of it. `how` opens the
 * letter: what happened, or what another look found. Where there's nothing left to choose the fight
 * is off, there and then.
 */
function askHurt(w: World, rng: Rng, f: Fighter, bout: Bout, subject: string, how: string, after = ""): Message {
  const inj = f.injury!;
  const def = defOf(inj);
  const fc = w.career.fc[f.id];
  const ev = w.events[bout.ev];
  const days = bout.day - w.day;
  const late = inj.until - bout.day;
  const canFight = def.fightable !== undefined && late <= 21;
  const canPostpone = late <= 84 && inj.until - w.day < LONG_OUT;
  const facts = injuryFacts(w, inj);
  if (!canFight && !canPostpone) {
    const m = notify(w, {
      kind: "injury",
      fighter: f.id,
      from: "Team doctor",
      subject: `Out of the fight: ${lc(inj.name)}`,
      body: `${how} There's no fighting on this and no point asking to postpone: the fight is off, and the promotion will find your opponent someone else.${after}`,
      facts: [...facts, { k: "The fight", v: `Off: ${ev?.name}, ${fmtDate(bout.day)}`, tone: "bad" }],
    });
    withdraw(w, rng, bout, f.id, lc(inj.name));
    if (fc) fc.camp = null;
    return m;
  }
  const hurt = hurtOnNight(inj, bout.day);
  const actions = [];
  if (canFight) actions.push({ id: "fight-hurt", label: "Fight through it", primary: true, hint: hurt > 0 ? `On the night, about ${Math.round(hurt * 22)}% down in ${AREA_TEXT[inj.area] ?? "the injured area"}. It may get worse.` : "Healed by then; only the camp suffers." });
  if (canPostpone) actions.push({ id: "postpone", label: "Ask to postpone", primary: !canFight, hint: laterDate(w, bout, inj.until) ? `${chanceOf(moveChance(w, bout))} of a later card; otherwise the fight is off.${ev?.home === f.id ? ` The night in ${ev.city} isn't moved with it.` : ""}` : "No later card fits: the fight will most likely be off." });
  actions.push({ id: "pull-out", label: "Pull out", danger: true, hint: PULL_OUT });
  const night = late === 0 ? "be healed just in time for fight night, though the camp suffers" : late < 0 ? `be healed ${plural(-late, "day")} before fight night, though the camp suffers` : `still be ${weeksOf(late)} from fit on fight night`;
  return notify(w, {
    kind: "injury",
    fighter: f.id,
    ref: bout.id,
    from: "Team doctor",
    subject,
    body: `${how} You'd ${night}. ${canFight ? "You can fight through it, " : ""}${canPostpone ? `${canFight ? "ask" : "Ask"} the promotion to move the fight to a later date, ` : ""}or pull out.${after}`,
    facts: [
      ...facts,
      { k: "Fight night", v: `${ev?.name}, ${fmtDate(bout.day)} (${plural(days, "day")})` },
      ...(canFight ? [] : [{ k: "Fighting on it", v: "The doctors won't clear it", tone: "bad" as const }]),
      ...(canPostpone ? [] : [{ k: "Postponing", v: "Out too long for that", tone: "bad" as const }]),
    ],
    needs: true,
    actions,
  });
}

/**
 * Hurt, and fighting anyway: the same question once more, as it stands today. The player asks it
 * from the camp page, and the doctors ask it themselves in fight week. Returns the message with the
 * question in it, or null when the night isn't in doubt.
 */
export function lookAgain(w: World, rng: Rng, f: Fighter): Message | null {
  const b = signedFight(w, f);
  const inj = f.injury;
  if (!b || !inj || inj.until <= b.day) return null;
  const open = w.inbox.find((m) => m.kind === "injury" && m.ref === b.id && m.needs && !m.done);
  if (open) return open;
  return askHurt(w, rng, f, b, `Still hurt: ${lc(inj.name)}`, `I've had another look at the ${lc(inj.name)}, ${plural(b.day - w.day, "day")} before ${w.events[b.ev]?.name ?? "the fight"}.`);
}

/** Fight week with an injury: the doctors look at it once more, unless they've just been. */
export function fightWeekLook(w: World, rng: Rng, f: Fighter): void {
  const b = signedFight(w, f);
  if (!b || b.day - w.day !== 5 || w.inbox.some((m) => m.kind === "injury" && m.ref === b.id && w.day - m.day < 9)) return;
  lookAgain(w, rng, f);
}

/** A champion out for months: keep the belt, or vacate it. */
function champDecision(w: World, f: Fighter, inj: Injury): void {
  if (!f.promo) return;
  const p = PROMOTIONS[f.promo];
  const months = Math.round((inj.until - w.day) / 30.4);
  notify(w, {
    kind: "injury",
    fighter: f.id,
    ref: `belt:${f.promo}:${f.div}`,
    from: `${p.short} matchmaker`,
    subject: "The belt: keep it, or vacate?",
    body: `You're out until about ${fmtDate(inj.until)}, ${plural(months, "month")}. ${The(p.id)} needs to know what happens to the ${DIVISIONS[f.div].name.toLowerCase()} title. Keep it, and the promotion makes an interim title fight between the contenders; when you're fit, you face the interim champion to unify the belts. Vacate it, and the belt goes to a fight for the vacant title; you'll be first in line for a title shot when you're back.`,
    facts: [
      { k: "Out", v: `${plural(months, "month")}, to ${fmtDate(inj.until)}`, tone: "bad" },
      { k: "History", v: "Champions have done both: some held the belt through a year out, others gave it up rather than wait." },
    ],
    needs: true,
    actions: [
      { id: "hold", label: "Keep the belt", primary: true, hint: "An interim title is fought meanwhile; the first fight back unifies the belts." },
      { id: "vacate", label: "Vacate the belt", danger: true, hint: "Two contenders fight for it, and you're first in line when you're fit." },
    ],
  });
}

/** What pulling out hurt comes to: the same line wherever it's offered. */
const PULL_OUT = "The fight is off, and the opponent gets somebody else. The matchmaker minds a little.";

/** The answers to the injury decisions. */
export function answerInjury(w: World, rng: Rng, f: Fighter, action: string, ref?: string): string {
  const fc = w.career.fc[f.id];
  if (action === "hold" || action === "vacate") {
    const [, promo] = (ref ?? "").split(":");
    if (!f.promo || f.promo !== promo || w.promos[f.promo].champs[f.div] !== f.id) return "The belt is no longer yours to keep.";
    const p = PROMOTIONS[f.promo];
    if (action === "hold") {
      if (fc) fc.hold = { promo: f.promo, div: f.div, since: w.day };
      addNews(w, { kind: "title", promo: f.promo, fighters: [f.id], big: p.tier === "major" || p.tier === "league", text: `${fullName(f)} keeps the ${p.short} ${DIVISIONS[f.div].name.toLowerCase()} title while injured; an interim title will be fought.` });
      return "You keep the belt. The promotion will make an interim title fight.";
    }
    // A champion of two weights is out at both.
    const belts = beltsOf(w, f).length > 1 ? beltsText(w, f) : `${DIVISIONS[f.div].name.toLowerCase()} title`;
    vacate(w, f, "injury");
    if (fc) fc.promise = { promo: f.promo, div: f.div, until: w.day + 540 };
    addNews(w, { kind: "title", promo: f.promo, fighters: [f.id], big: p.tier === "major" || p.tier === "league", text: `${fullName(f)} vacates the ${p.short} ${belts} through injury.` });
    return `The ${belts} ${/titles$/.test(belts) ? "are" : "is"} vacant. You're first in line for a title shot at ${DIVISIONS[f.div].name.toLowerCase()} when you're fit.`;
  }
  const b = ref ? w.bouts[ref] : undefined;
  if (!b || b.status !== "booked") return "That fight is no longer on.";
  if (action === "pull-out") {
    // Hurt is hurt, but a hole in the card still costs the matchmaker a little.
    adjustRapport(w, f, b.promo, -2, `Pulled out of the ${w.fighters[b.a === f.id ? b.b : b.a]?.surname ?? ""} fight hurt`.replace("the  fight", "a fight"));
    withdraw(w, rng, b, f.id, lc(f.injury?.name ?? "injury"));
    if (fc) fc.camp = null;
    return "Pulled out of the fight. The promotion will find your opponent someone else.";
  }
  if (action === "postpone") return postponeBout(w, rng, b, f);
  if (action === "camp-later") return askLater(w, rng, b, f);
  if (action === "camp-on") return "The camp goes on: light work until the doctors clear you, then everything that's left.";
  return b.day - w.day > 9 ? "Fighting through it. The doctors will look at it again in fight week." : "Fighting through it. The doctors have had their say, and they'll be at the cage.";
}

const isTitle = (b: Bout) => b.kind === "title" || b.kind === "interim" || b.kind === "vacant";

/** The first later card that fits: three weeks after healing at least; a UFC title fight goes on a numbered card. */
function laterDate(w: World, b: Bout, heal: number): MMAEvent | undefined {
  const day = w.events[b.ev]?.day ?? w.day;
  return w.upcoming
    .map((id) => w.events[id])
    .filter((e) => e && e.promo === b.promo && e.status !== "done" && e.id !== b.ev && e.day > day && e.day >= heal + 21 && e.day <= Math.max(heal + 70, day + 120) && !(isTitle(b) && !beltCard(e)) && sameLevel(w.events[b.ev], e))
    .sort((x, y) => x.day - y.day)[0];
}

/** How often the promotion moves a fight: most title fights and main events, about half the rest. */
function moveChance(w: World, b: Bout): number {
  const ev = w.events[b.ev];
  const main = ev ? ev.bouts.filter((id) => w.bouts[id]?.status === "booked").sort((x, y) => w.bouts[x].order - w.bouts[y].order).slice(0, 2).includes(b.id) : false;
  return isTitle(b) ? 0.9 : main ? 0.75 : b.kind === "eliminator" ? 0.7 : 0.5;
}

/** The same question with the fight still on: more often yes for a head injury, the one a commission asks about. */
function laterChance(w: World, b: Bout, inj: Injury | null | undefined): number {
  return Math.min(0.95, moveChance(w, b) + (inj?.id === "concussion" ? 0.15 : 0));
}

/** Ask for a later date with the fight still on: a yes moves it, a no changes nothing. */
function askLater(w: World, rng: Rng, b: Bout, f: Fighter): string {
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const ev = w.events[b.ev];
  const target = laterDate(w, b, f.injury?.until ?? w.day);
  if (ev && target && !opp.ctrl && rng.chance(laterChance(w, b, f.injury))) return moveTo(w, b, f, target);
  const p = PROMOTIONS[b.promo];
  const days = b.day - w.day;
  notify(w, {
    kind: "injury",
    fighter: f.id,
    ref: b.id,
    from: `${p.short} matchmaker`,
    subject: "No later date: the fight stands",
    body: `${The(p.id)} can't move it: ${opp.surname} is ready and ${ev?.name} is sold on the fight. It stays on ${fmtDate(b.day)}, ${plural(days, "day")} away, and nobody holds the question against you. Fight on the camp you get, or pull out.`,
    facts: [
      { k: "Fit by", v: fmtDate(f.injury?.until ?? w.day) },
      { k: "Fight night", v: `${ev?.name}, ${fmtDate(b.day)}` },
    ],
    needs: true,
    actions: [
      { id: "camp-on", label: "Carry on with the camp", primary: true, hint: "The fight stands, on the camp that's left." },
      { id: "pull-out", label: "Pull out", danger: true, hint: PULL_OUT },
    ],
  });
  return "The promotion can't move it. The fight stands where it is.";
}

/** Ask the promotion to move the fight to a later card. */
export function postponeBout(w: World, rng: Rng, b: Bout, f: Fighter): string {
  const ev = w.events[b.ev];
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const heal = f.injury?.until ?? w.day;
  const target = laterDate(w, b, heal);
  const fc = w.career.fc[f.id];
  const p = PROMOTIONS[b.promo];
  if (ev && target && !opp.ctrl && rng.chance(moveChance(w, b))) return moveTo(w, b, f, target);
  withdraw(w, rng, b, f.id, lc(f.injury?.name ?? "injury"));
  if (fc) fc.camp = null;
  notify(w, {
    kind: "camp",
    fighter: f.id,
    from: `${p.short} matchmaker`,
    subject: "No postponement: the card goes on",
    body: `${The(p.id)} couldn't move the fight${target ? "" : ": there's no card at the right time"}. ${fullName(opp)} will fight someone else on ${fmtDate(ev?.day ?? w.day)}; the matchmaker will be in touch when you're fit.`,
    facts: [{ k: "Fit by", v: fmtDate(heal) }],
  });
  return "The promotion couldn't move the fight. You're out of it.";
}

/** The fight moves to a later card, and the camp with it. */
function moveTo(w: World, b: Bout, f: Fighter, target: MMAEvent): string {
  const ev = w.events[b.ev];
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const heal = f.injury?.until ?? w.day;
  const title = isTitle(b);
  const p = PROMOTIONS[b.promo];
  const from = ev.day;
  const sold = ev.name;
  const rounds = b.rounds;
  // Top of the bill on the old card says nothing about the new one.
  b.headline = undefined;
  const home = homeLeft(w, f, b, ev, target);
  ev.bouts = ev.bouts.filter((x) => x !== b.id);
  target.bouts.push(b.id);
  b.ev = target.id;
  b.day = target.day;
  tripMoved(w, b);
  // Far enough off, the camp starts over when it's six weeks out, and says so (career/camp.ts campDaily).
  const camp = w.career.fc[f.id]?.camp;
  if (camp && camp.bout === b.id && target.day - w.day > 42) camp.opened = undefined;
  setOdds(w, b);
  orderCard(w, ev);
  orderCard(w, target);
  if (p.tier === "major" || p.tier === "league" || title) addNews(w, { kind: "booking", promo: b.promo, ev: target.id, fighters: [f.id, opp.id], text: `${fullName(f)} vs. ${fullName(opp)} moves from ${sold} to ${target.name} after ${fullName(f)}'s ${lc(f.injury?.name ?? "injury")}.` });
  notify(w, {
    kind: "camp",
    fighter: f.id,
    ref: b.id,
    from: `${p.short} matchmaker`,
    subject: `Postponed: ${opp.surname} on ${fmtDate(target.day)}`,
    body: `${The(p.id)} has moved the fight. ${fullName(opp)} agreed to wait: it's now at ${target.name} on ${fmtDate(target.day)}.${home} Heal first, then build the camp back up.`,
    facts: [
      { k: "Was", v: `${sold}, ${fmtDate(from)}` },
      { k: "Now", v: `${target.name}, ${fmtDate(target.day)}`, tone: "good" },
      ...(b.rounds !== rounds ? [{ k: "Rounds", v: `${b.rounds}, not ${rounds}: ${b.order === 0 ? "it's the main event there" : "it isn't the main event there"}` }] : []),
      { k: "Fit by", v: fmtDate(heal) },
      { k: "Camp after healing", v: plural(Math.round((target.day - heal) / 7), "week") },
    ],
  });
  return `Postponed to ${target.name}, ${fmtDate(target.day)}.`;
}

/** The day the injury heals: a vacated champion gets the promised title shot. */
export function injuryHealed(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc) return;
  if (fc.hold) fc.hold = undefined;
  const pr = fc.promise;
  if (pr && pr.until >= w.day && f.promo === pr.promo && f.div === pr.div) {
    const ps = w.promos[pr.promo];
    if (ps.champs[pr.div] && ps.champs[pr.div] !== f.id) {
      ps.contender[pr.div] = f.id;
      notify(w, { kind: "info", fighter: f.id, from: `${PROMOTIONS[pr.promo].short} matchmaker`, subject: "First in line for the title", body: `You're fit again. As promised when the belt was vacated, the next title fight is yours: expect the offer when the next card is made.` });
    }
  }
  fc.promise = undefined;
}

export { defOf, hurtOnNight };
