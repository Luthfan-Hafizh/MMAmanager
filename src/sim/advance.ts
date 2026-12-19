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
import { PROMOTIONS, PROMO_IDS } from "../data/promotions";
import { ovr } from "../model/attributes";
import type { Bout, MMAEvent, World } from "../model/types";
import { TECHNIQUES, type TechId } from "../data/techniques";
import { ensureSchedule, eventsOn } from "../world/calendar";
import { fullName, touch, withRng } from "../world/core";
import { monthlyDevelopmentSteps } from "../world/development";
import { comebacks, monthlyMarket } from "../world/market";
import { bookingPass, campInjuries, fillGaps } from "../world/matchmaking";
import { applyResult, fightInputFor, runEvent, runEventSteps } from "../world/results";
import { updateP4P, updateRankings } from "../world/rankings";
import { simulate, type FightOutcome } from "../engine/sim";
import { campDaily, campWeek, fightEve } from "../career/camp";
import { blocking, notify } from "../career/inbox";
import { monthlyMoney } from "../career/money";
import { careerInterest, expireOffers, startSignedDeals, trialDeals } from "../career/offers";
import { weightAskDaily } from "../career/moves";
import { tripDaily } from "../career/trip";
import { homeNightDaily } from "../career/homenight";
import { planName, trainingWeek } from "../career/training";
import { rankAchievements } from "../career/achievements";
import { monthlySponsors, weeklySponsors } from "../career/sponsors";
import { monthlyAgency } from "../career/agency";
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
import { farewellAfterNight, farewellDaily } from "../career/farewell";
import { injuryHealed, playerInjured } from "../career/injury";
import { bmfMonthly, stripMonthly } from "../world/belts";
import { pruneReports } from "../world/report";
import { INJURY } from "../data/injuries";
import { FIGHT_STYLES, masteryName } from "../data/fightstyles";
import { updateLongevity } from "../world/bodyclock";
import { clamp, plural } from "../core/util";
import { drain, type Steps } from "../core/steps";
import { rtuDaily } from "../world/roadtoufc";
import { gpDaily } from "../world/grandprix";
import { specialCardsMonthly } from "../world/specialcards";
import { circleMonthly } from "../career/circle";
import { reignDaily } from "../career/reign";
import { ordersDaily } from "../career/orders";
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
      notify(w, { kind: "injury", fighter: f.id, from: "Team doctor", subject: `${fullName(f)} is fit again`, body: `The ${was.name.toLowerCase()} has healed${was.start !== undefined ? `, ${plural(Math.max(1, Math.round((w.day - was.start) / 7)), "week")} after it happened` : ""}. Cleared for full training and for fights.` });
      f.injury = null;
      injuryHealed(w, f);
    }
  }
  if (w.day % 7 === 3) {
    for (const f of Object.values(w.fighters)) if (f.injury && f.injury.until <= w.day) f.injury = null;
  }
}

function weekly(w: World, rng: Rng): void {
  staffWeekly(w);
  chaptersWeekly(w);
  arcWeekly(w, own(w, "arc"));
  // Fight week: the lines move.
  moveLines(w);
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active") continue;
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
    const r = trainingWeek(w, f, plan, rng, true, (fc.adapt ? 0.75 : 1) * twistGrowth(w, fc));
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
          subject: up.length === 1 ? `${TECHNIQUES[up[0].t].name} is ${lv(up[0].lvl)} now` : `${up.length} techniques move up`,
          body: `The work in the gym shows: ${up.map((u) => `${fullName(f)}'s ${TECHNIQUES[u.t].name.toLowerCase()} is ${lv(u.lvl)}`).join("; ")}. ${up.length === 1 ? `${LEVEL_GIVES[up[0].lvl]}.` : "Each level makes a move come out more often and land cleaner."}`,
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
          body: `${fullName(f)}'s ${sd.name.toLowerCase()} game has moved up a level: ${now.toLowerCase()} (${Math.round(sw.after)}). ${sd.how[0]}, and it shows in sparring.`,
          facts: [{ k: "Style", v: sd.name }, { k: "Mastery", v: `${Math.round(sw.before)} → ${Math.round(sw.after)}`, tone: "good" }, { k: "Level", v: now }],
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
      notify(w, { kind: "training", fighter: f.id, from: "Strength coach", subject: `${fullName(f)} is overtrained`, body: `Fatigue is at ${f.fatigue}. Growth is suffering and the injury risk is high. Take a light week, or lower the intensity on the Training page.` });
    } else if (f.fatigue < 70) fc.tired = undefined;
  }
  weeklySponsors(w);
  coolHeat(w);
  driftRapport(w);
  lifeWeekly(w, rng);
  followWeekly(w);
}

