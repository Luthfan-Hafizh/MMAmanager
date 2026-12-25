// The fighter as a business: a brand that grows with fame, titles and a named finish, and the
// endorsements and merchandise it brings; the boxing night after a crossover is signed; and the
// bad decisions that tempt a fighter with money and attention.

import type { Rng } from "../core/rng";
import { fmtDate } from "../core/time";
import { clamp, money, plural } from "../core/util";
import { the, The } from "../data/promotions";
import type { Fact, Fighter, Message, World } from "../model/types";
import { countryOf } from "../data/countries";
import { INJURY } from "../data/injuries";
import { makeName } from "../data/names";
import { surpriseOk, surpriseSent } from "./surprise";
import { addNews, fullName, isChampion } from "../world/core";
import { notify } from "./inbox";
import { playerInjured } from "./injury";
import { ledger } from "./money";
import { adjustRapport } from "./promoter";
import { offerSponsor } from "./sponsors";
import { moraleShift } from "./trust";
import { youOr } from "./clientwords";

const you = (w: World, f: Fighter) => (w.career.mode === "manager" ? fullName(f) : "you");

// ---------- the brand ----------

/** 0-100: fame first, then the belt, a named finish, a long career and the record. */
export function brandOf(w: World, f: Fighter): number {
  const fc = w.career.fc[f.id];
  let v = f.pop * 0.7;
  if (isChampion(w, f)) v += 12;
  else if (f.reigns > 0) v += 6;
  if (fc?.signature) v += 6;
  if (f.tags?.includes("gp")) v += 4;
  v += Math.min(8, (f.rec.w - f.rec.l) * 0.4);
  if ((fc?.boxRec?.w ?? 0) > 0) v += 4;
  return Math.round(clamp(v, 0, 100));
}

export const BRAND_TIERS = [
  { at: 30, name: "a national sportswear line", monthly: 4_000 },
  { at: 50, name: "an energy drink with TV ads", monthly: 15_000 },
  { at: 68, name: "a global sports brand", monthly: 45_000 },
  { at: 82, name: "a luxury watchmaker", monthly: 110_000 },
];

/** Merchandise: T-shirts, gloves, a signature range once the brand is big. */
export function merchMonthly(b: number): number {
  return b < 25 ? 0 : Math.round(((b - 25) ** 2 * 6) / 100) * 100;
}

function brandMonthly(w: World, rng: Rng, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc) return;
  const b = brandOf(w, f);
  const merch = merchMonthly(b);
  if (merch > 0) ledger(w, { amount: w.career.mode === "manager" ? Math.round(merch * 0.15) : merch, what: `Merchandise: ${fullName(f)}`, cat: "sponsor", fighter: f.id });
  const tier = BRAND_TIERS.filter((t) => b >= t.at).length;
  if (tier <= (fc.brandTier ?? 0)) return;
  fc.brandTier = tier;
  const t = BRAND_TIERS[tier - 1];
  offerSponsor(w, rng, f, t.monthly, 12, `as the face of ${t.name}`);
  notify(w, { kind: "money", fighter: f.id, from: "Your manager", subject: "The brand is growing", body: `You're a brand now (${b} of 100): ${t.name} has signed on for a year, and the merchandise brings in about ${money(merch)} a month. The bigger the name, the bigger the deals: titles, a finish the fans named, and staying in the headlines all add to it.`, facts: [{ k: "Brand", v: `${b}/100`, tone: "good" }, { k: "Merchandise", v: `${money(merch)} a month` }] });
}

// ---------- boxing ----------

/** A crossover signed (career/life.ts): the boxing night, ten weeks on. */
export function scheduleBoxing(w: World, f: Fighter, purse: number): void {
  const fc = w.career.fc[f.id];
  if (fc) fc.boxing = { day: w.day + 63, purse };
}

const BOXERS = ["Terrell Haynes", "Óscar Villaseñor", "Dmitri Volkov", "Jake Mallory", "Kenji Arakawa", "Marcus Odum", "Callum Reid", "Andre Baptiste"];

