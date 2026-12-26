// The calendar of the sport. The stage is the next card that matters to you, or on "Results" the last
// one; under it a month at a time, every card on one line with what it's headed by, what else is on
// it and where. One event has its own page (pages/Event.tsx).

import { useMemo } from "react";
import { DOW, fmtDate, MONTHS, MONTHS_LONG, yearOf, ymd } from "../../core/time";
import { plural } from "../../core/util";
import { PROMOTIONS, TIER_NAME, type PromoId, type Tier } from "../../data/promotions";
import { ONE_SERIES } from "../../data/series";
import { roundShort } from "../../engine/sim";
import type { Bout, MMAEvent, World } from "../../model/types";
import { cardStanding } from "../../world/amateur";
import { isBeltFight, stakeLabel } from "../../world/belts";
import { fullName, nameLines } from "../../world/core";
import { booksYear, moneyline, oddsOf } from "../../world/odds";
import { bigCard, leadOf } from "../../world/oneseries";
import { specialLabel } from "../../world/specialcards";
import { billNo, billing } from "../../world/stories";
import { useWorld } from "../../state/store";
import { Fig } from "../art";
import { Bill } from "../bill";
import { Empty, PromoBadge, ScrollRow, Seg } from "../components";
import { Link, useVisit } from "../router";
import { howLine, whenLine } from "../world/bouts";

const TIERS: (Tier | "all" | "mine")[] = ["mine", "all", "major", "league", "tryout", "regional", "local", "amateur"];

const onCard = (w: World, e: MMAEvent): Bout[] => e.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b && b.status !== "cancelled");
const ownFight = (w: World, b: Bout) => !!(w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl);
const monthOf = (day: number) => {
  const t = ymd(day);
  return t.y * 12 + t.m;
};

export function Events({ promo }: { promo?: string }) {
  const w = useWorld();
  const [tab, setTab] = useVisit<"upcoming" | "results">("events.tab", "upcoming");
  // One promotion's schedule shows all of it, whatever was picked on the whole one.
  const [tier, setTier] = useVisit<Tier | "all" | "mine">(`events.tier:${promo ?? ""}`, promo ? "all" : "mine");
  const [picked, setPicked] = useVisit<number>(`events.month:${promo ?? ""}:${tab}`, -1);
  const own = new Set(w.career.fighters.map((id) => w.fighters[id]?.promo).filter(Boolean));
  const list = useMemo(() => {
    const fits = (e: MMAEvent) =>
      (promo ? e.promo === promo : true) &&
      (tier === "all" ? true : tier === "mine" ? own.has(e.promo) || e.promo === "ufc" || e.promo === "pfl" || e.promo === "one" : PROMOTIONS[e.promo].tier === tier);
    return tab === "upcoming"
      ? w.upcoming.map((id) => w.events[id]).filter((e) => e && fits(e))
      : Object.values(w.events).filter((e) => e.status === "done" && fits(e)).sort((a, b) => b.day - a.day);
  }, [w, w.day, w.upcoming.length, tab, tier, promo]);
  const months = useMemo(() => {
    const m = new Map<number, number>();
    for (const e of list) m.set(monthOf(e.day), (m.get(monthOf(e.day)) ?? 0) + 1);
    return [...m];
  }, [list]);
  const month = months.some(([k]) => k === picked) ? picked : months[0]?.[0];
  // The month, and the next one too while there's little in it.
  const at = months.findIndex(([k]) => k === month);
  const pages = months.slice(at, at + ((months[at]?.[1] ?? 9) < 4 ? 2 : 1)).map(([k]) => ({ k, list: list.filter((e) => monthOf(e.day) === k) }));
  // The stage: your own fight if one is on the calendar, else the first card that's made; the last big one on "Results".
  const made = list.filter((e) => onCard(w, e).length > 0);
  const lead = tab === "upcoming" ? made.find((e) => onCard(w, e).some((b) => ownFight(w, b))) ?? made[0] : made.find((e) => bigCard(e) && w.day - e.day < 35) ?? made[0];
  const then = made.filter((e) => e !== lead).slice(0, 3);
  return (
    <>
      <EventsStage w={w} promo={promo as PromoId | undefined} lead={lead} then={then} past={tab === "results"} />
      <div className="wrap page-body ex">
        <div className="ex-bar">
          <div className="big-tabs" role="tablist" aria-label="Events">
            {(["upcoming", "results"] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : undefined} onClick={() => setTab(t)}>{t === "upcoming" ? "Upcoming" : "Results"}</button>)}
          </div>
          {promo
            ? <Link to="/events" className="btn sm">Every promotion</Link>
            : <Seg value={tier} onChange={setTier} options={TIERS.map((t) => ({ v: t, label: t === "mine" ? "My promotions" : t === "all" ? "All" : TIER_NAME[t as Tier] }))} />}
        </div>
        {tab === "results" && !promo && <BooksLine w={w} />}
        {months.length > 0 && (
          <ScrollRow className="ex-months" active={String(month)} label="Months">
            {months.map(([k, n], i) => (
              <button key={k} className={k === month ? "on" : undefined} aria-pressed={k === month} onClick={() => setPicked(k)}>
                <b>{MONTHS[k % 12]}</b>
                <span>{i === 0 || k % 12 === (tab === "upcoming" ? 0 : 11) ? Math.floor(k / 12) : plural(n, "card")}</span>
              </button>
            ))}
          </ScrollRow>
        )}
        {month !== undefined ? pages.map((pg) => (
          <section key={pg.k} className="ex-list" aria-label={`${MONTHS_LONG[pg.k % 12]} ${Math.floor(pg.k / 12)}`}>
            <h2>{MONTHS_LONG[pg.k % 12]} <span>{Math.floor(pg.k / 12)}</span></h2>
            <ol>{pg.list.map((e) => <EventRow key={e.id} w={w} e={e} />)}</ol>
          </section>
        )) : <Empty title={tab === "upcoming" ? "No cards on the calendar" : "No results yet"}>{tab === "upcoming" ? "The next cards are named a few weeks before they happen." : "The first cards of this world are still to come."}</Empty>}
      </div>
    </>
  );
}

