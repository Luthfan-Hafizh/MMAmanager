// The stable: a row a client with what matters this week, opening in place to what the agency decides
// about them (a promise, the fight offers, the cut, letting them go), and the promises made so far.

import { useState } from "react";
import { dropClient } from "../../career/agency";
import { IFW_COST } from "../../career/ifw";
import { OFFER_ORDERS, orderLabel, orderNote, orderOf, setOfferOrder } from "../../career/orders";
import { cantPromise, makePromise, openPromise, PROMISE, promisesOf, type PromiseKind } from "../../career/promises";
import { askShare, cantAskShare, cutOf, SHARE_HIGH, SHARE_LOW, shareOdds } from "../../career/share";
import { broughtIn, type StableNote } from "../../career/stable";
import { moraleWord } from "../../career/trust";
import { ageYears, fmtDate, weeksText } from "../../core/time";
import { lowerStart, chanceOf, money, plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import type { Fighter, OfferOrder, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { availableFrom, firstName, fullName, lastBout, offeredFight, recordText, signedFight, withRng } from "../../world/core";
import { Empty, FighterLink, Form, Panel, Range, Seg, confirmBox } from "../components";
import { Link, useVisit } from "../router";

/** What's next for a client: a name and when, or why there's nothing. */
function nextOf(w: World, f: Fighter): { b: string; s: string; tone?: "good" | "warn" | "bad" } {
  const o = offeredFight(w, f);
  if (o) return { b: "An offer", s: `for ${fmtDate(o.day, { year: false })}`, tone: "warn" };
  const b = signedFight(w, f);
  if (b) {
    const opp = w.fighters[b.a === f.id ? b.b : b.a];
    const t = weeksText(b.day - w.day);
    return { b: opp?.surname ?? "To be named", s: /^\d/.test(t) ? `in ${t}` : t };
  }
  if (f.injury && f.injury.until > w.day) return { b: "Injured", s: `until ${fmtDate(f.injury.until, { year: false })}`, tone: "bad" };
  if (f.susp && f.susp > w.day) return { b: "Suspended", s: `until ${fmtDate(f.susp, { year: false })}`, tone: "bad" };
  if (!f.promo) return { b: "No contract", s: "nobody pays them", tone: "bad" };
  const at = availableFrom(f);
  if (at > w.day) return { b: "Resting", s: `until ${fmtDate(at, { year: false })}` };
  const last = lastBout(w, f);
  const idle = last ? w.day - last.day : 0;
  return { b: "Nothing booked", s: idle > 45 ? `for ${weeksText(idle)}` : "yet", tone: idle > 75 ? "warn" : undefined };
}

const SORTS = [
  { v: "need", label: "Who needs you" },
  { v: "next", label: "Next fight" },
  { v: "morale", label: "Morale" },
  { v: "in", label: "Brought in" },
  { v: "ovr", label: "Overall" },
  { v: "name", label: "Name" },
] as const;
type Sort = (typeof SORTS)[number]["v"];

export function ClientsPanel({ w, notes }: { w: World; notes: StableNote[] }) {
  const [sort, setSort] = useVisit<Sort>("agency.sort", "need");
  const [open, setOpen] = useVisit<string>("agency.open", "");
  const rows = w.career.fighters
    .map((id) => w.fighters[id])
    .filter((f): f is Fighter => !!f)
    .map((f) => ({ f, need: Math.max(0, ...notes.filter((n) => n.fighter === f.id).map((n) => n.v)), day: signedFight(w, f)?.day ?? offeredFight(w, f)?.day ?? Infinity, inn: broughtIn(w, f.id) }));
  rows.sort((a, b) => (sort === "next" ? a.day - b.day : sort === "morale" ? a.f.morale - b.f.morale : sort === "in" ? b.inn - a.inn : sort === "ovr" ? ovr(b.f.attrs) - ovr(a.f.attrs) : sort === "name" ? a.f.surname.localeCompare(b.f.surname) : b.need - a.need) || a.f.surname.localeCompare(b.f.surname));
  if (!rows.length)
    return (
      <Panel title="Your clients">
        <Empty title="Nobody on the books yet"><Link to="/scouting" className="btn primary">Find your first client</Link></Empty>
      </Panel>
    );
  return (
    <Panel
      title="Your clients"
      hint={`${rows.length}, each at the cut they signed for`}
      acts={
        rows.length > 2 && (
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Order the clients by">
            {SORTS.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}
          </select>
        )
      }
    >
      <ul className="ag-cs">
        {rows.map(({ f, inn }) => <ClientRow key={f.id} w={w} f={f} inn={inn} open={open === f.id} onOpen={() => setOpen(open === f.id ? "" : f.id)} />)}
      </ul>
    </Panel>
  );
}

function ClientRow({ w, f, inn, open, onOpen }: { w: World; f: Fighter; inn: number; open: boolean; onOpen: () => void }) {
  const n = nextOf(w, f);
  const cut = cutOf(w, f.id);
  const p = openPromise(w, f);
  return (
    <li className={open ? "open" : ""}>
      <div className="ag-c" onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button")) onOpen(); }}>
        <div className="ag-n">
          <FighterLink w={w} id={f.id} rank />
          <span>{f.promo ? PROMOTIONS[f.promo].short : "Free agent"} {DIVISIONS[f.div].name.toLowerCase()}, {f.amateur ? `${f.am.w}-${f.am.l} amateur` : recordText(f)}, {ageYears(f.birth, w.day)}</span>
        </div>
        <div className="ag-k"><b>{f.contract ? `${plural(f.contract.left, "fight")} left` : f.amateur ? "Amateur" : "Free agent"}</b><span>{f.contract?.show ? `${money(f.contract.show)} to show` : f.amateur ? "no purse yet" : "no contract"}</span></div>
        <div className={`ag-x${n.tone ? ` is-${n.tone}` : ""}`}><b>{n.b}</b><span>{n.s}</span></div>
        <div className={`ag-m${f.morale < 35 ? " is-bad" : f.morale >= 75 ? " is-good" : ""}`}><b>{moraleWord(f.morale)}</b><i><s style={{ width: `${Math.max(3, Math.round(f.morale))}%` }} /></i><span>Morale</span></div>
        <div className="ag-i"><b>{money(inn)}</b><span>in a year, at {cut}%</span></div>
        <button className="ag-o" aria-expanded={open} onClick={onOpen}>{open ? "Close" : "Manage"}<span className="sr-only"> {fullName(f)}</span></button>
        {p && <p className="ag-p"><span className="mini-tag">Promised</span> {PROMISE[p.kind].label}: {p.due > w.day ? `${plural(p.due - w.day, "day")} left` : "today"}</p>}
      </div>
      {open && <ClientDesk w={w} f={f} />}
    </li>
  );
}

/** What the agency decides about one client. */
function ClientDesk({ w, f }: { w: World; f: Fighter }) {
  const many = w.career.fighters.length > 1;
  const release = () =>
    void confirmBox({ title: `Release ${fullName(f)}?`, body: `${fullName(f)} leaves the agency: no more commission from the purses, and the contract the agency negotiated stays with the fighter. The agency's name takes a small knock.`, ok: "Release", danger: true }).then((yes) => {
      if (yes) {
        dropClient(w, f);
        toast(`${fullName(f)} leaves the agency.`, "info");
        changed();
      }
    });
  return (
    <div className="ag-d">
      <div className="ag-go">
        <Link to={`/contracts/${f.id}`} className="btn sm">Contract and pitches</Link>
        <Link to={`/fight/${f.id}`} className="btn sm">The next fight</Link>
        <Link to={`/training/${f.id}`} className="btn sm">Training</Link>
        <Link to={`/talk/${encodeURIComponent(`client:${f.id}`)}${many ? `?f=${encodeURIComponent(f.id)}` : ""}`} className="btn sm">Sit down and talk</Link>
        <span className="ag-form"><Form w={w} f={f} /></span>
        <button className="textlink bad" onClick={release}>Release {firstName(f)}</button>
      </div>
      <div className="ag-ds">
        <section>
          <h4>When a fight is offered</h4>
          <Seg<OfferOrder> value={orderOf(w, f)} options={OFFER_ORDERS.map((o) => ({ v: o, label: orderLabel(w, f, o) }))} onChange={(o) => { toast(setOfferOrder(w, f, o)); changed(); }} />
          <p>{orderNote(w, f, orderOf(w, f))}</p>
        </section>
        <PromisePick w={w} f={f} />
        <ShareAsk key={cutOf(w, f.id)} w={w} f={f} />
      </div>
    </div>
  );
}

function PromisePick({ w, f }: { w: World; f: Fighter }) {
  const open = openPromise(w, f);
  const before = promisesOf(w, f).filter((p) => p.state !== "open").slice(0, 3);
  return (
    <section>
      <h4>{open ? "What you promised" : "Promise them something"}</h4>
      {open ? (
        <p className="ag-vow">{PROMISE[open.kind].label}<span>By {fmtDate(open.due)}. Kept, they stay loyal; broken, they start to listen when other agencies ring.</span></p>
      ) : (
        <>
          <div className="ag-vows">
            {(Object.keys(PROMISE) as PromiseKind[]).map((k) => {
              const why = cantPromise(w, f, k);
              return <button key={k} className="btn sm" disabled={!!why} title={why ?? undefined} onClick={() => { toast(makePromise(w, f, k)); changed(); }}>{PROMISE[k].label}</button>;
            })}
          </div>
          <p>Morale goes up today. Kept, it's loyalty; broken, it costs far more than it gave.</p>
        </>
      )}
      {before.length > 0 && <p>Before: {before.map((p) => `${lowerStart(PROMISE[p.kind].label)} (${p.state})`).join("; ")}.</p>}
    </section>
  );
}

function ShareAsk({ w, f }: { w: World; f: Fighter }) {
  const now = cutOf(w, f.id);
  const [to, setTo] = useState(now);
  const no = cantAskShare(w, f);
  const odds = shareOdds(w, f, to);
  const ask = () => {
    toast(withRng(w, (rng) => askShare(w, rng, f, to)));
    changed();
  };
  return (
    <section>
      <h4>What you keep of a purse</h4>
      <div className="ag-cut"><Range min={SHARE_LOW} max={SHARE_HIGH} value={to} onChange={setTo} label={`The agency's cut of ${fullName(f)}'s purses`} text={`${to}%`} disabled={!!no} /><b>{to}%</b></div>
      {no ? <p>{no}</p> : to === now ? <p>{now}% was agreed when they signed. Less is a thank-you; more has to have been earned, and they can say no.</p> : (
        <>
          <p>{to < now ? `${plural(now - to, "point")} less of every purse, and ${firstName(f)} won't forget who offered.` : `${chanceOf(odds.p)} ${firstName(f)} agrees. A no costs morale.`}</p>
          {to > now && odds.why.length > 0 && <ul className="ag-why">{odds.why.slice(0, 4).map((x) => <li key={x.text} className={x.good ? "good" : "bad"}>{x.text}</li>)}</ul>}
          <button className={`btn sm${to < now ? " primary" : ""}`} onClick={ask}>{to < now ? `Take ${to}% from now on` : `Ask for ${to}%`}</button>
        </>
      )}
    </section>
  );
}

/** What else waits, after the one on the stage. */
export function WaitingPanel({ notes }: { notes: StableNote[] }) {
  if (!notes.length) return null;
  return (
    <Panel title="Also waiting">
      <ul className="ag-w">
        {notes.map((n) => (
          <li key={`${n.k}${n.title}`}>
            <Link to={n.to}>
              <span>{n.k}</span>
              <b>{n.title}</b>
              <em>{n.act}</em>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function PromisesPanel({ w }: { w: World }) {
  const list = (w.career.promises ?? []).slice().reverse().slice(0, 8);
  if (!list.length) return null;
  return (
    <Panel title="Promises" hint="Kept, the client stays loyal; broken, they listen to other agencies">
      <ul className="ag-ps">
        {list.map((p) => {
          const f = w.fighters[p.fighter];
          return (
            <li key={p.id}>
              <span className={`mini-tag${p.state === "kept" ? " good" : p.state === "broken" ? " bad" : ""}`}>{p.state === "open" ? "Open" : p.state === "kept" ? "Kept" : "Broken"}</span>
              <span>{f ? <FighterLink w={w} id={f.id} flag={false} /> : "A client"} {PROMISE[p.kind].label.charAt(0).toLowerCase() + PROMISE[p.kind].label.slice(1)}</span>
              <time>{p.state === "open" ? `by ${fmtDate(p.due, { year: false })}` : fmtDate(p.due, { year: false })}</time>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** International Fight Week, when it is near or on. */
export function FightWeekPanel({ w }: { w: World }) {
  const i = w.career.ifw;
  if (!i || w.day > i.to + 3 || w.day < i.from - 45) return null;
  const on = w.day >= i.from && w.day <= i.to;
  return (
    <Panel title="International Fight Week" hint={`Las Vegas, ${fmtDate(i.from, { year: false })} to ${fmtDate(i.to, { year: false })}`}>
      <p className="ag-ifw">
        {i.going === undefined ? `The invitation is in your messages: ${money(IFW_COST)} for the trip and three meetings with the matchmakers.` : !i.going ? "Not this year. The matchmakers will manage." : on ? `On now, with ${plural(i.meetings, "meeting")} left. Pitch from a client's contract page: no wait between calls, and better odds.` : w.day > i.to ? "Over for this year. What was said there still counts for a while." : "Booked: three meetings with the matchmakers that week."}
      </p>
    </Panel>
  );
}
