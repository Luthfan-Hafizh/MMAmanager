// Before saying yes to a fight the manager can ask for something, as in real life: more
// money, a guaranteed bonus, the main card, a step up next time, a later card. One ask an
// offer. The matchmaker answers yes, meets you halfway or says no; a champion, a ranked
// name and good terms make a yes likelier. A no never takes the fight away: the offer
// stands as it was.
//
// A short-notice call is the one time the fighter holds the cards: the promotion has a hole
// in its card and days to fill it, so it pays more, agrees to a catchweight when the cut
// can't be made in time, and the closer the fight the likelier a yes.
//
// And the promotion remembers who saved its card: the fighter who steps in is
// owed a favour, paid back as a better purse on the next offer and one fight
// that can be turned down without a word against them.

import type { Rng } from "../core/rng";
import { clamp, money, noticeText, plural, WithA } from "../core/util";
import { fmtDate } from "../core/time";
import { PROMOTIONS, type PromoId, The, the } from "../data/promotions";
import type { Bout, Fact, FightOffer, Fighter, FighterCareer, MMAEvent, World } from "../model/types";
import { availableFrom, isChampion, isInterim, rankOf } from "../world/core";
import { boutLimit, classLimit, cutCheck, noticeHurt } from "./shortnotice";
import { adjustRapport, rapport } from "./promoter";
import { beltCard, sameLevel } from "../world/oneseries";

export type SnAsk = "money" | "catch" | "next" | "spot" | "bonus" | "travel" | "later";

export interface AskChoice {
  id: SnAsk;
  label: string;
  /** What the manager says to the matchmaker. */
  say: string;
  /** How it is likely to go. */
  odds: "likely" | "even" | "long";
  take: string;
}

/** How a favour is paid back. */
export const THANKS_PAY = 0.1;
/** How long the promotion remembers it. */
export const FAVOUR_DAYS = 365;

function leverage(w: World, o: FightOffer, f: Fighter): number {
  const days = Math.max(0, o.day - w.day);
  const r = rapport(w, f.id, o.promo);
  const rk = rankOf(w, f);
  const valuable = (rk !== null && rk <= 10) || isChampion(w, f) || f.pop >= 45;
  // An ordinary offer, with months to find somebody else: what counts is who is asking. A belt most
  // of all, then a place in the top five, a following and a run of wins; a raise last time counts against another.
  if (!o.shortNotice) {
    const belt = isChampion(w, f) || isInterim(w, f);
    return (r - 50) / 120 + (belt ? 0.2 : rk !== null && rk <= 5 ? 0.12 : valuable ? 0.06 : 0) + (f.pop >= 65 ? 0.08 : 0) + (f.streak >= 3 ? 0.05 : f.streak < 0 ? -0.08 : 0) - (raisedLately(w, o) ? 0.12 : 0);
  }
  // The closer the fight, the more they need you; a debut call has less to give.
  return 0.25 * noticeHurt(days) + (r - 50) / 120 + (valuable ? 0.1 : 0) - (o.debut ? 0.1 : 0);
}

/** More money got out of this promotion for a fight in the last ten months: the next ask meets a harder face. */
function raisedLately(w: World, o: FightOffer): boolean {
  return w.career.fightOffers.some((x) => x.id !== o.id && x.fighter === o.fighter && x.promo === o.promo && x.status === "accepted" && w.day - x.made < 300 && (x.raised || x.asked === "money"));
}

function band(p: number): AskChoice["odds"] {
  return p >= 0.6 ? "likely" : p >= 0.4 ? "even" : "long";
}

export const CATCH_LB = (limit: number) => (limit <= 135 ? 3 : limit <= 170 ? 5 : 8);

/** The fight behind an open offer. */
function boutFor(w: World, o: FightOffer): Bout | undefined {
  return Object.values(w.bouts).find((x) => x.pending === o.id);
}

/**
 * Whether this offer can be bargained over at all. Not an amateur's, a tryout's or a bracket's
 * fight (the terms are the same for everyone in it), a new opponent in a fight already signed, or
 * twice over the same offer.
 */
