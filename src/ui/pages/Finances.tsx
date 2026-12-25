// Money: what's in the bank and how long it lasts as the answer, with the next purse beside it (or
// what to do when the month doesn't add up); then the month and its choices, the purse line by line,
// the balance over time, where the money comes from and goes, what it's put into, and every payment.

import { brokeUntil, overdraft } from "../../career/bank";
import { playerGym } from "../../career/business";
import { commissionAhead, purseAhead, runwayMonths } from "../../career/money";
import { cutOf } from "../../career/share";
import { fmtDate } from "../../core/time";
import { countWord, listText, money, plural } from "../../core/util";
import type { World } from "../../model/types";
import { useWorld } from "../../state/store";
import { fullName, offeredFight } from "../../world/core";
import { Fig } from "../art";
import { InvestPanel, OwnGymPanel } from "../business/assets";
import { BalancePanel, BooksPanel, CommissionPanel, FlowPanel, MonthPanel, PursePanel, monthName, monthOf } from "../business/money";
import { focusPanel } from "../findable";
import { Flow } from "../flow";
import { Link } from "../router";
import { noFighter } from "../nobody";
import { NextUp, Stage } from "../stage";

/** "four years", "seven months", from a number of months. */
function spell(months: number): string {
  if (months >= 120) return "more than ten years";
  if (months >= 24) return `about ${countWord(Math.round(months / 12)).toLowerCase()} years`;
  const n = Math.max(0, Math.floor(months));
  return n < 1 ? "less than a month" : plural(n, "month").replace(/^\d+/, (d) => countWord(Number(d)).toLowerCase());
}

/** How the account stands, in a sentence. */
function word(w: World, net: number): string {
  const c = w.career;
  if (c.money < 0) return overdraft(w) ? `The overdraft ends at ${money(-overdraft(w))}, and it costs 1.5% a month until then.` : "There's no overdraft now, and the bills keep coming.";
  const over = c.mode === "fighter" && noFighter(w);
  if (net >= 0) return c.mode === "manager" ? "The month pays for itself, before a single purse." : over ? "What you own pays for the month." : "The month pays for itself. Every purse is on top.";
  const last = c.money / -net;
  if (c.mode === "manager") return last > 60 ? "The office is paid for years ahead." : `Enough to keep the office open for ${spell(last)} without a commission.`;
  return `Enough to live on for ${spell(last)}${over ? "" : " without another fight"}.`;
}

