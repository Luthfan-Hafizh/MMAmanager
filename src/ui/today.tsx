// Today's stage and the panels about you (docs/plans/version-6.md): the one thing this day is about, as
// large as it is. A fight booked: the days left, the two names, the road to the night. None: why not, and the
// one thing to do about it. Beside what waits: who you are right now, in numbers.

import type { ReactNode } from "react";
import { wordsFor } from "../career/clientwords";
import type { Bout, Fighter, World } from "../model/types";
import { ageYears, fmtDate, weeksText } from "../core/time";
import { lowerStart, plural } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, The } from "../data/promotions";
import { ovr } from "../model/attributes";
import { askForFight } from "../career/offers";
import { paceText } from "../career/reign";
import { campOf } from "../career/waiting";
import { PHASE_NAMES, readiness } from "../career/campline";
import { prepText } from "../career/camp";
import { scoutOf } from "../career/scout";
import { flightDay, tripOf } from "../career/trip";
import { awayText, weightText } from "../career/shortnotice";
import { fatigueLabel } from "../career/training";
import { classLimit } from "../career/shortnotice";
import { cardStanding } from "../world/amateur";
import { primeText } from "../world/development";
import { goatRank, legacyText } from "../world/legacy";
import { heldBelt, isBeltFight, reignLine, stakeFor } from "../world/belts";
import { firstName, formOf, fullName, isDoubleChamp, nameLines, otherRanks, p4pRank, rankLabel } from "../world/core";
import { changed, toast } from "../state/store";
import { InjuryCard } from "./advice";
import { CageLines, Mark } from "./art";
import { Bill } from "./bill";
import { Flag, Form, Panel, Spark } from "./components";
import { fightPage } from "./fighttab";
import { Link } from "./router";

// ---------- the road to the night ----------

interface Stop { day: number; text: string; note?: string; now?: boolean; end?: boolean }

/** What lies between today and the night: the days that ask something of you, in order. */
function roadOf(w: World, f: Fighter, b: Bout): Stop[] | null {
  const at = campOf(w, f);
  const camp = w.career.fc[f.id]?.camp;
  if (!at || !camp || b.day <= w.day) return null;
  const day = (d: number) => fmtDate(d, { year: false });
  const now = at.line.weeks.find((c) => c.state === "now");
  const len = b.day - camp.start;
  const ahead: [number, string, number][] = [];
  if (!scoutOf(w, f).you && len >= 21) ahead.push([b.day - Math.floor(len / 2), "Report update", 3]);
  const trip = tripOf(w, f, b);
  if (trip) ahead.push([flightDay(b, camp), `Fly to ${trip.to.city}`, 4]);
  ahead.push([b.day - 15, "Last hard week", 1], [b.day - 3, "Media day", 5], [b.day - 1, "Weigh-in", 2]);
  const next = ahead
    .filter(([d]) => d > w.day && d < b.day)
    .sort((x, y) => y[2] - x[2])
    .slice(0, 3)
    .sort((x, y) => x[0] - y[0]);
  return [
    ...(w.day > camp.start ? [{ day: camp.start, text: "Signed", note: day(camp.start) }] : []),
    { day: w.day, text: "Today", note: now ? `Week ${now.n} of ${at.line.weeks.length}, ${PHASE_NAMES[now.phase].toLowerCase()}` : day(w.day), now: true },
    ...next.map(([d, text]) => ({ day: d, text, note: day(d) })),
    { day: b.day, text: "The fight", note: fmtDate(b.day, { year: false, dow: true }), end: true },
  ];
}

function Road({ stops }: { stops: Stop[] }) {
  const at = stops.findIndex((s) => s.now);
  return (
    <ol className="td-road" aria-label="The road to the fight">
      {stops.map((s, i) => (
        <li key={`${s.text}${s.day}`} className={i < at ? "done" : s.now ? "now" : s.end ? "end" : ""}>
          <b>{s.text}</b>
          {s.note && <span>{s.note}</span>}
        </li>
      ))}
    </ol>
  );
}

// ---------- the stage ----------

/** The days left, in the largest type there is. */
function Count({ n, unit, long }: { n: ReactNode; unit: ReactNode; long?: boolean }) {
  return <div className={`td-count${long ? " long" : ""}`}><b>{n}</b><span>{unit}</span></div>;
}

/** A booked fight as today's headline: the client's or your own. */
/** What an injury means for a booked night: still there, or healed before it. Null with nothing hurt. */
function hurtFor(w: World, f: Fighter, b: Bout): { name: string; short: number; said: string } | null {
  const inj = f.injury && f.injury.until > w.day ? f.injury : null;
  if (!inj) return null;
  const short = Math.max(0, inj.until - b.day);
  return { name: inj.name, short, said: short ? `${weeksText(short)} short of fit on the night` : `healed by ${fmtDate(inj.until, { year: false })}` };
}

