// The day-by-day loop. Continue moves the calendar until something needs the
// player: a decision in the inbox, a fight night, or the end of the week.

import { staffWeekly } from "../career/staff";
import { bumpTech, LEVEL_GIVES } from "../career/techniques";
import { coachWeek } from "../career/coachweek";
import { refreshMarket } from "../career/people";
import { moveLines } from "../world/odds";
import { arcMonthly } from "../world/arc";
import { testingMonthly } from "../world/testing";
import { storiesMonthly } from "../world/stories";
import { gymMonthly, investMonthly } from "../career/business";
import { awardsMonthly } from "../world/awards";
import { Rng, hashString, mix } from "../core/rng";
import { isFirstOfMonth, isMonday, ymd } from "../core/time";
import { moraleDay } from "../career/trust";
import { fillGyms } from "../world/gymfill";
import { leaveInstitutes } from "../world/create";
import { chaptersWeekly, yearInReview } from "../career/chapters";
import { PROMOTIONS, PROMO_IDS, namesOn } from "../data/promotions";
import { ovr } from "../model/attributes";
import type { Bout, MMAEvent, World } from "../model/types";
import { techIs, TECHNIQUES, type TechId } from "../data/techniques";
import { ensureSchedule, eventsOn } from "../world/calendar";
import { touch, withRng } from "../world/core";
import { monthlyDevelopmentSteps } from "../world/development";
import { comebacks, monthlyMarket } from "../world/market";
import { bookingPass, campInjuries, fillGaps, freeBout } from "../world/matchmaking";
import { applyResult, fightInputFor, runEvent, runEventSteps } from "../world/results";
import { updateP4P, updateRankings } from "../world/rankings";
import { simulate, type FightOutcome } from "../engine/sim";
import { campDaily, campWeek, fightEve } from "../career/camp";
import { blocking, notify } from "../career/inbox";
import { closeInvitations } from "../career/actions";
import { monthlyMoney } from "../career/money";
import { bankMonthly } from "../career/bank";
import { careerInterest, expireOffers, startSignedDeals, trialDeals } from "../career/offers";
import { weightAskDaily } from "../career/moves";
import { tripDaily } from "../career/trip";
import { homeNightDaily } from "../career/homenight";
import { planName, trainingWeek } from "../career/training";
import { rankAchievements } from "../career/achievements";
import { monthlySponsors, weeklySponsors } from "../career/sponsors";
import { monthlyAgency } from "../career/agency";
import { homeWeekly, talksDaily } from "../story/engine";
import { gymMood } from "../story/standing";
import { fightWeekDaily } from "../career/fightweek";
import { pressDaily } from "../career/media";
import { lifeAfterEvent, lifeWeekly } from "../career/life";
import { followWeekly } from "../career/eventstory";
import { twistGrowth, twistsDaily } from "../career/twists";
import { weatherDaily } from "../career/weather";
import { officialsDaily } from "../world/officials";
import { pressbookDaily } from "../career/pressbook";
import { boothDaily } from "../career/booth";
import { coolHeat } from "../career/rivals";
import { driftRapport } from "../career/promoter";
import { walkMonthly } from "../career/moves";
import { gymAdviceMonthly } from "../career/gymfit";
import { hofDaily, legacyMonthly } from "../world/legacy";
import { aiDoubleChampsMonthly, idleChampMonthly, secondBeltMonthly } from "../career/superfight";
import { incidentsMonthly } from "../world/incidents";
import { surprisesMonthly } from "../world/surprises";
import { aiWeightMonthly } from "../career/moves";
import { retirementTalk } from "../career/retire";
import { clientEndDaily, clientEndMonthly } from "../career/clientend";
import { farewellAfterNight, farewellDaily } from "../career/farewell";
import { fightWeekLook, injuryHealed, playerInjured } from "../career/injury";
import { bmfMonthly, stripMonthly } from "../world/belts";
import { pruneReports } from "../world/report";
import { INJURY } from "../data/injuries";
import { FIGHT_STYLES, masteryName } from "../data/fightstyles";
import { updateLongevity } from "../world/bodyclock";
import { lowerStart, clamp, plural } from "../core/util";
import { guard, guardSteps } from "../core/faults";
import { drain, type Steps } from "../core/steps";
import { rtuDaily } from "../world/roadtoufc";
import { gpDaily } from "../world/grandprix";
import { specialCardsMonthly } from "../world/specialcards";
import { circleMonthly } from "../career/circle";
import { reignDaily } from "../career/reign";
import { ordersDaily } from "../career/orders";
import { runHabits } from "../career/routine";
import { cwaDaily, taxReturns } from "../career/accountant";
import { syncAgeing } from "../career/difficulty";
import { grindFatigue, grindMonthly, lostSlots, ticketsDaily } from "../career/grind";
import { arcWeekly } from "../career/arc";
import { brandDaily, brandMonthlyAll } from "../career/brand";
import { challengeDaily, modesMonthly } from "../career/modes";
import { historyMonthly } from "../world/history";
import { champsDaily } from "../world/championships";
import { updateAmRanks } from "../world/amateur";
import { monthlyNeeds } from "../world/needs";
import { monthlyAgencies } from "../world/agencies";
import { monthlyPromises } from "../career/promises";
import { ifwMonthly } from "../career/ifw";
import { shiftsMonthly } from "../world/shifts";
import { jobMonthly } from "../career/job";
import { xsportDaily, xsportMonthly } from "../career/xsport";
import { rebrandDaily } from "../world/rebrand";
import { noContest } from "../engine/quick";

