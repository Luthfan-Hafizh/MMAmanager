// Other ways to play the same world. Coach mode: a retired fighter opens a gym and takes on one
// protégé (the agency runs alongside). Promoter mode: buy a regional promotion, set the ticket
// price, book its main events and keep its profits. Challenges, chosen at the start: hardcore
// (three losses and the career is over), the belt collector (three regional belts), and the
// no-scene start (a garage gym and nothing else).

import { fmtDate } from "../core/time";
import { clamp, money } from "../core/util";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId, the, The } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Fighter, Gym, MMAEvent, World } from "../model/types";
import { addNews, availableFrom, fullName, lastBout, nextId, promoRoster, touch, touchRoster } from "../world/core";
import { isTitleKind } from "../world/belts";
import { winProb } from "../world/odds";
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
  if (p.promo === "ufc" || p.promo === "pfl" || p.promo === "one") say("big", `${fullName(p)} has made it to ${the(p.promo)}. Whatever happens now, the coaching got there.`);
  if (p.reigns > 0) say("belt", `${fullName(p)} is a champion. The coach's corner, the coach's belt.`);
  c.marks = m;
}

// ---------- promoter mode ----------

/** What a regional promotion costs to buy: its name, and how many cards a year carry it. A show of 40 prestige and ten cards about $2.2 million. */
export function promoPrice(id: PromoId): number {
  const p = PROMOTIONS[id];
  return Math.round((p.prestige ** 2 * 1350 * (Math.max(6, p.eventsPerYear) / 10) ** 0.5) / 50_000) * 50_000;
}

export function buyable(w: World): PromoId[] {
  return PROMO_IDS.filter((id) => PROMOTIONS[id].tier === "regional" && id !== w.career.promoter?.id);
}

