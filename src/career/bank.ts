// The bank: how far below zero it lets a career go, and what happens past that.
//
// Everything a fighter or an agency chooses to pay for asks here first (cantPay): a trip, a move, a
// camp, a favour. The bills that come anyway (the rent, tax, a fine, the loan) are never refused,
// and that is how somebody ends up past the limit. Then the bank writes, with the ways out that are
// really there; after three month-ends past it, it makes its own plan; and when that plan fails,
// the court clears the debts, and for three years nobody lends a cent. Game numbers.

import { fmtDate } from "../core/time";
import { clamp, money, plural } from "../core/util";
import { PROMOTIONS } from "../data/promotions";
import type { Fact, Message, MessageAction, TeamRole, World } from "../model/types";
import { addNews, fullName, touch } from "../world/core";
import { playerGym, sellGym } from "./business";
import { JOBS, jobOf, lifestyleOf, LIFESTYLES, livingCost, setJob } from "./grind";
import { closeMessages, notify } from "./inbox";
import { ledger } from "./money";
import { addMoment } from "./rivals";
import { fireStaff } from "./staff";
import { moraleShift } from "./trust";
import { AGENT_COST, rolesCost } from "./agency";
import { cutOf } from "./share";

/** How far below zero the account may go at each level, with nothing else to show for it. */
const FLOOR: Record<string, number> = { amateur: 1500, local: 2500, regional: 6000, tryout: 6000, league: 20000, major: 40000 };
const AGENCY_FLOOR = 15000;
const MOST = 250000;
/** Month-ends in a row past the limit before the bank makes its own plan. */
const PATIENCE = 3;
/** The repayment plan: a fee on top, and how many months. */
export const PLAN_FEE = 0.12;
const IMPOSED_FEE = 0.2;
export const PLAN_MONTHS = 24;
/** How long nobody lends after a bankruptcy. */
export const BROKE_DAYS = 3 * 365;

const me = (w: World) => (w.career.mode === "fighter" ? w.fighters[w.career.fighters[0]] : undefined);

/** A year's earnings, as the books have them: no loans, no investments, nothing sold. */
function yearIn(w: World): number {
  let s = 0;
  for (const e of w.career.ledger) {
    if (e.day < w.day - 365) break;
    if (e.amount > 0 && ["purse", "bonus", "sponsor", "commission", "salary"].includes(e.cat)) s += e.amount;
  }
  return s;
}

/** After a bankruptcy nobody lends: until when, or null. */
export function brokeUntil(w: World): number | null {
  const b = w.career.bank?.broke;
  return b && b.until > w.day ? b.until : null;
}

/**
 * How far below zero the bank lets the account go: by the level, by what came in over the last
 * year, and by the show money of a fight that's booked. Nothing on a repayment plan, or after a bankruptcy.
 */
export function overdraft(w: World): number {
  const c = w.career;
  if (brokeUntil(w) !== null || c.debt?.plan) return 0;
  const f = me(w);
  const base = c.mode === "manager" ? AGENCY_FLOOR : FLOOR[f?.promo ? PROMOTIONS[f.promo].tier : f?.amateur ? "amateur" : "local"] ?? 2500;
  const b = f?.booked ? w.bouts[f.booked] : undefined;
  const show = b && b.status === "booked" && !b.pending ? (b.a === f!.id ? b.purses?.a : b.purses?.b)?.show ?? f!.contract?.show ?? 0 : 0;
  return Math.round(Math.min(MOST, Math.max(base, 0.25 * yearIn(w)) + 0.4 * show) / 500) * 500;
}

/** Why something can't be paid for now; null when the bank goes along. */
export function cantPay(w: World, cost: number): string | null {
  if (cost <= 0) return null;
  const limit = overdraft(w);
  if (w.career.money - cost >= -limit) return null;
  const has = w.career.money;
  return `That takes ${money(cost)}. ${has >= 0 ? `The bank holds ${money(has)}` : `The account is at ${money(has)}`}${limit ? ` and goes no further than ${money(-limit)}` : ""}.`;
}

// ---- The price on a choice -------------------------------------------------------------------

/** "$9,000", "$18k", "$1.25M" as a number. */
function readMoney(s: string): number {
  const m = /\$([\d,.]+)(k|M)?/.exec(s);
  return m ? Number(m[1].replace(/,/g, "")) * (m[2] === "k" ? 1000 : m[2] === "M" ? 1e6 : 1) : 0;
}

/**
 * What a choice in a message costs you: the price on its label, unless it pays (a fee, a purse), or
 * it's a deal or a fight. An agency doesn't pay for its client's own life: a loan to a friend, a gift.
 */