export function FightStage({ w, f, b, note }: { w: World; f: Fighter; b: Bout; note?: ReactNode }) {
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const ev = w.events[b.ev];
  const days = b.day - w.day;
  const me = cardStanding(w, f, ev?.promo);
  const them = cardStanding(w, opp, ev?.promo);
  // Not at the fighter's own weight: a division up (or down), or a catchweight.
  const away = awayText(f, b.div);
  const at = campOf(w, f);
  const camp = w.career.fc[f.id]?.camp;
  const r = at && camp ? readiness(w, f, b, at.line) : null;
  const hurt = hurtFor(w, f, b);
  const road = roadOf(w, f, b);
  const stake = stakeFor(w, b, f.id) ?? (b.farewell === f.id ? "Farewell fight" : b.order === 0 ? "Main event" : b.order === 1 ? "Co-main event" : null);
  // On a phone the line under a name folds between its parts, never inside a record or before a flag.
  const line = (x: typeof me, flag?: ReactNode) => <>{x.rank && `${x.rank} · `}<span className="nowrap">{x.rec}{x.am ? " amateur" : ""}{flag && <> {flag}</>}</span></>;
  // What the bookmakers' line makes of it, as a chance to win.
  const win = b.odds === undefined ? null : Math.round((b.a === f.id ? b.odds : 1 - b.odds) * 100);
  return (
    <section className="band corners td" aria-label="Next fight">
      <div className="wrap td-in">
        <CageLines />
        {days <= 0 ? <Count n="Tonight" unit={ev?.city} long /> : <Count n={days} unit={days === 1 ? "day to go" : "days to go"} />}
        <div className="td-fight">
          <Bill
            a={{ first: nameLines(f).first, last: nameLines(f).last, line: <><Flag code={f.country} /> {line(me)}{win !== null && <> · <b className="nowrap">{win}% to win</b></>}</> }}
            b={{ first: nameLines(opp).first, last: nameLines(opp).last, line: line(them, <Flag code={opp.country} />) }}
            mid={<><span className={isBeltFight(b) ? "gold" : ""}>{stake ?? "vs"}</span><small>{b.rounds} rounds · {DIVISIONS[b.div].name.toLowerCase()}</small></>}
            wrap={(s, name) => <Link to={`/fighter/${s === "a" ? f.id : opp.id}`}>{name}</Link>}
            max={64}
            min={28}
          />
          {road && <Road stops={road} />}
          <div className="td-foot">
            <p>
              {ev && <><Link to={`/event/${ev.id}`} className="link">{ev.name}</Link> · {fmtDate(b.day, { dow: true })} · {ev.venue}, {ev.city}</>}
              {b.limit || away ? <> · <b>{weightText(b)}{!b.limit && away ? `, ${away}` : ""}</b></> : null}
              {hurt && <> · <b className={hurt.short ? "td-hurt" : undefined}>{hurt.name}: {hurt.said}</b></>}
              {r && !hurt?.short && <> · <Link to={`${fightPage(w, f)}?tab=camp`} className="link">{prepText(r.night) === prepText(r.now) ? `${prepText(r.now)} now and on the night` : `${prepText(r.night)} on the night, ${prepText(r.now).toLowerCase()} now`}</Link></>}
              {note}
            </p>
            {days <= 0 ? <Link to="/fightnight" className="btn primary">Fight night</Link> : <Link to={fightPage(w, f)} className="btn">Fight camp</Link>}
          </div>
        </div>
      </div>
    </section>
  );
}

interface Quiet { title: ReactNode; sub: ReactNode; mark: ReactNode; label: ReactNode; gold?: boolean; act?: ReactNode; count?: number }