export function canAsk(w: World, o: FightOffer): boolean {
  const tier = PROMOTIONS[o.promo].tier;
  if (o.status !== "open" || o.stay || o.asked || tier === "amateur" || tier === "tryout" || o.show <= 0) return false;
  if (o.shortNotice) return true;
  const b = boutFor(w, o);
  return !!b && !b.rtu && !b.gp && !b.am && !b.farewell;
}

function chances(w: World, o: FightOffer, f: Fighter): Record<SnAsk, number> {
  const lev = leverage(w, o, f);
  // The promotion can wait on an ordinary offer: money and guarantees come harder.
  if (!o.shortNotice)
    return {
      money: clamp(0.3 + lev, 0.08, 0.8), catch: 0, next: clamp(0.42 + lev, 0.12, 0.85),
      spot: clamp(0.4 + lev, 0.12, 0.85), bonus: clamp(0.14 + lev, 0.04, 0.7), travel: clamp(0.6 + lev, 0.2, 0.92), later: clamp(0.5 + lev, 0.2, 0.88),
    };
  return {
    money: clamp(0.4 + lev, 0.1, 0.9), catch: clamp(0.62 + lev, 0.2, 0.95), next: clamp(0.5 + lev, 0.15, 0.9),
    // A better slot costs the promotion little; a guaranteed bonus is real money; travel is cheap and usual.
    spot: clamp(0.5 + lev, 0.15, 0.9), bonus: clamp(0.32 + lev, 0.08, 0.85), travel: clamp(0.72 + lev, 0.3, 0.95), later: 0,
  };
}

/**
 * A later card this fight could go on: the promotion's next ones from `from` to `to` days past the
 * date offered, a UFC title fight only on a numbered card, with the opponent free that long.
 */
function laterCard(w: World, o: FightOffer, from: number, to: number): MMAEvent | null {
  const title = o.kind === "title" || o.kind === "interim" || o.kind === "vacant";
  const opp = w.fighters[o.opp];
  if (!opp || availableFrom(opp) > o.day) return null;
  for (const id of w.upcoming) {
    const e = w.events[id];
    if (!e || e.promo !== o.promo || e.id === o.ev || e.status === "done" || e.real || e.day < o.day + from) continue;
    if (e.day > o.day + to) break;
    if ((title && !beltCard(e)) || !sameLevel(w.events[o.ev], e)) continue;
    return e;
  }
  return null;
}

/** The bonus asked for: half a performance bonus in the UFC, half the show money elsewhere. */
export function sureBonus(o: FightOffer): number {
  return o.promo === "ufc" ? 25000 : Math.max(1000, Math.round((o.show * 0.5) / 500) * 500);
}

/** The asks open on an ordinary offer: no hole in the card to lean on, so smaller asks and longer odds. */
function ordinaryAsks(w: World, o: FightOffer, f: Fighter): AskChoice[] {
  const p = chances(w, o, f);
  const tier = PROMOTIONS[o.promo].tier;
  const big = tier === "major" || tier === "league";
  const title = o.kind === "title" || o.kind === "interim" || o.kind === "vacant" || o.kind === "bmf";
  const belt = isChampion(w, f) || isInterim(w, f);
  const rk = rankOf(w, f);
  const out: AskChoice[] = [];
  if (!o.raised) {
    const say = belt ? "The champion sells the card: pay like it." : rk !== null && rk <= 5 ? "That's a top-five fight. Pay a top-five purse." : f.streak >= 3 ? `${f.streak} wins in a row says the old number is old.` : "We like the fight. We'd like it more with a better number.";
    const last = raisedLately(w, o);
    out.push({ id: "money", label: "More money", say, odds: band(p.money), take: `About 15% more to show and to win. Meeting halfway is common.${last ? ` You got a raise for the last one, and they remember.` : ""}` });
  }
  if (big) out.push({ id: "bonus", label: `${WithA(money(sureBonus(o)))} bonus, guaranteed`, say: "Guarantee a bonus and it's signed today.", odds: band(p.bonus), take: "Paid whatever happens in the fight. Rare outside a short-notice save: champions and stars get it." });
  else out.push({ id: "travel", label: "Travel paid for the team", say: "Cover the coaches' flights and the hotel.", odds: band(p.travel), take: "The travel and hotel off your purse. Regional promotions agree to this most of the time." });
  const b = boutFor(w, o);
  if (b && big && b.order > 4 && !title) out.push({ id: "spot", label: "A main-card spot", say: "Put it where people can see it.", odds: band(p.spot), take: "The fight moves up to the main card: more viewers and more popularity, win or lose." });
  if (!belt && (rk === null || rk > 3)) out.push({ id: "next", label: "A ranked opponent next", say: "We take this one, you give us a step up after.", odds: band(p.next), take: "A promise about the next fight, win or lose: a name ranked above you." });
  // A main event at home was asked for with its night: there's no later one to take it to.
  const to = o.home ? null : laterCard(w, o, 21, 91);
  if (to) out.push({ id: "later", label: "A later card", say: "Same fight, more time to get ready.", odds: band(p.later), take: `${to.name}, ${fmtDate(to.day)}, or the first card after the one offered if they meet you halfway. ${The(o.promo)} keeps the purse as it is.` });
  return out;
}

