// Money, piece by piece: the month before purses with the choices that move it (career/grind.ts), what
// the next purse leaves once everybody has had their share (career/money.ts), the balance month by
// month, where the money came from and went, and every payment in the books, a month at a time.

import { useMemo, useState, type PointerEvent } from "react";
import { brokeUntil, overdraft } from "../../career/bank";
import { gymIncome, OWN_GYMS, playerGym } from "../../career/business";
import { levers } from "../../career/difficulty";
import { ADVANCE_FEE, advanceFor, JOB_IDS, JOBS, jobOf, LIFESTYLES, lifestyleOf, livingCost, LOAN_FEE, LOAN_MONTHS, loanLimit, scholarOf, setJob, takeAdvance, takeLoan, type Lifestyle } from "../../career/grind";
import { commissionAhead, duesOf, purseAhead } from "../../career/money";
import { cutOf, cutsText } from "../../career/share";
import { AGENT_COST, rolesCost } from "../../career/agency";
import { sponsorIncomeFor } from "../../career/sponsors";
import { wageOf } from "../../career/staff";
import { fmtDate, fmtMonth, MONTHS, MONTHS_LONG, ymd } from "../../core/time";
import { money, plural } from "../../core/util";
import type { Fighter, LedgerEntry, TeamRole, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { fullName } from "../../world/core";
import { confirmBox, Empty, Panel, Seg } from "../components";
import { noFighter } from "../nobody";
import { Link, useVisit } from "../router";
import { useWidth } from "../screen";

export const CAT_NAMES: Record<LedgerEntry["cat"], string> = {
  purse: "Purses", bonus: "Bonuses", sponsor: "Sponsors", commission: "Commission", camp: "Fight camps", gym: "Gym and coaches", living: "Living costs",
  tax: "Tax", manager: "Manager", fees: "Fees and medicals", fine: "Fines", other: "Loans and the rest", salary: "Wages and office", travel: "Travel",
  invest: "Investments",
};

/** What every month brings and costs, purses apart. */
export interface MonthSum {
  lines: { k: string; v: number }[];
  net: number;
}

export function monthOf(w: World): MonthSum {
  const c = w.career;
  const lines: MonthSum["lines"] = [];
  const add = (k: string, v: number) => {
    if (v) lines.push({ k, v });
  };
  const f = w.fighters[c.fighters[0]];
  const fc = f ? c.fc[f.id] : undefined;
  if (c.mode === "manager") {
    // The agency's fifth of each client's sponsors, the office, the people in it.
    add("Your share of the sponsors", c.sponsors.filter((s) => s.until > w.day).reduce((a, s) => a + Math.round(s.monthly * 0.2), 0));
    add("The office", -c.living);
    add("Staff", -((c.agency?.staff ?? 0) * AGENT_COST + rolesCost(c.agency)));
  } else {
    const job = JOBS[jobOf(fc)];
    if (f && fc) {
      add(job.name, job.pay);
      add("Sponsors", sponsorIncomeFor(w, f.id));
    }
    add(`Living, ${LIFESTYLES[lifestyleOf(w)].name.toLowerCase()}`, -livingCost(w));
    if (f && fc) {
      add("Gym membership", -duesOf(w, f));
      add("Your team's wages", -Math.round((Object.keys(fc.team ?? {}) as TeamRole[]).reduce((a, r) => a + (fc.team?.[r] ? wageOf(fc.team[r]!, fc.staff?.[r]) : 0), 0) * (52 / 12) * levers(w).cost));
    }
  }
  const g = playerGym(w);
  if (g) add(c.mode === "manager" ? "The agency's gym" : "Your own gym", gymIncome(w, g) - OWN_GYMS[g.ownTier ?? 0].run);
  add(c.debt?.plan ? "The bank's plan" : "Loan repayment", -(c.debt?.pay ?? 0));
  return { lines, net: lines.reduce((a, x) => a + x.v, 0) };
}

/** Money lines with a bar each, the longest one across: the same scale for what comes in and what goes out. */
function Lines({ rows, total }: { rows: { k: string; v: number }[]; total?: { k: string; v: number } }) {
  const most = Math.max(1, ...rows.map((r) => Math.abs(r.v)));
  return (
    <ul className="mn-lines">
      {rows.map((r) => (
        <li key={r.k}>
          <span>{r.k}</span>
          <i aria-hidden="true"><s className={r.v < 0 ? "out" : "in"} style={{ width: `${Math.max(1.5, (Math.abs(r.v) / most) * 100)}%` }} /></i>
          <b className={r.v < 0 ? "" : "good"}>{money(r.v, { sign: true })}</b>
        </li>
      ))}
      {total && <li className="sum"><span>{total.k}</span><b className={total.v < 0 ? "bad" : "good"}>{money(total.v, { sign: true })}</b></li>}
    </ul>
  );
}

const LOANS = [1000, 2000, 4000, 8000, 15000, 25000];

/** What the month's total is called: before the purses that are still to come, when there are any. */
export function monthName(w: World): string {
  return w.career.mode === "manager" ? "A month, before commission" : noFighter(w) ? "A month" : "A month, before purses";
}

/** The month as it stands, and what can be changed about it: the job, how you live, a loan, an advance. */
export function MonthPanel({ w }: { w: World }) {
  const c = w.career;
  const f = w.fighters[c.fighters[0]];
  const fc = f ? c.fc[f.id] : undefined;
  const month = monthOf(w);
  const [borrow, setBorrow] = useState(2000);
  const fighter = c.mode === "fighter" && f && fc;
  const limit = loanLimit(w);
  const sum = Math.min(borrow, limit);
  const broke = brokeUntil(w);
  const adv = fighter ? advanceFor(w, f) : null;
  const jobId = jobOf(fc);
  const style = lifestyleOf(w);
  const scholar = fighter && scholarOf(w, f) ? fc.scholar : undefined;
  const lend = async () => {
    if (!(await confirmBox({ title: `Borrow ${money(sum)}?`, body: `The lender takes ${Math.round(LOAN_FEE * 100)}% on top, paid back monthly over a year.`, ok: "Borrow" }))) return;
    toast(takeLoan(w, sum));
    changed();
  };
  return (
    <Panel title="The month" hint={c.mode === "manager" ? "Before any commission on a purse" : fighter ? "Before any purse, and what you can change about it" : "What comes in and what goes out"}>
      <div className={fighter ? "mn-month" : undefined}>
        <div>
          <Lines rows={month.lines} total={{ k: monthName(w), v: month.net }} />
          {scholar && <p className="mn-note good">On a scholarship at {w.gyms[scholar.gym]?.name}: no dues, camps there at half price, until {fmtDate(scholar.until)}.</p>}
          {c.debt ? (
            <p className="mn-note">{c.debt.plan ? "The bank's repayment plan" : "The loan"}: {money(c.debt.left)} left, {money(c.debt.pay)} a month.{c.debt.plan ? " No overdraft until it's paid." : ""}</p>
          ) : broke ? (
            <p className="mn-note bad">Bankrupt on {fmtDate(c.bank!.broke!.day)}: no loan and no overdraft until {fmtDate(broke)}.</p>
          ) : (
            <p className="mn-note">The bank lets the account go to {money(-overdraft(w))}{fighter || c.mode === "manager" ? ": more with bigger purses, and while a fight is booked" : ""}. The bills always go out; nothing you choose to buy goes past it.</p>
          )}
        </div>
        {fighter && (
          <div className="mn-life">
            <div className="mn-live">
              <span className="label">How you live</span>
              <Seg value={style} onChange={(v: Lifestyle) => { c.lifestyle = v; changed(); }} options={(["lean", "normal", "comfort"] as Lifestyle[]).map((v) => ({ v, label: LIFESTYLES[v].name }))} />
              <p>{LIFESTYLES[style].note}</p>
            </div>
            <fieldset className="mn-job">
              <legend className="label">A job beside training</legend>
              <div className="mn-jobs">
                {JOB_IDS.map((id) => {
                  const j = JOBS[id];
                  return (
                    <label key={id} className={id === jobId ? "on" : undefined}>
                      <input type="radio" name="job" checked={id === jobId} onChange={() => { setJob(fc, id); changed(); }} />
                      <b>{j.name}</b>
                      <em>{j.pay ? money(j.pay, { sign: true }) : "Free"}</em>
                      <span>{j.slots.length ? `${plural(j.slots.length, "session")} a week. ` : ""}{j.note}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
        )}
        {fighter && ((!c.debt && !broke) || adv) && (
          <div className="mn-borrow">
            {!c.debt && !broke && (
              <div className="mn-live">
                <span className="label">A loan</span>
                <div className="row tight">
                  <Seg value={sum} onChange={setBorrow} options={LOANS.filter((v) => v <= limit).map((v) => ({ v, label: money(v) }))} />
                  <button className="btn" onClick={() => void lend()}>Borrow</button>
                </div>
                <p>{money(Math.ceil((sum * (1 + LOAN_FEE)) / LOAN_MONTHS / 10) * 10)} a month for a year, {Math.round(LOAN_FEE * 100)}% of it the lender's.</p>
              </div>
            )}
            {adv && (
              <div className="mn-live">
                <span className="label">An advance on the next purse</span>
                <button className="btn" onClick={() => { toast(takeAdvance(w, f)); changed(); }}>Take {money(adv.amount)} now</button>
                <p>{money(Math.round(adv.amount * (1 + ADVANCE_FEE)))} comes off the purse on the night.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}

/** What the next purse leaves, lost and won, line by line. */
export function PursePanel({ w, f }: { w: World; f: Fighter }) {
  const a = purseAhead(w, f);
  if (!a) return null;
  const { b, lose, win } = a;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const amateur = win.total === 0;
  const row = (k: string, l: number, v: number) => (l || v ? [{ k, l, v }] : []);
  const rows = [
    ...row("To show", lose.show, win.show),
    ...row("To win", lose.win, win.win),
    ...row("The promotion's kit pay", lose.compliance, win.compliance),
    ...row("Guaranteed bonus", lose.bonus, win.bonus),
    ...row("Headliner bonus", lose.headline, win.headline),
    ...row("The gym", -lose.gym, -win.gym),
    ...row("Your head coach", -lose.head, -win.head),
    ...row("Your manager", -lose.manager, -win.manager),
    ...row("Licence, medicals and fees", -lose.fees, -win.fees),
    ...row("Travel and hotel", -lose.travel, -win.travel),
    ...row("US tax held back", -lose.held, -win.held),
    ...row("Tax to set aside", -lose.tax, -win.tax),
    ...row("The advance, repaid", -lose.advance, -win.advance),
  ];
  return (
    <Panel title="The next purse" hint={`${opp ? `${opp.surname}, ` : ""}${fmtDate(b.day, { year: false, dow: true })}`}>
      <table className="tbl compact mn-purse">
        <thead><tr><th>What</th><th className="r">If you lose</th><th className="r">If you win</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.k}><td>{r.k}</td>{[r.l, r.v].map((v, i) => <td key={i} className={`r ${v > 0 ? "good" : ""}`}>{v ? money(v, { sign: true }) : "–"}</td>)}</tr>
          ))}
        </tbody>
        <tfoot><tr><td>{amateur ? "What it costs you" : "What you keep"}</td><td className="r">{money(lose.net)}</td><td className="r">{money(win.net)}</td></tr></tfoot>
      </table>
      <p className="mn-note">{amateur ? "Amateurs aren't paid. The licence, the medical and the trip are yours to find." : `Bonuses come on top${b.promo === "ufc" ? ": $100,000 for a Performance or Fight of the Night" : ""}. ${w.career.fc[f.id]?.camp ? "The camp is paid as it goes, week by week." : ""}`}</p>
    </Panel>
  );
}

/** An agency's cut of the fights its clients have booked, the next one first. */
export function CommissionPanel({ w }: { w: World }) {
  const rows = w.career.fighters
    .map((id) => w.fighters[id])
    .filter(Boolean)
    .map((f) => ({ f, a: commissionAhead(w, f) }))
    .filter((x): x is { f: Fighter; a: NonNullable<ReturnType<typeof commissionAhead>> } => !!x.a)
    .sort((x, y) => x.a.b.day - y.a.b.day);
  return (
    <Panel title="Commission on the way" hint={rows.length ? "The cut each of them signed for" : `${cutsText(w)} of every purse`}>
      {!rows.length ? <Empty title="No paid fight booked">Book your clients, and what the agency earns from it shows here.</Empty> : (
        <table className="tbl compact">
          <thead><tr><th>Client</th><th>When</th><th className="r">Cut</th><th className="r">Loses</th><th className="r">Wins</th></tr></thead>
          <tbody>
            {rows.map(({ f, a }) => (
              <tr key={f.id}><td><Link to={`/fighter/${f.id}`} className="flink">{fullName(f)}</Link></td><td className="nowrap">{fmtDate(a.b.day, { year: false })}</td><td className="r">{cutOf(w, f.id)}%</td><td className="r">{money(a.lose)}</td><td className="r"><b>{money(a.win)}</b></td></tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

// ---------- over time ----------

type Month = World["career"]["monthly"][number];

/** The books close on the first of a month, so an entry named December holds November (career/money.ts). */
const nameOf = (m: Month, long = false): string => {
  const [y, k] = m.m.split("-").map(Number);
  const at = (k + 10) % 12;
  return long ? `${MONTHS_LONG[at]} ${k === 1 ? y - 1 : y}` : `${MONTHS[at]} ${String(k === 1 ? y - 1 : y).slice(2)}`;
};

/** The balance at each month's end, with what came in and went out in the month under the pointer. */
export function BalancePanel({ w }: { w: World }) {
  const months = w.career.monthly.slice(-24);
  return (
    <Panel title="The balance" hint="At the end of each month">
      {months.length < 2 ? <Empty title="Not enough history yet">The line fills in month by month.</Empty> : <BalanceChart months={months} />}
    </Panel>
  );
}

const PAD = { l: 52, r: 12, t: 16, b: 24 };

function BalanceChart({ months }: { months: Month[] }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const W = Math.max(260, width || 640);
  const [at, setAt] = useState<number | null>(null);
  const H = W < 460 ? 190 : 230;
  const hi = Math.max(1000, ...months.map((m) => m.bal));
  // The floor is zero, unless the account has been below it.
  const lo = Math.min(0, ...months.map((m) => m.bal));
  const step = (W - PAD.l - PAD.r) / Math.max(1, months.length - 1);
  const x = (i: number) => PAD.l + i * step;
  const y = (v: number) => PAD.t + ((hi - v) / (hi - lo)) * (H - PAD.t - PAD.b);
  const line = months.map((m, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(m.bal).toFixed(1)}`).join("");
  const every = Math.ceil(months.length / Math.max(3, Math.floor(W / 84)));
  const cur = at ?? months.length - 1;
  const m = months[cur];
  const pick = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(months.length - 1, Math.round((e.clientX - r.left - PAD.l) / step))));
  };
  return (
    <>
      <p className="mn-read" aria-live="polite"><b className={m.bal < 0 ? "bad" : ""}>{money(m.bal)}</b><span>{nameOf(m, true)}: {money(m.inc)} in, {money(m.out)} out</span></p>
      <div className="mn-chart" ref={box} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)}>
        <svg width={W} height={H} role="img" aria-label={`The balance by month, from ${money(months[0].bal)} to ${money(months[months.length - 1].bal)}`}>
          {[hi, (hi + Math.max(0, lo)) / 2].map((v) => <g key={v}><line className="g" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} /><text x={PAD.l - 8} y={y(v) + 4} textAnchor="end">{money(v)}</text></g>)}
          <line className="z" x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} /><text x={PAD.l - 8} y={y(0) + 4} textAnchor="end">$0</text>
          <path className="a" d={`${line}L${x(months.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} />
          <path className="l" d={line} />
          <line className="c" x1={x(cur)} x2={x(cur)} y1={PAD.t} y2={H - PAD.b} />
          <circle cx={x(cur)} cy={y(m.bal)} r="5" className={m.bal < 0 ? "neg" : undefined} />
          {months.map((mm, i) => (months.length - 1 - i) % every === 0 && <text key={mm.m} x={x(i)} y={H - 6} textAnchor={i === months.length - 1 ? "end" : i === 0 ? "start" : "middle"}>{nameOf(mm)}</text>)}
        </svg>
      </div>
    </>
  );
}

/** Where the money came from and where it went, over a year or the whole career. */
export function FlowPanel({ w }: { w: World }) {
  const [range, setRange] = useVisit<"year" | "all">("finances.range", "year");
  const since = range === "year" ? w.day - 365 : -1e9;
  const { into, out } = useMemo(() => {
    const m = new Map<LedgerEntry["cat"], { in: number; out: number }>();
    for (const e of w.career.ledger) {
      if (e.day < since || !e.amount) continue;
      const x = m.get(e.cat) ?? { in: 0, out: 0 };
      if (e.amount > 0) x.in += e.amount;
      else x.out -= e.amount;
      m.set(e.cat, x);
    }
    const list = (k: "in" | "out") => [...m].filter(([, x]) => x[k] > 0).map(([c, x]) => ({ k: CAT_NAMES[c], v: x[k] })).sort((a, b) => b.v - a.v);
    return { into: list("in"), out: list("out") };
  }, [w, w.day, w.career.ledger.length, since]);
  const total = (l: { v: number }[]) => l.reduce((a, x) => a + x.v, 0);
  const most = Math.max(1, ...into.map((x) => x.v), ...out.map((x) => x.v));
  const side = (title: string, l: { k: string; v: number }[], cls: string) => (
    <div>
      <div className="mn-side"><span className="label">{title}</span><b className={cls === "in" ? "good" : "bad"}>{money(total(l))}</b></div>
      <ul className="mn-bars">
        {l.map((x) => <li key={x.k}><span>{x.k}</span><b>{money(x.v)}</b><i aria-hidden="true"><s className={cls} style={{ width: `${Math.max(1, (x.v / most) * 100)}%` }} /></i></li>)}
        {!l.length && <li className="none">Nothing yet</li>}
      </ul>
    </div>
  );
  return (
    <Panel title="Where it comes from, where it goes" acts={<Seg value={range} onChange={setRange} options={[{ v: "year", label: "12 months" }, { v: "all", label: "All of it" }]} />}>
      <div className="mn-flow">{side("In", into, "in")}{side("Out", out, "out")}</div>
    </Panel>
  );
}

/** Every payment there is, a month at a time: the newest month open, the others a click away. */
export function BooksPanel({ w }: { w: World }) {
  const many = w.career.mode === "manager";
  const [cat, setCat] = useVisit<LedgerEntry["cat"] | "">("finances.cat", "");
  const [shown, setShown] = useVisit("finances.months", 6);
  const [open, setOpen] = useVisit<string[]>("finances.open", []);
  const cats = useMemo(() => [...new Set(w.career.ledger.filter((e) => e.amount).map((e) => e.cat))].sort((a, b) => CAT_NAMES[a].localeCompare(CAT_NAMES[b])), [w, w.career.ledger.length]);
  const months = useMemo(() => {
    const m = new Map<string, LedgerEntry[]>();
    for (const e of w.career.ledger) {
      if (!e.amount || (cat && e.cat !== cat)) continue;
      const d = ymd(e.day);
      const k = `${d.y}-${d.m}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(e);
    }
    return [...m.entries()];
  }, [w, w.career.ledger.length, cat]);
  const isOpen = (k: string, i: number) => (i === 0 ? !open.includes(`-${k}`) : open.includes(k));
  const turn = (k: string, i: number) => setOpen((l) => { const id = i === 0 ? `-${k}` : k; return l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; });
  return (
    <Panel title="Every payment" hint={`${w.career.ledger.filter((e) => e.amount).length.toLocaleString("en-US")} in the books`}>
      {!months.length && !cat ? <Empty title="Nothing in the books yet" /> : (
        <>
          <div className="pills mn-cats" role="group" aria-label="What kind">
            <button className={`pill${cat === "" ? " on" : ""}`} aria-pressed={cat === ""} onClick={() => setCat("")}>Everything</button>
            {cats.map((x) => <button key={x} className={`pill${cat === x ? " on" : ""}`} aria-pressed={cat === x} onClick={() => setCat(cat === x ? "" : x)}>{CAT_NAMES[x]}</button>)}
          </div>
          <div className="mn-books">
            {months.slice(0, shown).map(([k, list], i) => {
              const inc = list.reduce((a, e) => a + Math.max(0, e.amount), 0);
              const out = list.reduce((a, e) => a + Math.min(0, e.amount), 0);
              const on = isOpen(k, i);
              return (
                <section key={k}>
                  <button className="mn-m" aria-expanded={on} onClick={() => turn(k, i)}>
                    <b>{fmtMonth(list[0].day)}</b>
                    <span>{plural(list.length, "payment")}</span>
                    <em className="good">{inc ? money(inc, { sign: true }) : ""}</em>
                    <em>{out ? money(out, { sign: true }) : ""}</em>
                    <strong className={inc + out < 0 ? "bad" : "good"}>{money(inc + out, { sign: true })}</strong>
                  </button>
                  {on && (
                    <ul>
                      {list.map((e, n) => (
                        <li key={n}>
                          <span>{fmtDate(e.day, { year: false })}</span>
                          <b>{e.what}{many && e.fighter && w.fighters[e.fighter] && !e.what.includes(w.fighters[e.fighter].surname) ? <small>{fullName(w.fighters[e.fighter])}</small> : null}</b>
                          <em className={e.amount < 0 ? "" : "good"}>{money(e.amount, { sign: true, exact: true })}</em>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
          {months.length > shown && <button className="btn sm" onClick={() => setShown(shown + 12)}>Earlier months</button>}
        </>
      )}
    </Panel>
  );
}