/** No fight booked: the reason, and what to do about it. */
function quietOf(w: World, f: Fighter): Quiet {
  const say = wordsFor(w, f);
  const fc = w.career.fc[f.id];
  const rl = rankLabel(w, f);
  const alt = !rl ? otherRanks(w, f)[0] : undefined;
  const belt = heldBelt(w, f);
  const mark = {
    mark: rl === "C" ? "C" : rl || (alt ? `#${alt.rank}` : ovr(f.attrs)),
    label: belt ? reignLine(belt.reign, belt.interim) : rl ? `${DIVISIONS[f.div].name}, ${PROMOTIONS[f.promo!].short}` : alt ? `at ${DIVISIONS[alt.div].name.toLowerCase()}` : "Overall",
    gold: rl === "C" || rl === "IC",
  };
  const hurt = f.injury && f.injury.until > w.day ? f.injury : null;
  if (hurt) return { ...mark, count: hurt.until - w.day, title: "Out hurt", sub: <>{hurt.name}. No fight until it heals, {fmtDate(hurt.until, { dow: true })}: the week still trains around it.</>, act: <Link to="/training" className="btn">Training</Link> };
  if (f.susp > w.day) return { ...mark, count: f.susp - w.day, title: f.suspWhy ? "Suspended" : "Resting", sub: `${f.suspWhy ? `Suspended for ${f.suspWhy}` : "A medical suspension"}, until ${fmtDate(f.susp, { dow: true })}.`, act: <Link to="/training" className="btn">Training</Link> };
  const offer = w.career.fightOffers.find((o) => o.fighter === f.id && o.status === "open");
  if (offer) {
    const opp = w.fighters[offer.opp];
    const msg = w.inbox.find((m) => m.ref === offer.id && m.needs && !m.done);
    return { ...mark, title: <>An offer: {opp.surname}</>, sub: `${The(offer.promo)} wants ${w.career.mode === "manager" ? firstName(f) : "you"} against ${fullName(opp)} on ${fmtDate(offer.day, { dow: true })}. ${offer.expires <= w.day ? "They want to know today." : `They want to know by ${fmtDate(offer.expires, { dow: true, year: false })}.`}`, act: <Link to={msg ? `/inbox/${msg.id}` : "/inbox"} className="btn primary">Look at the offer</Link> };
  }
  if (!f.promo) return { ...mark, title: "No contract", sub: say("Nobody books you until you sign with somebody. Offers arrive at the start of each month, and going to them first can be quicker."), act: <Link to="/contracts" className="btn primary">{say("Who would have you")}</Link> };
  // An interim champion waits for a fight for the belts.
  const ps = w.promos[f.promo];
  const champ = ps && ps.interim[f.div] === f.id && ps.champs[f.div] ? w.fighters[ps.champs[f.div]!] : null;
  const champOut = champ?.injury && champ.injury.until > w.day ? champ.injury.until : null;
  const plan = !f.amateur && (rl === "C" || rl === "IC") ? <> The pace they've been told: {lowerStart(paceText(w, f))} <Link to={`/fighter/${f.id}`} className="link">Change it</Link></> : null;
  if (champ) return { ...mark, title: "Half a belt", sub: <>You hold the interim belt, and every fight is for it. {champ.surname} {champOut ? `is out until ${fmtDate(champOut)}: a long wait means an interim title defence first, then the unification.` : "is fit, so the next fight is the unification."}{plan}</> };
  const ask = <button className="btn primary" onClick={() => { toast(askForFight(w, f)); changed(); }}>Ask the matchmaker for a fight</button>;
  return fc?.asked
    ? { ...mark, title: "No fight yet", sub: <>The matchmaker knows you want one. Offers come when the next cards are made.{plan}</> }
    : { ...mark, title: "No fight booked", sub: <>Offers come when the next cards are made. Asking for one can bring it sooner.{plan}</>, act: ask };
}

export function TodayStage({ w, f }: { w: World; f: Fighter }) {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  if (b && b.status === "booked" && !b.pending) return <FightStage w={w} f={f} b={b} />;
  const q = quietOf(w, f);
  const n = nameLines(f);
  return (
    <section className="band td quiet">
      <div className="wrap td-in">
        <CageLines />
        {q.count !== undefined ? <Count n={q.count} unit={q.count === 1 ? "day left" : "days left"} /> : null}
        <div className="td-fight">
          <h1><span className="first">{n.first} {n.last}</span>{q.title}</h1>
          <p className="sub">{q.sub}</p>
          {q.act && <div className="row td-acts">{q.act}</div>}
        </div>
        {q.count === undefined && <Mark gold={q.gold} label={q.label}>{q.mark}</Mark>}
      </div>
    </section>
  );
}

// ---------- the rail: you, and the shape you're in ----------