export function buyPromotion(w: World, id: PromoId): string {
  const price = promoPrice(id);
  if (w.career.promoter) return "You already own a promotion. Sell it first.";
  if (w.career.money < price) return `${The(id)} costs ${money(price)}.`;
  ledger(w, { amount: -price, what: `Bought ${PROMOTIONS[id].name}`, cat: "other" });
  w.career.promoter = { id, since: w.day, price: 1, profit: 0, events: 0, paid: price };
  addNews(w, { kind: "other", promo: id, big: true, text: `${PROMOTIONS[id].name} has a new owner: ${w.career.name} buys the promotion for ${money(price)}.` });
  touch(w);
  return `${The(id)} is yours.`;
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

/** The four ticket prices, as a share of the promotion's ordinary one. */
export const TICKETS = [0.7, 1, 1.3, 1.6];
/** What a ticket costs: a bigger name asks for more at the door. */
export const ticketMoney = (id: PromoId, x: number): number => Math.round(PROMOTIONS[id].prestige * x);

/** A show every other week hires smaller rooms, and gets less for each from the broadcaster, than one a month. */
const often = (id: PromoId, by: number): number => (10 / Math.max(6, PROMOTIONS[id].eventsPerYear)) ** by;

/** The seats in the rooms a promotion hires: its name, and the names it has under contract. */
export function seatsOf(w: World, id: PromoId): number {
  const top = promoRoster(w, id).filter((f) => f.status === "active").map((f) => f.pop).sort((x, y) => y - x).slice(0, 10);
  const known = top.length ? top.reduce((x, y) => x + y, 0) / top.length : 0;
  return Math.round(((600 + PROMOTIONS[id].prestige * 30 + known * 45) * often(id, 0.35)) / 50) * 50;
}

export interface CardBooks {
  seats: number;
  crowd: number;
  gate: number;
  tv: number;
  purses: number;
  /** The venue, the lights and the crew. */
  venue: number;
  profit: number;
}

/**
 * An owned card's books. The room fills for the fight on top (its two names, a belt) and a little for
 * the rest of the card; a dearer ticket empties it, and empties it less when people want to see that
 * fight. `more`: two fighters who aren't on the card yet, as if they were its main event.
 */
export function eventBooks(w: World, ev: MMAEvent, price: number, more?: [Fighter, Fighter], seats = seatsOf(w, ev.promo)): CardBooks {
  const p = PROMOTIONS[ev.promo];
  const pop = (id: string) => w.fighters[id]?.pop ?? 0;
  const bouts = ev.bouts.map((id) => w.bouts[id]).filter((b) => b && b.status !== "cancelled").sort((x, y) => x.order - y.order);
  const top = more ? [more[0].id, more[1].id] : bouts[0] ? [bouts[0].a, bouts[0].b] : [];
  const belt = more ? more.some((f) => w.promos[ev.promo].champs[f.div] === f.id) : !!bouts[0] && isTitleKind(bouts[0].kind);
  const names = top.map(pop).sort((x, y) => y - x);
  const draw = names.length ? names[0] * 0.65 + names[1] * 0.35 + (belt ? 6 : 0) : 0;
  const rest = bouts.flatMap((b) => [pop(b.a), pop(b.b)]);
  const under = rest.length ? rest.reduce((x, y) => x + y, 0) / rest.length : 0;
  const want = 0.33 + (draw + under * 0.3) / 50;
  const crowd = Math.round(clamp(seats * want * Math.exp(-clamp(1.3 - draw / 60, 0.5, 1.2) * (price - 1)), 150, seats));
  const gate = crowd * ticketMoney(ev.promo, price);
  const tv = Math.round(p.prestige ** 2 * 32 * often(ev.promo, 0.5) + draw * 250);
  const purse = (id: string, k: number) => (w.fighters[id]?.contract?.show ?? 2000) * k;
  const purses = Math.round(bouts.reduce((x, b) => x + purse(b.a, 1) + purse(b.b, 1.2), 0) + (more ? purse(more[0].id, 1) + purse(more[1].id, 1.2) : 0));
  const venue = Math.round(16_000 + seats * 8);
  return { seats, crowd, gate, tv, purses, venue, profit: Math.round(gate + tv - purses - venue) };
}

/** What a card does to the promotion's name: a full house builds it, half a house costs it. A year of full houses is worth about five points of prestige, however many cards make it up. */
export function nameStep(id: PromoId, b: Pick<CardBooks, "crowd" | "seats">): number {
  const full = b.crowd / Math.max(1, b.seats);
  return (full >= 0.97 ? 0.5 : full >= 0.8 ? 0.1 : full < 0.6 ? -0.4 : 0) * (10 / Math.max(6, PROMOTIONS[id].eventsPerYear));
}

/** What a promotion's cards bring in at the ordinary ticket price, on average over the ones on the calendar; null with none made yet. */
export function usualProfit(w: World, id: PromoId): number | null {
  const made = Object.values(w.events).filter((e) => e.promo === id && e.status !== "done" && e.day >= w.day && e.bouts.length >= 3);
  const seats = seatsOf(w, id);
  return made.length ? Math.round(made.reduce((s, e) => s + eventBooks(w, e, 1, undefined, seats).profit, 0) / made.length) : null;
}

/** Whether somebody can fight on that day: healthy, not suspended, nothing else booked. */
export const freeFor = (w: World, f: Fighter, day: number): boolean => f.status === "active" && !f.booked && availableFrom(f) <= day && day - (lastBout(w, f)?.day ?? -999) >= 42;

export interface MainIdea {
  a: Fighter;
  b: Fighter;
  title: boolean;
  /** The favourite's chance to win. */
  odds: number;
  crowd: number;
  profit: number;
}

/** The main events the owner's matchmaker would make for a card: names that fill the room, a belt, a fight nobody can call. */
export function mainEventIdeas(w: World, ev: MMAEvent, n = 4): MainIdea[] {
  const pr = w.career.promoter;
  if (!pr) return [];
  const pool = ownedRoster(w).filter((f) => freeFor(w, f, ev.day));
  const seats = seatsOf(w, pr.id);
  const out: (MainIdea & { v: number })[] = [];
  for (const d of PROMOTIONS[pr.id].divisions) {
    const names = pool.filter((f) => f.div === d).slice(0, 6);
    for (let i = 0; i < names.length; i++)
      for (let j = i + 1; j < names.length; j++) {
        const [a, b] = [names[i], names[j]];
        if (a.gym === b.gym || a.bouts.slice(-2).some((id) => { const x = w.bouts[id]; return !!x?.res && (x.a === b.id || x.b === b.id); })) continue;
        const p = winProb(w, a, b, ev.day);
        const odds = Math.max(p, 1 - p);
        const champ = w.promos[pr.id].champs[d];
        const title = champ === a.id || champ === b.id;
        const bk = eventBooks(w, ev, pr.price, [a, b], seats);
        out.push({ a: p >= 0.5 || champ === a.id ? a : b, b: p >= 0.5 || champ === a.id ? b : a, title, odds, crowd: bk.crowd, profit: bk.profit, v: bk.profit / 1000 + (title ? 5 : 0) - Math.max(0, odds - 0.58) * 90 });
      }
  }
  // One of each weight, so the choice is a choice.
  const best = out.sort((x, y) => y.v - x.v);
  const kept: typeof best = [];
  for (const x of best) if (kept.length < n && !kept.some((k) => k.a.div === x.a.div)) kept.push(x);
  return kept;
}

/** After an owned promotion's card: the profit (or the loss) is the player's. */
export function promoterAfterEvent(w: World, ev: MMAEvent): void {
  const pr = w.career.promoter;
  if (!pr || ev.promo !== pr.id) return;
  const bk = eventBooks(w, ev, pr.price);
  ledger(w, { amount: bk.profit, what: `${ev.name}: gate ${money(bk.gate)}, TV ${money(bk.tv)}, purses ${money(bk.purses)}, venue ${money(bk.venue)}`, cat: "other" });
  pr.profit += bk.profit;
  pr.events++;
  pr.log = [...(pr.log ?? []), { ev: ev.id, price: pr.price, ...bk }].slice(-40);
  // A full house builds the promotion's name; an empty one costs it.
  const rise = (w.hist ??= {}).rise ??= {};
  const step = nameStep(pr.id, bk);
  rise[pr.id] = clamp((rise[pr.id] ?? 0) + step, -12, 20);
  notify(w, { kind: "money", from: `${PROMOTIONS[pr.id].short} office`, subject: `${ev.name}: ${bk.profit >= 0 ? "a profit" : "a loss"} of ${money(Math.abs(bk.profit))}`, body: `${bk.crowd.toLocaleString("en-US")} in ${ev.venue}, ${bk.crowd >= bk.seats * 0.97 ? "every seat sold" : `of ${bk.seats.toLocaleString("en-US")} seats`}. Gate ${money(bk.gate)}, the TV money ${money(bk.tv)}, purses ${money(bk.purses)}, the venue and the production ${money(bk.venue)}.${bk.crowd >= bk.seats * 0.97 ? " A full house: the promotion's name grows." : step < 0 ? " Empty rows on camera: the promotion's name takes a knock." : ""}`, facts: [{ k: "Crowd", v: bk.crowd.toLocaleString("en-US") }, { k: "Profit", v: money(bk.profit), tone: bk.profit >= 0 ? "good" : "bad" }] });
}

/** The owner books the main event of the next card: two fighters of the promotion, free on the night. */
export function bookMainEvent(w: World, evId: string, aId: string, bId: string): string {
  const pr = w.career.promoter;
  const ev = w.events[evId];
  const a = w.fighters[aId];
  const b = w.fighters[bId];
  if (!pr || !ev || ev.promo !== pr.id || ev.status === "done" || !a || !b || a.id === b.id) return "";
  if (a.booked || b.booked) return "One of them is already booked.";
  const out = [a, b].find((x) => availableFrom(x) > ev.day);
  if (out) return `${out.surname} is out until ${fmtDate(availableFrom(out), { year: false })}.`;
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
      "The Story tab on your fighter's page counts the losses left.",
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
      "The UFC's belts and the other world leagues' don't count: it's about the regional scene.",
      "When the third belt is won, the challenge is complete and the career goes on.",
      "The Story tab on your fighter's page counts the belts.",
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
    notify(w, { kind: "info", fighter: f.id, from: "Hardcore", subject: "Three losses: the career is over", body: `The third professional loss. Hardcore rules: your career ends here, ${f.rec.w}-${f.rec.l}.` });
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
