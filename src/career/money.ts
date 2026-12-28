// Money as the sport pays it. Show and win money, the UFC's fight-week
// compliance pay, the 2026 bonuses ($100,000 for Fight and Performance of the
// Night; $25,000 for a finish that earned neither, since the two don't stack),
// weight-miss fines; and what comes out of a
// purse: the gym and coach, the manager, licences and medicals, travel, tax.

import { AGENT_COST, rolesCost } from "./agency";
import { clamp } from "../core/util";
import { ymd } from "../core/time";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import type { Bout, Fighter, LedgerEntry, Purse, World } from "../model/types";
import { fullName, signedFight, stageFights } from "../world/core";
import { backerMul, ufcBonus } from "../world/shifts";
import { heldRate, taxHome, yearBooks, yearTax } from "./tax";
import { levers } from "./difficulty";
import { JOBS, jobOf, livingCost, nearHome, repayAdvance, SCHOLAR_CUT, scholarOf, settleTickets } from "./grind";
import { cutOf } from "./share";

export const UFC_BONUS = 100000;
export const UFC_FINISH_BONUS = 25000;

export function compliancePay(w: World, f: Fighter, b: Bout): number {
  if (b.promo !== "ufc") return 0;
  const champ = w.promos.ufc.champs[b.div] === f.id;
  if (b.kind === "title" || b.kind === "vacant") return champ ? 42000 : 32000;
  const n = stageFights(w, f, "ufc") + 1;
  if (n <= 3) return 4000;
  if (n <= 5) return 5000;
  if (n <= 10) return 10000;
  if (n <= 15) return 15000;
  if (n <= 20) return 20000;
  return 32000;
}

/** What a promotion pays a fighter for a fight it offers. */
/** A farewell fight pays half as much again (career/farewell.ts). */
export function farewellPay(v: number): number {
  const x = v * 1.5;
  return x >= 10000 ? Math.round(x / 1000) * 1000 : Math.round(x / 100) * 100;
}

export function fightOfferPay(w: World, f: Fighter, promo: PromoId, shortNotice: boolean): { show: number; win: number } {
  const c = f.contract && f.contract.promo === promo ? f.contract : null;
  const p = PROMOTIONS[promo];
  // The difficulty moves the purses of the player's fighters (career/difficulty.ts); a contract has it already.
  const lv = f.ctrl && !c ? levers(w).purse : 1;
  let show = c ? c.show : Math.round((p.showLow * lv) / 50) * 50;
  let win = c ? c.win : Math.round((p.showLow * lv) / 50) * 50;
  if (p.tier === "tryout") {
    show = 5000;
    win = 5000;
  }
  if (shortNotice && p.tier !== "amateur") {
    show = Math.round(show * 1.25);
    win = Math.round(win * 1.25);
  }
  // A promotion with a new backer pays more; one short of money offers less (world/shifts.ts).
  const mul = backerMul(w, promo, !!c);
  if (mul !== 1) {
    show = Math.round((show * mul) / 100) * 100;
    win = Math.round((win * mul) / 100) * 100;
  }
  return { show, win };
}

/** A headliner bonus in the fighter's deal, paid for a main event of that promotion's card. */
export function headlinerBonus(f: Fighter, b: Bout): number {
  const c = f.contract;
  return c && c.promo === b.promo && c.headline && b.order === 0 ? c.headline : 0;
}

export function ledger(w: World, e: Omit<LedgerEntry, "day"> & { day?: number }): void {
  const entry: LedgerEntry = { day: e.day ?? w.day, ...e };
  w.career.ledger.unshift(entry);
  w.career.money += entry.amount;
  if (w.career.ledger.length > 1500) w.career.ledger.length = 1500;
}

export interface PurseBreakdown extends Purse {
  compliance: number;
  /** A headliner bonus written into the deal, for a main event. */
  headline: number;
  /** US tax the promotion held back from a fighter from abroad (career/tax.ts). */
  held: number;
  heldRate: number;
  /** A local show's ticket quota, settled (career/grind.ts). */
  tickets?: { sold: number; amount: number };
  /** An advance on the purse, repaid from it. */
  advance: number;
  gym: number;
  /** A private head coach's share (career/staff.ts). */
  head: number;
  manager: number;
  fees: number;
  travel: number;
  tax: number;
  net: number;
}

/**
 * What comes off each purse, in percent: the gym's cut, a head coach of your own, the manager. A
 * head coach of your own takes his share and the gym's cut drops to 5%: the room stays, his part
 * of the cut doesn't go to the gym (career/staff.ts). A scholarship's gym takes a bigger share
 * (career/grind.ts).
 */
