// The fighter as a business: a brand that grows with fame, titles and a named finish, and the
// endorsements and merchandise it brings; the boxing night after a crossover is signed; and the
// bad decisions that tempt a fighter with money and attention.

import type { Rng } from "../core/rng";
import { fmtDate } from "../core/time";
import { clamp, money } from "../core/util";
import { PROMOTIONS } from "../data/promotions";
import type { Fighter, Message, World } from "../model/types";
import { addNews, fullName, isChampion } from "../world/core";
import { notify } from "./inbox";
import { ledger } from "./money";
import { adjustRapport } from "./promoter";
import { offerSponsor } from "./sponsors";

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
  notify(w, { kind: "money", fighter: f.id, from: "Your manager", subject: "The brand is growing", body: `${fullName(f)} is a brand now (${b} of 100): ${t.name} has signed on for a year, and the merchandise brings in about ${money(merch)} a month. The bigger the name, the bigger the deals: titles, a finish the fans named, and staying in the headlines all add to it.`, facts: [{ k: "Brand", v: `${b}/100`, tone: "good" }, { k: "Merchandise", v: `${money(merch)} a month` }] });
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
  notify(w, { kind: "result", fighter: f.id, from: "Boxing promoter", subject: `Boxing: ${won ? "a win" : "a loss"} against ${opp}`, body: `${text} It goes on the boxing record, not the MMA one: ${rec.w}-${rec.l} in the ring. The ${money(bx.purse)} purse was paid on signing.`, facts: [{ k: "Boxing record", v: `${rec.w}-${rec.l}` }, { k: "Popularity", v: `+${won ? 6 : 1}`, tone: "good" }] });
}

// ---------- bad decisions ----------

type Temptation = { id: string; subject: string; body: (w: World, f: Fighter) => string; yes: string; no: string };

const TEMPTATIONS: Temptation[] = [
  { id: "party", subject: "A weekend in Vegas", body: (w, f) => `Friends are flying to Las Vegas for a weekend: clubs, a table, no curfew. ${f.booked ? "The fight is a while away. " : ""}Nobody gets hurt on a weekend off. Usually.`, yes: "Go", no: "Stay home" },
  { id: "car", subject: "The supercar", body: (w, f) => `A dealer who loves the sport has the car: matte black, 600 horsepower, a price to match. It would look great on social media.`, yes: "Buy it", no: "Not now" },
  { id: "boss", subject: "Say it about the boss", body: (w, f) => `${you(w, f) === "you" ? "You're" : `${f.surname} is`} furious about the pay, and a podcast is asking about it. One honest rant about the ${PROMOTIONS[f.promo ?? "ufc"].short}'s boss would go viral by dinner. It would also be read by the boss.`, yes: "Let it rip", no: "Keep it professional" },
  { id: "loan", subject: "A friend needs money", body: () => `An old friend from home needs a loan for a business: they swear it'll be paid back in a year.`, yes: "Lend it", no: "Say no" },
];

function temptMonthly(w: World, rng: Rng, f: Fighter): void {
  const fc = w.career.fc[f.id];
  if (!fc || (fc.temptDay ?? -9999) > w.day - 150 || !rng.chance(0.18)) return;
  const b = f.booked ? w.bouts[f.booked] : null;
  if (b && b.status === "booked" && b.day - w.day < 28) return;
  const list = TEMPTATIONS.filter((t) => (t.id !== "boss" || !!f.promo) && (t.id !== "car" || w.career.money > 150_000 || w.career.mode === "manager") && !(fc.tempted ?? []).includes(t.id));
  if (!list.length) return;
  const t = rng.pick(list);
  fc.temptDay = w.day;
  (fc.tempted ??= []).push(t.id);
  if (fc.tempted.length > 3) fc.tempted.shift();
  notify(w, { kind: "life", fighter: f.id, ref: `tempt:${t.id}:${w.day}`, from: "Your phone", subject: t.subject, body: t.body(w, f), actions: [{ id: `tempt:${t.id}:yes`, label: t.yes, danger: true }, { id: `tempt:${t.id}:no`, label: t.no, primary: true }] });
}

function answerTempt(w: World, rng: Rng, f: Fighter, id: string, yes: boolean): string {
  const fc = w.career.fc[f.id];
  if (!yes) {
    if (fc) fc.morale = clamp((fc.morale ?? 60) - 1, 0, 100);
    return "The sensible choice. A little boring.";
  }
  const mood = (d: number) => fc && (fc.morale = clamp((fc.morale ?? 60) + d, 0, 100));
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
    const price = w.career.mode === "manager" ? 0 : Math.min(250_000, Math.round(w.career.money * 0.25 / 1000) * 1000);
    if (price) ledger(w, { amount: -price, what: "A supercar", cat: "other", fighter: f.id });
    f.pop = clamp(f.pop + 1, 0, 100);
    mood(5);
    if (rng.chance(0.12)) {
      f.injury = { name: "Car crash: broken wrist", area: "hand", until: w.day + 70, severity: 2, from: "training", start: w.day };
      addNews(w, { kind: "injury", fighters: [f.id], text: `${fullName(f)} crashes a new supercar: a broken wrist, ten weeks out.` });
      return `Bought${price ? ` for ${money(price)}` : ""}, and crashed within a month: a broken wrist and ten weeks out.`;
    }
    return `Bought${price ? ` for ${money(price)}` : ""}. It looks great on Instagram.`;
  }
  if (id === "boss") {
    f.pop = clamp(f.pop + 4, 0, 100);
    adjustRapport(w, f, f.promo, -8, "Called out the boss on a podcast");
    addNews(w, { kind: "other", fighters: [f.id], big: true, text: `${fullName(f)} goes after the ${PROMOTIONS[f.promo ?? "ufc"].short}'s boss on a podcast: the clip is everywhere by the evening.` });
    return "Viral by dinner. The fans loved it; the matchmaker did not.";
  }
  if (id === "loan") {
    const amount = w.career.mode === "manager" ? 10_000 : Math.min(60_000, Math.max(5_000, Math.round(w.career.money * 0.1 / 1000) * 1000));
    ledger(w, { amount: -amount, what: "A loan to a friend", cat: "other", fighter: f.id });
    if (fc) fc.loan = { amount, due: w.day + 365, back: rng.chance(0.5) };
    return `${money(amount)} lent. Due back by ${fmtDate(w.day + 365)}.`;
  }
  return "";
}

function loanDue(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  const l = fc?.loan;
  if (!fc || !l || l.due > w.day) return;
  fc.loan = undefined;
  if (l.back) {
    ledger(w, { amount: l.amount, what: "A loan paid back", cat: "other", fighter: f.id });
    notify(w, { kind: "money", fighter: f.id, from: "An old friend", subject: "Paid back", body: `The friend paid back all ${money(l.amount)}, with a thank-you and a bottle of something expensive.` });
  } else {
    fc.morale = clamp((fc.morale ?? 60) - 4, 0, 100);
    notify(w, { kind: "money", fighter: f.id, from: "Your phone", subject: "The loan", body: `The business didn't work out, and the friend has stopped answering. The ${money(l.amount)} is gone.` });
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
  const [, id, yn] = action.split(":");
  return answerTempt(w, rng, f, id, yn === "yes");
}
