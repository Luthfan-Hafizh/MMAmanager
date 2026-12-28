// The regional grind: what a fighter on small purses lives on. A job beside training (each one
// costs sessions), how the fighter lives (the monthly budget), money borrowed and advances on a
// purse, a gym's scholarship, and the tickets a local promotion wants sold. Game numbers.

import { Rng } from "../core/rng";
import { clamp, money } from "../core/util";
import { PROMOTIONS, The } from "../data/promotions";
import type { Bout, Fighter, FighterCareer, Message, World } from "../model/types";
import { levers } from "./difficulty";
import { closeMessages, notify } from "./inbox";
import { ledger } from "./money";
import { fmtDate } from "../core/time";

// ---- Jobs ------------------------------------------------------------------------------------

export type JobId = "none" | "classes" | "part" | "nights" | "full";

export interface JobDef {
  name: string;
  /** For a line such as "around the full-time job". */
  short: string;
  /** A month's pay. */
  pay: number;
  /** The week's sessions it takes (0 Monday morning ... 9 Friday evening). */
  slots: number[];
  /** Fatigue it adds a week (night shifts cost sleep). */
  tired: number;
  note: string;
}

export const JOBS: Record<JobId, JobDef> = {
  none: { name: "No job", short: "", pay: 0, slots: [], tired: 0, note: "Every session is training." },
  classes: { name: "Coaching classes at the gym", short: "classes you coach", pay: 900, slots: [9], tired: 0, note: "Friday evening: the beginners' and kids' classes." },
  part: { name: "Part-time job", short: "part-time job", pay: 1300, slots: [8, 9], tired: 0, note: "Friday, all day." },
  nights: { name: "Night shifts on a door", short: "night shifts", pay: 1700, slots: [7, 8], tired: 3, note: "Thursday night into Friday morning, and the sleep it costs." },
  full: { name: "Full-time job", short: "full-time job", pay: 2100, slots: [6, 7, 8, 9], tired: 0, note: "Thursday and Friday." },
};
export const JOB_IDS: JobId[] = ["none", "classes", "part", "nights", "full"];

export function jobOf(fc: Pick<FighterCareer, "work" | "dayJob"> | undefined): JobId {
  return fc?.work ?? (fc?.dayJob ? "full" : "none");
}

export function setJob(fc: FighterCareer, id: JobId): void {
  fc.work = id;
  fc.dayJob = id !== "none";
}

/** The sessions lost this week: the job's, and one more while selling tickets for a local show. */
export function lostSlots(w: World, f: Fighter): number[] {
  const fc = w.career.fc[f.id];
  const out = [...JOBS[jobOf(fc)].slots];
  const b = f.booked ? w.bouts[f.booked] : undefined;
  if (b?.tix?.f === f.id && b.tix.sell === 1 && b.status === "booked" && !out.includes(5)) out.push(5);
  return out;
}

// ---- How the fighter lives -------------------------------------------------------------------

export type Lifestyle = "lean" | "normal" | "comfort";

export const LIFESTYLES: Record<Lifestyle, { name: string; mul: number; tired: number; note: string }> = {
  lean: { name: "Lean", mul: 0.7, tired: 2, note: "A shared flat and cheap food: a little more tired every week." },
  normal: { name: "Normal", mul: 1, tired: 0, note: "Rent, food and the bills." },
  comfort: { name: "Comfortable", mul: 1.45, tired: -2, note: "A place of your own, good food and sleep: a little fresher every week." },
};

export function lifestyleOf(w: World): Lifestyle {
  return w.career.lifestyle ?? "normal";
}

/** A month's living costs, as the ledger takes them. */
export function livingCost(w: World): number {
  const mul = w.career.mode === "fighter" ? LIFESTYLES[lifestyleOf(w)].mul : 1;
  return Math.round(w.career.living * mul * levers(w).cost);
}

/** What the week's job and way of living add to the fatigue (the training week applies it). */
export function grindFatigue(w: World, f: Fighter): number {
  if (w.career.mode !== "fighter") return 0;
  return JOBS[jobOf(w.career.fc[f.id])].tired + LIFESTYLES[lifestyleOf(w)].tired;
}