function boxingNight(w: World, rng: Rng, f: Fighter): void {
  const fc = w.career.fc[f.id];
  const bx = fc?.boxing;
  if (!fc || !bx || bx.day > w.day) return;
  fc.boxing = undefined;
  const opp = rng.pick(BOXERS);
  // Boxing is boxing: hands, feet and the chin, against a professional of the ring.
  const skill = f.attrs.boxing * 0.45 + f.attrs.footwork * 0.2 + f.attrs.power * 0.15 + f.attrs.chin * 0.1 + f.attrs.strikeDef * 0.1;
  const p = clamp(0.25 + (skill - 14) * 0.09, 0.08, 0.75);
  const won = rng.chance(p);
  const ko = rng.chance(won ? 0.4 : 0.35);
  const rec = (fc.boxRec ??= { w: 0, l: 0 });
  if (won) rec.w++;
  else rec.l++;
  f.pop = clamp(f.pop + (won ? 6 : 1), 0, 100);
  if (!won && ko) f.dmg += 8;
  const how = ko ? (won ? `a knockout in round ${rng.int(2, 8)}` : `a stoppage in round ${rng.int(3, 9)}`) : "a decision";
  const text = won ? `${fullName(f)} wins the boxing crossover against ${opp} by ${how}: an MMA fighter beats a boxer at boxing.` : `${opp} beats ${fullName(f)} by ${how} in the boxing crossover. Boxing is its own sport after all.`;
  addNews(w, { kind: "other", fighters: [f.id], big: true, text });
  notify(w, { kind: "result", fighter: f.id, from: "Boxing promoter", subject: `Boxing: ${won ? "a win" : "a loss"} against ${opp}`, body: `${won ? `${youOr(w, f)} beat ${opp} by ${how}: an MMA fighter won at boxing.` : `${opp} beat ${youOr(w, f, false)} by ${how}. Boxing is its own sport after all.`} It goes on the boxing record, not the MMA one: ${rec.w}-${rec.l} in the ring. The ${money(bx.purse)} purse was paid on signing.`, facts: [{ k: "Boxing record", v: `${rec.w}-${rec.l}` }, { k: "Popularity", v: `+${won ? 6 : 1}`, tone: "good" }] });
}

// ---------- bad decisions ----------

/** A temptation as it arrives: who's asking, the numbers, and what each answer risks. */
interface Tempting {
  from: string;
  subject: string;
  body: string;
  facts: Fact[];
  /** The sensible answer first: it's the one taken for a fighter who isn't the player's to run. */
  actions: { id: string; label: string; primary?: boolean; danger?: boolean; hint: string }[];
  data?: Record<string, string | number>;
}

/** What an old friend's business is, and how often that kind pays a loan back. */
const BUSINESSES: { what: string; back: number }[] = [
  { what: "a car-repair garage", back: 0.65 },
  { what: "a barbershop", back: 0.6 },
  { what: "a food truck", back: 0.55 },
  { what: "a gym of their own", back: 0.5 },
  { what: "a restaurant", back: 0.4 },
  { what: "a clothing line", back: 0.35 },
  { what: "a crypto trading app", back: 0.2 },
];

const pct = (p: number) => `${Math.round(p * 100)}%`;

/** How much a friend asks for: about a tenth of the bank (a client's, going by the purse), never less than $3,000 or more than $60,000. */
function loanAsk(w: World, f: Fighter): number {
  const has = w.career.mode === "manager" ? (f.contract?.show ?? 5_000) * 2 : w.career.money;
  return clamp(Math.round((has * 0.12) / 500) * 500, 3_000, 60_000);
}

/** The supercar's price: a quarter of the bank, at most $250,000. */
function carPrice(w: World): number {
  return w.career.mode === "manager" ? 0 : Math.min(250_000, Math.round((w.career.money * 0.25) / 1000) * 1000);
}