export interface Stop {
  kind: "decision" | "fight" | "week" | "message" | "retired";
  text: string;
  ref?: string;
}

function heal(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f) continue;
    if (f.injury && f.injury.until <= w.day) {
      const was = f.injury;
      notify(w, { kind: "injury", fighter: f.id, from: "Team doctor", subject: "You're fit again", body: `The ${lowerStart(was.name)} has healed${was.start !== undefined ? `, ${plural(Math.max(1, Math.round((w.day - was.start) / 7)), "week")} after it happened` : ""}. Cleared for full training and for fights.` });
      f.injury = null;
      injuryHealed(w, f);
    } else if (f.injury) withRng(w, (rng) => fightWeekLook(w, rng, f));
  }
  if (w.day % 7 === 3) {
    for (const f of Object.values(w.fighters)) if (f.injury && f.injury.until <= w.day) f.injury = null;
  }
}

/** A fighter of yours trains: the week the head coach built (career/coachweek.ts) or the one written by hand, and what came of it. */
function gymWeek(w: World, rng: Rng, id: string): void {
  const f = w.fighters[id];
  const fc = w.career.fc[id];
  if (!f || !fc || f.status !== "active") return;
  // The head coach builds the week from the focus agreed (career/coachweek.ts), unless it was written by hand.
  // The intensity stays the fighter's wish; the coach eases off for a taper or the fatigue, this week only.
  let ran = fc.plan.intensity;
  if (!fc.plan.custom) {
    const cw = coachWeek(w, f, fc.plan);
    fc.plan = { ...fc.plan, week: cw.week, template: cw.template, why: cw.why };
    ran = cw.intensity;
  }
  const plan = { ...fc.plan, week: [...fc.plan.week], intensity: ran };
  // The job's sessions, and one a week while selling a local show's tickets (career/grind.ts).
  for (const k of lostSlots(w, f)) plan.week[k] = "rest";
  const from = Math.round(f.fatigue);
  const r = trainingWeek(w, f, plan, rng, true, (fc.adapt ? 0.75 : 1) * twistGrowth(w, fc) * gymMood(w, f));
  // Night shifts cost sleep; how the fighter lives shows in the week's freshness.
  const grind = grindFatigue(w, f);
  if (grind) f.fatigue = clamp(f.fatigue + grind, 0, 100);
  if (fc.adapt) fc.adapt--;
  // What the week did, for Home: who ran what, and what came of it (career/teamweek.ts).
  const growth: typeof r.growth = {};
  for (const [k, v] of Object.entries(r.growth) as [keyof typeof r.growth, number][]) growth[k] = Math.round(v * 1000) / 1000;
  fc.week = { growth, fatigue: f.fatigue, injury: r.injury?.name, day: w.day, ran: plan.week, i: ran, from, name: planName(plan), why: fc.plan.custom ? undefined : fc.plan.why?.[0] };
  // Techniques: everything the week's sessions used, a little each; the level-ups said in one message.
  if (r.techs?.length) {
    const up: { t: TechId; lvl: number }[] = [];
    for (const x of r.techs) {
      const lvl = bumpTech(w, f, x.tech, x.progress);
      if (lvl) up.push({ t: x.tech, lvl });
    }
    const lv = (n: number) => ["", "working", "sharp", "second nature"][n];
    if (up.length) {
      notify(w, {
        kind: "training",
        fighter: f.id,
        from: "Head coach",
        subject: up.length === 1 ? `${TECHNIQUES[up[0].t].name} ${techIs(up[0].t)} ${lv(up[0].lvl)} now` : `${up.length} techniques move up`,
        body: `The work in the gym shows: ${up.map((u) => `your ${lowerStart(TECHNIQUES[u.t].name)} ${techIs(u.t)} ${lv(u.lvl)}`).join("; ")}. ${up.length === 1 ? `${LEVEL_GIVES[up[0].lvl]}.` : "Each level makes a move come out more often and land cleaner."}`,
        facts: up.map((u) => ({ k: TECHNIQUES[u.t].name, v: `${"●".repeat(u.lvl)}${"○".repeat(3 - u.lvl)} ${LEVEL_GIVES[u.lvl]}`, tone: "good" as const })),
      });
    }
  }
  for (const sw of r.styled) {
    const sd = FIGHT_STYLES[sw.id];
    const was = masteryName(sw.before);
    const now = masteryName(sw.after);
    if (now !== was && sw.after > sw.before) {
      notify(w, {
        kind: "training", fighter: f.id, from: "Head coach",
        subject: `${sd.name}: ${now.toLowerCase()} now`,
        body: `Your ${lowerStart(sd.name)} game has moved up a level: ${now.toLowerCase()} (${Math.floor(sw.after)}). ${sd.how[0]}, and it shows in sparring.`,
        facts: [{ k: "Style", v: sd.name }, { k: "Mastery", v: `${Math.floor(sw.before)} → ${Math.floor(sw.after)}`, tone: "good" }, { k: "Level", v: now }],
      });
    }
  }
  if (r.injury) playerInjured(w, rng, f, INJURY[r.injury.id], "training");
  const films = plan.week.filter((s) => s === "film").length;
  const spars = plan.week.filter((s) => s === "sparring").length;
  campWeek(w, f, films, spars, plan.intensity);
  // Weeks overtrained bring the fade forward; the life the fighter leads moves the prime (world/bodyclock.ts).
  if (f.fatigue > 70) fc.hardWeeks = (fc.hardWeeks ?? 0) + 1;
  updateLongevity(w, f);
  // Overtrained: said once when it starts, and again only if it lasts a month (Home and Training show the fatigue every week).
  if (f.fatigue >= 80 && (fc.tired === undefined || w.day - fc.tired >= 28)) {
    fc.tired = w.day;
    notify(w, { kind: "training", fighter: f.id, from: "Strength coach", subject: "You're overtrained", body: `Fatigue is at ${f.fatigue}. Growth is suffering and the injury risk is high. Take a light week, or lower the intensity on the Training page.` });
  } else if (f.fatigue < 70) fc.tired = undefined;
}

