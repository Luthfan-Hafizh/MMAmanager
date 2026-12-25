// Own a promotion: before, what's within reach and what it would pay; after, how it's doing as the
// answer, the next card beside it, and the few things an owner decides: the main event, the ticket.

import { buyable, eventBooks, promoPrice } from "../../career/modes";
import { fmtDate } from "../../core/time";
import { countWord, money, plural } from "../../core/util";
import { PROMOTIONS } from "../../data/promotions";
import type { World } from "../../model/types";
import { useWorld } from "../../state/store";
import { upcomingOf } from "../../world/calendar";
import { Fig } from "../art";
import { Books, ForSale, HowItPays, MainEvent, NextCards, Stars, Tickets } from "../business/own";
import { focusPanel } from "../findable";
import { Flow } from "../flow";
import { Link } from "../router";
import { NextUp, Stage } from "../stage";

function Before({ w }: { w: World }) {
  const have = w.career.money;
  const list = buyable(w).map((id) => ({ id, price: promoPrice(id) })).sort((a, b) => a.price - b.price);
  const can = list.filter((x) => x.price <= have);
  const best = can[can.length - 1] ?? list[0];
  const p = PROMOTIONS[best.id];
  return (
    <>
      <Stage
        eyebrow="Own a promotion"
        first="Your name on the poster"
        title={can.length ? `${countWord(can.length)} within reach` : "Not yet"}
        say={can.length ? "The other side of the table: you make the fights, you set the price at the door, and what's left after the purses is yours." : `The cheapest one costs ${money(best.price)}. Until the bank holds that, this is a page to dream on.`}
        figs={<><Fig n={money(have)} k="In the bank" /><Fig n={money(list[0].price)} k="The cheapest" /><Fig n={money(list[list.length - 1].price)} k="The dearest" /></>}
        right={
          <NextUp k={can.length ? "The best you can buy" : "The nearest one"} title={p.name} acts={can.length ? <button className="btn primary" onClick={() => focusPanel(["Buy a promotion"])}>See what it pays</button> : <Link to="/finances" className="btn primary">Your money</Link>}>
            <p>{money(best.price)}{can.length ? `, prestige ${Math.round(p.prestige)}, ${plural(p.eventsPerYear, "card")} a year.` : `: ${money(best.price - have)} more to go.`}</p>
          </NextUp>
        }
      />
      <div className="wrap page-body stack">
        <ForSale w={w} />
        <HowItPays />
      </div>
    </>
  );
}

export function Promoter() {
  const w = useWorld();
  const pr = w.career.promoter;
  if (!pr) return <Before w={w} />;
  const p = PROMOTIONS[pr.id];
  const next = upcomingOf(w, pr.id, 4).filter((e) => e.status !== "done");
  const ev = next[0];
  const top = ev?.bouts.map((id) => w.bouts[id]).find((b) => b?.headline && b.status === "booked");
  const bk = ev ? eventBooks(w, ev, pr.price) : null;
  const last = pr.log?.[pr.log.length - 1];
  const say = !pr.events
    ? "The first card under your name is still to come."
    : last && last.crowd >= last.seats * 0.97 ? "The last room was sold out, and people in the business have started to say the name."
    : last && last.crowd < last.seats * 0.6 ? "The last room was half empty. A bigger name on top or a cheaper ticket fills the next one."
    : pr.profit >= 0 ? "It pays its way. A full house every time would make it grow." : "It isn't paying for itself yet. Small shows often start that way.";
  return (
    <>
      <Stage
        eyebrow="Own a promotion"
        first="Your promotion"
        title={p.short.length > 6 ? p.short : p.name}
        say={say}
        figs={
          <>
            <Fig n={money(pr.profit)} k={pr.events ? `Made from ${plural(pr.events, "card")}` : "Nothing made yet"} tone={pr.profit < 0 ? "bad" : pr.profit > 0 ? "good" : undefined} />
            {pr.events > 0 && <Fig n={money(Math.round(pr.profit / pr.events))} k="A card, on average" />}
            <Fig n={String(Math.round(p.prestige))} k="Prestige" />
          </>
        }
        right={
          ev ? (
            <NextUp
              k={`${ev.name}, ${fmtDate(ev.day, { year: false, dow: true })}`}
              title={top ? `${w.fighters[top.a].surname} vs ${w.fighters[top.b].surname}` : "No main event yet"}
              acts={top ? <Link to={`/event/${ev.id}`} className="btn primary">The card</Link> : <button className="btn primary" onClick={() => focusPanel(["Book a main event"])}>Book one</button>}
            >
              <p>{bk && ev.bouts.length ? `As it stands: ${bk.crowd >= bk.seats * 0.97 ? `all ${bk.seats.toLocaleString("en-US")} seats sold` : `${bk.crowd.toLocaleString("en-US")} of ${bk.seats.toLocaleString("en-US")} seats`}, and ${money(bk.profit)} after the bills.` : "The matchmakers haven't made it yet."}</p>
            </NextUp>
          ) : (
            <NextUp k="The calendar" title="No card yet"><p>The next one goes up in a few weeks.</p></NextUp>
          )
        }
      />
      <div className="wrap page-body">
        <div className="stack">
          <MainEvent w={w} ev={ev} />
          <Flow min={430} max={2}>
            <Tickets w={w} ev={ev} />
            <NextCards w={w} list={next} />
            <Books w={w} />
            <Stars w={w} ev={ev} />
          </Flow>
        </div>
      </div>
    </>
  );
}