const TEMPTATIONS: { id: string; ok: (w: World, f: Fighter) => boolean; make: (w: World, rng: Rng, f: Fighter) => Tempting }[] = [
  {
    id: "party",
    ok: () => true,
    make: (w, rng, f) => {
      const b = f.booked ? w.bouts[f.booked] : null;
      const weeks = b ? Math.round((b.day - w.day) / 7) : 0;
      return {
        from: "Your phone",
        subject: "A weekend in Vegas",
        body: `The old crew is flying to Las Vegas for the weekend: clubs, a table, no curfew, and they want ${you(w, f) === "you" ? "you" : f.surname} there. ${b ? `The next fight is ${plural(weeks, "week")} away. ` : ""}Nobody gets hurt on a weekend off. Usually.`,
        facts: [
          { k: "Morale", v: "+8 if it goes well", tone: "good" },
          { k: "Risk", v: "1 in 4: a fight outside a club, an arrest", tone: "warn" },
          { k: "If it goes wrong", v: "45-day suspension, popularity down, the promotion angry", tone: "bad" },
        ],
        actions: [
          { id: "no", label: "Stay home", primary: true, hint: "Morale down a touch. Nothing else changes." },
          { id: "yes", label: "Go", danger: true, hint: "Morale up 8. A 25% chance of an arrest: a 45-day suspension, popularity down, the promotion likes you less." },
        ],
      };
    },
  },
  {
    id: "car",
    ok: (w) => w.career.money > 150_000 || w.career.mode === "manager",
    make: (w, rng, f) => {
      const price = carPrice(w);
      return {
        from: "A car dealer",
        subject: "The supercar",
        body: `A dealer who loves the sport has the car: matte black, 600 horsepower${price ? `, ${money(price)}` : ""}. It would look great on social media, and it would be the fastest thing ${you(w, f) === "you" ? "you've" : `${f.surname} has`} ever driven.`,
        facts: [
          ...(price ? [{ k: "Price", v: money(price), tone: "warn" as const }, { k: "In the bank", v: money(w.career.money) }] : []),
          { k: "Risk", v: "About 1 in 8: a crash and a broken wrist", tone: "warn" },
        ],
        actions: [
          { id: "no", label: "Not now", primary: true, hint: "Morale down a touch. The money stays in the bank." },
          { id: "yes", label: `Buy it${price ? ` (${money(price)})` : ""}`, danger: true, hint: "Morale up 5, a little popularity. A 12% chance of a crash: a broken wrist and ten weeks out." },
        ],
        data: { price },
      };
    },
  },
  {
    id: "boss",
    ok: (w, f) => !!f.promo,
    make: (w, rng, f) => {
      return {
        from: "A podcast host",
        subject: "Say it about the boss",
        body: `${you(w, f) === "you" ? "You're" : `${f.surname} is`} furious about the pay, and one of the big podcasts has asked about it on air next week. One honest rant about ${the(f.promo ?? "ufc")}'s boss would go viral by dinner. It would also be heard by the boss.`,
        facts: [
          { k: "Popularity", v: "+4 if you let it rip", tone: "good" },
          { k: `${The(f.promo ?? "ufc")}`, v: "Likes you a lot less", tone: "bad" },
        ],
        actions: [
          { id: "no", label: "Keep it professional", primary: true, hint: "Morale down a touch. The promotion never hears about it." },
          { id: "yes", label: "Let it rip", danger: true, hint: `Popularity up 4 and it makes the news; ${the(f.promo ?? "ufc")} likes you a lot less (worse offers and matchups for a while).` },
        ],
      };
    },
  },
  {
    id: "loan",
    ok: (w) => w.career.mode === "manager" || w.career.money >= 8_000,
    make: (w, rng, f) => {
      const n = makeName(rng, countryOf(f.country).culture, rng.chance(0.5) ? "M" : "F");
      const friend = `${n.first} ${n.last}`;
      const biz = rng.pick(BUSINESSES);
      const amount = loanAsk(w, f);
      const half = Math.round(amount / 2 / 500) * 500;
      return {
        from: friend,
        subject: `${n.first} needs ${money(amount)}`,
        body: `${friend}, an old friend from ${f.hometown || "home"}, is opening ${biz.what} and is ${money(amount)} short. The bank said no. They swear it'll all be paid back within a year, and they were there long before anyone knew ${you(w, f) === "you" ? "your" : `${f.surname}'s`} name.`,
        facts: [
          { k: "Asking for", v: money(amount), tone: "warn" },
          { k: "The business", v: biz.what.replace(/^a /, "").replace(/^\w/, (x) => x.toUpperCase()) },
          { k: "Paid back by", v: fmtDate(w.day + 365) },
          { k: "Chance it comes back", v: `About ${pct(biz.back)}`, tone: biz.back >= 0.5 ? undefined : "bad" },
          w.career.mode === "fighter" ? { k: "In the bank", v: money(w.career.money) } : { k: "Whose money", v: `${f.surname}'s own, not the agency's` },
        ],
        actions: [
          { id: "no", label: "Say no", primary: true, hint: `Nothing lent. Morale down a little: ${n.first} takes it hard.` },
          { id: "half", label: `Lend half (${money(half)})`, hint: `${money(half)} out. A smaller sum is easier to pay: about ${pct(Math.min(0.9, biz.back + 0.1))} it comes back. Morale up a touch.` },
          { id: "yes", label: `Lend it all (${money(amount)})`, danger: true, hint: `${money(amount)} out. About ${pct(biz.back)} it comes back in a year; otherwise it's gone and morale drops. Morale up 3 now.` },
        ],
        data: { amount, half, back: biz.back, friend, biz: biz.what },
      };
    },
  },
];

