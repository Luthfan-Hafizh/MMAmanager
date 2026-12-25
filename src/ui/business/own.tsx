// A promotion of your own, in its parts: the ones for sale; then the main event of the next card, what
// a ticket costs and what that does to the room, the cards to come, the books and the names on the roster.

import { useState } from "react";
import { startOwnerGuide } from "../../career/guide";
import { bookMainEvent, buyable, buyPromotion, eventBooks, freeFor, mainEventIdeas, ownedRoster, promoPrice, sellPromotion, setTicketPrice, ticketMoney, TICKETS, usualProfit } from "../../career/modes";
import { fmtDate } from "../../core/time";
import { money, plural } from "../../core/util";
import { REGIONS, type RegionId } from "../../data/countries";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS, the } from "../../data/promotions";
import type { Fighter, MMAEvent, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { availableFrom, fullName, rankLabel, recordText } from "../../world/core";
import { confirmBox, Empty, FighterLink, Panel } from "../components";
import { GuideMark } from "../guide";
import { Link, useVisit } from "../router";

const people = (n: number) => n.toLocaleString("en-US");
const spell = (years: number) => (years < 1 ? "in under a year" : years > 25 ? "in more than 25 years" : `in about ${plural(Math.round(years), "year")}`);

/** The promotions for sale, the ones the bank can cover first. */
export function ForSale({ w }: { w: World }) {
  const have = w.career.money;
  const list = buyable(w)
    .map((id) => ({ id, p: PROMOTIONS[id], price: promoPrice(id), card: usualProfit(w, id) }))
    .sort((a, b) => a.price - b.price);
  return (
    <Panel title="Buy a promotion" hint={`${money(have)} in the bank`}>
      <ul className="ow-sale">
        {list.map(({ id, p, price, card }) => {
          const year = card !== null ? card * p.eventsPerYear : null;
          return (
            <li key={id}>
              <div className="ow-n"><b><Link to={`/promotions/${id}`}>{p.name}</Link></b><span>{p.region === "global" ? "Worldwide" : REGIONS[p.region as RegionId].name}, {plural(p.eventsPerYear, "card")} a year</span></div>
              <div className="ow-v"><b>{Math.round(p.prestige)}</b><span>Prestige</span></div>
              <div className="ow-v"><b className={card !== null && card < 0 ? "bad" : undefined}>{card === null ? "–" : money(card)}</b><span>A card, as they are now</span></div>
              <div className="ow-v"><b>{money(price)}</b><span>{year !== null && year > 0 ? `Pays back ${spell(price / year)}` : year !== null ? "Loses money today" : "No cards made yet"}</span></div>
              {have >= price ? (
                <button
                  className="btn primary"
                  onClick={() => {
                    void confirmBox({ title: `Buy ${the(id)}?`, body: `${money(price)}, and ${money(have - price)} left in the bank. A sale later brings back about 90% of what it's worth then.`, ok: `Buy for ${money(price)}` }).then((yes) => {
                      if (!yes) return;
                      toast(buyPromotion(w, id), "good");
                      startOwnerGuide(w);
                      changed();
                    });
                  }}
                >
                  Buy
                </button>
              ) : (
                <span className="ow-short">{money(price - have)} short</span>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** How an owner earns, for somebody who doesn't own anything yet. */
export function HowItPays() {
  return (
    <Panel title="How it pays">
      <ul className="ow-how">
        <li><b>In</b><span>The gate, which is the crowd times the price of a ticket, and the TV money, which grows with the promotion's name.</span></li>
        <li><b>Out</b><span>Every purse on the card, the venue, the lights and the crew.</span></li>
        <li><b>Yours to decide</b><span>The main event: people come for the two names on top, and more of them for a belt. And the ticket: a dear one empties the room, less so when the fight is one they want to see.</span></li>
        <li><b>Over time</b><span>A sold-out room makes the promotion's name grow, and with it the ticket, the TV money and what a sale brings. Empty rows cost it its name.</span></li>
      </ul>
    </Panel>
  );
}

/** The next card's main event: what the matchmaker would make, and any other two you like. */
export function MainEvent({ w, ev }: { w: World; ev?: MMAEvent }) {
  const [a, setA] = useVisit("promoter.a", "");
  const [b, setB] = useVisit("promoter.b", "");
  const [own, setOwn] = useState(false);
  const pr = w.career.promoter!;
  if (!ev) return <Panel title="Book a main event"><Empty title="No card on the calendar">The next one goes up in a few weeks.</Empty></Panel>;
  const now = eventBooks(w, ev, pr.price);
  const top = ev.bouts.map((id) => w.bouts[id]).filter((x) => x && x.status === "booked").sort((x, y) => x.order - y.order)[0];
  const set = top?.headline ? top : null;
  const ideas = set ? [] : mainEventIdeas(w, ev, 4);
  const free = ownedRoster(w).filter((f) => freeFor(w, f, ev.day));
  const fa = w.fighters[a];
  const book = (x: string, y: string) => {
    toast(bookMainEvent(w, ev.id, x, y) || "Can't book that.", "info");
    setA("");
    setB("");
    changed();
  };
  const name = (f: Fighter) => <>{f.surname}{rankLabel(w, f) === "C" ? <i>champion</i> : null}</>;
  return (
    <GuideMark at="card" value={ev.bouts.length}>
      <Panel title="Book a main event" hint={`${ev.name}, ${fmtDate(ev.day, { year: false, dow: true })}`}>
        {set ? (
          <div className="ow-set">
            <p className="ow-vs">{name(w.fighters[set.a])} <span>vs</span> {name(w.fighters[set.b])}</p>
            <p className="small">{DIVISIONS[set.div].name}{set.kind === "title" ? ", for the title" : ""}. {now.crowd >= now.seats * 0.97 ? `All ${people(now.seats)} seats should go` : `About ${people(now.crowd)} of ${people(now.seats)} seats`}, and {money(now.profit)} is left after the bills.</p>
          </div>
        ) : (
          <>
            {!ideas.length && <p className="small">Nobody free makes a main event for this card. The next one has more of them rested.</p>}
            <ul className="ow-ideas">
              {ideas.map((x) => (
                <li key={x.a.id + x.b.id}>
                  <div>
                    <p className="ow-vs">{name(x.a)} <span>vs</span> {name(x.b)}</p>
                    <p>{DIVISIONS[x.a.div].name}{x.title ? ", for the title" : ""}. {x.odds < 0.56 ? "Nobody could call it" : x.odds < 0.68 ? `${x.a.surname} is a slight favourite` : `${x.a.surname} should win`}</p>
                  </div>
                  <div className="ow-v"><b>{Math.round((x.crowd / now.seats) * 100)}% full</b><span>{x.crowd >= now.seats * 0.97 ? `All ${people(now.seats)} seats` : `${people(x.crowd)} of ${people(now.seats)}`}</span></div>
                  <div className="ow-v"><b className={x.profit < 0 ? "bad" : undefined}>{money(x.profit)}</b><span>{x.profit === now.profit ? "as without it" : `${money(Math.abs(x.profit - now.profit))} ${x.profit > now.profit ? "more" : "less"} than without`}</span></div>
                  <button className="btn" onClick={() => book(x.a.id, x.b.id)}>Book it</button>
                </li>
              ))}
            </ul>
            {own ? (
              <div className="ow-pick">
                <select className="input" value={a} onChange={(e) => { setA(e.target.value); setB(""); }} aria-label="First fighter">
                  <option value="">Pick a fighter</option>
                  {free.map((f) => <option key={f.id} value={f.id}>{fullName(f)}, {DIVISIONS[f.div].short}, {recordText(f)}</option>)}
                </select>
                <select className="input" value={b} onChange={(e) => setB(e.target.value)} disabled={!fa} aria-label="Opponent">
                  <option value="">{fa ? "Pick the opponent" : "The opponent"}</option>
                  {free.filter((f) => fa && f.div === fa.div && f.id !== fa.id).map((f) => <option key={f.id} value={f.id}>{fullName(f)}, {recordText(f)}</option>)}
                </select>
                <button className="btn primary" disabled={!a || !b} onClick={() => book(a, b)}>Book it</button>
              </div>
            ) : (
              <button className="textlink ow-other" onClick={() => setOwn(true)}>Two others</button>
            )}
          </>
        )}
      </Panel>
    </GuideMark>
  );
}

/** The price of a ticket, each with the room and the money it would bring on the next card. */
export function Tickets({ w, ev }: { w: World; ev?: MMAEvent }) {
  const pr = w.career.promoter!;
  return (
    <GuideMark at="tickets" value={pr.price}>
      <Panel title="Ticket prices" hint={ev ? `What each would do at ${ev.name}` : undefined}>
        <fieldset className="mn-job">
          <legend className="sr-only">The price of a ticket</legend>
          <div className="mn-jobs">
            {TICKETS.map((x) => {
              const bk = ev?.bouts.length ? eventBooks(w, ev, x) : null;
              const full = bk ? bk.crowd / bk.seats : 0;
              return (
                <label key={x} className={pr.price === x ? "on" : undefined}>
                  <input type="radio" name="tickets" checked={pr.price === x} onChange={() => { setTicketPrice(w, x); changed(); }} />
                  <b>{money(ticketMoney(pr.id, x))} a ticket</b>
                  <em>{bk ? money(bk.profit) : ""}</em>
                  <span>{bk ? (full >= 0.97 ? `All ${people(bk.seats)} seats sold: the promotion's name grows` : `${people(bk.crowd)} of ${people(bk.seats)} seats${full < 0.6 ? ": empty rows cost it its name" : ""}`) : "Dearer tickets thin the crowd, cheaper ones fill it"}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </Panel>
    </GuideMark>
  );
}

export function NextCards({ w, list }: { w: World; list: MMAEvent[] }) {
  const pr = w.career.promoter!;
  return (
    <Panel title="The next cards">
      {!list.length && <Empty title="No cards scheduled" />}
      <ul className="bt-cards ow-cards">
        {list.map((e) => {
          const bk = eventBooks(w, e, pr.price);
          const top = e.bouts.map((id) => w.bouts[id]).filter((x) => x && x.status !== "cancelled").sort((x, y) => x.order - y.order)[0];
          return (
            <li key={e.id}>
              <Link to={`/event/${e.id}`}>
                <span className="bt-date">{fmtDate(e.day, { year: false }).split(" ")[1]}<b>{fmtDate(e.day, { year: false }).split(" ")[0]}</b></span>
                <span className="bt-who"><strong>{e.name}</strong><span>{e.venue}, {e.city}. {e.bouts.length ? `${plural(e.bouts.length, "fight")}${top ? `, ${w.fighters[top.a]?.surname} vs ${w.fighters[top.b]?.surname} on top` : ""}` : "Not made yet"}</span></span>
                <span className="ow-v"><b className={bk.profit < 0 ? "bad" : undefined}>{e.bouts.length ? money(bk.profit) : "–"}</b><span>{e.bouts.length ? `${people(bk.crowd)} expected` : ""}</span></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** What every card so far brought in, and the way out of it all. */
export function Books({ w }: { w: World }) {
  const pr = w.career.promoter!;
  const p = PROMOTIONS[pr.id];
  const log = [...(pr.log ?? [])].reverse().slice(0, 10);
  const most = Math.max(1, ...log.map((x) => Math.abs(x.profit)));
  const worth = Math.round((promoPrice(pr.id) * 0.9) / 10_000) * 10_000;
  const sell = async () => {
    if (!(await confirmBox({ title: `Sell ${the(pr.id)}?`, body: `${money(worth)} today. You paid ${money(pr.paid)}, and its cards have ${pr.profit >= 0 ? "made" : "lost"} ${money(Math.abs(pr.profit))} since.`, ok: `Sell for ${money(worth)}`, danger: true }))) return;
    toast(sellPromotion(w), "info");
    changed();
  };
  return (
    <GuideMark at="books">
      <Panel title="The books" hint={`Yours since ${fmtDate(pr.since)}`} acts={<button className="btn sm" onClick={() => void sell()}>Sell it</button>}>
        <div className="mn-inv">
          <div><b className={pr.profit < 0 ? "bad" : undefined}>{money(pr.profit)}</b><span>{pr.events ? `From ${plural(pr.events, "card")}` : "No card run yet"}</span></div>
          <div><b>{money(worth)}</b><span>What a sale brings today</span></div>
          <div><b>{money(pr.paid)}</b><span>What you paid</span></div>
        </div>
        {log.length > 0 && (
          <ul className="mn-bars ow-log">
            {log.map((x) => (
              <li key={x.ev}>
                <span><Link to={`/event/${x.ev}`}>{w.events[x.ev]?.name ?? `A ${p.short} card`}</Link> <small>{x.crowd >= x.seats * 0.97 ? "Sold out" : `${Math.round((x.crowd / x.seats) * 100)}% full`} at {money(ticketMoney(pr.id, x.price))}</small></span>
                <b className={x.profit < 0 ? "bad" : undefined}>{money(x.profit, { sign: true })}</b>
                <i><s className={x.profit < 0 ? "out" : "in"} style={{ width: `${(Math.abs(x.profit) / most) * 100}%` }} /></i>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </GuideMark>
  );
}

export function Stars({ w, ev }: { w: World; ev?: MMAEvent }) {
  const [all, setAll] = useState(false);
  const roster = ownedRoster(w);
  const list = roster.slice(0, all ? 30 : 8);
  const state = (f: Fighter): string => {
    const b = f.booked ? w.bouts[f.booked] : undefined;
    if (b) return `Fights ${fmtDate(b.day, { year: false })}`;
    if (availableFrom(f) > w.day) return `Out until ${fmtDate(availableFrom(f), { year: false })}`;
    return ev && !freeFor(w, f, ev.day) ? "Resting" : "Free";
  };
  return (
    <Panel title="The stars" hint={`${roster.length} under contract, the best known first`}>
      <ul className="ow-stars">
        {list.map((f) => (
          <li key={f.id}>
            <FighterLink w={w} id={f.id} rank />
            <span>{DIVISIONS[f.div].name}</span>
            <span>{state(f)}</span>
            <b title="Popularity, of 100">{Math.round(f.pop)}</b>
          </li>
        ))}
      </ul>
      {roster.length > 8 && <button className="textlink md-more" onClick={() => setAll(!all)}>{all ? "Fewer" : "More of them"}</button>}
    </Panel>
  );
}
