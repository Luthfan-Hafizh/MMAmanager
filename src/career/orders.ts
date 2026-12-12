// Standing orders for fight offers: each one asked (the default), every fight the promotion offers
// taken, only fights against ranked opponents taken, or the adviser's call (the manager, the head
// coach without one, or the agency's analyst) taken as the answer. An offer that matches is
// accepted the day it arrives, with a line in the inbox; one that doesn't waits, as before.
// Never answered by an order: a short-notice call (it has its own switch), a fight at another
// weight or a catchweight, a teammate, another promotion's offer, and a champion's title fights,
// which follow the plan for the reign (career/reign.ts). Asked when a deal is signed, and set
// on the Contracts page with the other standing orders (in an agency, on the Agency page too).

import { PROMOTIONS } from "../data/promotions";
import type { FightOffer, Fighter, Message, OfferOrder, World } from "../model/types";
import { fullName, rankOf, touch } from "../world/core";
import { adviseFight, adviserOf } from "./advisor";
import { notify } from "./inbox";
import { acceptFight } from "./offers";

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
  const short = p?.short ?? "your promotion";
  const you = w.career.mode === "manager" ? f.surname : "you";
  if (o === "all") return `Every ordinary offer from ${short} is accepted the day it arrives. The busiest way to fight, and you never see a bad matchup coming.`;
  if (o === "ranked") {
    const none = p && !p.rankSize;
    return `Offers against a ranked opponent are accepted the day they arrive; the rest come to ${you}.${none ? ` ${short} keeps no rankings, so for now every offer comes to ${you}.` : ""}`;
  }
  if (o === "adviser") {
    const a = adviserOf(w, f);
    return `${a.name} answers for ${you}: a fight they'd say "take it" to is accepted, the rest come to ${you}. Only as good as their read.`;
  }
  return `Every offer waits in the inbox for ${w.career.mode === "manager" ? "the agency" : "you"} to answer, as now.`;
}

/** Why no order answers an offer, or null when one may. */
export function outsideOrders(w: World, f: Fighter, o: FightOffer): string | null {
  if (o.shortNotice || o.stay) return "Short notice";
  if (o.promo !== f.promo || o.debut) return "Another promotion";
  if (o.div !== f.div || o.limit || o.catchweight) return "Another weight";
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

/**
 * The orders at work: an open offer made today or yesterday (an offer made after the day's pass
 * is seen the next morning) that the order takes is accepted, and its message says why.
 */
export function ordersDaily(w: World): void {
  for (const o of [...w.career.fightOffers]) {
    if (o.status !== "open" || o.made < w.day - 1) continue;
    const f = w.fighters[o.fighter];
    if (!f || !orderTakes(w, f, o)) continue;
    const order = orderOf(w, f);
    acceptFight(w, o.id);
    if (w.career.fightOffers.find((x) => x.id === o.id)?.status !== "accepted") continue;
    for (const m of w.inbox) if (m.ref === o.id && m.kind === "offer") m.done = order === "adviser" ? `Accepted: ${adviserOf(w, f).name}'s call` : DONE[order];
  }
}

/** Set the order: from the question, the Contracts page or the Agency page. */
export function setOfferOrder(w: World, f: Fighter, o: OfferOrder): string {
  const fc = w.career.fc[f.id];
  if (!fc || !OFFER_ORDERS.includes(o)) return "";
  fc.offers = o === "ask" ? undefined : o;
  touch(w);
  const who = w.career.mode === "manager" ? `${f.surname}'s offers` : "Offers";
  if (o === "all") return `${who}: every ordinary fight accepted the day it arrives.`;
  if (o === "ranked") return `${who}: ranked opponents accepted, the rest asked.`;
  if (o === "adviser") return `${who}: ${adviserOf(w, f).name} answers, and sends on the ones they wouldn't take.`;
  return `${who}: each one asked.`;
}

/** The question when a deal is signed: how offers under it are answered. The order now comes first. */
export function askOrders(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc || !f.promo || !f.ctrl) return;
  const p = PROMOTIONS[f.promo];
  if (p.tier === "tryout") return;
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
      ? `${f.first} is signed with the ${p.short} and asks how the agency wants fight offers handled: each one brought in, or answered on the day. Short-notice calls, other weights and title defences still come in. It can be changed any time on the Contracts page or the Agency page.`
      : `The deal's done. How do you want ${p.short} fight offers handled? I can bring you each one, or answer on the day. Short-notice calls, other weights and title defences still come to you. It can be changed any time on the Contracts page.`,
    needs: true,
    actions: list.map((o, i) => ({ id: `order:${o}`, label: orderLabel(w, f, o), primary: i === 0, hint: orderNote(w, f, o) })),
  });
}

export function answerOrders(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  return f ? setOfferOrder(w, f, action.slice("order:".length) as OfferOrder) : "";
}