/** Who you are to the sport right now. */
export function YouPanel({ w, f }: { w: World; f: Fighter }) {
  const rl = rankLabel(w, f);
  const r = f.amateur ? f.am : f.rec;
  const belt = heldBelt(w, f);
  const goat = goatRank(w, f);
  const others = otherRanks(w, f);
  const p4p = p4pRank(w, f);
  const track = (w.career.fc[f.id]?.progress ?? []).map((p) => p.ovr);
  const n = nameLines(f);
  const place = f.promo && PROMOTIONS[f.promo].rankSize ? `/rankings/${f.promo}` : "/rankings/ufc";
  const extra = [
    p4p ? `#${p4p} pound for pound` : "",
    ...others.map((x) => `${rl ? "Also" : "Ranked"} #${x.rank} at ${DIVISIONS[x.div].name.toLowerCase()}`),
    belt ? reignLine(belt.reign, belt.interim) : "",
    !f.amateur && f.am.w + f.am.l + f.am.d > 0 ? `Amateur ${f.am.w}-${f.am.l}${f.am.d ? `-${f.am.d}` : ""}` : "",
    `${legacyText(f.legacy ?? 0)}${goat ? `, #${goat} all-time` : ""}`,
  ].filter(Boolean);
  return (
    <Panel title={<>{n.first} {n.last}</>} jump="You" hint={f.nick ? `"${f.nick}"` : undefined} acts={<Link to={`/fighter/${f.id}`} className="textlink">Profile</Link>}>
      <div className="you">
        <Link to={place} className={rl === "C" ? "gold" : ""}><b>{rl === "C" ? (isDoubleChamp(w, f) ? "CC" : "C") : rl || "–"}</b><span>{DIVISIONS[f.div].name}, {f.promo ? PROMOTIONS[f.promo].short : "no promotion"}</span></Link>
        <div><b>{r.w}-{r.l}{r.d ? `-${r.d}` : ""}</b><span>{f.amateur ? "Amateur record" : "Pro record"}</span></div>
        <div><b>{ovr(f.attrs)}{track.length > 2 && <Spark points={track} w={64} h={18} />}</b><span>Overall</span></div>
        <div><b>{ageYears(f.birth, w.day)}</b><span>{primeText(f, w.day)}</span></div>
      </div>
      <p className="you-more">{formOf(w, f, 1).length > 0 && <Form w={w} f={f} n={6} />}<span>{extra.join(" · ")}</span></p>
    </Panel>
  );
}

/** The shape you're in: what it is, what moved it, and how close to the weight. */
export function ShapePanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  const limit = classLimit(f.promo, f.div);
  const over = Math.round((f.walk - limit) * 10) / 10;
  const wk = fc?.week;
  const moved = wk?.from !== undefined ? Math.round(wk.fatigue) - wk.from : 0;
  const mood = fc?.moraleLog?.slice(-1)[0];
  const at = campOf(w, f);
  const r = at ? readiness(w, f, at.b, at.line) : null;
  const short = at ? hurtFor(w, f, at.b)?.short ?? 0 : 0;
  const row = (k: string, v: number, tone: string, note?: string) => (
    <div className={`shape-r${tone ? ` is-${tone}` : ""}`}>
      <span>{k}{note && <em>{note}</em>}</span>
      <b>{v}</b>
      <i className="shape-b"><i style={{ width: `${Math.max(2, Math.min(100, v))}%` }} /></i>
    </div>
  );
  return (
    <Panel title="Condition" acts={<Link to="/training" className="textlink">Training</Link>}>
      <div className="shape">
        {row("Fatigue", f.fatigue, f.fatigue > 70 ? "bad" : f.fatigue > 55 ? "warn" : "good", f.fatigue > 70 ? `${fatigueLabel(f.fatigue).text}: growth slows, injuries come` : f.fatigue > 55 ? "tired: growth slows a little" : moved ? `${moved > 0 ? "+" : "−"}${Math.abs(moved)} over the week` : undefined)}
        {row("Sharpness", f.sharp, "")}
        {row("Morale", f.morale, f.morale < 35 ? "bad" : "", mood ? `${mood.d > 0 ? "+" : "−"}${Math.abs(mood.d)}, ${lowerStart(mood.why)}` : undefined)}
        <div className="shape-r plain"><span>Weight<em>{f.div === "HW" && over <= 0 ? "a heavyweight, and fights at it" : over > 0 ? `${over} lb over` : over < 0 ? `${-over} lb under` : "on"}{f.div === "HW" && over <= 0 ? "" : ` the ${limit} limit`}</em></span><b>{f.walk}</b></div>
        {r && <div className={`shape-r plain words${short ? " is-bad" : ""}`}><span>On the night<em>{short ? `${weeksText(short)} short of fit` : "as the camp stands"}</em></span><b>{short ? "Hurt" : prepText(r.night)}</b></div>}
        {f.injury && f.injury.until > w.day && <InjuryCard w={w} f={f} />}
        {f.susp > w.day && f.booked && <div className="notice warn small">{f.suspWhy ? `Suspended for ${f.suspWhy}` : "Medical suspension"} until {fmtDate(f.susp)}</div>}
      </div>
    </Panel>
  );
}

/** "3 need an answer, 2 want a word, 1 offer open": the size of the day. */
export const dayLine = (needs: number, talks: number, open = 0): string =>
  [needs ? `${needs} ${needs === 1 ? "needs" : "need"} an answer` : "", talks ? `${talks} ${talks === 1 ? "wants" : "want"} a word` : "", open ? `${plural(open, "offer")} open` : ""].filter(Boolean).join(", ") || plural(0, "thing");