function temptMonthly(w: World, rng: Rng, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc || (fc.temptDay ?? -9999) > w.day - 150 || !surpriseOk(w, f, fc) || !rng.chance(0.18)) return;
  const b = f.booked ? w.bouts[f.booked] : null;
  if (b && b.status === "booked" && b.day - w.day < 28) return;
  const list = TEMPTATIONS.filter((t) => t.ok(w, f) && !(fc.tempted ?? []).includes(t.id));
  if (!list.length) return;
  const t = rng.pick(list);
  const m = t.make(w, rng, f);
  fc.temptDay = w.day;
  surpriseSent(w, fc);
  (fc.tempted ??= []).push(t.id);
  if (fc.tempted.length > 3) fc.tempted.shift();
  notify(w, {
    kind: "life",
    fighter: f.id,
    ref: `tempt:${t.id}:${w.day}`,
    from: m.from,
    subject: m.subject,
    body: m.body,
    facts: m.facts,
    needs: true,
    actions: m.actions.map((a) => ({ ...a, id: `tempt:${t.id}:${a.id}` })),
    data: m.data,
  });
}

function answerTempt(w: World, rng: Rng, f: Fighter, id: string, pick: string, data: Record<string, string | number>): string {
  const fc = w.career.fc[f.id];
  if (pick === "no") {
    moraleShift(w, f, id === "loan" ? -2 : -1, id === "loan" ? "Said no to a friend's loan" : "Said no to a temptation");
    return id === "loan" ? `${String(data.friend ?? "Your friend").split(" ")[0]} says they understand. They don't, quite.` : "The sensible choice. A little boring.";
  }
  const mood = (d: number) => moraleShift(w, f, d, id === "loan" ? "Helped a friend out" : "Said yes to a temptation");
  if (id === "party") {
    mood(8);
    if (rng.chance(0.25)) {
      f.susp = Math.max(f.susp ?? 0, w.day + 45);
      f.suspWhy = "an arrest in Las Vegas";
      f.pop = clamp(f.pop - 3, 0, 100);
      adjustRapport(w, f, f.promo, -4, "Arrested in Las Vegas");
      addNews(w, { kind: "other", fighters: [f.id], big: f.pop >= 40, text: `${fullName(f)} is arrested after a fight outside a Las Vegas club. The commission suspends the licence for 45 days while it looks into it.` });
      return `It went wrong: an arrest, a 45-day suspension until ${fmtDate(w.day + 45)}, and an angry matchmaker.`;
    }
    return "A great weekend, and nothing went wrong. This time.";
  }
  if (id === "car") {
    const price = data.price !== undefined ? Math.min(Number(data.price), Math.max(0, w.career.money)) : carPrice(w);
    if (price) ledger(w, { amount: -price, what: "A supercar", cat: "other", fighter: f.id });
    f.pop = clamp(f.pop + 1, 0, 100);
    mood(5);
    if (rng.chance(0.12)) {
      // Hurt like in the gym: a fight that's booked comes off, moves, or is fought on it, and that's your call.
      playerInjured(w, rng, f, INJURY.hand, "training", "in a crash with the new supercar");
      addNews(w, { kind: "injury", fighters: [f.id], text: `${fullName(f)} crashes a new supercar: a broken hand, and weeks out.` });
      return `Bought${price ? ` for ${money(price)}` : ""}, and crashed within a month: a broken hand, not healed before ${fmtDate(f.injury?.until ?? w.day)}.`;
    }
    return `Bought${price ? ` for ${money(price)}` : ""}. It looks great on Instagram.`;
  }
  if (id === "boss") {
    f.pop = clamp(f.pop + 4, 0, 100);
    adjustRapport(w, f, f.promo, -8, "Called out the boss on a podcast");
    addNews(w, { kind: "other", fighters: [f.id], big: true, text: `${fullName(f)} goes after ${the(f.promo ?? "ufc")}'s boss on a podcast: the clip is everywhere by the evening.` });
    return "Viral by dinner. The fans loved it; the matchmaker did not.";
  }
  if (id === "loan") {
    const all = pick === "yes";
    const amount = Number(all ? data.amount : data.half) || loanAsk(w, f);
    const odds = Math.min(0.9, Number(data.back ?? 0.5) + (all ? 0 : 0.1));
    const who = String(data.friend ?? "your friend");
    // A client lends their own money: the agency only hears how it ends.
    if (w.career.mode === "fighter") ledger(w, { amount: -amount, what: `A loan to ${who}`, cat: "other", fighter: f.id });
    mood(all ? 3 : 1);
    if (fc) fc.loan = { amount, due: w.day + 365, back: rng.chance(odds), who };
    return `${money(amount)} lent to ${who}${data.biz ? ` for ${data.biz}` : ""}. Due back by ${fmtDate(w.day + 365)}: about ${pct(odds)} it comes back.`;
  }
  return "";
}

