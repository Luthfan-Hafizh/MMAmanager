// A short-notice call is the one time the fighter holds the cards: the promotion
// has a hole in its card and days to fill it. So, as in real life, the manager
// can ask for something before saying yes: more money, a catchweight so the cut
// is safe, or a ranked opponent next time. One ask per call. The matchmaker
// answers yes, meets you halfway or says no, and the closer the fight and the
// better the relationship, the likelier a yes. A no never takes the fight away:
// the offer stands as it was.
//
// And the promotion remembers who saved its card: the fighter who steps in is
// owed a favour, paid back as a better purse on the next offer and one fight
// that can be turned down without a word against them.

import type { Rng } from "../core/rng";
import { clamp, money, noticeText } from "../core/util";
import { fmtDate } from "../core/time";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import type { Fact, FightOffer, Fighter, FighterCareer, World } from "../model/types";
import { fullName, isChampion, rankOf } from "../world/core";
import { cutCheck, noticeHurt } from "./shortnotice";
import { adjustRapport, rapport } from "./promoter";

export type SnAsk = "money" | "catch" | "next";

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
  // The closer the fight, the more they need you; a debut call has less to give.
  return 0.25 * noticeHurt(days) + (r - 50) / 120 + (valuable ? 0.1 : 0) - (o.debut ? 0.1 : 0);
}

function band(p: number): AskChoice["odds"] {
  return p >= 0.6 ? "likely" : p >= 0.4 ? "even" : "long";
}

const CATCH_LB = (limit: number) => (limit <= 135 ? 3 : limit <= 170 ? 5 : 8);

/** Whether this call can be bargained over at all. */
export function canAsk(w: World, o: FightOffer): boolean {
  return o.status === "open" && o.shortNotice && !o.stay && !o.asked && PROMOTIONS[o.promo].tier !== "amateur" && o.show > 0;
}

function chances(w: World, o: FightOffer, f: Fighter): Record<SnAsk, number> {
  const lev = leverage(w, o, f);
  return { money: clamp(0.4 + lev, 0.1, 0.9), catch: clamp(0.62 + lev, 0.2, 0.95), next: clamp(0.5 + lev, 0.15, 0.9) };
}

/** The asks open on this call, each with how the matchmaker is likely to take it. */
export function askChoices(w: World, o: FightOffer): AskChoice[] {
  if (!canAsk(w, o)) return [];
  const f = w.fighters[o.fighter];
  const p = chances(w, o, f);
  const days = Math.max(1, o.day - w.day);
  const limit = o.limit ?? DIVISIONS[o.div].limit;
  const cut = cutCheck(f, limit, days);
  const out: AskChoice[] = [
    { id: "money", label: "More money", say: "It's short notice: pay like it.", odds: band(p.money), take: "About 30% more to show and to win. Meeting halfway is common." },
  ];
  const title = o.kind === "title" || o.kind === "interim" || o.kind === "vacant" || o.kind === "bmf";
  if (!o.limit && o.div === f.div && !title && (cut.risk === "normal" || cut.risk === "hard" || cut.risk === "too much")) {
    const lb = CATCH_LB(limit);
    out.push({ id: "catch", label: `A ${limit + lb} lb catchweight`, say: `We can't cut ${cut.lb} lb safely in ${noticeText(days)}.`, odds: band(p.catch), take: `${lb} lb over the limit makes the cut ${cutCheck(f, limit + lb, days).risk === "too much" ? "still very hard" : "safer"}. Promotions agree to this often on short notice.` });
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
    if (answer === "no") text = `${p.short} won't move on the money: "${money(o.show)} is already short-notice pay." The offer stands as it was.`;
    else {
      const k = answer === "yes" ? 1.3 : 1.15;
      const from = o.show;
      o.show = Math.round((o.show * k) / 100) * 100;
      o.win = Math.round((o.win * k) / 100) * 100;
      const purse = `${money(o.show)} to show${o.win ? ` and ${money(o.win)} to win` : ""}`;
      text = answer === "yes" ? `Done: ${p.short} pays ${purse}. They need the fight.` : `They meet you halfway: ${purse}, up from ${money(from)}. "That's as far as it goes."`;
      facts.push({ k: "Purse", v: o.win ? `${money(o.show)} + ${money(o.win)} to win` : money(o.show), tone: "good" });
    }
  } else if (ask === "catch") {
    const limit = DIVISIONS[o.div].limit;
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
  } else {
    const fc = w.career.fc[f.id];
    if (answer === "no") text = `"Let's see how the fight goes first." No promise about what comes next; the offer stands as it was.`;
    else {
      if (fc) fc.want = { promo: o.promo, kind: "up", until: w.day + (answer === "yes" ? 240 : 150) };
      text = answer === "yes" ? `Agreed: take this one and the next offer from ${p.short} is a ranked opponent above you, win or lose.` : `A softer promise: "We'll look after you." The next offer should be a step up, if it comes soon.`;
      facts.push({ k: "Promised", v: answer === "yes" ? "A ranked opponent next" : "A step up next, if it comes soon", tone: answer === "yes" ? "good" : undefined });
    }
  }
  // A refusal costs nothing on short notice, but asking is noticed by a matchmaker who's already strained.
  if (answer === "no" && rapport(w, f.id, o.promo) < 40) adjustRapport(w, f, o.promo, -1, `Bargained over the short-notice call against ${opp.surname}`);
  facts.push({ k: "Answer by", v: o.expires <= w.day ? "Today" : fmtDate(o.expires) });
  return { text, facts, tone: answer === "yes" ? "good" : answer === "half" ? "warn" : "bad" };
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
  return `You saved ${ev?.name ?? "the card"} on ${noticeText(days)}, and ${p.short} won't forget it. The next fight we offer ${fullName(f)} comes with a thank-you on the purse, and if there's one fight in the next year you need to say no to, say no: nobody here will hold it against you.`;
}
