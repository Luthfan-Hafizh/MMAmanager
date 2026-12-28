// Today (docs/plans/version-6.md): the stage says what this day is about, "For you" is everybody who
// wants something and "Since" what the days brought; beside them the week, the division, the shape
// you're in and the goal. An agency's
// Today is its clients'; after the last fight it's the doors that open next.

import { lazy, Suspense, useState, type ReactNode } from "react";
import { cutsText } from "../../career/share";
import type { Bout, Fighter, World } from "../../model/types";
import { ageYears, fmtDate, MONTHS, ymd } from "../../core/time";
import { money } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import { boothNext, boothOffer, joinBooth, leaveBooth } from "../../career/booth";
import { becomeCoach, protegeOptions } from "../../career/coach";
import { becomeManager, careerRecap } from "../../career/retire";
import { campOf, invitations, needsYou } from "../../career/waiting";
import { fightNight } from "../../sim/advance";
import { fullName, isChampion, nameLines, rankLabel, recordText } from "../../world/core";
import { legacyText } from "../../world/legacy";
import { billNo } from "../../world/stories";
import { exportWorld } from "../../state/persist";
import { changed, toast, useWorld } from "../../state/store";
import { Band, Mark } from "../art";
import { ChapterPanel } from "../chapter";
import { Empty, FighterLink, Form, Loading, Ovr, Panel, RankBadge, rowLink, Thirds } from "../components";
import { FollowPanel } from "../followpanel";
import { ComingCards, DivisionTop, SincePanel, storiesFor, talksWaiting, TopStories, Waiting, WeekCard } from "../homeparts";
import { go, Link } from "../router";
import { FightStage, ShapePanel, TodayStage, YouPanel } from "../today";

const NextFighter = lazy(() => import("./NextFighter").then((m) => ({ default: m.NextFighter })));

export function Home() {
  const w = useWorld();
  if (w.career.mode === "manager") return <AgencyToday w={w} />;
  const f = w.fighters[w.career.fighters[0]];
  if (!f && w.career.retiredFighter) return <AfterFighting w={w} />;
  if (!f) return <div className="wrap page-body"><Empty title="No fighter">Start a new career from Settings.</Empty></div>;
  // The fight tonight has the stage, with its button: it isn't said again under it.
  const needs = needsYou(w).filter((n) => n.kind !== "fight");
  const tonight = !!fightNight(w);
  return (
    <>
      <TodayStage w={w} f={f} />
      <Thirds
        className="tdg"
        cols={[
          <>
            {(!tonight || needs.length + talksWaiting(w).length + invitations(w).length > 0) && <Waiting w={w} needs={needs} />}
            <Notes w={w} />
            <SincePanel w={w} />
          </>,
          <>
            <WeekCard w={w} f={f} />
            <DivisionTop w={w} f={f} />
          </>,
          <>
            <ShapePanel w={w} f={f} />
            <ChapterPanel w={w} f={f} home />
          </>,
        ]}
        floats={[
          { key: "news", el: <TopStories w={w} items={storiesFor(w)} narrow /> },
          { key: "cards", el: <ComingCards w={w} promos={f.promo ? [f.promo] : []} /> },
          { key: "you", el: <YouPanel w={w} f={f} /> },
          { key: "follow", el: <FollowPanel w={w} /> },
        ]}
      />
    </>
  );
}

// ---------- an agency's day ----------

/** What a client is up to: who and when they fight is beside it (Next fights). */
function StateNow({ w, f }: { w: World; f: Fighter }) {
  if (f.injury && f.injury.until > w.day) return <><span className="badge bad">Injured</span> <span className="dim">until {fmtDate(f.injury.until, { year: false })}</span></>;
  if (w.career.fightOffers.some((o) => o.fighter === f.id && o.status === "open")) return <span className="badge gold">Offer</span>;
  const weeks = campOf(w, f)?.line.weeks;
  const now = weeks?.find((c) => c.state === "now");
  if (weeks && now) return <>In camp, week {now.n} of {weeks.length}</>;
  const b = f.booked ? w.bouts[f.booked] : undefined;
  if (b && b.status === "booked" && !b.pending) return <>Fight booked</>;
  if (f.susp > w.day) return <span className="dim">Suspended until {fmtDate(f.susp, { year: false })}</span>;
  return <span className="dim">No fight</span>;
}

