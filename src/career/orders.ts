// Standing orders for fight offers: each one asked (the default), every fight the promotion offers
// taken, only fights against ranked opponents taken, or the adviser's call (the manager, the head
// coach without one, or the agency's analyst) taken as the answer. The order says yes; before
// anything is signed the fighter is still asked about the terms (more money, a bonus, a later card:
// career/snasks.ts), so a yes to everyone never costs the chance to bargain. With that question
// switched off, as it is in an agency unless it's asked for, the fight is signed the day it's
// offered. An offer the order doesn't take waits, as before.
// Never answered by an order: a short-notice call (it has its own switch), a fight at another
// weight or a catchweight, a teammate, another promotion's offer, and a champion's title fights,
// which follow the plan for the reign (career/reign.ts). Asked when a deal is signed, and set
// on the Contracts page with the other standing orders (in an agency, on the Agency page too).

import { PROMOTIONS, the, The } from "../data/promotions";
import type { FightOffer, Fighter, Message, OfferOrder, World } from "../model/types";
import { firstName, fullName, isChampion, isInterim, rankOf, touch } from "../world/core";
import { adviseFight, adviserOf } from "./advisor";
import { notify } from "./inbox";
import { acceptFight, campNotice } from "./offers";
import { askReign, planOf } from "./reign";
import { canAsk } from "./snasks";

export const OFFER_ORDERS: OfferOrder[] = ["ask", "all", "ranked", "adviser"];

export function orderOf(w: World, f: Fighter): OfferOrder {
  return w.career.fc[f.id]?.offers ?? "ask";
}

/** Who the adviser is, as a word: "Manager", "Coach" or "Analyst". */
function adviserWord(w: World, f: Fighter): string {
  const r = adviserOf(w, f).role;
  return r === "manager" ? "Manager" : r === "analyst" ? "Analyst" : "Coach";
}

/** The order's name on a button. */
export function orderLabel(w: World, f: Fighter, o: OfferOrder): string {
  if (o === "all") return "Every fight";
  if (o === "ranked") return "Ranked only";
  if (o === "adviser") return `${adviserWord(w, f)}'s call`;
  return "Ask me";
}

/** What an order does, in a line. */
export function orderNote(w: World, f: Fighter, o: OfferOrder): string {
  const p = f.promo ? PROMOTIONS[f.promo] : null;
  const short = p ? the(p.id) : "your promotion";
  const Short = p ? The(p.id) : "Your promotion";
  const you = w.career.mode === "manager" ? f.surname : "you";
  const desk = w.career.mode === "manager" ? "the agency" : "you";
  const terms = asksTerms(w, f);
  if (o === "all") return `The answer to every ordinary offer from ${short} is yes. ${terms ? "It still comes to you to sign, with something to ask for first." : "It's signed the day it arrives, and you never see a bad matchup coming."}`;
  if (o === "ranked") {
    const none = p && !p.rankSize;
    return `Yes to every ranked opponent${terms ? ", with the terms still yours to settle" : ", signed the day they're offered"}; the rest come to ${desk}.${none ? ` ${Short} keeps no rankings, so for now every offer comes to ${desk}.` : ""}`;
  }
  if (o === "adviser") {
    const a = adviserOf(w, f);
    return `${a.name} answers for ${you}: yes to a fight they'd say "take it" to${terms ? ", with the terms still yours to settle" : ", signed that day"}; the rest come to ${desk}. Only as good as their read.`;
  }
  return `Every offer waits in the messages until ${desk === "you" ? "you've" : "the agency has"} answered it.`;
}

/** Why no order answers an offer, or null when one may. */
export function outsideOrders(w: World, f: Fighter, o: FightOffer): string | null {
  if (o.shortNotice || o.stay) return "Short notice";
  if (o.promo !== f.promo || o.debut) return "Another promotion";
  if (o.div !== f.div || o.limit || o.catchweight) return "Another weight";
  // The main event at home, with the title shot at risk on it: the fighter's own call.
  if (o.home === "contender") return "The title shot is at stake";
  const opp = w.fighters[o.opp];
  if (!opp) return "No opponent";
  if (f.gym && opp.gym === f.gym) return "A teammate";
  const ps = w.promos[o.promo];
  if ((o.kind === "title" || o.kind === "interim") && ps && (ps.champs[o.div] === f.id || ps.interim[o.div] === f.id)) return "The reign's plan";
  return null;
}

/** Whether the fighter's order takes this offer. */
export function orderTakes(w: World, f: Fighter, o: FightOffer): boolean {
  const order = orderOf(w, f);
  if (order === "ask" || outsideOrders(w, f, o)) return false;
  if (order === "all") return true;
  if (order === "ranked") {
    const opp = w.fighters[o.opp];
    return !!opp && opp.promo === o.promo && rankOf(w, opp) !== null;
  }
  return adviseFight(w, f, o).verdict === "take";
}

const DONE: Record<OfferOrder, string> = { ask: "", all: "Accepted: every fight", ranked: "Accepted: a ranked opponent", adviser: "Accepted on advice" };

/** Whether a fight an order takes comes to be signed, with something to ask for first: the fighter's choice, else yes in a fighter's career and no in an agency. */
export function asksTerms(w: World, f: Fighter): boolean {
  return w.career.fc[f.id]?.terms ?? w.career.mode === "fighter";
}