function next(w: World, net: number): JSX.Element {
  const c = w.career;
  const month = <button className="btn primary" onClick={() => focusPanel(["The month"])}>Look at the month</button>;
  if (c.money < 0)
    return (
      <NextUp k="Below zero" title={money(c.money)} acts={month}>
        <p>{brokeUntil(w) ? "Nobody lends after a bankruptcy. A job, a cheaper life or a fight is what's left." : "A job, a cheaper life, an advance on the next purse: anything that turns the month round."}</p>
      </NextUp>
    );
  const f = w.fighters[c.fighters[0]];
  if (c.mode === "manager") {
    const best = c.fighters.map((id) => w.fighters[id]).filter(Boolean).map((x) => ({ x, a: commissionAhead(w, x) })).filter((y) => y.a).sort((p, q) => p.a!.b.day - q.a!.b.day)[0];
    return best ? (
      <NextUp k={`Next commission, ${fmtDate(best.a!.b.day, { year: false, dow: true })}`} title={`${money(best.a!.win)} if ${best.x.surname} wins`} acts={<Link to={`/fight/${best.x.id}`} className="btn primary">The fight</Link>}>
        <p>{money(best.a!.lose)} if not. The purse is the client's; the agency keeps {cutOf(w, best.x.id)}% of it.</p>
      </NextUp>
    ) : (
      <NextUp k="No commission in sight" title="Book somebody" acts={<Link to="/agency" className="btn primary">Your clients</Link>}>
        <p>Nobody has a paid fight booked, so nothing comes in but the sponsors.</p>
      </NextUp>
    );
  }
  const a = f && purseAhead(w, f);
  const short = net < 0 && c.money / -net < 3;
  const o = f && offeredFight(w, f);
  if (o && f) {
    const pay = o.a === f.id ? o.purses?.a : o.purses?.b;
    const opp = w.fighters[o.a === f.id ? o.b : o.a];
    return (
      <NextUp k="A fight is on offer" title={pay?.show ? `${money(pay.show)}${pay.win ? ` + ${money(pay.win)}` : ""}` : "No purse in this one"} acts={<Link to="/fight" className="btn primary">Answer it</Link>}>
        <p>{opp ? `${fullName(opp)}, ` : ""}{fmtDate(o.day, { year: false, dow: true })}. {pay?.win ? "The second number is for the win." : ""}</p>
      </NextUp>
    );
  }
  if (a) {
    const off = [a.win.gym ? "the gym" : "", a.win.head ? "your coach" : "", a.win.manager ? "your manager" : "", a.win.held || a.win.tax ? "tax" : "", "the fees"].filter(Boolean);
    return (
      <NextUp k={`Next purse, ${fmtDate(a.b.day, { year: false, dow: true })}`} title={a.win.total ? `You keep ${money(a.win.net)} with a win` : `This one costs ${money(-a.win.net)}`} acts={<><button className="btn primary" onClick={() => focusPanel(["The next purse"])}>Line by line</button><Link to="/fight" className="btn">The fight</Link></>}>
        <p>{a.win.total ? `Out of ${money(a.win.total)}, once ${listText(off)} ${off.length > 1 ? "have" : "has"} had their share. Lose, and it's ${money(a.lose.net)}.` : "Amateurs aren't paid. The licence, the medical and the trip are yours to find."}</p>
      </NextUp>
    );
  }
  if (short)
    return (
      <NextUp k="The month doesn't add up" title={`${money(-net)} short, every month`} acts={month}>
        <p>There's enough for {spell(c.money / -net)}. A job, a cheaper life or a loan buys time; a purse buys more.</p>
      </NextUp>
    );
  if (c.mode === "fighter" && noFighter(w))
    return (
      <NextUp k="No more purses" title="What you own pays now" acts={<Link to="/home" className="btn primary">What comes after</Link>}>
        <p>A gym, a promotion and investments go on earning, and so does whatever you pick next.</p>
      </NextUp>
    );
  return (
    <NextUp k="No purse in sight" title="Nothing is booked" acts={<Link to="/fight" className="btn primary">Who could be next</Link>}>
      <p>The next money that matters comes from the next fight.</p>
    </NextUp>
  );
}

export function Finances() {
  const w = useWorld();
  const c = w.career;
  const f = c.mode === "fighter" ? w.fighters[c.fighters[0]] : undefined;
  const month = monthOf(w);
  const year = c.ledger.filter((e) => e.day >= w.day - 365 && e.amount !== 0);
  const inc = year.reduce((a, e) => a + Math.max(0, e.amount), 0);
  const out = year.reduce((a, e) => a - Math.min(0, e.amount), 0);
  const runway = runwayMonths(w);
  return (
    <>
      <Stage
        eyebrow={c.mode === "manager" ? c.agency?.name ?? "The agency" : "Money"}
        first={c.money < 0 ? "Overdrawn" : "In the bank"}
        title={money(c.money)}
        say={word(w, month.net)}
        figs={
          <>
            <Fig n={money(month.net, { sign: true })} k={monthName(w)} tone={month.net < 0 ? "bad" : "good"} />
            <Fig n={money(inc)} k="In, 12 months" />
            <Fig n={money(out)} k="Out, 12 months" />
            {(c.invest?.balance ?? 0) > 0 ? <Fig n={money(c.invest!.balance)} k="Invested" tone="gold" /> : runway > 0 && runway < 24 && c.mode === "fighter" ? <Fig n={runway < 1 ? "<1" : Math.floor(runway)} k="Months of living costs" /> : null}
          </>
        }
        right={next(w, month.net)}
      />
      <div className="wrap page-body stack">
        <MonthPanel w={w} />
        <Flow min={430} max={2}>
          {f && <PursePanel w={w} f={f} />}
          {c.mode === "manager" && <CommissionPanel w={w} />}
          <BalancePanel w={w} />
          <FlowPanel w={w} />
          <InvestPanel w={w} />
          {(f?.status === "active" || playerGym(w)) && <OwnGymPanel w={w} />}
        </Flow>
        <BooksPanel w={w} />
      </div>
    </>
  );
}
