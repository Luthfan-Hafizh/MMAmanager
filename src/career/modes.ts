// Other ways to play the same world. Coach mode: a retired fighter opens a gym and takes on one
// protégé (the agency runs alongside). Promoter mode: buy a regional promotion, set the ticket
// price, book its main events and keep its profits. Challenges, chosen at the start: hardcore
// (three losses and the career is over), the belt collector (three regional belts), and the
// no-scene start (a garage gym and nothing else).

import { fmtDate } from "../core/time";
import { clamp, money } from "../core/util";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Fighter, Gym, MMAEvent, World } from "../model/types";
import { addNews, fullName, nextId, promoRoster, touch, touchRoster } from "../world/core";
import { makeBout, orderCard } from "../world/matchmaking";
import { notify } from "./inbox";
import { ledger } from "./money";
import { retirePlayer } from "./retire";
import { gymsChanged } from "../world/create";

/** A protégé's milestones: the coach is told. */
export function coachMonthly(w: World): void {
  const c = w.career.coach;
  const p = c ? w.fighters[c.protege] : null;
  if (!c || !p) return;
  const m = c.marks ?? [];
  const say = (k: string, text: string) => {
    if (m.includes(k)) return;
    m.push(k);
    notify(w, { kind: "client", fighter: p.id, from: "Team " + (w.fighters[w.career.retiredFighter ?? ""]?.surname ?? ""), subject: "The protégé", body: text });
  };
  if (p.promo && PROMOTIONS[p.promo].tier !== "amateur" && p.rec.w + p.rec.l > 0) say("pro", `${fullName(p)} is a professional now, ${p.rec.w}-${p.rec.l}. The first step of the road you walked.`);
  if (p.promo === "ufc" || p.promo === "pfl" || p.promo === "one") say("big", `${fullName(p)} has made it to the ${PROMOTIONS[p.promo].short}. Whatever happens now, the coaching got there.`);
  if (p.reigns > 0) say("belt", `${fullName(p)} is a champion. The coach's corner, the coach's belt.`);
  c.marks = m;
}

// ---------- promoter mode ----------

/** What a regional promotion costs to buy: a show of 46 prestige about $2 million. */
export function promoPrice(id: PromoId): number {
  const p = PROMOTIONS[id];
  return Math.round((p.prestige ** 2 * 1000) / 50_000) * 50_000;
}

export function buyable(w: World): PromoId[] {
  return PROMO_IDS.filter((id) => PROMOTIONS[id].tier === "regional" && id !== w.career.promoter?.id);
}

/** Owning a promotion is something to think about: you own one, or the bank holds half the price of the cheapest. */
export function promoterInReach(w: World): boolean {
  return !!w.career.promoter || w.career.money >= 0.5 * Math.min(...buyable(w).map(promoPrice));
}

export function buyPromotion(w: World, id: PromoId): string {
  const price = promoPrice(id);
  if (w.career.promoter) return "You already own a promotion. Sell it first.";
  if (w.career.money < price) return `${PROMOTIONS[id].short} costs ${money(price)}.`;
  ledger(w, { amount: -price, what: `Bought ${PROMOTIONS[id].name}`, cat: "other" });
  w.career.promoter = { id, since: w.day, price: 1, profit: 0, events: 0, paid: price };
  addNews(w, { kind: "other", promo: id, big: true, text: `${PROMOTIONS[id].name} has a new owner: ${w.career.name} buys the promotion for ${money(price)}.` });
  touch(w);
  return `${PROMOTIONS[id].short} is yours.`;
}

export function sellPromotion(w: World): string {
  const pr = w.career.promoter;
  if (!pr) return "";
  const value = Math.round(promoPrice(pr.id) * 0.9 / 10_000) * 10_000;
  ledger(w, { amount: value, what: `Sold ${PROMOTIONS[pr.id].name}`, cat: "other" });
  w.career.promoter = undefined;
  touch(w);
  return `Sold for ${money(value)}.`;
}

export function setTicketPrice(w: World, x: number): void {
  if (w.career.promoter) w.career.promoter.price = clamp(x, 0.5, 2);
  touch(w);
}