/** Switch the question about terms on or off. */
export function setTerms(w: World, f: Fighter, on: boolean): string {
  const fc = w.career.fc[f.id];
  if (!fc) return "";
  fc.terms = on;
  touch(w);
  return on ? "You'll be asked about the terms before a fight is signed." : "Fights an order takes are signed the day they're offered.";
}

/**
 * The order (or the plan for the reign) has said yes, and nothing is signed yet: the message becomes
 * the last word on the terms, to sign as they are or to ask for one thing first.
 */
export function settle(w: World, f: Fighter, o: FightOffer, by: OfferOrder | "reign"): void {
  o.yes = by;
  const m = w.inbox.find((x) => x.ref === o.id && x.kind === "offer" && !x.done);
  if (!m) return;
  const mgr = w.career.mode === "manager";
  const why =
    by === "reign" ? (mgr ? `${f.surname} wants to stay busy` : "You said you'd stay busy") : by === "ranked" ? (mgr ? `${f.surname} takes every ranked opponent` : "You take every ranked opponent") : by === "adviser" ? `${adviserOf(w, f).name} says take it` : mgr ? `${f.surname} fights everyone` : "You fight everyone";
  m.body = `${why}, so the answer is yes. ${canAsk(w, o) ? "Nothing is signed yet: is there anything to ask for first, or does it go ahead as it is?" : "It only needs signing."} ${m.body}`;
  m.actions = [
    { id: "accept", label: "Sign it as it is", primary: true },
    { id: "decline", label: "Not this one", danger: true },
  ];
}

/**
 * The orders at work: an open offer made today or yesterday (an offer made after the day's pass
 * is seen the next morning) that the order takes. Its message asks about the terms, or, with that
 * question off, it is accepted and the message says why.
 */
export function ordersDaily(w: World): void {
  for (const o of [...w.career.fightOffers]) {
    if (o.status !== "open" || o.yes || o.asked || o.made < w.day - 1) continue;
    const f = w.fighters[o.fighter];
    if (!f || !orderTakes(w, f, o)) continue;
    const order = orderOf(w, f);
    if (asksTerms(w, f)) {
      settle(w, f, o, order);
      continue;
    }
    acceptFight(w, o.id);
    if (w.career.fightOffers.find((x) => x.id === o.id)?.status !== "accepted") continue;
    for (const m of w.inbox) if (m.ref === o.id && m.kind === "offer") m.done = order === "adviser" ? `Accepted: ${adviserOf(w, f).name}'s call` : DONE[order];
    campNotice(w, f.id, order === "adviser" ? `${adviserOf(w, f).name} said take it` : order === "ranked" ? "your standing order takes every ranked opponent" : "your standing order takes every fight");
  }
}

/** Set the order: from the question, the Contracts page or the Agency page. */
export function setOfferOrder(w: World, f: Fighter, o: OfferOrder): string {
  const fc = w.career.fc[f.id];
  if (!fc || !OFFER_ORDERS.includes(o)) return "";
  fc.offers = o === "ask" ? undefined : o;
  touch(w);
  const who = w.career.mode === "manager" ? `${f.surname}'s offers` : "Offers";
  const terms = asksTerms(w, f);
  if (o === "all") return `${who}: yes to every ordinary fight${terms ? ", and the terms are still asked" : ", signed the day it arrives"}.`;
  if (o === "ranked") return `${who}: yes to ranked opponents, the rest asked.`;
  if (o === "adviser") return `${who}: ${adviserOf(w, f).name} answers, and sends on the ones they wouldn't take.`;
  return `${who}: each one asked.`;
}

/** The question when a deal is signed: how offers under it are answered. The order now comes first. */
export function askOrders(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc || !f.promo || !f.ctrl) return;
  const p = PROMOTIONS[f.promo];
  if (p.tier === "tryout") return;
  // A champion's fights are title fights: the question is how active to be, not which to take (career/reign.ts).
  if (isChampion(w, f) || isInterim(w, f)) {
    if (!planOf(w, f)) askReign(w, f);
    return;
  }
  // One question at a time: an unanswered one is replaced.
  for (const m of w.inbox) if (m.fighter === f.id && m.needs && !m.done && m.actions?.some((a) => a.id.startsWith("order:"))) m.done = "Asked again";
  const mgr = w.career.mode === "manager";
  const now = orderOf(w, f);
  const list = [now, ...OFFER_ORDERS.filter((x) => x !== now)];
  notify(w, {
    kind: "contract",
    fighter: f.id,
    from: mgr ? fullName(f) : adviserOf(w, f).name,
    subject: mgr ? `${f.surname}: offers under the ${p.short} deal` : `Offers under the ${p.short} deal`,
    body: mgr
      ? `${firstName(f)} is signed with ${the(p.id)} and asks how the agency wants fight offers handled: each one brought in, or answered on the day. Short-notice calls, other weights and title defences still come in. It can be changed any time on the Contracts page, or beside the name on the Clients page.`
      : `The deal's done. How do you want ${p.short} fight offers handled? I can bring you each one to weigh up, or say yes for you; before anything is signed I'll still ask whether you want more money or anything else. Short-notice calls, other weights and title defences always come to you. It can be changed any time on the Contracts page.`,
    needs: true,
    actions: list.map((o, i) => ({ id: `order:${o}`, label: orderLabel(w, f, o), primary: i === 0, hint: orderNote(w, f, o) })),
  });
}

export function answerOrders(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  return f ? setOfferOrder(w, f, action.slice("order:".length) as OfferOrder) : "";
}