export function purseShares(w: World, f: Fighter): { gym: number; head: number; manager: number } {
  const gym = w.gyms[f.gym];
  const fc = w.career.fc[f.id];
  const hc = fc?.team?.head ? fc.staff?.head : undefined;
  const base = hc ? Math.min(gym?.fee ?? 10, 5) : gym?.fee ?? 10;
  return { gym: scholarOf(w, f) ? Math.max(SCHOLAR_CUT, base) : base, head: hc ? hc.cut ?? 10 : 0, manager: fc?.manager?.cut ?? 0 };
}

/** The fight fell through in fight week, through no fault of the fighter's: the promotion pays the show money. */
export function payShowOnly(w: World, f: Fighter, b: Bout, why: string): number {
  const pay = (b.purses && (b.a === f.id ? b.purses.a : b.purses.b)) ?? null;
  const show = pay?.show ?? f.contract?.show ?? 0;
  if (!show || PROMOTIONS[b.promo].tier === "amateur") return 0;
  const fc = w.career.fc[f.id];
  if (w.career.mode === "fighter") {
    ledger(w, { amount: show, what: `Show money (${why})`, cat: "purse", fighter: f.id });
    repayAdvance(w, f, b);
    const mgr = fc?.manager ? Math.round((show * fc.manager.cut) / 100) : 0;
    if (mgr) ledger(w, { amount: -mgr, what: `Manager (${fc!.manager!.cut}%)`, cat: "manager", fighter: f.id });
  } else {
    const cut = cutOf(w, f.id);
    ledger(w, { amount: Math.round((show * cut) / 100), what: `${cut}% of ${fullName(f)}'s show money`, cat: "commission", fighter: f.id });
  }
  return show;
}

/** What a fight earned: the bonuses, a finish, the fines, a headliner bonus. */
interface Earned {
  won: boolean;
  bonusCount: number;
  finishBonus: boolean;
  /** The share of the purse taken for a missed weight, and a share of the opponent's. */
  fined: number;
  fineFrom: number;
  headliner: number;
}

/** A purse worked out and not paid: what comes in, what comes off it, and the tax on what it adds to the year. */
function purseMath(w: World, f: Fighter, b: Bout, { won, bonusCount, finishBonus, fined, fineFrom, headliner }: Earned, year: number) {
  const p = PROMOTIONS[b.promo];
  const pay = (b.purses && (b.a === f.id ? b.purses.a : b.purses.b)) ?? null;
  const show = pay?.show ?? f.contract?.show ?? p.showLow;
  const winMoney = won ? pay?.win ?? f.contract?.win ?? show : 0;
  const compliance = compliancePay(w, f, b);
  // A bonus guaranteed in a short-notice deal (career/snasks.ts) is paid whatever happened.
  const sure = b.sure?.f === f.id ? b.sure.amount : 0;
  const bonus = (b.promo === "ufc" ? bonusCount * ufcBonus(w) : 0) + sure;
  // The finish bonus is for a finish without a $100,000 award: a Performance of the Night pays $100,000, not $125,000.
  const finish = b.promo === "ufc" && finishBonus && bonusCount === 0 ? UFC_FINISH_BONUS : 0;
  const fine = Math.round((show + winMoney) * fined);
  const fineIn = Math.round(fineFrom);
  const headline = Math.round(headliner);
  const gross = show + winMoney + compliance + bonus + finish + headline - fine + fineIn;
  const fc = w.career.fc[f.id];
  const hc = fc?.team?.head ? fc.staff?.head : undefined;
  const share = purseShares(w, f);
  const fee = share.gym;
  const gymCut = Math.round((show + winMoney + bonus + finish + headline) * (fee / 100));
  const headCut = hc ? Math.round((show + winMoney + bonus + finish + headline) * (share.head / 100)) : 0;
  const manager = fc?.manager ? Math.round((show + winMoney + bonus + finish + headline) * (share.manager / 100)) : 0;
  const fees = p.tier === "amateur" ? 150 : p.tier === "local" ? 450 : p.tier === "regional" ? 900 : 1800;
  // The show flies the fighter in; what's left to pay is the corner's trip, and at home a car and a room.
  const near = nearHome(w, f, w.events[b.ev]?.country);
  const travel = b.travelPaid === f.id ? 0 : p.tier === "amateur" ? (near ? 150 : 400) : p.tier === "local" ? (near ? 150 : 350) : p.tier === "regional" ? (near ? 200 : 450) : 0;
  // A fighter from abroad on a US card: the promotion holds back US tax (career/tax.ts).
  const hr = p.tier === "amateur" ? 0 : heldRate(w, f, b);
  const held = Math.round(Math.max(0, gross) * hr);
  // Tax set aside on what the purse adds to the year's profit, less what was held back: settled
  // at the year's end against the year's books.
  let tax = 0;
  if (w.career.mode === "fighter") {
    const home = taxHome(w, f);
    const books = yearBooks(w, f.id, year);
    const after = { income: books.income + gross + fine, costs: books.costs + fine + gymCut + headCut + manager + fees + travel, usPurses: books.usPurses + (held ? gross : 0) };
    tax = Math.max(0, yearTax(home, after) - yearTax(home, books) - held);
  }
  const left = gross - held - gymCut - headCut - manager - fees - travel - tax;
  return { show, winMoney, compliance, sure, bonus, finish, fine, fineIn, headline, gross, fee, hc, gymCut, headCut, manager, fees, travel, hr, held, tax, left };
}