function* monthlySteps(w: World, rng: Rng): Steps<void> {
  yield* monthlyDevelopmentSteps(w, rng);
  yield;
  monthlyMarket(w, rng);
  comebacks(w, rng);
  // Out of the UFC, out of its institutes.
  leaveInstitutes(w);
  // January: the elite rooms take in the year's best prospects.
  if (ymd(w.day).m === 0) fillGyms(w);
  yield;
  for (const id of PROMO_IDS) if (PROMOTIONS[id].rankSize) updateRankings(w, id);
  updateAmRanks(w);
  arcMonthly(w);
  yield;
  updateP4P(w);
  // January: last year's tax returns, settled against what was set aside and held back.
  if (ymd(w.day).m === 0) taxReturns(w, ymd(w.day).y - 1);
  grindMonthly(w);
  monthlyMoney(w);
  careerInterest(w, rng);
  monthlySponsors(w, rng);
  refreshMarket(w, rng.fork("staff"));
  monthlyNeeds(w, rng);
  monthlyAgencies(w, rng);
  ifwMonthly(w);
  xsportMonthly(w, own(w, "xsport"));
  shiftsMonthly(w);
  jobMonthly(w);
  if (w.career.mode === "manager") {
    monthlyPromises(w);
    monthlyAgency(w, rng);
  }
  rankAchievements(w);
  walkMonthly(w);
  gymAdviceMonthly(w);
  legacyMonthly(w);
  secondBeltMonthly(w, own(w, "secondbelt"));
  aiDoubleChampsMonthly(w);
  idleChampMonthly(w);
  incidentsMonthly(w, own(w, "incidents"));
  surprisesMonthly(w, own(w, "surprises"));
  aiWeightMonthly(w, own(w, "weights"));
  awardsMonthly(w);
  testingMonthly(w, rng);
  storiesMonthly(w, rng);
  gymMonthly(w);
  investMonthly(w, rng);
  stripMonthly(w);
  bmfMonthly(w);
  specialCardsMonthly(w, own(w, "special"));
  circleMonthly(w, own(w, "circle"));
  historyMonthly(w, own(w, "history"));
  brandMonthlyAll(w, own(w, "brand"));
  modesMonthly(w);
  pruneReports(w);
  retirementTalk(w, rng);
  for (const id of w.career.fighters) {
    const fc = w.career.fc[id];
    const f = w.fighters[id];
    if (fc && f) {
      fc.progress.push({ day: w.day, ovr: ovr(f.attrs) });
      if (fc.progress.length > 240) fc.progress.shift();
    }
  }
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
  if (fresh) withRng(w, (rng) => runEvent(w, rng, ev));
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
    applyResult(w, rng, b, out);
    // The rest of the card goes on after it, up to the next of the player's fights; the night
    // is in the books when none is left.
    if (ev) runEvent(w, rng, ev);
  });
  // A farewell fought: the fighter retires once the card is over (career/farewell.ts).
  if (ev) farewellAfterNight(w, ev);
  touch(w);
  return true;
}

/** The fight's own random stream: the same bout always plays out the same way for the same plans. */
export function boutRng(w: World, b: Bout): Rng {
  return new Rng(mix(w.seed, hashString(b.id)));
}

export function quickSim(w: World, b: Bout): FightOutcome {
  const rng = boutRng(w, b);
  const seed = rng.int(1, 2 ** 31 - 1);
  return simulate(fightInputFor(w, b, rng, seed, true));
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
    moraleDay(w.day);
    syncAgeing(w);
    heal(w);
    expireOffers(w);
    startSignedDeals(w);
    trialDeals(w, rng);
    weightAskDaily(w);
    homeNightDaily(w, own(w, "homenight"));
    farewellDaily(w);
    xsportDaily(w);
    hofDaily(w);
    yearInReview(w);
    brandDaily(w, own(w, "boxing"));
    challengeDaily(w);
    campInjuries(w, rng);
    bookingPass(w, rng);
    // A busy champion's defences and the standing orders: the answer is yes, the terms are still asked (career/orders.ts).
    reignDaily(w);
    ordersDaily(w);
    campDaily(w);
    tripDaily(w);
    cwaDaily(w);
    ticketsDaily(w);
    rtuDaily(w, rng);
    gpDaily(w, own(w, "gp"));
    champsDaily(w, rng);
    if (w.day % 3 === 0) fillGaps(w, rng);
    fightWeekDaily(w, rng);
    pressDaily(w, rng);
    weatherDaily(w);
    officialsDaily(w);
    pressbookDaily(w);
    boothDaily(w);
    twistsDaily(w, isMonday(w.day));
    if (isMonday(w.day)) weekly(w, rng);
    yield;
    if (isFirstOfMonth(w.day)) yield* monthlySteps(w, rng);
    for (const ev of eventsOn(w, w.day)) {
      if (ev.status === "done") continue;
      // A card that never came together isn't held with nobody on it: it comes off the calendar.
      if (!ev.bouts.length) {
        w.upcoming = w.upcoming.filter((id) => id !== ev.id);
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
      yield* runEventSteps(w, rng, ev);
      lifeAfterEvent(w, ev);
    }
    // The day before a player's fight: the weigh-in.
    for (const ev of eventsOn(w, w.day + 1)) {
      for (const id of ev.bouts) {
        const b = w.bouts[id];
        if (b.status === "booked" && !b.pending && (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl)) fightEve(w, rng, b);
      }
    }
    ensureSchedule(w, rng);
  } finally {
    w.rng = rng.s;
  }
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