/** The asks open on this call, each with how the matchmaker is likely to take it. */
export function askChoices(w: World, o: FightOffer): AskChoice[] {
  if (!canAsk(w, o)) return [];
  const f = w.fighters[o.fighter];
  if (!o.shortNotice) return ordinaryAsks(w, o, f);
  const p = chances(w, o, f);
  const days = Math.max(1, o.day - w.day);
  const limit = boutLimit(o);
  const cut = cutCheck(f, limit, days);
  const out: AskChoice[] = [
    { id: "money", label: "More money", say: "It's short notice: pay like it.", odds: band(p.money), take: "About 30% more to show and to win. Meeting halfway is common." },
  ];
  const title = o.kind === "title" || o.kind === "interim" || o.kind === "vacant" || o.kind === "bmf";
  if (!o.limit && o.div === f.div && !title && (cut.risk === "normal" || cut.risk === "hard" || cut.risk === "too much")) {
    const lb = CATCH_LB(limit);
    out.push({ id: "catch", label: `A ${limit + lb} lb catchweight`, say: `We can't cut ${cut.lb} lb safely in ${noticeText(days)}.`, odds: band(p.catch), take: `${lb} lb over the limit makes the cut ${cutCheck(f, limit + lb, days).risk === "too much" ? "still very hard" : "safer"}. Promotions agree to this often on short notice.` });
  }
  const tier = PROMOTIONS[o.promo].tier;
  const b = Object.values(w.bouts).find((x) => x.pending === o.id);
  // The prelims: a spot on the main card means the TV audience and a bigger name after.
  if (b && (tier === "major" || tier === "league") && b.order > 4 && !title) {
    out.push({ id: "spot", label: "A main-card spot", say: "If we save your card, put us where people can see it.", odds: band(p.spot), take: "The fight moves up to the main card: more viewers and more popularity, win or lose." });
  }
  if (tier === "major" || tier === "league") {
    out.push({ id: "bonus", label: `${WithA(money(sureBonus(o)))} bonus, guaranteed`, say: "Guarantee a bonus and we're in.", odds: band(p.bonus), take: "Paid whatever happens in the fight. Promotions agree to it for the fighter who saves a card, but not often." });
  } else {
    out.push({ id: "travel", label: "Travel paid for the team", say: "Cover the coaches' flights and the hotel.", odds: band(p.travel), take: "The travel and hotel off your purse. Regional promotions agree to this most of the time." });
  }
  const rk = rankOf(w, f);
  if (rk === null || rk > 3) {
    out.push({ id: "next", label: "A ranked opponent next", say: "We save your card, you give us a step up after.", odds: band(p.next), take: "A promise about the next fight, win or lose: a name ranked above you." });
  }
  return out;
}