/** The player's fighters' ratings, kept month by month for the charts. */
function keepProgress(w: World): void {
  for (const id of w.career.fighters) {
    const fc = w.career.fc[id];
    const f = w.fighters[id];
    if (fc && f) {
      fc.progress.push({ day: w.day, ovr: ovr(f.attrs) });
      if (fc.progress.length > 240) fc.progress.shift();
    }
  }
}

/**
 * One part of the day's work: what it's called when something goes wrong in it (core/faults.ts),
 * and the work. The lists below are the order things happen in. The parts share the day's dice
 * where they always have (rng), and the later ones roll their own (own).
 */
type Part = [name: string, work: (w: World, rng: Rng) => void];

const january = (w: World) => ymd(w.day).m === 0;
const manager = (w: World) => w.career.mode === "manager";

/** Every morning. */
const DAY: Part[] = [
  ["the mood of the day", (w) => moraleDay(w.day)],
  ["the PFL becoming MVP", rebrandDaily],
  ["aging", syncAgeing],
  ["injuries healing", heal],
  ["offers running out", expireOffers],
  ["invitations running out", closeInvitations],
  ["signed deals starting", startSignedDeals],
  ["trial deals", trialDeals],
  ["a move of weight to answer", weightAskDaily],
  ["a night at home", (w) => homeNightDaily(w, own(w, "homenight"))],
  ["a farewell", farewellDaily],
  ["a client's last fight", clientEndDaily],
  ["boxing and grappling dates", xsportDaily],
  ["the hall of fame", hofDaily],
  ["the year in review", yearInReview],
  ["the brand", (w) => brandDaily(w, own(w, "boxing"))],
  ["the challenge", challengeDaily],
  ["injuries in camp", campInjuries],
  ["booking fights", bookingPass],
  // A busy champion's defences and the standing orders: the answer is yes, the terms are still asked (career/orders.ts).
  ["a champion's next defence", reignDaily],
  ["standing orders", ordersDaily],
  ["the fight camp", campDaily],
  ["the trip", tripDaily],
  ["amateur world championships", cwaDaily],
  ["selling tickets", ticketsDaily],
  ["Road to UFC", rtuDaily],
  ["the Grand Prix", (w) => gpDaily(w, own(w, "gp"))],
  ["amateur championships", champsDaily],
  ["filling cards", (w, rng) => { if (w.day % 3 === 0) fillGaps(w, rng); }],
  ["fight week", fightWeekDaily],
  ["press conferences", pressDaily],
  ["the weather", weatherDaily],
  ["the officials", officialsDaily],
  ["what the press remembers", pressbookDaily],
  ["the broadcast booth", boothDaily],
  ["the unexpected", (w) => twistsDaily(w, isMonday(w.day))],
  ["the people who want a word", talksDaily],
];

