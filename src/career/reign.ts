// A champion's plan for the reign: how active to be. Asked the day the belt is won, and changed at
// the top of the fighter page or with the standing orders. Safe: two defences a year. Active:
// three. Non-stop: whenever the champion is cleared and a title card has room, four or more. Big
// fights only: one a year, against the biggest name in the top five (world/matchmaking.ts), with
// the interim title a promotion makes for a champion out too long (career/superfight.ts) the risk.
// The busier the plan, the likelier the matchmaker asks this champion to save a card whose main
// event fell through (world/matchmaking.ts, champRescue). Until one is picked, the promotion's own pace.

import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, the, The } from "../data/promotions";
import type { Fighter, Message, ReignPlan, World } from "../model/types";
import { firstName, fullName, touch } from "../world/core";
import { defenceGap, planGap, reignPlan } from "../world/matchmaking";
import { notify } from "./inbox";
import { acceptFight, campNotice } from "./offers";
import { asksTerms, settle } from "./orders";

export const REIGN_PLANS: ReignPlan[] = ["safe", "steady", "max", "big"];

const WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
function monthsText(days: number): string {
  const n = Math.max(1, Math.round(days / 30.4));
  return n === 1 ? "month" : `${WORDS[n] ?? n} months`;
}

const shortOf = (f: Fighter) => (f.promo ? PROMOTIONS[f.promo].short : "The promotion");
const tierOf = (f: Fighter) => (f.promo ? PROMOTIONS[f.promo].tier : "regional");

/** The plan a champion has chosen: unset, the promotion's pace (or a pace asked for before the plans, on the fighter page). */
export function planOf(w: World, f: Fighter): ReignPlan | undefined {
  return reignPlan(w, f);
}

const PLAN_LABEL: Partial<Record<ReignPlan, string>> = { safe: "Safe: 2 a year", steady: "Active: 3 a year", max: "Non-stop: 4 or more", big: "Big fights only" };

/** The plan's name on a button. */
export function planLabel(plan: ReignPlan): string {
  return PLAN_LABEL[plan] ?? PLAN_LABEL.safe!;
}

/** How the reign is run now, in a few words: the plan, a pace asked for before the plans, or the promotion's own. */
export function paceText(w: World, f: Fighter): string {
  const plan = planOf(w, f);
  if (plan) return planLabel(plan);
  const n = w.career.fc[f.id]?.defPace;
  return n ? `${n === 1 ? "one defence" : `${WORDS[n]} defences`} a year` : `${f.promo ? The(f.promo) : "The promotion"}'s own pace`;
}

/** What a plan means for this champion, in a line or two. */
export function planNote(w: World, f: Fighter, plan: ReignPlan): string {
  const short = f.promo ? the(f.promo) : "the promotion";
  const Short = f.promo ? The(f.promo) : "The promotion";
  const you = w.career.mode === "manager" ? f.surname : "you";
  if (plan === "steady") return `A defence about every ${monthsText(planGap(plan))}: more purses and more fame, less time to heal between camps. When a main event falls through, ${short} may ask ${you} to save the card.`;
  if (plan === "max") return `A defence whenever ${you === "you" ? "you're" : `${you} is`} cleared and a title card has room: four or more a year, the most money and fame and the most wear. The first champion ${short} calls when a main event falls through.`;
  if (plan === "big") return `One defence a year, against the biggest name in the top five unless ${short} has named the contender. Past a year without a fight booked, ${short} can make an interim title.`;
  return `A defence about every ${monthsText(planGap(plan))}: a full camp, and time to heal after it. ${Short} rarely calls ${you} to save a card.`;
}

/** Before a plan is picked: the pace the promotion keeps by itself. */
export function noPlanNote(w: World, f: Fighter): string {
  const n = w.career.fc[f.id]?.defPace;
  if (n) return `${n === 1 ? "One defence" : `${n} defences`} a year, asked for before the plans: pick one to change it.`;
  return `${f.promo ? The(f.promo) : "The promotion"}'s own pace for now: a title fight about every ${monthsText(defenceGap(w, f, tierOf(f)))}. Pick how active to be.`;
}

/** Choose the plan: from the question, or the fighter page. */
export function setReignPlan(w: World, f: Fighter, plan: ReignPlan): string {
  const fc = w.career.fc[f.id];
  if (!fc || !REIGN_PLANS.includes(plan)) return "";
  fc.reign = plan;
  // A pace asked for before the plans gives way to the plan.
  fc.defPace = undefined;
  touch(w);
  if (plan === "steady") return "Active: three defences a year.";
  if (plan === "max") return "Non-stop: a defence whenever there's a card for it, four or more a year.";
  if (plan === "big") return "Big fights only: one defence a year, against the biggest name in the top five.";
  return "Safe: two defences a year, with a full camp for each.";
}

/** The question the day a belt is won: how active the champion wants to be. In a manager's career the champion asks the agency. */
export function askReign(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc || !f.promo) return;
  const mgr = w.career.mode === "manager";
  const div = DIVISIONS[f.div].name.toLowerCase();
  const was = planOf(w, f);
  const before = was ? ` Last reign: ${planLabel(was)}.` : "";
  notify(w, {
    kind: "title",
    fighter: f.id,
    from: mgr ? fullName(f) : fc.manager ? (fc.manager.person ?? fc.manager.name) : "Your team",
    subject: mgr ? `${f.surname}: how active a champion?` : "How active a champion do you want to be?",
    body: mgr
      ? `${firstName(f)} has the ${shortOf(f)} ${div} belt and wants a plan. From here every fight at ${div} is for the title, and turning down two defences in a row costs it.${before} It can be changed any time on the fighter's profile, under Champion's plan.`
      : `Champion. From here every fight at ${div} is for the title, and turning down two defences in a row costs it. ${f.promo ? The(f.promo) : "The promotion"} wants to know how often you'll defend: every offer still comes to you first.${before} It can be changed any time on your profile, under Champion's plan.`,
    needs: true,
    actions: REIGN_PLANS.map((plan) => ({ id: `reign:${plan}`, label: planLabel(plan), primary: plan === (was ?? "safe"), hint: planNote(w, f, plan) })),
  });
}

export function answerReign(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  return f ? setReignPlan(w, f, action.slice("reign:".length) as ReignPlan) : "";
}

/**
 * A busy champion's title fights (the Active and Non-stop plans): the answer to a defence is yes,
 * and what's left is the terms (career/orders.ts). With the question about terms switched off it
 * is signed the day it's offered. A short-notice call, or a fight at another weight, is still the
 * fighter's to answer.
 */
export function reignDaily(w: World): void {
  for (const o of [...w.career.fightOffers]) {
    if (o.status !== "open" || o.yes || o.shortNotice || (o.kind !== "title" && o.kind !== "interim")) continue;
    const f = w.fighters[o.fighter];
    const ps = w.promos[o.promo];
    const plan = f ? planOf(w, f) : undefined;
    if (!f || !ps || (plan !== "steady" && plan !== "max") || (ps.champs[o.div] !== f.id && ps.interim[o.div] !== f.id)) continue;
    if (asksTerms(w, f)) {
      settle(w, f, o, "reign");
      continue;
    }
    acceptFight(w, o.id);
    // The answer changes the offer: read it again (an offer whose fight is gone is withdrawn instead).
    if (w.career.fightOffers.find((x) => x.id === o.id)?.status !== "accepted") continue;
    for (const m of w.inbox) if (m.ref === o.id && m.kind === "offer") m.done = `Accepted: ${planLabel(plan).toLowerCase()}`;
    campNotice(w, f.id, "you said you'd stay busy as champion");
  }
}