/** Make the ask. The offer stays open whatever the answer; the reply comes as a new message. */
export function askOnOffer(w: World, rng: Rng, o: FightOffer, ask: SnAsk): { text: string; facts: Fact[]; tone: "good" | "warn" | "bad" } {
  const f = w.fighters[o.fighter];
  const opp = w.fighters[o.opp];
  const p = PROMOTIONS[o.promo];
  const b = Object.values(w.bouts).find((x) => x.pending === o.id);
  const chance = chances(w, o, f)[ask];
  const roll = rng.next();
  const answer = roll < chance ? "yes" : roll < chance + 0.3 ? "half" : "no";
  o.asked = ask;
  const facts: Fact[] = [];
  let text: string;
  if (ask === "money") {
    if (answer === "no") text = `${The(p.id)} won't move on the money: "${money(o.show)} is ${o.shortNotice ? "already short-notice pay" : "what the fight pays"}." The offer stands as it was.`;
    else {
      const k = o.shortNotice ? (answer === "yes" ? 1.3 : 1.15) : answer === "yes" ? 1.15 : 1.07;
      const from = o.show;
      o.show = Math.round((o.show * k) / 100) * 100;
      o.win = Math.round((o.win * k) / 100) * 100;
      const purse = `${money(o.show)} to show${o.win ? ` and ${money(o.win)} to win` : ""}`;
      text = answer === "yes" ? `Done: ${the(p.id)} pays ${purse}, up from ${money(from)}. ${o.shortNotice ? "They need the fight." : "You're worth it to them."}` : `They meet you halfway: ${purse}, up from ${money(from)}. "That's as far as it goes."`;
      facts.push({ k: "Purse", v: o.win ? `${money(o.show)} + ${money(o.win)} to win` : money(o.show), tone: "good" });
    }
  } else if (ask === "catch") {
    const limit = classLimit(o.promo, o.div);
    const full = CATCH_LB(limit);
    const lb = answer === "yes" ? full : answer === "half" ? Math.max(2, Math.round(full / 2)) : 0;
    if (!lb) text = `${opp.surname}'s team won't agree to a catchweight: it's ${limit} lb or nothing. The offer stands as it was.`;
    else {
      o.limit = limit + lb;
      if (b) b.limit = o.limit;
      const cut = cutCheck(f, o.limit, Math.max(1, o.day - w.day));
      text = `${opp.surname}'s team agrees to ${o.limit} lb${answer === "half" ? ` (not the ${limit + full} you asked for)` : ""}. ${cut.lb > 0 ? `That leaves ${cut.lb} lb to cut.` : "There's no cut left to make."}`;
      facts.push({ k: "Weight", v: `${o.limit} lb catchweight`, tone: "good" });
    }
  } else if (ask === "later") {
    const ev = w.events[o.ev];
    const to = answer === "yes" ? laterCard(w, o, 21, 91) : answer === "half" ? laterCard(w, o, 7, 91) : null;
    if (!to || !b || !ev) text = `"That's the card we need it on." The date stays ${fmtDate(o.day)}; the offer stands as it was.`;
    else {
      ev.bouts = ev.bouts.filter((x) => x !== b.id);
      to.bouts.push(b.id);
      b.ev = to.id;
      b.day = to.day;
      o.ev = to.id;
      o.day = to.day;
      orderCardFn?.(w, ev);
      orderCardFn?.(w, to);
      text = `${answer === "yes" ? "Done" : "Not as late as you wanted, but later"}: the fight goes on ${to.name}, ${fmtDate(to.day)} in ${to.city}. That's ${plural(Math.round((to.day - w.day) / 7), "week")} to get ready.`;
      facts.push({ k: "Now at", v: `${to.name}, ${fmtDate(to.day)}`, tone: "good" }, { k: "Was", v: `${ev.name}, ${fmtDate(ev.day)}` });
    }
  } else if (ask === "spot") {
    if (answer === "no" || !b) text = `"The main card is set." The fight stays where it is on the prelims; the offer stands as it was.`;
    else {
      b.feature = true;
      const ev = w.events[b.ev];
      if (ev) orderCardFn?.(w, ev);
      text = answer === "yes" ? `Done: the fight moves to the main card of ${ev?.name ?? "the event"}.` : `Halfway: the last fight on the main card if the order allows; "no promises past that". The fight moves up.`;
      facts.push({ k: "Card", v: "Main card", tone: "good" });
    }
  } else if (ask === "bonus") {
    const amount = answer === "yes" ? sureBonus(o) : answer === "half" ? Math.round(sureBonus(o) / 2 / 500) * 500 : 0;
    if (!amount || !b) text = `"Bonuses are earned in the cage." No guarantee; the offer stands as it was.`;
    else {
      b.sure = { f: f.id, amount };
      text = answer === "yes" ? `Agreed: ${money(amount)} on top of the purse, whatever happens.` : `They meet you halfway: ${money(amount)} guaranteed. "Win big and there's more."`;
      facts.push({ k: "Guaranteed bonus", v: money(amount), tone: "good" });
    }
  } else if (ask === "travel") {
    if (answer === "no" || !b) text = `"Our budget is our budget." The travel stays on you; the offer stands as it was.`;
    else {
      b.travelPaid = f.id;
      text = answer === "yes" ? `Done: ${the(p.id)} books the flights and the hotel for the team.` : `They'll book the hotel and the flights for you and one coach. Close enough: the travel is off your purse.`;
      facts.push({ k: "Travel", v: "Paid by the promotion", tone: "good" });
    }
  } else {
    const fc = w.career.fc[f.id];
    if (answer === "no") text = `"Let's see how the fight goes first." No promise about what comes next; the offer stands as it was.`;
    else {
      if (fc) fc.want = { promo: o.promo, kind: "up", until: w.day + (answer === "yes" ? 240 : 150) };
      text = answer === "yes" ? `Agreed: take this one and the next offer from ${the(p.id)} is a ranked opponent above you, win or lose.` : `A softer promise: "We'll look after you." The next offer should be a step up, if it comes soon.`;
      facts.push({ k: "Promised", v: answer === "yes" ? "A ranked opponent next" : "A step up next, if it comes soon", tone: answer === "yes" ? "good" : undefined });
    }
  }
  // A refusal costs nothing on short notice, but asking is noticed by a matchmaker who's already strained.
  if (answer === "no" && rapport(w, f.id, o.promo) < (o.shortNotice ? 40 : 50)) adjustRapport(w, f, o.promo, -1, `Bargained over the ${o.shortNotice ? "short-notice call against" : "fight with"} ${opp.surname}`);
  facts.push({ k: "Answer by", v: o.expires <= w.day ? "Today" : fmtDate(o.expires) });
  return { text, facts, tone: answer === "yes" ? "good" : answer === "half" ? "warn" : "bad" };
}