/** Mondays. */
const WEEK: Part[] = [
  ["a call from home", homeWeekly],
  ["the private coaches", staffWeekly],
  ["the story's chapters", chaptersWeekly],
  ["the fighter's arc", (w) => arcWeekly(w, own(w, "arc"))],
  // Fight week: the lines move.
  ["the odds", (w) => moveLines(w)],
  ["the training week", (w, rng) => { for (const id of w.career.fighters) guard(w, "the training week", () => gymWeek(w, rng, id)); }],
  ["the sponsors' week", weeklySponsors],
  ["rivalries cooling", coolHeat],
  ["the matchmaker's memory", driftRapport],
  ["life", lifeWeekly],
  ["longer stories", followWeekly],
];

/** The first of the month, after the world's fighters have grown and aged. */
const MONTH: Part[] = [
  ["the market", monthlyMarket],
  ["comebacks", comebacks],
  // Out of the UFC, out of its institutes.
  ["leaving the institutes", leaveInstitutes],
  // January: the elite rooms take in the year's best prospects.
  ["the elite rooms", (w) => { if (january(w)) fillGyms(w); }],
  ["the rankings", (w) => { for (const id of PROMO_IDS) if (PROMOTIONS[id].rankSize) guard(w, `the rankings of ${id}`, () => updateRankings(w, id)); }],
  ["the amateur rankings", (w) => updateAmRanks(w)],
  ["careers rising and fading", arcMonthly],
  ["pound for pound", (w) => updateP4P(w)],
  // January: last year's tax returns, settled against what was set aside and held back.
  ["tax returns", (w) => { if (january(w)) taxReturns(w, ymd(w.day).y - 1); }],
  ["the small jobs", grindMonthly],
  ["the month's money", monthlyMoney],
  ["the bank", bankMonthly],
  ["promotions getting in touch", careerInterest],
  ["the sponsors' month", monthlySponsors],
  ["people looking for work", (w, rng) => refreshMarket(w, rng.fork("staff"))],
  ["what promotions are looking for", monthlyNeeds],
  ["the other agencies", monthlyAgencies],
  ["International Fight Week", ifwMonthly],
  ["boxing and grappling offers", (w) => xsportMonthly(w, own(w, "xsport"))],
  ["promotions rising and falling", shiftsMonthly],
  ["the manager's job", jobMonthly],
  ["promises to clients", (w) => { if (manager(w)) monthlyPromises(w); }],
  ["the agency", (w, rng) => { if (manager(w)) monthlyAgency(w, rng); }],
  ["ranking achievements", rankAchievements],
  ["walking weights", walkMonthly],
  ["the gym's advice", gymAdviceMonthly],
  ["legacies", legacyMonthly],
  ["a second belt", (w) => secondBeltMonthly(w, own(w, "secondbelt"))],
  ["double champions", aiDoubleChampsMonthly],
  ["idle champions", idleChampMonthly],
  ["incidents", (w) => incidentsMonthly(w, own(w, "incidents"))],
  ["surprises", (w) => surprisesMonthly(w, own(w, "surprises"))],
  ["fighters changing weight", (w) => aiWeightMonthly(w, own(w, "weights"))],
  ["the awards", awardsMonthly],
  ["drug tests", testingMonthly],
  ["storylines", storiesMonthly],
  ["your gym", gymMonthly],
  ["investments", investMonthly],
  ["belts taken back", stripMonthly],
  ["the BMF belt", bmfMonthly],
  ["special cards", (w) => specialCardsMonthly(w, own(w, "special"))],
  ["the people around a fighter", (w) => circleMonthly(w, own(w, "circle"))],
  ["the sport's history", (w) => historyMonthly(w, own(w, "history"))],
  ["the brands", (w) => brandMonthlyAll(w, own(w, "brand"))],
  ["the career's goals", modesMonthly],
  ["old fight reports", pruneReports],
  ["talk of retiring", retirementTalk],
  ["clients who have had enough", (w) => clientEndMonthly(w, own(w, "clientend"))],
  ["the ratings' history", keepProgress],
];

