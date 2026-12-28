// The accountant: the year's tax return in January, and a Central Withholding Agreement for a
// fighter from abroad booked on a US card (career/tax.ts has the rules).

import { money, plural } from "../core/util";
import { landOf } from "../data/countries";
import { PROMOTIONS } from "../data/promotions";
import type { Bout, Fact, Fighter, Message, World } from "../model/types";
import { signedFight } from "../world/core";
import { notify } from "./inbox";
import { ledger } from "./money";
import { CWA_DAYS, CWA_FEE, CWA_HOLD, GROUP_NAMES, taxGroup, taxHome, US_HOLD, yearBooks, yearTax } from "./tax";

function placeName(code: string): string {
  return landOf(code);
}

/** January: last year's return for each of the player's fighters, settled against what was paid. */
export function taxReturns(w: World, year: number): void {
  if (w.career.mode !== "fighter") return;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (f) taxReturn(w, f, year);
  }
}

export function taxReturn(w: World, f: Fighter, year: number): void {
  const books = yearBooks(w, f.id, year);
  if (!books.income && !books.paid) return;
  const home = taxHome(w, f);
  const g = taxGroup(home);
  const profit = books.income - books.costs;
  const due = yearTax(home, books);
  const diff = due - books.paid;
  if (Math.abs(diff) >= 50) {
    ledger(w, { amount: -diff, what: diff > 0 ? `Tax return ${year}: the rest of the year's tax` : `Tax return ${year}: a refund`, cat: "tax", fighter: f.id, for: year });
  }
  const rate = profit > 0 ? Math.round((due / profit) * 100) : 0;
  const facts: Fact[] = [
    { k: "Income", v: money(books.income) },
    { k: "Costs", v: `-${money(books.costs)}` },
    { k: "Profit", v: money(profit) },
    { k: "Tax for the year", v: profit > 0 ? `${money(due)} (${rate}%)` : "None: no profit" },
    { k: "Paid in the year", v: books.held ? `${money(books.paid)} (${money(books.held)} held back in the US)` : money(books.paid) },
    { k: diff > 0 ? "To pay" : "Comes back", v: money(Math.abs(diff)), tone: diff > 0 ? "warn" : "good" },
  ];
  const where = g === "us" ? "in the US: income tax, and self-employment tax for Social Security and Medicare" : `in ${placeName(home)}, ${GROUP_NAMES[g]}`;
  const us = books.held
    ? ` The US return was filed too: the US keeps its own tax on the US purses, home gives credit for it, and the rest of what was held back comes back.`
    : "";
  notify(w, {
    kind: "money",
    fighter: f.id,
    from: "Accountant",
    subject: Math.abs(diff) < 50 ? `Tax return ${year}: settled` : diff > 0 ? `Tax return ${year}: ${money(diff)} more to pay` : `Tax return ${year}: ${money(-diff)} back`,
    body: `You pay tax ${where}. The year's purses, bonuses and sponsors came to ${money(books.income)}; the gym, the team, camps, travel and fees to ${money(books.costs)}. Living costs come off nothing.${us}`,
    facts,
  });
}

/** A fighter from abroad booked on a US card, 45 days or more out: the accountant asks once. */
export function cwaDaily(w: World): void {
  if (w.career.mode !== "fighter") return;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    const b = f ? signedFight(w, f) : undefined;
    if (!f || !fc || !b || b.cwa !== undefined) continue;
    const ev = w.events[b.ev];
    if (!ev || ev.country !== "US" || PROMOTIONS[b.promo].tier === "amateur" || taxGroup(taxHome(w, f)) === "us") continue;
    if (ev.day - w.day < CWA_DAYS) {
      b.cwa = 0;
      continue;
    }
    const pay = (b.a === f.id ? b.purses?.a : b.purses?.b) ?? null;
    const purse = (pay?.show ?? f.contract?.show ?? 0) + (pay?.win ?? f.contract?.win ?? 0);
    // What it keeps in your hands until the year's end has to be worth the fee: nobody pays $1,500 to hold on to $200.
    if (purse * (US_HOLD - CWA_HOLD) < CWA_FEE * 2) {
      b.cwa = 0;
      continue;
    }
    if (fc.cwaAlways) {
      apply(w, f, b);
      continue;
    }
    b.cwa = 0;
    notify(w, {
      kind: "money",
      fighter: f.id,
      ref: b.id,
      from: "Accountant",
      subject: "A US card: 30% held back, unless we apply now",
      body: `You fight in ${ev.city} on ${ev.name}, and you pay tax in ${placeName(taxHome(w, f))}: the promotion will hold back ${Math.round(US_HOLD * 100)}% of the purse as US tax${purse ? ` (${money(Math.round(purse * US_HOLD))} of ${money(purse)} with the win)` : ""}, settled at the year's end. A Central Withholding Agreement with the IRS, applied for at least ${CWA_DAYS} days before the fight, cuts that to about ${Math.round(CWA_HOLD * 100)}%. I charge ${money(CWA_FEE)} to prepare it. The money comes back anyway, less the tax at home: it's worth it when the purse is big or cash is short.`,
      facts: [
        { k: "Held back", v: `${Math.round(US_HOLD * 100)}%, or about ${Math.round(CWA_HOLD * 100)}% with the agreement` },
        { k: "Deadline", v: `${CWA_DAYS} days before the fight: ${plural(ev.day - w.day - CWA_DAYS, "day")} left` },
        { k: "Fee", v: money(CWA_FEE) },
      ],
      actions: [
        { id: "cwa:apply", label: `Apply (${money(CWA_FEE)})`, primary: true, hint: `About ${Math.round(CWA_HOLD * 100)}% held back instead of ${Math.round(US_HOLD * 100)}%, this time.` },
        { id: "cwa:always", label: "Apply for every US fight", cost: CWA_FEE, hint: `The accountant sees to it from now on: ${money(CWA_FEE)} a fight, and this question isn't asked again.` },
        { id: "cwa:no", label: "Let them hold the 30%", hint: "Free. The money comes back, or doesn't, when the year's tax is settled." },
      ],
      needs: true,
    });
  }
}

function apply(w: World, f: Fighter, b: Bout): void {
  b.cwa = 1;
  ledger(w, { amount: -CWA_FEE, what: "Accountant: a Central Withholding Agreement", cat: "fees", fighter: f.id });
}

export function answerCwa(w: World, m: Message, action: string): string {
  const b = m.ref ? w.bouts[m.ref] : undefined;
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  if (!b || !f || b.status !== "booked") return "The fight is no longer on.";
  if (action === "cwa:no") {
    b.cwa = 0;
    return `No agreement: the promotion holds back ${Math.round(US_HOLD * 100)}%, settled at the year's end.`;
  }
  const ev = w.events[b.ev];
  if (!ev || ev.day - w.day < CWA_DAYS) {
    b.cwa = 0;
    return `Too late: an agreement needs ${CWA_DAYS} days before the fight. The promotion holds back ${Math.round(US_HOLD * 100)}%.`;
  }
  const fc = w.career.fc[f.id];
  if (action === "cwa:always" && fc) fc.cwaAlways = true;
  apply(w, f, b);
  return `Applied: about ${Math.round(CWA_HOLD * 100)}% held back instead of ${Math.round(US_HOLD * 100)}%${action === "cwa:always" ? ", and the same for every US fight from now on" : ""}.`;
}