/** Set by world/matchmaking.ts, which imports this file: the card is put in order again after a spot is won. */
let orderCardFn: ((w: World, ev: import("../model/types").MMAEvent) => void) | null = null;
export function setOrderCard(fn: (w: World, ev: import("../model/types").MMAEvent) => void): void {
  orderCardFn = fn;
}

// ---------- the favour ----------

/** Saving a card: the promotion owes the fighter one. */
export function owe(w: World, f: Fighter, o: FightOffer): void {
  const fc = w.career.fc[f.id];
  if (!fc || PROMOTIONS[o.promo].tier === "amateur") return;
  fc.favour = { promo: o.promo, day: w.day, opp: o.opp, ev: o.ev };
}

export function favourFrom(w: World, fighter: string, promo: PromoId): NonNullable<FighterCareer["favour"]> | null {
  const v = w.career.fc[fighter]?.favour;
  return v && v.promo === promo && w.day - v.day <= FAVOUR_DAYS ? v : null;
}

/** The thank-you message from the matchmaker, sent when the call is taken. */
export function thanksText(w: World, f: Fighter, o: FightOffer): string {
  const p = PROMOTIONS[o.promo];
  const ev = w.events[o.ev];
  const days = Math.max(0, o.day - w.day);
  return `You saved ${ev?.name ?? "the card"} on ${noticeText(days)}, and ${the(p.id)} won't forget it. The next fight we offer you comes with a thank-you on the purse, and if there's one fight in the next year you need to say no to, say no: nobody here will hold it against you.`;
}