/** An owned card's books: the gate against the purses. */
export function eventBooks(w: World, ev: MMAEvent, price: number): { crowd: number; gate: number; purses: number; tv: number; profit: number } {
  const p = PROMOTIONS[ev.promo];
  const bouts = ev.bouts.map((id) => w.bouts[id]).filter((b) => b && b.status !== "cancelled");
  const pops = bouts.flatMap((b) => [w.fighters[b.a]?.pop ?? 0, w.fighters[b.b]?.pop ?? 0]);
  const star = Math.max(0, ...pops);
  const mean = pops.length ? pops.reduce((a, b) => a + b, 0) / pops.length : 0;
  const base = 900 + p.prestige * 40 + star * 45 + mean * 30;
  const crowd = Math.round(clamp(base * clamp(1.45 - 0.45 * price, 0.3, 1.2), 200, 15_000));
  const gate = Math.round(crowd * 45 * price);
  const tv = Math.round(p.prestige * 900 + star * 300);
  const purses = bouts.reduce((a, b) => a + (w.fighters[b.a]?.contract?.show ?? 2000) + (w.fighters[b.b]?.contract?.show ?? 2000) * 1.2, 0);
  return { crowd, gate, purses: Math.round(purses), tv, profit: Math.round(gate + tv - purses - 15_000) };
}

/** After an owned promotion's card: the profit (or the loss) is the player's. */
export function promoterAfterEvent(w: World, ev: MMAEvent): void {
  const pr = w.career.promoter;
  if (!pr || ev.promo !== pr.id) return;
  const bk = eventBooks(w, ev, pr.price);
  ledger(w, { amount: bk.profit, what: `${ev.name}: gate ${money(bk.gate)}, TV ${money(bk.tv)}, purses ${money(bk.purses)}`, cat: "other" });
  pr.profit += bk.profit;
  pr.events++;
  // A full house builds the promotion's name; an empty one costs it.
  const rise = (w.hist ??= {}).rise ??= {};
  const step = bk.crowd >= 4000 ? 0.5 : bk.crowd < 1200 ? -0.4 : 0.1;
  rise[pr.id] = clamp((rise[pr.id] ?? 0) + step, -12, 20);
  notify(w, { kind: "money", from: `${PROMOTIONS[pr.id].short} office`, subject: `${ev.name}: ${bk.profit >= 0 ? "a profit" : "a loss"} of ${money(Math.abs(bk.profit))}`, body: `${bk.crowd.toLocaleString("en-US")} in ${ev.venue}. Gate ${money(bk.gate)}, the TV money ${money(bk.tv)}, purses ${money(bk.purses)}, the venue and production about $15,000.`, facts: [{ k: "Crowd", v: bk.crowd.toLocaleString("en-US") }, { k: "Profit", v: money(bk.profit), tone: bk.profit >= 0 ? "good" : "bad" }] });
}

/** The owner books the main event of the next card: two fighters of the promotion, free on the night. */
export function bookMainEvent(w: World, evId: string, aId: string, bId: string): string {
  const pr = w.career.promoter;
  const ev = w.events[evId];
  const a = w.fighters[aId];
  const b = w.fighters[bId];
  if (!pr || !ev || ev.promo !== pr.id || ev.status === "done" || !a || !b || a.id === b.id) return "";
  if (a.booked || b.booked) return "One of them is already booked.";
  if (a.div !== b.div) return "Same division only.";
  const champ = w.promos[pr.id].champs[a.div];
  const kind = champ === a.id || champ === b.id ? "title" : "regular";
  const bout = makeBout(w, ev, a, b, kind);
  bout.headline = true;
  orderCard(w, ev);
  addNews(w, { kind: "booking", promo: pr.id, ev: ev.id, fighters: [a.id, b.id], text: `${ev.name} has its main event: ${fullName(a)} vs ${fullName(b)}${kind === "title" ? ` for the ${DIVISIONS[a.div].name.toLowerCase()} title` : ""}.` });
  touch(w);
  return "Main event booked.";
}

export function ownedRoster(w: World): Fighter[] {
  const pr = w.career.promoter;
  return pr ? promoRoster(w, pr.id).filter((f) => f.status === "active").sort((a, b) => b.pop - a.pop || ovrOf(b.attrs) - ovrOf(a.attrs)) : [];
}

// ---------- challenges ----------