function loanDue(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  const l = fc?.loan;
  if (!fc || !l || l.due > w.day) return;
  fc.loan = undefined;
  if (l.back) {
    if (w.career.mode === "fighter") ledger(w, { amount: l.amount, what: "A loan paid back", cat: "other", fighter: f.id });
    notify(w, { kind: "money", fighter: f.id, from: l.who ?? "An old friend", subject: "Paid back", body: `${l.who ?? "The friend"} paid ${w.career.mode === "manager" ? `${f.surname} ` : ""}back all ${money(l.amount)}, with a thank-you and a bottle of something expensive.` });
  } else {
    moraleShift(w, f, -4, "A friend's loan never paid back");
    notify(w, { kind: "money", fighter: f.id, from: "Your phone", subject: "The loan", body: `The business didn't work out, and ${l.who ?? "the friend"} has stopped answering. The ${money(l.amount)} is gone.` });
  }
}

// ---------- the hooks ----------

export function brandMonthlyAll(w: World, rng: Rng): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f || f.status !== "active") continue;
    brandMonthly(w, rng, f);
    temptMonthly(w, rng, f);
  }
}

export function brandDaily(w: World, rng: Rng): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f) continue;
    boxingNight(w, rng, f);
    loanDue(w, f);
  }
}

export function answerBrand(w: World, rng: Rng, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : null;
  if (!f) return "";
  const [, id, pick] = action.split(":");
  return answerTempt(w, rng, f, id, pick, m.data ?? {});
}