/** The next purse before the fight, lost and won: everything that comes off it, and what's kept. */
export function purseAhead(w: World, f: Fighter): { b: Bout; lose: PurseBreakdown; win: PurseBreakdown } | null {
  const b = signedFight(w, f);
  if (!b || w.career.mode !== "fighter") return null;
  const due = w.career.advances?.find((a) => a.bout === b.id && a.fighter === f.id)?.due ?? 0;
  const one = (won: boolean): PurseBreakdown => {
    const m = purseMath(w, f, b, { won, bonusCount: 0, finishBonus: false, fined: 0, fineFrom: 0, headliner: headlinerBonus(f, b) }, ymd(b.day).y);
    return { show: m.show, win: m.winMoney, bonus: m.bonus, finish: 0, fine: 0, total: m.gross, compliance: m.compliance, headline: m.headline, held: m.held, heldRate: m.hr, gym: m.gymCut, head: m.headCut, manager: m.manager, fees: m.fees, travel: m.travel, tax: m.tax, net: m.left - due, advance: due };
  };
  return { b, lose: one(false), win: one(true) };
}

/** What an agency's cut of a booked fight comes to, lost and won. */
export function commissionAhead(w: World, f: Fighter): { b: Bout; lose: number; win: number } | null {
  const b = signedFight(w, f);
  if (!b || w.career.mode !== "manager" || PROMOTIONS[b.promo].tier === "amateur") return null;
  const m = purseMath(w, f, b, { won: true, bonusCount: 0, finishBonus: false, fined: 0, fineFrom: 0, headliner: headlinerBonus(f, b) }, ymd(b.day).y);
  const cut = cutOf(w, f.id) / 100;
  return { b, lose: Math.round((m.show + m.bonus + m.headline) * cut), win: Math.round((m.show + m.winMoney + m.bonus + m.headline) * cut) };
}

/** Work out and pay a controlled fighter's purse after a fight. */
export function payPurse(w: World, f: Fighter, b: Bout, won: boolean, bonusCount: number, finishBonus: boolean, fined: number, fineFrom: number, headliner = 0): PurseBreakdown {
  const { show, winMoney, compliance, sure, bonus, finish, fine, fineIn, headline, gross, fee, hc, gymCut, headCut, manager, fees, travel, hr, held, tax, left } =
    purseMath(w, f, b, { won, bonusCount, finishBonus, fined, fineFrom, headliner }, ymd(w.day).y);
  const gym = w.gyms[f.gym];
  const fc = w.career.fc[f.id];
  // A local show's ticket quota, and an advance taken on this purse (career/grind.ts).
  const tickets = w.career.mode === "fighter" ? settleTickets(w, f, b, show + winMoney) : null;
  const advance = w.career.mode === "fighter" ? repayAdvance(w, f, b) : 0;
  const net = left + (tickets?.amount ?? 0) - advance;
  const out: PurseBreakdown = { show, win: winMoney, bonus, finish, fine, total: gross, compliance, headline, held, heldRate: hr, gym: gymCut, head: headCut, manager, fees, travel, tax, net, tickets: tickets ?? undefined, advance };
  if (w.career.mode === "fighter") {
    ledger(w, { amount: show, what: `Show money, ${w.events[b.ev]?.name ?? ""}`, cat: "purse", fighter: f.id });
    if (winMoney) ledger(w, { amount: winMoney, what: "Win money", cat: "purse", fighter: f.id });
    if (compliance) ledger(w, { amount: compliance, what: "UFC fight-week compliance pay", cat: "purse", fighter: f.id });
    if (bonus - sure) ledger(w, { amount: bonus - sure, what: bonusCount > 1 ? "Two performance bonuses" : "Performance bonus", cat: "bonus", fighter: f.id });
    if (sure) ledger(w, { amount: sure, what: "Guaranteed bonus (the short-notice deal)", cat: "bonus", fighter: f.id });
    if (finish) ledger(w, { amount: finish, what: "UFC finish bonus", cat: "bonus", fighter: f.id });
    if (headline) ledger(w, { amount: headline, what: "Headliner bonus", cat: "purse", fighter: f.id });
    if (fine) ledger(w, { amount: -fine, what: "Fine for missing weight", cat: "fine", fighter: f.id });
    if (fineIn) ledger(w, { amount: fineIn, what: "Opponent's weight-miss fine", cat: "purse", fighter: f.id });
    if (gymCut) ledger(w, { amount: -gymCut, what: hc ? `${gym?.name ?? "Gym"} (${fee}%, the room)` : `${gym?.name ?? "Gym"} and head coach`, cat: "gym", fighter: f.id });
    if (headCut) ledger(w, { amount: -headCut, what: `Head coach ${hc!.first} ${hc!.last} (${hc!.cut ?? 10}%)`, cat: "gym", fighter: f.id });
    if (manager) ledger(w, { amount: -manager, what: `Manager (${fc!.manager!.cut}%)`, cat: "manager", fighter: f.id });
    ledger(w, { amount: -fees, what: "Licence, medicals and fees", cat: "fees", fighter: f.id });
    if (travel) ledger(w, { amount: -travel, what: "Travel and hotel", cat: "travel", fighter: f.id });
    if (held) ledger(w, { amount: -held, what: `US tax held back by the promotion (${Math.round(hr * 100)}%)`, cat: "tax", fighter: f.id, on: gross });
    if (tax) ledger(w, { amount: -tax, what: "Tax set aside (due at the year's end)", cat: "tax", fighter: f.id });
  } else {
    // The manager takes the agency's cut of the gross.
    const cut = cutOf(w, f.id);
    const comm = Math.round((show + winMoney + bonus + finish + headline) * (cut / 100));
    if (comm) ledger(w, { amount: comm, what: `${cut}% of ${fullName(f)}'s purse`, cat: "commission", fighter: f.id });
    // The bookkeeping of the fighter's own purse is shown on their page only.
    w.career.ledger.unshift({ day: w.day, amount: 0, what: `${fullName(f)} earned ${gross.toLocaleString("en-US")} gross`, cat: "other", fighter: f.id });
  }
  return out;
}