export function priceOf(w: World, m: Pick<Message, "kind">, a: MessageAction): number {
  if (a.cost !== undefined) return a.cost;
  if (a.gain || m.kind === "offer" || m.kind === "contract") return 0;
  if (w.career.mode === "manager" && /^(life|tempt|charity):/.test(a.id)) return 0;
  return readMoney(a.label);
}

/** Why a choice can't be paid for now; null when it can, or costs nothing. One is always open: with everything too dear, the cheapest. */
export function cantChoose(w: World, m: Pick<Message, "kind" | "actions">, a: MessageAction): string | null {
  const price = priceOf(w, m, a);
  const no = cantPay(w, price);
  if (!no) return null;
  const all = m.actions ?? [];
  if (all.length && all.every((x) => cantPay(w, priceOf(w, m, x))) && price <= Math.min(...all.map((x) => priceOf(w, m, x)))) return null;
  return no;
}

// ---- The month's end ---------------------------------------------------------------------------

type BankState = NonNullable<World["career"]["bank"]>;

/** The debt turned into a plan: the account back to zero, and the rest paid off month by month. */
function makePlan(w: World, fee: number): { left: number; pay: number } {
  const c = w.career;
  const due = Math.round(-c.money * (1 + fee)) + (c.debt?.left ?? 0);
  c.debt = { left: due, pay: Math.ceil(due / PLAN_MONTHS / 10) * 10, plan: true };
  ledger(w, { amount: -c.money, what: "The overdraft, turned into a repayment plan", cat: "other" });
  return c.debt;
}

/** Everything that isn't the rent goes: the private coaches, and the comforts. Returns what was cut. */
function cutBack(w: World): string[] {
  const out: string[] = [];
  const c = w.career;
  if (lifestyleOf(w) !== "lean") {
    c.lifestyle = "lean";
    out.push("a shared flat and cheap food");
  }
  const f = me(w);
  const team = f ? Object.keys(c.fc[f.id]?.team ?? {}) as TeamRole[] : [];
  let gone = 0;
  for (const r of team) if (c.fc[f!.id]?.team?.[r] && r !== "head") {
    fireStaff(w, f!, r, false);
    gone++;
  }
  if (gone) out.push(gone === 1 ? "the private coach let go" : `${gone} of the private team let go`);
  if (c.mode === "manager" && c.agency && c.agency.staff > 0) {
    out.push(`${plural(c.agency.staff, "agent")} let go`);
    c.agency.staff = 0;
  }
  if (c.mode === "manager" && rolesCost(c.agency) > 0) {
    out.push("the specialists let go");
    c.agency!.roles = {};
  }
  return out;
}

/** What a month costs before anything is chosen, and what a job or the sponsors bring. */
function monthNet(w: World): number {
  const f = me(w);
  const job = f ? JOBS[jobOf(w.career.fc[f.id])].pay : 0;
  const a = w.career.mode === "manager" ? w.career.agency : undefined;
  const sponsors = w.career.sponsors.reduce((s, x) => s + x.monthly * (a ? 0.2 : 1), 0);
  return Math.round(job + sponsors - livingCost(w) - (a ? a.staff * AGENT_COST + rolesCost(a) : 0) - (w.career.debt?.pay ?? 0));
}

/** The next purse, if a fight is booked: who waits for it, and until when. */
function nextPurse(w: World): { day: number; show: number } | null {
  let best: { day: number; show: number } | null = null;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const b = f?.booked ? w.bouts[f.booked] : undefined;
    if (!f || !b || b.status !== "booked" || b.pending || PROMOTIONS[b.promo].tier === "amateur") continue;
    const show = ((b.a === f.id ? b.purses?.a : b.purses?.b)?.show ?? f.contract?.show ?? 0) * (w.career.mode === "manager" ? cutOf(w, f.id) / 100 : 1);
    if (show > 0 && (!best || b.day < best.day)) best = { day: b.day, show: Math.round(show) };
  }
  return best;
}