// ---- Money borrowed, and advances ------------------------------------------------------------

export const LOAN_FEE = 0.12;
export const LOAN_MONTHS = 12;

/** What a lender gives a fighter: more with a contract at a bigger promotion. */
export function loanLimit(w: World): number {
  const f = w.fighters[w.career.fighters[0]];
  const tier = f?.contract ? PROMOTIONS[f.contract.promo].tier : null;
  return tier === "major" || tier === "league" ? 25000 : tier === "regional" || tier === "tryout" ? 8000 : 4000;
}

export function takeLoan(w: World, amount: number): string {
  const c = w.career;
  if (c.debt) return "Pay off the loan first.";
  if ((c.bank?.broke?.until ?? 0) > w.day) return `Nobody lends after a bankruptcy: not before ${fmtDate(c.bank!.broke!.until)}.`;
  const a = clamp(Math.round(amount / 500) * 500, 500, loanLimit(w));
  const total = Math.round(a * (1 + LOAN_FEE));
  c.debt = { left: total, pay: Math.ceil(total / LOAN_MONTHS / 10) * 10 };
  ledger(w, { amount: a, what: "A loan", cat: "other" });
  return `Borrowed ${money(a)}: ${money(c.debt.pay)} a month for a year, ${money(total - a)} of it the lender's fee.`;
}

/** An advance on a booked fight's purse: up to half the show money, repaid from the purse with 5% on top. */
export const ADVANCE_SHARE = 0.5;
export const ADVANCE_FEE = 0.05;

export function advanceFor(w: World, f: Fighter): { b: Bout; amount: number } | null {
  // The purse is the fighter's, so the advance is too: an agency's account has no business with it.
  if (w.career.mode !== "fighter") return null;
  const b = f.booked ? w.bouts[f.booked] : undefined;
  if (!b || b.status !== "booked" || b.pending || PROMOTIONS[b.promo].tier === "amateur") return null;
  if ((w.career.advances ?? []).some((a) => a.bout === b.id && a.fighter === f.id) || (w.career.bank?.broke?.until ?? 0) > w.day) return null;
  const pay = (b.a === f.id ? b.purses?.a : b.purses?.b) ?? null;
  const show = pay?.show ?? f.contract?.show ?? 0;
  const amount = Math.round((show * ADVANCE_SHARE) / 100) * 100;
  return amount >= 200 ? { b, amount } : null;
}

export function takeAdvance(w: World, f: Fighter): string {
  const a = advanceFor(w, f);
  if (!a) return "No fight booked to take an advance on.";
  const due = Math.round(a.amount * (1 + ADVANCE_FEE));
  (w.career.advances ??= []).push({ bout: a.b.id, fighter: f.id, due });
  ledger(w, { amount: a.amount, what: `An advance on the purse (${PROMOTIONS[a.b.promo].short})`, cat: "other", fighter: f.id });
  return `${The(a.b.promo)} advances ${money(a.amount)}: ${money(due)} comes off the purse.`;
}

/** The advance on this bout, taken off the purse (money.ts calls it when paying). */
export function repayAdvance(w: World, f: Fighter, b: Bout): number {
  const list = w.career.advances;
  const k = list?.findIndex((a) => a.bout === b.id && a.fighter === f.id) ?? -1;
  if (!list || k < 0) return 0;
  const due = list[k].due;
  list.splice(k, 1);
  ledger(w, { amount: -due, what: "The advance, repaid from the purse", cat: "other", fighter: f.id });
  return due;
}

// ---- The month -------------------------------------------------------------------------------