export const CHALLENGES = [
  {
    v: "none",
    label: "None",
    what: "The ordinary career.",
    goal: "Whatever you want it to be: a belt, a legacy, a pay day.",
    rules: ["No extra rules. Lose, regroup and come back as many times as it takes."],
    start: "The start you pick on the next screens.",
    tip: "The best way to learn the game.",
  },
  {
    v: "hardcore",
    label: "Hardcore",
    what: "Three professional losses and the career is over. No second chances.",
    goal: "A whole career with fewer than three professional losses.",
    rules: [
      "The third professional loss ends the career on the spot: your fighter retires.",
      "Amateur losses, draws and no contests don't count.",
      "A disputed decision that's overturned on appeal gives the loss back.",
      "Your fighter's Story panel counts the losses left.",
    ],
    start: "The start you pick: the same fighter, the same world.",
    tip: "Choosing fights is the game now. Turn down bad style matchups and short-notice gambles, and use the towel before a beating becomes a loss you can't afford.",
  },
  {
    v: "belts",
    label: "Belt collector",
    what: "Win the belts of three different regional promotions.",
    goal: "Hold the title of three different regional promotions (Cage Warriors, LFA and the like).",
    rules: [
      "Any reign counts, interim ones too, even if it's lost in the first defence.",
      "UFC, PFL and ONE belts don't count: it's about the regional scene.",
      "When the third belt is won, the challenge is complete and the career goes on.",
      "Your fighter's Story panel counts the belts.",
    ],
    start: "The start you pick. A pro debut at a regional show is the quickest road.",
    tip: "Don't rush to the big leagues. Win a belt, then let the contract run out and sign with a promotion in another region.",
  },
  {
    v: "noscene",
    label: "No scene",
    what: "A garage gym, no coaches worth the name, almost no money. Build it from nothing.",
    goal: "Make it with nothing behind you. No end point: how far can a garage take you?",
    rules: [
      "Your fighter trains at a garage gym in their home city: reputation 22, facilities 18, coaches rated 25 to 30.",
      "The bank starts at $800 at most.",
      "Growth is slower than in a real camp, and good sparring is hard to find.",
      "You can move to a better gym once the money and the results allow it.",
    ],
    start: "Your created fighter, in the garage, with $800.",
    tip: "Early purses and a cheap sponsor pay for the first real gym. Win the local shows first.",
  },
] as const;
export type ChallengeId = (typeof CHALLENGES)[number]["v"];

/** At the start: the no-scene fighter's garage gym and empty pockets. */
export function setupChallenge(w: World, f: Fighter, ch: ChallengeId | undefined): void {
  if (!ch || ch === "none") return;
  w.career.challenge = { id: ch, since: w.day };
  if (ch === "noscene") {
    const c = countryOf(f.country);
    const g: Gym = { id: nextId(w, "gym"), name: `${c.cities[0]} Garage Gym`, country: f.country, city: c.cities[0], rep: 22, facilities: 18, coaches: { head: 30, striking: 30, grappling: 25, wrestling: 25, sc: 25 }, headCoach: "Nobody, really", fee: 0, garage: true };
    w.gyms[g.id] = g;
    gymsChanged(w);
    f.gym = g.id;
    touchRoster(w, f);
    w.career.money = Math.min(w.career.money, 800);
  }
}

export function challengeDaily(w: World): void {
  const ch = w.career.challenge;
  if (!ch || ch.done) return;
  const f = w.fighters[w.career.fighters[0] ?? ""];
  if (!f) return;
  if (ch.id === "hardcore" && f.rec.l >= 3 && !(f.booked && w.bouts[f.booked]?.status === "booked")) {
    ch.done = { day: w.day, ok: false };
    notify(w, { kind: "info", fighter: f.id, from: "Hardcore", subject: "Three losses: the career is over", body: `The third professional loss. Hardcore rules: ${fullName(f)}'s career ends here, ${f.rec.w}-${f.rec.l}.` });
    retirePlayer(w, f);
    return;
  }
  if (ch.id === "belts") {
    const won = new Set(w.career.challengeBelts ?? []);
    for (const id of PROMO_IDS) {
      if (PROMOTIONS[id].tier !== "regional") continue;
      if (w.promos[id].reigns.some((r) => r.fighter === f.id)) won.add(id);
    }
    w.career.challengeBelts = [...won];
    if (won.size >= 3) {
      ch.done = { day: w.day, ok: true };
      notify(w, { kind: "title", fighter: f.id, from: "Belt collector", subject: "Three regional belts", body: `${[...won].map((id) => PROMOTIONS[id].short).join(", ")}: three promotions, three belts. Challenge complete on ${fmtDate(w.day)}.` });
    }
  }
}

export function challengeText(w: World): string | null {
  const ch = w.career.challenge;
  if (!ch) return null;
  const f = w.fighters[w.career.fighters[0] ?? ""];
  if (ch.id === "hardcore") return ch.done ? "Hardcore: over." : `Hardcore: ${f ? 3 - f.rec.l : "?"} loss${f && 3 - f.rec.l === 1 ? "" : "es"} left.`;
  if (ch.id === "belts") return ch.done ? "Belt collector: complete." : `Belt collector: ${(w.career.challengeBelts ?? []).length} of 3 regional belts.`;
  if (ch.id === "noscene") return "No scene: from a garage gym.";
  return null;
}

export function modesMonthly(w: World): void {
  coachMonthly(w);
}
