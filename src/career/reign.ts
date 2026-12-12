// A champion's plan for the reign: asked the day the belt is won, and changed at the top of the
// fighter page. The promotion's pace: a defence about every six months in the UFC, each offer the
// fighter's to answer. Every challenger: a defence about every four months (three below the big
// leagues), each one accepted the day it's offered. The big fights only: one a year, against the
// biggest name in the top five (world/matchmaking.ts), with the interim title a promotion makes
// for a champion out too long (career/superfight.ts) the risk.

import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import type { Fighter, Message, ReignPlan, World } from "../model/types";
import { fullName, touch } from "../world/core";
import { planGap } from "../world/matchmaking";
import { notify } from "./inbox";
import { acceptFight } from "./offers";

export const REIGN_PLANS: ReignPlan[] = ["usual", "active", "big"];

const WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
function monthsText(days: number): string {
  const n = Math.max(1, Math.round(days / 30.4));
  return n === 1 ? "month" : `${WORDS[n] ?? n} months`;
}

const shortOf = (f: Fighter) => (f.promo ? PROMOTIONS[f.promo].short : "The promotion");
const tierOf = (f: Fighter) => (f.promo ? PROMOTIONS[f.promo].tier : "regional");

/** The plan a champion has chosen: unset, the promotion's pace (or a pace asked for before the plans, on the fighter page). */
export function planOf(w: World, f: Fighter): ReignPlan | undefined {
  return w.career.fc[f.id]?.reign;
}

/** The plan's name on a button. */
export function planLabel(f: Fighter, plan: ReignPlan): string {
  return plan === "active" ? "Every challenger" : plan === "big" ? "Big fights only" : `${shortOf(f)}'s pace`;
}

/** What a plan means for this champion, in a line or two. */
export function planNote(w: World, f: Fighter, plan: ReignPlan): string {
  const short = shortOf(f);
  const you = w.career.mode === "manager" ? f.surname : "you";
  const gap = planGap(plan, tierOf(f));
  if (plan === "active") return `A defence about every ${monthsText(gap)}, each one accepted the day it's offered: more purses and more fame, less time to heal between camps. Short-notice calls still come to ${you} first.`;
  if (plan === "big") return `One defence a year, against the biggest name in the top five unless ${short} has named the contender. Past a year without a fight booked, ${short} can make an interim title.`;
  return `${short} books a defence about every ${monthsText(gap)}, and every offer comes to ${you} first. Turning down two in a row costs the belt.`;
}

/** Choose the plan: from the question, or the fighter page. */
export function setReignPlan(w: World, f: Fighter, plan: ReignPlan): string {
  const fc = w.career.fc[f.id];
  if (!fc || !REIGN_PLANS.includes(plan)) return "";
  fc.reign = plan;
  // A pace asked for before the plans gives way to the plan.
  fc.defPace = undefined;
  touch(w);
  const gap = monthsText(planGap(plan, tierOf(f)));
  if (plan === "active") return `Every challenger: a defence about every ${gap}, each one accepted the day it's offered.`;
  if (plan === "big") return "The big fights only: one defence a year, against the biggest name in the top five.";
  return `${shortOf(f)}'s pace: a defence about every ${gap}, each offer to answer.`;
}

/** The question the day a belt is won: how the reign is run. In a manager's career the champion asks the agency. */
export function askReign(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc || !f.promo) return;
  const mgr = w.career.mode === "manager";
  const div = DIVISIONS[f.div].name.toLowerCase();
  const was = fc.reign;
  const before = was ? ` Last reign: ${planLabel(f, was)}.` : "";
  notify(w, {
    kind: "title",
    fighter: f.id,
    from: mgr ? fullName(f) : fc.manager ? (fc.manager.person ?? fc.manager.name) : "Your team",
    subject: mgr ? `${f.surname}: how do we run the reign?` : "How do you want to run the reign?",
    body: mgr
      ? `${f.first} has the ${shortOf(f)} ${div} belt and wants a plan. From here every fight at ${div} is for the title, and turning down two defences in a row costs it.${before} It can be changed any time at the top of the fighter page.`
      : `Champion. From here every fight at ${div} is for the title, and turning down two defences in a row costs it. How do you want to run the reign?${before} It can be changed any time at the top of your fighter page.`,
    needs: true,
    actions: REIGN_PLANS.map((plan, i) => ({ id: `reign:${plan}`, label: planLabel(f, plan), primary: i === 0, hint: planNote(w, f, plan) })),
  });
}

export function answerReign(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  return f ? setReignPlan(w, f, action.slice("reign:".length) as ReignPlan) : "";
}

/**
 * Every challenger: a belt holder's title fights accepted the day they're offered (a champion's
 * defences; an interim champion's defences and the unification). A short-notice call, or a fight
 * at another weight, is still the fighter's to answer.
 */
export function reignDaily(w: World): void {
  for (const o of [...w.career.fightOffers]) {
    if (o.status !== "open" || o.shortNotice || (o.kind !== "title" && o.kind !== "interim")) continue;
    const f = w.fighters[o.fighter];
    const ps = w.promos[o.promo];
    if (!f || !ps || w.career.fc[f.id]?.reign !== "active" || (ps.champs[o.div] !== f.id && ps.interim[o.div] !== f.id)) continue;
    acceptFight(w, o.id);
    // The answer changes the offer: read it again (an offer whose fight is gone is withdrawn instead).
    if (w.career.fightOffers.find((x) => x.id === o.id)?.status !== "accepted") continue;
    for (const m of w.inbox) if (m.ref === o.id && m.kind === "offer") m.done = "Accepted: every challenger";
  }
}