/** The first of the month: the loan's payment, advances on fights that fell through, a scholarship's offer. */
export function grindMonthly(w: World): void {
  const c = w.career;
  if (c.debt) {
    const pay = Math.min(c.debt.left, c.debt.pay);
    ledger(w, { amount: -pay, what: "Loan repayment", cat: "other" });
    c.debt.left -= pay;
    if (c.debt.left <= 0) c.debt = undefined;
  }
  if (c.advances?.length) {
    for (const a of [...c.advances]) {
      const b = w.bouts[a.bout];
      if (b && (b.status === "booked" || b.status === "done")) continue;
      // The fight fell through: the advance is owed now.
      c.advances.splice(c.advances.indexOf(a), 1);
      ledger(w, { amount: -a.due, what: "An advance repaid: the fight fell through", cat: "other", fighter: a.fighter });
    }
  }
  if (c.mode === "fighter") for (const id of c.fighters) scholarshipOffer(w, id);
}

// ---- A scholarship ---------------------------------------------------------------------------

export const SCHOLAR_CUT = 15;

/** A gym's scholarship holds while the fighter trains there, for two years. */
export function scholarOf(w: World, f: Fighter): boolean {
  const s = w.career.fc[f.id]?.scholar;
  return !!s && s.gym === f.gym && s.until >= w.day;
}

/**
 * A gym backs a young fighter it believes in who is short of money: no dues, camps at the gym at
 * half price, and a bigger share of the purses (15%) for two years. Asked once a year at most.
 */
function scholarshipOffer(w: World, id: string): void {
  const f = w.fighters[id];
  const fc = w.career.fc[id];
  const g = f ? w.gyms[f.gym] : undefined;
  if (!f || !fc || !g || f.status !== "active" || fc.scholar || g.garage || g.owner) return;
  if (fc.scholarAsk !== undefined && w.day - fc.scholarAsk < 365) return;
  const tier = f.promo ? PROMOTIONS[f.promo].tier : "local";
  if (tier === "major" || tier === "league") return;
  const age = (w.day - f.birth) / 365.25;
  const runway = w.career.money / Math.max(1, livingCost(w));
  if (age > 26 || runway > 4 || f.hid.pot < 70 || f.streak < 1) return;
  fc.scholarAsk = w.day;
  notify(w, {
    kind: "life",
    fighter: f.id,
    from: g.name,
    subject: "A scholarship at the gym",
    body: `${g.name} wants to back you: no membership dues, camps at the gym at half price, and in return ${SCHOLAR_CUT}% of every purse to the gym for two years, while you train there. Money now for a share later: the gym is betting on where this is going.`,
    facts: [
      { k: "The gym's cut", v: `${SCHOLAR_CUT}% of purses (now ${g.fee ?? 10}%)` },
      { k: "For", v: "Two years, at this gym" },
    ],
    actions: [
      { id: "scholar:yes", label: "Take the scholarship", primary: true, hint: `No dues and camps at half price; ${SCHOLAR_CUT}% of every purse to the gym for two years.` },
      { id: "scholar:no", label: "No, thanks", hint: `Nothing changes: dues as before, and ${g.fee ?? 10}% of the purses.` },
    ],
    needs: true,
  });
}

export function answerScholar(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const fc = f ? w.career.fc[f.id] : undefined;
  if (!f || !fc) return "";
  if (action !== "scholar:yes") return "Turned down: the dues and the camps stay as they are.";
  fc.scholar = { gym: f.gym, until: w.day + 730 };
  return `You're on a scholarship at ${w.gyms[f.gym]?.name ?? "the gym"} for two years: no dues, camps there at half price, ${SCHOLAR_CUT}% of the purses to the gym.`;
}

// ---- The ticket quota ------------------------------------------------------------------------

export const TICKET_QUOTA = 40;
/** What an unsold ticket of the quota costs the fighter, and what one sold over it earns. */
export const TICKET_SHORT = 15;
export const TICKET_OVER = 10;
/** The most of the purse a short quota can take: a win still pays. */
export const TICKET_CAP = 0.25;

/** A card near enough for people who know the fighter to come: in the country they live in, or the one they're from. */
export const nearHome = (w: World, f: Fighter, country: string | undefined): boolean => !!country && (country === f.country || country === w.gyms[f.gym]?.country);

/**
 * A local show booked near home: the promoter wants tickets sold. Asked once a bout, after the offer is
 * taken; off with the fight. Nobody is asked to sell forty tickets in a country where they know nobody.
 */
