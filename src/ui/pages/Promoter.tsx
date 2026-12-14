// Promoter mode: buy a regional promotion, price the tickets, book the main events, and keep the books.

import { useState } from "react";
import { fmtDate } from "../../core/time";
import { money } from "../../core/util";
import { REGIONS, type RegionId } from "../../data/countries";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import { bookMainEvent, buyable, buyPromotion, eventBooks, ownedRoster, promoPrice, sellPromotion, setTicketPrice } from "../../career/modes";
import { upcomingOf } from "../../world/calendar";
import { recordText } from "../../world/core";
import { changed, toast, useWorld } from "../../state/store";
import { Empty, FighterLink, Panel } from "../components";
import { GuideMark } from "../guide";
import { startOwnerGuide } from "../../career/guide";

export function Promoter() {
  const w = useWorld();
  const pr = w.career.promoter;
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  if (!pr) {
    const cheapest = Math.min(...buyable(w).map(promoPrice));
    return (
      <div className="grid">
        <div className="c12">
          <Panel title="Buy a promotion" hint={`Money: ${money(w.career.money)}${cheapest > w.career.money ? ` · the cheapest is ${money(cheapest)}` : ""}`} flush>
            <table className="tbl">
              <thead><tr><th>Promotion</th><th>Region</th><th className="r">Prestige</th><th className="r">Events a year</th><th className="r">Price</th><th /></tr></thead>
              <tbody>
                {buyable(w).map((id) => {
                  const p = PROMOTIONS[id];
                  const price = promoPrice(id);
                  return (
                    <tr key={id}>
                      <td><b>{p.name}</b></td>
                      <td>{p.region === "global" ? "Worldwide" : REGIONS[p.region as RegionId].name}</td>
                      <td className="r">{p.prestige}</td>
                      <td className="r">{p.eventsPerYear}</td>
                      <td className="r">{money(price)}</td>
                      <td className="r"><button className="btn sm" disabled={w.career.money < price} onClick={() => { toast(buyPromotion(w, id), "good"); startOwnerGuide(w); changed(); }}>Buy</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
          <p className="small dim" style={{ marginTop: 10 }}>An owner keeps each card's profit: the gate (the crowd times the ticket price) and the TV money, less the purses and about $15,000 for the venue and the production. Big names fill the room; full rooms raise the promotion's prestige. Buy lights up once the bank holds the price.</p>
        </div>
      </div>
    );
  }
  const p = PROMOTIONS[pr.id];
  const next = upcomingOf(w, pr.id, 4);
  const roster = ownedRoster(w);
  const ev = next.find((e) => e.status !== "done");
  const free = roster.filter((f) => !f.booked);
  const fa = w.fighters[a];
  return (
    <div className="grid">
      <div className="c8 stack">
        <Panel title={p.name} hint={`Owned since ${fmtDate(pr.since, { year: true })}`}>
          <GuideMark at="books">
            <dl className="kv">
              <dt>Prestige</dt><dd>{p.prestige}</dd>
              <dt>Cards run</dt><dd>{pr.events}</dd>
              <dt>Profit so far</dt><dd className={pr.profit >= 0 ? "good" : "bad"}>{money(pr.profit)}</dd>
              <dt>Paid</dt><dd>{money(pr.paid)} · worth about {money(Math.round(promoPrice(pr.id) * 0.9))}</dd>
            </dl>
          </GuideMark>
          <GuideMark at="tickets" value={pr.price}>
            <div className="row" style={{ marginTop: 10 }}>
              <span className="small dim">Ticket price</span>
              {[0.7, 1, 1.3, 1.6].map((x) => (
                <button key={x} className={`btn sm${pr.price === x ? " on" : ""}`} onClick={() => { setTicketPrice(w, x); changed(); }}>{money(Math.round(45 * x))}</button>
              ))}
              <div style={{ flex: 1 }} />
              <button className="btn sm danger" onClick={() => { if (window.confirm("Sell the promotion?")) { toast(sellPromotion(w), "info"); changed(); } }}>Sell</button>
            </div>
          </GuideMark>
        </Panel>
        <Panel title="The next cards" flush>
          {next.length === 0 ? <Empty title="No cards scheduled" /> : next.map((e) => {
            const bk = eventBooks(w, e, pr.price);
            return (
              <div key={e.id} className="list-row">
                <div style={{ flex: 1 }}><b>{e.name}</b><div className="tiny dim">{fmtDate(e.day)} · {e.venue}, {e.city} · {e.bouts.length} fights</div></div>
                <div className="tiny r">Expected crowd {bk.crowd.toLocaleString("en-US")}<br />profit {money(bk.profit)}</div>
              </div>
            );
          })}
        </Panel>
      </div>
      <div className="c4 stack">
        <GuideMark at="card" value={ev ? ev.bouts.length : 0}>
        <Panel title="Book a main event">
          {!ev ? <Empty title="No card to book" /> : (
            <>
              <p className="tiny dim">For {ev.name}, {fmtDate(ev.day)}. Two of your free fighters at the same weight; a champion makes it a title fight.</p>
              <select className="input" value={a} onChange={(e) => { setA(e.target.value); setB(""); }} aria-label="First fighter">
                <option value="">Pick a fighter</option>
                {free.map((f) => <option key={f.id} value={f.id}>{f.first} {f.surname} · {DIVISIONS[f.div].short} · {recordText(f)} · {ovr(f.attrs)}</option>)}
              </select>
              <select className="input" style={{ marginTop: 6 }} value={b} onChange={(e) => setB(e.target.value)} disabled={!fa} aria-label="Opponent">
                <option value="">Pick the opponent</option>
                {free.filter((f) => fa && f.div === fa.div && f.id !== fa.id).map((f) => <option key={f.id} value={f.id}>{f.first} {f.surname} · {recordText(f)} · {ovr(f.attrs)}</option>)}
              </select>
              <button className="btn primary" style={{ marginTop: 8 }} disabled={!a || !b} onClick={() => { toast(bookMainEvent(w, ev.id, a, b) || "Can't book that.", "info"); setA(""); setB(""); changed(); }}>Book it</button>
            </>
          )}
        </Panel>
        </GuideMark>
        <Panel title="The stars" flush>
          {roster.slice(0, 10).map((f) => (
            <div key={f.id} className="list-row"><FighterLink w={w} id={f.id} /><span className="tiny dim">{DIVISIONS[f.div].short} · pop {Math.round(f.pop)}</span></div>
          ))}
        </Panel>
      </div>
    </div>
  );
}