function AgencyToday({ w }: { w: World }) {
  const a = w.career.agency!;
  const clients = w.career.fighters.map((id) => w.fighters[id]).filter(Boolean);
  const next = clients
    .map((f) => ({ f, b: f.booked ? w.bouts[f.booked] : undefined }))
    .filter((x): x is { f: Fighter; b: Bout } => !!x.b && x.b.status === "booked" && !x.b.pending)
    .sort((x, y) => x.b.day - y.b.day || y.b.order - x.b.order);
  const champs = clients.filter((f) => isChampion(w, f)).length;
  const ranked = clients.filter((f) => rankLabel(w, f)).length;
  const free = clients.filter((f) => f.status === "active" && !f.booked && !(f.injury && f.injury.until > w.day) && !w.career.fightOffers.some((o) => o.fighter === f.id && o.status === "open")).length;
  const guided = w.career.guide?.kind === "agency" && !w.career.guide.over;
  const needs = needsYou(w);
  // The stories stand where the page is short: under the stable, or beside a long day.
  const long = needs.length + talksWaiting(w).length + invitations(w).length > 1;
  const news = <TopStories w={w} items={storiesFor(w)} narrow={long} />;
  return (
    <>
      {next[0] ? (
        <FightStage w={w} f={next[0].f} b={next[0].b} note={next.length > 1 ? <> · {next.length - 1} more {next.length === 2 ? "fight" : "fights"} booked</> : undefined} />
      ) : (
        <Band
          className="quiet"
          eyebrow={a.name}
          title={!clients.length ? "An agency is its clients" : "Nobody has a fight"}
          sub={!clients.length ? "Find a fighter who needs somebody, and pitch. The first signature is the hardest." : free ? `${free === 1 ? "One client is" : `${free} clients are`} fit and free. Offers come when the next cards are made, sooner if you ring the matchmakers.` : "Your clients are hurt, suspended, or thinking over an offer."}
          right={<Mark label={clients.length === 1 ? "client" : "clients"}>{clients.length}</Mark>}
        >
          <div className="row td-acts">
            <Link to={clients.length ? "/fight" : "/scouting"} className="btn primary">{clients.length ? "Ask for fights" : "Find fighters"}</Link>
            {clients.length > 0 && <Link to="/scouting" className="btn">Sign more</Link>}
          </div>
        </Band>
      )}
      <div className="wrap page-body today">
        <div className="stack">
          <Waiting w={w} needs={needs} />
          <Notes w={w} />
          <SincePanel w={w} />
          <Panel title="The stable" hint={free ? `${free} fit and without a fight` : undefined} acts={<Link to="/scouting" className="textlink">Sign fighters</Link>}>
            {clients.length === 0 ? (
              <Empty title="No clients yet">The fighters you sign are listed here, with what each of them is doing.</Empty>
            ) : (
              <div className="tbl-wrap">
                <table className="tbl">
                  <thead><tr><th>Fighter</th><th>Promotion</th><th className="r">Record</th><th className="c">Overall</th><th>Form</th><th>Now</th></tr></thead>
                  <tbody>
                    {clients.map((f) => (
                      <tr key={f.id} className="click" {...rowLink(() => go(`/fighter/${f.id}`))}>
                        <td><span className="row tight"><RankBadge w={w} f={f} /><FighterLink w={w} id={f.id} /></span><div className="small dim">{DIVISIONS[f.div].name}</div></td>
                        <td>{f.promo ? PROMOTIONS[f.promo].short : "Free agent"}</td>
                        <td className="r nowrap">{f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)}</td>
                        <td className="c"><Ovr v={ovr(f.attrs)} sm /></td>
                        <td><Form w={w} f={f} brief /></td>
                        <td className="small nowrap"><StateNow w={w} f={f} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          {!long && news}
        </div>
        <aside className="stack">
          <Panel title={a.name} jump="The agency" acts={<Link to="/agency" className="textlink">Agency</Link>}>
            <div className="you">
              <div><b>{clients.length}</b><span>{clients.length === 1 ? "Client" : "Clients"}</span></div>
              <div><b>{Math.round(a.rep)}</b><span>Reputation</span></div>
              <div className={champs ? "gold" : ""}><b>{champs}</b><span>{champs === 1 ? "Champion" : "Champions"}</span></div>
              <div><b>{ranked}</b><span>Ranked</span></div>
            </div>
            <p className="you-more"><span>{w.career.name} runs it, on {cutsText(w)} of the purses and 20% of what sponsors pay.</span></p>
          </Panel>
          {w.day - w.start < 60 && !guided && <FirstWeeks w={w} />}
          {/* The clients' fights in date order. */}
          <Panel title="Next fights" acts={<Link to="/fight" className="textlink">Fights</Link>}>
            {next.length === 0 ? (
              <p className="small dim">None booked. Offers for your clients come to you first.</p>
            ) : (
              next.slice(0, 6).map(({ f, b }) => {
                const t = ymd(b.day);
                const opp = w.fighters[b.a === f.id ? b.b : b.a];
                const ev = w.events[b.ev];
                return (
                  <Link className="list-row" key={f.id} to={`/fight/${f.id}`}>
                    <div className="date"><b>{t.d}</b><span>{MONTHS[t.m]}</span></div>
                    <div style={{ minWidth: 0 }}>
                      <b className="card-n ellip">{f.surname} vs {opp?.surname}{billNo(w, b)}</b>
                      <div className="small dim ellip">{ev?.name}{ev ? ` · ${ev.city}` : ""}</div>
                    </div>
                  </Link>
                );
              })
            )}
          </Panel>
          <ComingCards w={w} promos={[...new Set(clients.map((f) => f.promo).filter((p): p is NonNullable<typeof p> => !!p))]} />
          {long && news}
          <FollowPanel w={w} />
        </aside>
      </div>
    </>
  );
}

/** An agency without the guide: where to start. */
function FirstWeeks({ w }: { w: World }) {
  const key = `mma.guide.${w.id}`;
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  if (hidden) return null;
  const hide = () => {
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* private mode */
    }
    setHidden(true);
  };
  return (
    <Panel title="Your first weeks" acts={<button className="textlink" onClick={hide}>Hide</button>}>
      <ol className="td-first">
        <li><Link to="/scouting">Sit down with somebody</Link><span>An agency is its clients: Scouting says who is worth a call.</span></li>
        <li><Link to="/inbox">Read the messages</Link><span>Offers and decisions come there, and to this page.</span></li>
        <li><Link to="/fight">Set the fight plan</Link><span>Once a client's fight is signed.</span></li>
        <li><b>Press Continue</b><span>Or Ctrl+Space, from any page: it moves the week on.</span></li>
      </ol>
      <Link to="/help?part=agency" className="textlink">Running an agency, in the guide</Link>
    </Panel>
  );
}

/** Now and then: a nudge to keep a copy outside the browser. */
function Notes({ w }: { w: World }) {
  if (w.day - w.start <= 120 || w.day - (w.career.lastExport ?? w.start) <= 240) return null;
  return (
    <div className="notice warn td-note">
      <p><b>Back this career up.</b> It hasn't been exported for a while, and a copy outside the browser keeps it safe.</p>
      <div className="row">
        <button className="btn sm primary" onClick={() => { exportWorld(w); changed(); }}>Export now</button>
        <button className="btn ghost sm" onClick={() => { w.career.lastExport = w.day; changed(); }}>Later</button>
      </div>
    </div>
  );
}

// ---------- after the last fight ----------

/** One of the ways on: what it is, what it means, and the step through it. */
function Door({ title, line, children }: { title: string; line: ReactNode; children: ReactNode }) {
  return (
    <section className="door">
      <h4>{title}</h4>
      <p>{line}</p>
      <div className="door-b">{children}</div>
    </section>
  );
}

function AfterFighting({ w }: { w: World }) {
  const f = w.fighters[w.career.retiredFighter!];
  const [name, setName] = useState(`${f.surname} Management`);
  const [making, setMaking] = useState(false);
  const rc = careerRecap(w, f);
  if (making) {
    return (
      <Suspense fallback={<Loading />}>
        <NextFighter w={w} onBack={() => setMaking(false)} />
      </Suspense>
    );
  }
  const young = protegeOptions(w);
  return (
    <>
      <Band eyebrow="Retired" first={nameLines(f).first} title={nameLines(f).last} sub={rc.lines.join(" ")} right={<Mark label="Legacy" sub={`${legacyText(rc.legacy)}${rc.goat ? `, #${rc.goat} all-time` : ""}`}>{Math.round(rc.legacy)}</Mark>}>
        <div className="row td-acts">
          <Link to={`/fighter/${f.id}/story`} className="btn">{f.surname}'s life story</Link>
          <Link to="/legacy" className="btn ghost">Legacy and the Hall of Fame</Link>
        </div>
      </Band>
      <div className="wrap page-body today">
        <div className="stack">
          <Panel title="What comes after" hint="Four ways to stay in the sport" jump="What's next" keep>
            <div className="doors">
              <Door title="Open an agency" line={<>In this world, under your name, with your savings of {money(w.career.money)} and the reputation your career built. You sign the next generation and speak for them.</>}>
                <label className="field">The name on the door<input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Agency name" /></label>
                <button className="btn primary" onClick={() => { toast(becomeManager(w, name), "good"); changed(); go("/scouting"); }}>Open the agency</button>
              </Door>
              <Door title="Coach one fighter" line="A gym with your name on it and one young fighter with real potential. What you learned goes into them, and the coaching is your own game.">
                {young.length ? (
                  <ul className="door-l">
                    {young.map((p) => (
                      <li key={p.id}>
                        <span><b>{fullName(p)}</b><small>{ageYears(p.birth, w.day)}, {recordText(p)}, {DIVISIONS[p.div].name.toLowerCase()}</small></span>
                        <button className="btn sm" onClick={() => { toast(becomeCoach(w, p.id), "good"); changed(); go("/agency"); }}>Coach</button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="small dim">Nobody young enough is looking for a coach right now. Look again in a month.</p>}
              </Door>
              <Door title="Fight again, as somebody new" line="A new fighter in this same world, made the way a new career is, with your savings behind them.">
                <button className="btn" onClick={() => setMaking(true)}>Start a new fighter</button>
              </Door>
              <Door title="Watch it go on" line="Continue keeps the world running, and the Legacy page follows the Hall of Fame.">
                <Link to="/events" className="btn">The next cards</Link>
              </Door>
            </div>
          </Panel>
          <TopStories w={w} items={storiesFor(w)} />
        </div>
        <aside className="stack">
          <BoothPanel w={w} />
          <ComingCards w={w} promos={f.promo ? [f.promo] : []} />
          <FollowPanel w={w} />
        </aside>
      </div>
    </>
  );
}

/** Commentary after retirement (career/booth.ts): the seat in the booth, or the offer of one. */
function BoothPanel({ w }: { w: World }) {
  const bt = w.career.booth;
  const offer = bt ? null : boothOffer(w);
  if (!bt && !offer) return null;
  if (!bt && offer) {
    const p = PROMOTIONS[offer.promo];
    return (
      <Panel title="The booth" hint={p.short}>
        <p>{p.short}'s broadcast team wants a fighter's eye cageside: {money(offer.fee)} a card. Before each main event the producer asks for your call on air, who wins and how. Good calls build the name; too many bad ones and the seat goes to someone else.</p>
        <button className="btn primary" style={{ marginTop: 14 }} onClick={() => { toast(joinBooth(w), "good"); changed(); }}>Join the booth</button>
      </Panel>
    );
  }
  const p = PROMOTIONS[bt!.promo];
  const nx = boothNext(w);
  return (
    <Panel title="The booth" hint={`${p.short}, ${money(bt!.fee)} a card`}>
      <dl className="kv">
        <dt>Producers' opinion</dt><dd className={bt!.rating >= 60 ? "good" : bt!.rating < 35 ? "bad" : ""}>{bt!.rating}/100</dd>
        <dt>Calls on air</dt><dd>{bt!.calls ? `${bt!.right} right of ${bt!.calls}` : "None yet"}</dd>
        <dt>Next card</dt><dd>{nx ? <><Link to={`/event/${nx.ev.id}`}>{nx.ev.name}</Link>, {fmtDate(nx.ev.day, { year: false })}</> : "None announced"}</dd>
      </dl>
      <button className="textlink" style={{ marginTop: 10 }} onClick={() => { toast(leaveBooth(w), "info"); changed(); }}>Leave the booth</button>
    </Panel>
  );
}