export function ticketsDaily(w: World): void {
  if (w.career.mode !== "fighter") return;
  for (const m of w.inbox) if (m.needs && !m.done && m.ref && m.actions?.[0]?.id === "tix:sell" && w.bouts[m.ref]?.status !== "booked") closeMessages(w, m.ref, "The fight is off");
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const b = f?.booked ? w.bouts[f.booked] : undefined;
    if (!f || !b || b.tix || b.pending || b.status !== "booked" || PROMOTIONS[b.promo].tier !== "local") continue;
    const ev = w.events[b.ev];
    if (!nearHome(w, f, ev?.country)) continue;
    b.tix = { f: f.id, quota: TICKET_QUOTA, from: w.day };
    const town = ev!.city === f.hometown;
    notify(w, {
      kind: "camp",
      fighter: f.id,
      ref: b.id,
      from: PROMOTIONS[b.promo].short,
      subject: `${TICKET_QUOTA} tickets to sell`,
      body: `The promoter wants you to sell ${TICKET_QUOTA} tickets for ${ev?.name ?? "the show"}. Each one short of the quota comes off the purse (${money(TICKET_SHORT)} a ticket, up to a quarter of it); each one over pays ${money(TICKET_OVER)}. Selling them takes time: a session a week goes to it until the fight.${town ? " It's your own town: friends, family and the gym buy them." : " Friends and the gym buy the first ones; after that it's the name."}`,
      actions: [
        { id: "tix:sell", label: "Sell them (a session a week)", primary: true, hint: `${money(TICKET_OVER)} for each one over the quota; the weeks are a session shorter.` },
        { id: "tix:skip", label: "Train instead, take the cut", hint: "Full training weeks. A few go to friends; the rest comes off the purse." },
      ],
      needs: true,
    });
  }
}

export function answerTix(w: World, m: Message, action: string): string {
  const b = m.ref ? w.bouts[m.ref] : undefined;
  if (!b?.tix || b.status !== "booked") return "The fight is no longer on.";
  b.tix.sell = action === "tix:sell" ? 1 : 0;
  return b.tix.sell ? "Selling tickets: a session a week goes to it until the fight." : "No selling: the unsold quota comes off the purse.";
}

/** How many sold by fight night: the weeks spent, the following, a home crowd. */
export function ticketsSold(w: World, f: Fighter, b: Bout): number {
  const t = b.tix;
  if (!t) return 0;
  const ev = w.events[b.ev];
  const weeks = clamp((b.day - t.from) / 7, 1, 8);
  const home = ev && ev.country === f.country ? (ev.city === f.hometown ? 1.8 : 1.3) : 0.6;
  const following = 3 + f.pop / 5;
  const rng = new Rng(`tix-${b.id}-${f.id}`);
  const perWeek = t.sell === 1 ? following * home : 0.25 * following * home;
  return Math.max(0, Math.round(weeks * perWeek * (0.8 + rng.next() * 0.4)));
}

/** The quota settled on the purse: a positive sum earned, a negative one taken off. */
export function settleTickets(w: World, f: Fighter, b: Bout, purse: number): { sold: number; amount: number } | null {
  if (b.tix?.f !== f.id) return null;
  const sold = ticketsSold(w, f, b);
  const q = b.tix.quota;
  const amount = sold >= q ? (sold - q) * TICKET_OVER : -Math.min((q - sold) * TICKET_SHORT, Math.round(purse * TICKET_CAP));
  if (amount) ledger(w, { amount, what: sold >= q ? `Tickets: ${sold} sold, ${sold - q} over the quota` : `Tickets: ${sold} of ${q} sold, the rest off the purse`, cat: "purse", fighter: f.id });
  return { sold, amount };
}


/** A camp's cost as a multiple: the difficulty's, and half at home on a scholarship. */
export function campMul(w: World, f: Fighter, site: string | undefined): number {
  return levers(w).cost * (scholarOf(w, f) && (site ?? "home") === "home" ? 0.5 : 1);
}