/**
 * A month's gym membership, for a fighter without a big promotion's deal. A gym you opened, the
 * garage you started in (older saves: known by its name) or a scholarship (career/grind.ts) costs none.
 */
export function duesOf(w: World, f: Fighter): number {
  const tier = f.promo ? PROMOTIONS[f.promo].tier : "local";
  const g = w.gyms[f.gym];
  const own = !!g && (g.owner === f.id || !!g.garage || (!g.real && !g.owner && g.name.endsWith(" Garage Gym")) || scholarOf(w, f));
  return own ? 0 : tier === "amateur" ? 160 : tier === "local" ? 220 : tier === "regional" ? 320 : 0;
}

/** Monthly costs: living, the gym membership for those without a deal, and the agency's office. */
export function monthlyMoney(w: World): void {
  const c = w.career;
  if (c.mode === "fighter") {
    ledger(w, { amount: -livingCost(w), what: "Living costs", cat: "living" });
    for (const id of c.fighters) {
      const fc = c.fc[id];
      const job = JOBS[jobOf(fc)];
      if (job.pay) ledger(w, { amount: job.pay, what: job.name, cat: "salary", fighter: id });
      const f = w.fighters[id];
      const dues = f ? duesOf(w, f) : 0;
      if (dues) ledger(w, { amount: -dues, what: "Gym membership", cat: "gym", fighter: id });
    }
  } else {
    const a = c.agency!;
    ledger(w, { amount: -(c.living + a.staff * AGENT_COST + rolesCost(a)), what: "Office, staff and travel", cat: "salary" });
  }
  // Interest on debt.
  if (c.money < 0) ledger(w, { amount: Math.round(c.money * 0.015), what: "Overdraft interest", cat: "fees" });
  const m = ymd(w.day);
  const key = `${m.y}-${String(m.m + 1).padStart(2, "0")}`;
  let inc = 0;
  let out = 0;
  for (const e of c.ledger) {
    const t = ymd(e.day);
    // the previous month
    const prevM = m.m === 0 ? 11 : m.m - 1;
    const prevY = m.m === 0 ? m.y - 1 : m.y;
    if (t.y !== prevY || t.m !== prevM) {
      if (t.y < prevY || (t.y === prevY && t.m < prevM)) break;
      continue;
    }
    if (e.amount > 0) inc += e.amount;
    else out -= e.amount;
  }
  c.monthly.push({ m: key, inc, out, bal: c.money });
  if (c.monthly.length > 240) c.monthly.shift();
}

export function runwayMonths(w: World): number {
  const c = w.career;
  const burn = livingCost(w) + (c.mode === "manager" ? (c.agency?.staff ?? 0) * AGENT_COST + rolesCost(c.agency) : 0);
  return burn > 0 ? clamp(c.money / burn, -99, 999) : 999;
}