function letter(w: World, s: BankState): void {
  const c = w.career;
  const over = -c.money - overdraft(w);
  const f = me(w);
  const fc = f ? c.fc[f.id] : undefined;
  const actions: MessageAction[] = [];
  const purse = nextPurse(w);
  if (purse && purse.day - w.day <= 120 && purse.show * 0.5 >= over) {
    actions.push({ id: "bank:wait", label: `Wait for the purse on ${fmtDate(purse.day, { year: false })}`, primary: true, hint: `The bank gives it until two weeks after the fight. ${money(purse.show)} to show${c.mode === "manager" ? " is the agency's share" : ", before the cuts"}.` });
  }
  if (!c.debt) {
    const due = Math.round(-c.money * (1 + PLAN_FEE));
    actions.push({ id: "bank:plan", label: "Agree a repayment plan", primary: !actions.length, hint: `The account goes back to zero and the ${money(-c.money)} is paid off over ${PLAN_MONTHS} months: ${money(Math.ceil(due / PLAN_MONTHS / 10) * 10)} a month, ${Math.round(PLAN_FEE * 100)}% on top. No overdraft until it's done.` });
  }
  const job = jobOf(fc);
  if (f && fc && job !== "full" && !(f.promo && ["major", "league"].includes(PROMOTIONS[f.promo].tier))) {
    actions.push({ id: "bank:job", label: "Take a full-time job", hint: `${money(JOBS.full.pay)} a month${JOBS[job].pay ? ` instead of ${money(JOBS[job].pay)}` : ""}, and Thursday and Friday's training goes to it. Change it on the Money page when the account is back.` });
  }
  const office = (c.agency?.staff ?? 0) * AGENT_COST + rolesCost(c.agency);
  const lean = f ? lifestyleOf(w) !== "lean" || Object.keys(fc?.team ?? {}).some((r) => r !== "head") : office > 0;
  if (lean) {
    actions.push({
      id: "bank:lean",
      label: "Cut everything back",
      hint: f ? `Living costs down to ${money(Math.round((livingCost(w) / LIFESTYLES[lifestyleOf(w)].mul) * LIFESTYLES.lean.mul))} a month, and the private coaches go. Training on less sleep and worse food: a little more tired every week.` : `The office shrinks to you alone: ${money(office)} a month saved, and room for fewer clients.`,
    });
  }
  const gym = playerGym(w);
  if (gym) actions.push({ id: "bank:gym", label: `Sell ${gym.name}`, danger: true, hint: "The quickest way back, and the hardest to undo." });
  actions.push({ id: "bank:later", label: "Leave it", danger: true, hint: `Nothing you choose to buy goes through until the account is back inside the limit. ${s.past >= PATIENCE - 1 ? "At the next month's end the bank makes its own plan." : `After ${PATIENCE} month-ends past it, the bank makes its own plan.`}` });
  s.told = w.day;
  const net = monthNet(w);
  const facts: Fact[] = [
    { k: "The account", v: money(c.money), tone: "bad" },
    { k: "The limit", v: overdraft(w) ? money(-overdraft(w)) : "No overdraft" },
    { k: "Past it by", v: money(over), tone: "bad" },
    { k: "A month, before purses", v: money(net, { sign: true }), tone: net < 0 ? "bad" : "good" },
  ];
  if (c.debt) facts.push({ k: "Loan left", v: `${money(c.debt.left)}, ${money(c.debt.pay)} a month` });
  notify(w, {
    kind: "money",
    ref: "bank",
    fighter: f?.id,
    from: "The bank",
    subject: `The account is ${money(over)} past its limit`,
    body: `${c.mode === "manager" ? `${c.agency?.name ?? "The agency"}'s` : "Your"} account stands at ${money(c.money)}, and ${overdraft(w) ? `the overdraft ends at ${money(-overdraft(w))}` : `there's no overdraft${c.debt?.plan ? " while the bank's plan is running" : ""}`}. The rent and the other bills still go out, but nothing you choose to buy will. The bank wants to know how it comes back.`,
    facts,
    actions,
    needs: true,
  });
}

/** The bank's own plan, after months past the limit: the debt on a schedule at its price, and the costs cut. */
function impose(w: World): void {
  const was = w.career.money;
  const d = makePlan(w, IMPOSED_FEE);
  const cut = cutBack(w);
  notify(w, {
    kind: "money",
    from: "The bank",
    subject: "The bank has made its own plan",
    body: `After ${PATIENCE} month-ends past the limit, the bank turned the ${money(-was)} into a debt of ${money(d.left)} with ${Math.round(IMPOSED_FEE * 100)}% on top: ${money(d.pay)} a month for two years, and no overdraft until it's paid.${cut.length ? ` It also cut what it could: ${cut.join(", ")}.` : ""}`,
    facts: [
      { k: "Owed", v: money(d.left), tone: "bad" },
      { k: "A month", v: money(d.pay), tone: "warn" },
      { k: "Overdraft", v: "None until it's paid", tone: "warn" },
    ],
  });
}

