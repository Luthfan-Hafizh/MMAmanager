// Tax as a fighter meets it: by where the fighter lives and pays tax, on the year's profit (the
// purses, bonuses and sponsors, less the gym's cut, the manager, staff, camps, travel and fees).
// Living costs are the fighter's own and come off nothing.
//
// - A US fighter: one effective income-tax rate by the year's profit (no brackets), and
//   self-employment tax on top: 12.4% Social Security up to the year's wage base and 2.9%
//   Medicare, on 92.35% of the profit, with 0.9% more Medicare over $200,000.
// - A fighter from abroad, fighting in the US: the promotion holds back 30% of the purse. A
//   Central Withholding Agreement, applied for at least 45 days before, lowers that. It is
//   settled at the year's end against the tax at home (the US keeps its own tax on the US purses).
// - Everywhere else: one effective rate by the year's profit for each group of countries.
//
// The rates are game numbers rounded from published rules, not tax advice.

import { ymd } from "../core/time";
import type { Bout, Fighter, LedgerEntry, World } from "../model/types";

/** The groups of countries, by how a fighter's income is taxed there. */
export type TaxGroup = "us" | "high" | "mid" | "flat" | "none";

const NONE = ["AE", "SA", "BH", "KW", "QA"];
const FLAT = ["RU", "BY", "UA", "KZ", "KG", "UZ", "TJ", "TM", "GE", "AM", "AZ", "BG", "RO", "RS", "BA", "MK", "ME", "AL", "MD", "HU", "EE", "LT", "LV", "CZ", "SK", "MN", "HK", "SG", "PY"];
const HIGH = ["GB-ENG", "GB-SCT", "GB-WLS", "GB-NIR", "IE", "FR", "DE", "NL", "BE", "CH", "AT", "SE", "NO", "DK", "FI", "IS", "IT", "ES", "PT", "GR", "SI", "HR", "IL", "CA", "AU", "NZ", "JP"];
const GROUPS = new Map<string, TaxGroup>([
  ["US", "us"],
  ["PR", "us"],
  ...NONE.map((c) => [c, "none"] as const),
  ...FLAT.map((c) => [c, "flat"] as const),
  ...HIGH.map((c) => [c, "high"] as const),
]);

export const GROUP_NAMES: Record<TaxGroup, string> = {
  us: "US tax and self-employment tax",
  high: "a high-tax country",
  mid: "a middle-tax country",
  flat: "a flat-tax country",
  none: "a country with no income tax",
};

export function taxGroup(code: string): TaxGroup {
  return GROUPS.get(code) ?? "mid";
}

/**
 * Where a fighter pays tax: a US citizen always in the US; anyone else where they live and train
 * (the gym's country), which makes a fighter from abroad at a US gym a US resident for tax.
 */
export function taxHome(w: World, f: Fighter): string {
  if (taxGroup(f.country) === "us") return f.country;
  return w.gyms[f.gym]?.country ?? f.country;
}

/** The effective rate most countries' tables come to, by the year's profit (the old single table). */
function baseRate(profit: number): number {
  if (profit < 15000) return 0.06;
  if (profit < 50000) return 0.12;
  if (profit < 120000) return 0.2;
  if (profit < 300000) return 0.27;
  if (profit < 1000000) return 0.33;
  return 0.38;
}

/** The year's Social Security wage base (2026). */
export const SS_WAGE_BASE = 184500;

/** US self-employment tax on a year's profit. */
export function seTax(profit: number): number {
  const base = Math.max(0, profit) * 0.9235;
  return Math.round(Math.min(base, SS_WAGE_BASE) * 0.124 + base * 0.029 + Math.max(0, base - 200000) * 0.009);
}

/** US income tax as one effective rate by the year's profit, after the standard deduction. */
export function usIncomeRate(profit: number): number {
  if (profit < 16000) return 0;
  if (profit < 30000) return 0.03;
  if (profit < 50000) return 0.06;
  if (profit < 100000) return 0.1;
  if (profit < 200000) return 0.15;
  if (profit < 400000) return 0.21;
  if (profit < 1000000) return 0.27;
  return 0.32;
}

/** The effective rate of a group outside the US, by the year's profit. */
export function groupRate(g: Exclude<TaxGroup, "us">, profit: number): number {
  if (g === "none") return 0;
  if (g === "flat") return profit < 100000 ? 0.12 : 0.15;
  return baseRate(profit) * (g === "high" ? 1.15 : 0.9);
}

/** The year's tax on a year's profit, for a fighter who pays tax in `home`. */
export function taxOn(home: string, profit: number): number {
  if (profit <= 0) return 0;
  const g = taxGroup(home);
  if (g === "us") return Math.round(profit * usIncomeRate(profit)) + seTax(profit);
  return Math.round(profit * groupRate(g, profit));
}

/** The share a promotion holds back from a purse in the US: 30%, or less with a withholding agreement. */
export const US_HOLD = 0.3;
export const CWA_HOLD = 0.15;
/** A Central Withholding Agreement has to be applied for this many days before the fight. */
export const CWA_DAYS = 45;
/** The accountant's fee for preparing one (a game number). */
export const CWA_FEE = 1500;

export function heldRate(w: World, f: Fighter, b: Bout): number {
  const ev = w.events[b.ev];
  if (!ev || ev.country !== "US" || taxGroup(taxHome(w, f)) === "us") return 0;
  return b.cwa === 1 ? CWA_HOLD : US_HOLD;
}

/** The income categories and the costs that come off before tax. */
const INCOME: ReadonlySet<LedgerEntry["cat"]> = new Set(["purse", "bonus", "sponsor", "salary"]);
const COSTS: ReadonlySet<LedgerEntry["cat"]> = new Set(["gym", "manager", "fees", "travel", "camp", "fine"]);

export interface YearBooks {
  income: number;
  /** Costs, as a positive number. */
  costs: number;
  /** Tax set aside and held back, as a positive number. */
  paid: number;
  /** Held back by US promotions, and the purses it was held from. */
  held: number;
  usPurses: number;
}

/** A fighter's books for a year, from the ledger. */
export function yearBooks(w: World, fighter: string, year: number): YearBooks {
  const out: YearBooks = { income: 0, costs: 0, paid: 0, held: 0, usPurses: 0 };
  for (const e of w.career.ledger) {
    const y = ymd(e.day).y;
    if (y < year) break;
    if (y > year || e.fighter !== fighter) continue;
    if (INCOME.has(e.cat)) out.income += e.amount;
    else if (COSTS.has(e.cat)) out.costs -= e.amount;
    else if (e.cat === "tax" && e.for === undefined) {
      out.paid -= e.amount;
      if (e.on) {
        out.held -= e.amount;
        out.usPurses += e.on;
      }
    }
  }
  return out;
}

/**
 * The year's tax: the tax at home on the year's profit, and at least the US tax on the US purses
 * for a fighter from abroad (the US keeps that; home gives credit for it).
 */
export function yearTax(home: string, books: Pick<YearBooks, "income" | "costs" | "usPurses">): number {
  const profit = books.income - books.costs;
  const atHome = taxOn(home, profit);
  if (!books.usPurses || taxGroup(home) === "us" || profit <= 0) return atHome;
  const usProfit = books.usPurses * Math.min(1, profit / Math.max(1, books.income));
  return Math.max(atHome, Math.round(usProfit * usIncomeRate(usProfit)));
}