/** Work through a list in order. A part that fails is noted and the next one goes on. */
function* through(w: World, rng: Rng, parts: Part[]): Steps<void> {
  for (const [name, work] of parts) {
    guard(w, name, () => work(w, rng));
    yield;
  }
}

function* monthlySteps(w: World, rng: Rng): Steps<void> {
  yield* guardSteps(w, "the world's training", monthlyDevelopmentSteps(w, rng));
  yield;
  yield* through(w, rng, MONTH);
}

/** Fight nights waiting for the player today. */
export function fightNight(w: World): MMAEvent | null {
  for (const ev of eventsOn(w, w.day)) {
    if (ev.status === "done") continue;
    if (ev.bouts.some((id) => {
      const b = w.bouts[id];
      return (b.status === "booked" || b.awaiting) && !b.pending && (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl);
    })) return ev;
  }
  return null;
}

/** Start a fight night: the undercard is fought, the player's fights wait. Opening it again changes nothing. */
export function openFightNight(w: World, ev: MMAEvent): Bout[] {
  const fresh = ev.status !== "done" && ev.bouts.some((id) => w.bouts[id].status === "booked" && !w.bouts[id].awaiting);
  if (fresh) withRng(w, (rng) => guard(w, `the card ${ev.name}`, () => runEvent(w, rng, ev)));
  return ev.bouts.map((id) => w.bouts[id]).filter((b) => b.awaiting);
}

/**
 * The player's fight goes in the books. Once: a fight already decided keeps its
 * result, so no second simulation can replace the one that was watched.
 */
export function resolvePlayerBout(w: World, b: Bout, out: FightOutcome): boolean {
  if (b.status !== "booked") return false;
  const ev = w.events[b.ev];
  // A fight picked up after a reload can end before the undercard has been run again.
  if (ev && !b.awaiting) openFightNight(w, ev);
  withRng(w, (rng) => {
    if (guard(w, "the result of your fight", () => (applyResult(w, rng, b, out), true)) === undefined) {
      b.status = "done";
      freeBout(w, b);
    }
    // The rest of the card goes on after it, up to the next of the player's fights; the night
    // is in the books when none is left.
    if (ev) guard(w, `the rest of ${ev.name}`, () => runEvent(w, rng, ev));
  });
  // A farewell fought: the fighter retires once the card is over (career/farewell.ts).
  if (ev) guard(w, "the farewell", () => farewellAfterNight(w, ev));
  // The microphone and the press, if they're always answered the same way: not asked on the result's page either.
  guard(w, "what you always answer", () => runHabits(w));
  touch(w);
  return true;
}

/** The fight's own random stream: the same bout always plays out the same way for the same plans. */
export function boutRng(w: World, b: Bout): Rng {
  return new Rng(mix(w.seed, hashString(b.id)));
}

export function quickSim(w: World, b: Bout): FightOutcome {
  const rng = boutRng(w, b);
  // A fight the engine can't finish is fought again on other dice, so nobody is stuck on a fight
  // night; a third failure is a no contest, and what went wrong is noted (core/faults.ts).
  for (let k = 0; k < 3; k++) {
    const seed = rng.int(1, 2 ** 31 - 1);
    const out = guard(w, "your fight", () => simulate(fightInputFor(w, b, rng, seed, true)));
    if (out) return out;
  }
  return noContest(w.fighters[b.a], w.fighters[b.b]);
}

export function advanceDay(w: World): Stop[] {
  return drain(advanceDaySteps(w));
}

/**
 * A day, in steps: the morning's work, the month's (development, the market, the
 * rankings), and each event fight by fight. Continue runs it a few milliseconds at a
 * time; the day is the same either way.
 */