/** The card the page opens on, with its two names, and the ones after it. */
function EventsStage({ w, promo, lead, then, past }: { w: World; promo?: PromoId; lead?: MMAEvent; then: MMAEvent[]; past: boolean }) {
  const name = promo ? PROMOTIONS[promo]?.name : undefined;
  if (!lead) {
    return (
      <section className="band td quiet"><div className="wrap td-in"><div className="td-fight"><h1>{name && <span className="first">{name}</span>}Events</h1><p className="sub">Every card of every promotion, from the IMMAF circuits to the UFC.</p></div></div></section>
    );
  }
  const list = onCard(w, lead);
  const main = list[0];
  const mine = list.find((b) => ownFight(w, b));
  const b = !past && mine ? mine : main;
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  const r = b.status === "done" ? b.res : undefined;
  const odds = oddsOf(b);
  const days = lead.day - w.day;
  const belts = list.filter((x) => isBeltFight(x)).length;
  const line = (id: string, side: "a" | "b") => {
    const st = cardStanding(w, w.fighters[id], lead.promo);
    return <>{[st.rank, st.rec].join(" · ")}{!r && odds ? <> · <b>{odds[side]}</b></> : null}</>;
  };
  const stake = stakeLabel(b, true);
  return (
    <section className="band corners ex-stage" aria-label={past ? "The last big card" : "The next card"}>
      <div className="wrap">
        <h1 className="sr-only">{name ? `${name}: events` : "Events"}</h1>
        <div className="eyebrow">
          <span className={`tag${past ? "" : " red"}`}>{past ? "The last big one" : mine ? (w.career.mode === "manager" ? "Your client" : "Your fight") : days === 0 ? "Tonight" : "Next up"}</span>
          <Link to={`/event/${lead.id}`} className="link">{lead.name}</Link>
          <span>{fmtDate(lead.day, { dow: true })}</span>
          <span>{lead.venue}, {lead.city}</span>
        </div>
        <div className="ex-top">
          <div>
            <Bill
              max={42}
              min={24}
              lost={r?.winner ? (r.winner === "a" ? "b" : "a") : undefined}
              a={{ first: nameLines(A).first, last: nameLines(A).last, line: line(b.a, "a") }}
              b={{ first: nameLines(B).first, last: `${nameLines(B).last}${billNo(w, b)}`, line: line(b.b, "b") }}
              mid={r ? <><span>{howLine(r)}</span><small>{whenLine(r)}</small></> : <><span className={isBeltFight(b) ? "gold" : undefined}>{stake ?? "vs"}</span><small>{b.rounds} rounds</small></>}
              wrap={(_s, n) => <Link to={`/event/${lead.id}`}>{n}</Link>}
            />
            <div className="ex-act">
              <Link to={`/event/${lead.id}`} className="btn primary">{past ? "All the results" : "The whole card"}</Link>
              <p>{plural(list.length, "fight")}{belts ? `, ${belts === 1 ? "one" : belts} for a belt` : ""}{!past && days > 0 ? `, in ${plural(days, "day")}` : ""}{specialLabel(lead) ? `. ${specialLabel(lead)}` : ""}</p>
            </div>
          </div>
          {then.length > 0 && (
            <ol className="ex-then" aria-label={past ? "Before it" : "After it"}>
              {then.map((e) => {
                const t = ymd(e.day);
                const m = onCard(w, e)[0];
                return (
                  <li key={e.id}>
                    <Link to={`/event/${e.id}`}>
                      <span className="ex-d"><b>{t.d}</b>{MONTHS[t.m]}</span>
                      <span><small>{e.name.replace(/:.*$/, "")}</small><strong>{m.res ? winLine(w, m) : billing(w, m, "vs")}</strong></span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}

/** "Du Plessis beat Strickland". */
function winLine(w: World, b: Bout): string {
  const r = b.res!;
  const a = w.fighters[b.a]?.surname ?? "?";
  const c = w.fighters[b.b]?.surname ?? "?";
  return r.winner === "a" ? `${a} beat ${c}` : r.winner === "b" ? `${c} beat ${a}` : `${a} and ${c}: ${r.method === "NC" ? "no contest" : "a draw"}`;
}

/** How the books did this year in the UFC and the PFL: the favourites' record and the biggest upset, by the closing line. */
function BooksLine({ w }: { w: World }) {
  const y = yearOf(w.day);
  const now = booksYear(w, y);
  const bk = now.fights >= 15 ? now : booksYear(w, y - 1);
  if (bk.fights < 15) return null;
  const up = bk.upsets[0];
  const winner = up ? w.fighters[up.b.res!.winner === "a" ? up.b.a : up.b.b] : null;
  const loser = up ? w.fighters[up.b.res!.winner === "a" ? up.b.b : up.b.a] : null;
  return (
    <section className="figs ex-books" aria-label={`The books in ${bk.year}`}>
      <Fig n={`${Math.round((bk.favWins / bk.fights) * 100)}%`} k={`The books, ${bk.year}${bk.year === y ? " so far" : ""}: favourites won ${bk.favWins} of ${bk.fights} UFC and ${PROMOTIONS.pfl.short} fights`} />
      {up && winner && loser && <Fig n={moneyline(up.p)} k={<>The biggest upset: <Link to={`/fighter/${winner.id}`} className="link">{fullName(winner)}</Link> over {loser.surname}, {w.events[up.b.ev]?.name ?? "?"}</>} />}
    </section>
  );
}

function EventRow({ w, e }: { w: World; e: MMAEvent }) {
  const t = ymd(e.day);
  const list = onCard(w, e);
  const main = list[0];
  const mine = list.find((b) => ownFight(w, b));
  const done = e.status === "done";
  const stake = main ? stakeLabel(main) : null;
  const more = leadOf(e) / 7;
  // What else is worth coming for: the belts first, then the rest from the top of the card.
  const rest = main ? [...list.slice(1).filter((b) => isBeltFight(b)), ...list.slice(1).filter((b) => !isBeltFight(b))].slice(0, 3) : [];
  return (
    <li className={`${mine ? "mine" : ""}${main ? "" : " tba"}`}>
      <Link to={`/event/${e.id}`}>
        <span className="ex-d"><b>{t.d}</b>{DOW[t.dow]}</span>
        <span className="ex-n">
          <small><PromoBadge p={e.promo} />{e.name.replace(/:\s*[^:]+ vs\.? [^:]+$/i, "")}{stake ? <em>{stake}</em> : null}{mine ? <em className="you-tag">{w.career.mode === "manager" ? "Your client" : "You"}</em> : null}</small>
          <strong>
            {!main ? (done ? "No fights" : "Card to be announced")
              : done && main.res ? <Result w={w} b={main} />
              : billing(w, main, "vs")}
          </strong>
        </span>
        <span className="ex-r">
          {rest.map((b) => <span key={b.id} className={isBeltFight(b) ? "belt" : undefined}>{b.res ? <>{winLine(w, b)}<i>{howShort(b)}</i></> : billing(w, b, "vs")}</span>)}
          {!main && !done && <span>The fights are made about {Math.round(more)} weeks out</span>}
        </span>
        <span className="ex-w">
          <span>{e.venue}</span>
          <small>{e.city}{specialLabel(e) ? ` · ${specialLabel(e)}` : e.series ? ` · ${ONE_SERIES[e.series].tier.toLowerCase()}` : ""}</small>
        </span>
        <span className="ex-c">{main ? plural(list.length, "fight") : ""}<small>{done || !main || e.status !== "planned" ? "" : "more to come"}</small></span>
      </Link>
    </li>
  );
}

const howShort = (b: Bout) => (b.res!.method === "DEC" ? "Decision" : b.res!.method === "DRAW" || b.res!.method === "NC" ? "" : `${b.res!.method === "SUB" ? "Sub" : b.res!.method} ${roundShort(b.res!)}`);

function Result({ w, b }: { w: World; b: Bout }) {
  const r = b.res!;
  const [x, y] = r.winner === "b" ? [b.b, b.a] : [b.a, b.b];
  return <>{w.fighters[x]?.surname} <span className={r.winner ? "off" : undefined}>{r.winner ? "def." : "vs"} {w.fighters[y]?.surname}</span><i>{howShort(b) || (r.method === "NC" ? "No contest" : "Draw")}</i></>;
}