/** The end of the line: the court clears the debts, takes what there is, and nobody lends for three years. */
function bankrupt(w: World, s: BankState): void {
  const c = w.career;
  const owed = -Math.min(0, c.money) + (c.debt?.left ?? 0);
  const lost: string[] = [];
  const gym = playerGym(w);
  if (gym) {
    sellGym(w);
    lost.push(gym.name);
  }
  if (c.invest && c.invest.balance > 0) {
    lost.push(`${money(c.invest.balance)} of investments`);
    c.invest = undefined;
  }
  const cut = cutBack(w);
  c.debt = undefined;
  c.advances = undefined;
  if (c.money !== 0) ledger(w, { amount: -c.money, what: "Bankruptcy: the account cleared by the court", cat: "other" });
  s.past = 0;
  s.broke = { day: w.day, until: w.day + BROKE_DAYS };
  const f = me(w);
  const fc = f ? c.fc[f.id] : undefined;
  if (f && fc) {
    if (!(f.promo && ["major", "league"].includes(PROMOTIONS[f.promo].tier)) && jobOf(fc) === "none") setJob(fc, "full");
    moraleShift(w, f, -12, "Bankrupt");
    addMoment(w, f, "life", `Declared bankrupt, ${money(owed)} in debt.`);
    if (f.pop >= 25) addNews(w, { kind: "other", fighters: [f.id], big: f.pop >= 55, text: `${fullName(f)} has been declared bankrupt, with debts of ${money(owed)}. The fighting goes on.` });
  }
  if (c.mode === "manager" && c.agency) {
    c.agency.rep = clamp(c.agency.rep - 12, 0, 100);
    addNews(w, { kind: "other", text: `${c.agency.name} has gone through bankruptcy, ${money(owed)} in debt. The agency carries on with a bare office.` });
  }
  notify(w, {
    kind: "money",
    fighter: f?.id,
    from: "The court",
    subject: "Bankrupt",
    body: `The repayment plan failed, and the court has cleared the ${money(owed)}${lost.length ? `, taking ${lost.join(" and ")} with it` : ""}. The account starts again at nothing.${cut.length ? ` Gone too: ${cut.join(", ")}.` : ""} Until ${fmtDate(s.broke.until)} no bank lends: no overdraft, no loans.${f && fc && jobOf(fc) === "full" ? " There's a full-time job to go to on Thursday." : ""}`,
    facts: [
      { k: "Debts cleared", v: money(owed), tone: "good" },
      { k: "Loans and overdraft", v: `None until ${fmtDate(s.broke.until)}`, tone: "bad" },
      ...(lost.length ? [{ k: "Taken", v: lost.join(", "), tone: "bad" as const }] : []),
    ],
  });
}

/** The first of the month, once the month's money has moved: is the account inside its limit? */
export function bankMonthly(w: World): void {
  const c = w.career;
  // A fighter whose career is over has no more bills to settle here.
  if (c.mode === "fighter" && me(w)?.status !== "active") return;
  const s = (c.bank ??= { past: 0 });
  if (c.money >= -overdraft(w)) {
    if (s.past > 0) closeMessages(w, "bank", "The account is back inside its limit");
    s.past = 0;
    s.wait = undefined;
    return;
  }
  // It agreed to wait for a purse.
  if (s.wait !== undefined && w.day <= s.wait) return;
  s.wait = undefined;
  s.past++;
  if (s.past >= PATIENCE) {
    closeMessages(w, "bank", "The bank has decided for you");
    // On a plan already, or nobody lends: there's nothing left to put off.
    if (c.debt?.plan || brokeUntil(w) !== null) bankrupt(w, s);
    else {
      impose(w);
      s.past = 0;
    }
    return;
  }
  if (!w.inbox.some((m) => m.ref === "bank" && m.needs && !m.done)) letter(w, s);
}

export function answerBank(w: World, m: Message, action: string): string {
  const c = w.career;
  const s = (c.bank ??= { past: 0 });
  const f = me(w);
  const fc = f ? c.fc[f.id] : undefined;
  if (c.money >= -overdraft(w) && action !== "bank:later") {
    s.past = 0;
    return "The account is back inside its limit: there's nothing left to settle.";
  }
  switch (action) {
    case "bank:wait": {
      const p = nextPurse(w);
      if (!p) return "The fight is off, and the bank knows it. It will write again at the month's end.";
      s.wait = p.day + 14;
      s.past = 0;
      return `The bank waits until ${fmtDate(s.wait)}.`;
    }
    case "bank:plan": {
      if (c.debt) return "There's a loan running already: the bank won't add to it.";
      const d = makePlan(w, PLAN_FEE);
      s.past = 0;
      return `Agreed: the account is back at zero, and ${money(d.pay)} a month goes out for two years. No overdraft until it's paid.`;
    }
    case "bank:job":
      if (!f || !fc) return "";
      setJob(fc, "full");
      s.past = 0;
      return `You start on Thursday: ${money(JOBS.full.pay)} a month, and two training days fewer.`;
    case "bank:lean": {
      const cut = cutBack(w);
      s.past = Math.max(0, s.past - 1);
      touch(w);
      return cut.length ? `Cut back: ${cut.join(", ")}.` : "There was nothing left to cut.";
    }
    case "bank:gym": {
      const text = sellGym(w);
      s.past = 0;
      return text || "There's no gym to sell any more.";
    }
  }
  void m;
  return "Left as it is. The bank writes again at the month's end.";
}