export function* advanceDaySteps(w: World): Steps<Stop[]> {
  const stops: Stop[] = [];
  const rng = new Rng(w.rng);
  try {
    w.day += 1;
    namesOn(w.day);
    yield* through(w, rng, DAY);
    if (isMonday(w.day)) yield* through(w, rng, WEEK);
    if (isFirstOfMonth(w.day)) yield* monthlySteps(w, rng);
    for (const ev of eventsOn(w, w.day)) {
      if (ev.status === "done") continue;
      // A card that never came together isn't held with nobody on it: it comes off the calendar.
      // Nor is one of ONE's nights whose only MMA fell through: the rest of that card isn't the game's.
      const off = !!ev.series && ev.bouts.every((id) => w.bouts[id]?.status === "cancelled" && !w.fighters[w.bouts[id].a]?.ctrl && !w.fighters[w.bouts[id].b]?.ctrl);
      if (!ev.bouts.length || off) {
        w.upcoming = w.upcoming.filter((id) => id !== ev.id);
        for (const id of ev.bouts) delete w.bouts[id];
        delete w.events[ev.id];
        continue;
      }
      const mine = ev.bouts.some((id) => {
        const b = w.bouts[id];
        return b.status === "booked" && !b.pending && (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl);
      });
      if (mine) {
        stops.push({ kind: "fight", text: `Fight night: ${ev.name}`, ref: ev.id });
        continue;
      }
      yield* guardSteps(w, `the card ${ev.name}`, runEventSteps(w, rng, ev));
      guard(w, "life after a card", () => lifeAfterEvent(w, ev));
    }
    // The day before a player's fight: the weigh-in.
    for (const ev of eventsOn(w, w.day + 1)) {
      for (const id of ev.bouts) {
        const b = w.bouts[id];
        if (b.status === "booked" && !b.pending && (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl)) guard(w, "the weigh-in", () => fightEve(w, rng, b));
      }
    }
    guard(w, "the calendar", () => ensureSchedule(w, rng));
  } finally {
    w.rng = rng.s;
  }
  // What came in that's always answered the same way (career/habits.ts).
  guard(w, "what you always answer", () => runHabits(w));
  touch(w);
  return stops;
}

export interface AdvanceResult {
  days: number;
  stop: Stop | null;
}

/** Continue: up to `max` days, stopping for decisions and fight nights. */
export function advance(w: World, max = 7, onDay?: (w: World) => void): AdvanceResult {
  return drain(advanceSteps(w, max, onDay));
}

/** Continue in steps (see advanceDaySteps). */
export function* advanceSteps(w: World, max = 7, onDay?: (w: World) => void): Steps<AdvanceResult> {
  let days = 0;
  // Every message already there, however old: an unread one from weeks ago isn't news, and
  // counting only the latest forty let an old one stop Continue again and again.
  const before = new Set(w.inbox.map((m) => m.id));
  for (; days < max; ) {
    const block = blocking(w);
    if (block.length) return { days, stop: { kind: "decision", text: block[0].subject, ref: block[0].id } };
    const fn = fightNight(w);
    if (fn) return { days, stop: { kind: "fight", text: `Fight night: ${fn.name}`, ref: fn.id } };
    if (w.career.mode === "fighter" && !w.career.fighters.some((id) => w.fighters[id]?.status === "active") && !w.career.retiredAt) return { days, stop: { kind: "retired", text: "No active fighters." } };
    const stops = yield* advanceDaySteps(w);
    days++;
    onDay?.(w);
    yield;
    if (stops.length) return { days, stop: stops[0] };
    const fresh = w.inbox.filter((m) => !before.has(m.id) && !m.read && (m.needs || m.stop || m.kind === "result" || m.kind === "injury" || m.kind === "contract"));
    if (fresh.length) return { days, stop: { kind: fresh[0].needs ? "decision" : "message", text: fresh[0].subject, ref: fresh[0].id } };
  }
  return { days, stop: { kind: "week", text: "A week has passed." } };
}

/**
 * A stream of its own for each of the later systems (the Grand Prix, special cards, the people
 * around a fighter, the sport's history, the fighter's arc, the brand): their dice don't move
 * the main stream, so adding them didn't reshuffle how the rest of the world plays out.
 */
function own(w: World, tag: string): Rng {
  return new Rng(`${w.seed}:${w.day}:${tag}`);
}
