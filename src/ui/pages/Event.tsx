// One event: its main event as large as it is, what's on the card in figures, and every fight on two
// lines with its odds or its result. A fight opens where it stands (world/bouts.tsx). What fell off
// the card is told at the end, with why.

import { clock, fmtDate } from "../../core/time";
import { plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { roundWords } from "../../engine/sim";
import type { Bout, World } from "../../model/types";
import { weatherFor, weatherWords } from "../../career/weather";
import { beltNote, isBeltFight, stakeLabel } from "../../world/belts";
import { ONE_SERIES } from "../../data/series";
import { cardSection } from "../../world/calendar";
import { leadOf } from "../../world/oneseries";
import { nameLines } from "../../world/core";
import { oddsOf } from "../../world/odds";
import { specialLabel } from "../../world/specialcards";
import { billNo } from "../../world/stories";
import { useWorld } from "../../state/store";
import { Band, Fig } from "../art";
import { Bill } from "../bill";
import { Empty, ScrollRow } from "../components";
import { Link, useVisit } from "../router";
import { BoutItem, boutRecord, howLine, rankOn, whenLine } from "../world/bouts";

const PARTS = ["Main card", "Prelims", "Early prelims"] as const;

export function EventPage({ id }: { id: string }) {
  const w = useWorld();
  const e = w.events[id];
  const [sec, setSec] = useVisit<string>(`event.sec:${id}`, "all");
  if (!e) return <div className="wrap page-body"><Empty title="Event not found" /></div>;
  const p = PROMOTIONS[e.promo];
  const all = e.bouts.map((b) => w.bouts[b]).filter((b): b is Bout => !!b);
  const bouts = all.map((b, i) => ({ b, part: cardSection(e, i) })).filter((x) => x.b.status !== "cancelled");
  const gone = all.filter((b) => b.status === "cancelled" && w.fighters[b.a] && w.fighters[b.b]);
  const main = bouts[0]?.b;
  const parts = PARTS.filter((s) => bouts.some((x) => x.part === s));
  const done = e.status === "done";
  const days = e.day - w.day;
  const wx = weatherFor(w, e);
  const lead = leadOf(e);
  const weeks = Math.round(lead / 7);
  // Which of ONE's five series it is, and what that means (data/series.ts).
  const series = e.series ? ONE_SERIES[e.series] : null;
  const mine = bouts.find((x) => w.fighters[x.b.a]?.ctrl || w.fighters[x.b.b]?.ctrl)?.b;
  const own = mine && (w.fighters[mine.a].ctrl ? w.fighters[mine.a] : w.fighters[mine.b]);
  const making = e.status === "planned" ? (days > lead ? `${main ? "The rest of the card is" : "The card is"} made about ${weeks} weeks out.` : `${main ? "More fights are" : "The card is"} being added.`) : null;
  const r = main?.status === "done" ? main.res : undefined;
  const odds = main ? oddsOf(main) : null;
  const corner = (b: Bout, side: "a" | "b") => {
    const f = w.fighters[side === "a" ? b.a : b.b];
    return [rankOn(w, b, side), boutRecord(w, f, b), ""].filter(Boolean).join(" · ");
  };
  const note = [specialLabel(e), series ? `${series.what}${main ? " The MMA is what's listed here; the Muay Thai, the kickboxing and the grappling are fought around it." : ""}` : null, making, wx ? `Open air: ${weatherWords(wx)}.` : null].filter(Boolean);
  return (
    <>
      <Band
        className="ec-stage"
        corners={!!main}
        eyebrow={
          <>
            <span className={`tag${done ? "" : " red"}`}>{done ? "Final" : days <= 0 ? "Tonight" : `In ${plural(days, "day")}`}</span>
            <Link to={`/events/${e.promo}`} className="link">{p.name}</Link>
            {series && <span>{series.tier}</span>}
            <span>{fmtDate(e.day, { dow: true })}</span>
            <span>{e.venue}, {e.city}</span>
          </>
        }
        first={main ? undefined : e.name}
        title={main ? e.name : "Card to be announced"}
        plain={!!main}
        head={main && (
          <Bill
            max={42}
            min={24}
            lost={r?.winner ? (r.winner === "a" ? "b" : "a") : undefined}
            a={{ first: nameLines(w.fighters[main.a]).first, last: nameLines(w.fighters[main.a]).last, line: <>{corner(main, "a")}{odds && !r ? <> · <b>{odds.a}</b></> : null}</> }}
            b={{ first: nameLines(w.fighters[main.b]).first, last: `${nameLines(w.fighters[main.b]).last}${billNo(w, main)}`, line: <>{corner(main, "b")}{odds && !r ? <> · <b>{odds.b}</b></> : null}</> }}
            mid={r
              ? <><span>{howLine(r)}</span><small>{whenLine(r)}</small></>
              : <><span className={isBeltFight(main) ? "gold" : undefined}>{stakeLabel(main, true) ?? "vs"}</span><small>{main.rounds} rounds</small><small>{main.limit ? `${main.limit} lb` : DIVISIONS[main.div].name}</small></>}
          />
        )}
        tabs={
          <div className="st-foot">
            <ScrollRow className="tabs" active={sec}>
              <button className={sec === "all" ? "on" : ""} onClick={() => setSec("all")}>{bouts.length ? `Full card, ${bouts.length}` : "The card"}</button>
              {parts.length > 1 && parts.map((s) => <button key={s} className={sec === s ? "on" : ""} onClick={() => setSec(s)}>{s}</button>)}
            </ScrollRow>
            {own && <div className="st-acts"><Link to={done ? `/fighter/${own.id}/fights` : days <= 0 ? "/fightnight" : w.career.fighters.length > 1 ? `/fight/${own.id}` : "/fight"} className="btn sm primary">{done ? "Your fights" : days <= 0 ? "Fight night" : "Your camp"}</Link></div>}
          </div>
        }
      >
        {note.length > 0 && <p className="ec-note">{note.map((x) => (/[.!?]$/.test(x!) ? x : `${x}.`)).join(" ")}</p>}
        {bouts.length > 0 && <Figures w={w} list={bouts.map((x) => x.b)} done={done} />}
      </Band>
      <div className="wrap page-body ec-body">
        {!bouts.length && <Empty title="The card is not announced yet">Promotions book about {weeks} weeks ahead. The date, the city and the venue are set.</Empty>}
        {parts.filter((s) => sec === "all" || sec === s).map((s, i) => (
          <section key={s} aria-label={s}>
            <h2>{s}{i === 0 && <span>{done ? "Open a fight for its report" : "Open a fight for the tale of the tape and the keys to it"}</span>}</h2>
            <ol className="ec-list">{bouts.filter((x) => x.part === s).map(({ b }) => <BoutItem key={b.id} w={w} b={b} />)}</ol>
          </section>
        ))}
        {gone.length > 0 && sec === "all" && (
          <section aria-label="Off the card">
            <h2>Off the card</h2>
            <ul className="ec-gone">
              {gone.map((b) => <li key={b.id}><b><Link to={`/fighter/${b.a}`}>{w.fighters[b.a].surname}</Link> vs <Link to={`/fighter/${b.b}`}>{w.fighters[b.b].surname}</Link></b> {b.why ? `${b.why.charAt(0).toUpperCase()}${b.why.slice(1).replace(/\.$/, "")}.` : ""}</li>)}
            </ul>
          </section>
        )}
        {e.real && <p className="ec-src">The real card: its date, venue and fights as announced, from Wikipedia's event pages (CC BY-SA 4.0). Who wins is the game's, and a fight that falls through here is replaced here.</p>}
      </div>
    </>
  );
}

/** The card in figures: what's on the line before it, what came of it after. */
function Figures({ w, list, done }: { w: World; list: Bout[]; done: boolean }) {
  const belts = list.filter((b) => isBeltFight(b));
  if (!done) {
    const close = list.filter((b) => b.odds !== undefined && Math.abs(b.odds - 0.5) < 0.06).length;
    const ranked = list.filter((b) => rankOn(w, b, "a") && rankOn(w, b, "b")).length;
    const both = list.reduce((n, b) => n + (Math.max(0, w.fighters[b.a].streak) >= 3 ? 1 : 0) + (Math.max(0, w.fighters[b.b].streak) >= 3 ? 1 : 0), 0);
    return (
      <div className="figs">
        <Fig n={list.length} k={list.length === 1 ? "Fight made" : "Fights made"} />
        {belts.length > 0 && <Fig n={belts.length} k={belts.length === 1 ? "Belt on the line" : "Belts on the line"} tone="gold" />}
        {ranked > 0 && <Fig n={ranked} k="Between ranked fighters" />}
        {close > 0 && <Fig n={close} k="Near even at the books" />}
        {both > 0 && <Fig n={both} k="On a run of three or more" />}
      </div>
    );
  }
  const over = list.filter((b) => b.res);
  const fin = over.filter((b) => ["KO", "TKO", "SUB"].includes(b.res!.method)).length;
  const ups = over.filter((b) => b.odds !== undefined && b.res!.winner && (b.res!.winner === "a" ? b.odds < 0.4 : b.odds > 0.6)).length;
  const news = over.filter((b) => b.res!.winner && /^(?:Won|New|Unif)/i.test(beltNote(b, b.res!.winner === "a" ? b.a : b.b) ?? "")).length;
  const fast = over.filter((b) => ["KO", "TKO", "SUB"].includes(b.res!.method)).sort((x, y) => x.res!.round * 1000 + x.res!.time - (y.res!.round * 1000 + y.res!.time))[0];
  return (
    <div className="figs">
      <Fig n={`${fin} of ${over.length}`} k="Ended inside the distance" />
      {ups > 0 && <Fig n={ups} k={ups === 1 ? "Upset" : "Upsets"} />}
      {belts.length > 0 && <Fig n={news} k={news === 1 ? "New champion" : "New champions"} tone="gold" />}
      {fast && <Fig n={clock(fast.res!.time)} k={`The quickest, ${roundWords(fast.res!)}: ${w.fighters[fast.res!.winner === "a" ? fast.a : fast.b]?.surname}`} />}
    </div>
  );
}
