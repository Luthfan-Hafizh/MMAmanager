import { ageYears, fmtDate, MONTHS, ymd } from "../../core/time";
import { money } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import type { Fighter, World } from "../../model/types";
import { answer } from "../../career/actions";
import { askForFight } from "../../career/offers";
import { planLabel, planOf } from "../../career/reign";
import { formOf, isDoubleChamp, fullName, isChampion, otherRanks, p4pRank, rankLabel, recordText, nameLines } from "../../world/core";
import { billNo } from "../../world/stories";
import { changed, toast, useWorld } from "../../state/store";
import { Link, go } from "../router";
import { cardStanding } from "../../world/amateur";
import { Bar, Empty, FighterLink, Form, Ovr, Panel, RankBadge, Spark, rowLink } from "../components";
import { Band, Mark } from "../art";
import { goatRank, legacyText } from "../../world/legacy";
import { prepText, campPrep } from "../../career/camp";
import { primeText } from "../../world/development";
import { fatigueLabel } from "../../career/training";
import { campOf, needsYou } from "../../career/waiting";
import { lazy, Suspense, useState } from "react";
import { Loading } from "../components";

const NextFighter = lazy(() => import("./NextFighter").then((m) => ({ default: m.NextFighter })));
import { AskPicker, DeclinePicker } from "../decline";
import { canAsk } from "../../career/snasks";
import { becomeManager, careerRecap } from "../../career/retire";
import { boothNext, boothOffer, joinBooth, leaveBooth } from "../../career/booth";
import { becomeCoach, protegeOptions } from "../../career/coach";
import { FightOfferView, InjuryCard } from "../advice";
import { heldBelt, isBeltFight, reignLine, stakeFor } from "../../world/belts";
import { exportWorld } from "../../state/persist";
import { ChapterPanel } from "../chapter";
import { awayText, classLimit, weightText } from "../../career/shortnotice";
import { Around, ComingCards, DivisionTop, NeedsYou, ReadyLine, storiesFor, TopStories, WeekCard } from "../homeparts";
import { FollowPanel } from "../followpanel";

export function Home() {
  const w = useWorld();
  if (w.career.mode === "manager") return <ManagerHome w={w} />;
  const f = w.fighters[w.career.fighters[0]];
  if (!f && w.career.retiredFighter) return <AfterFighting w={w} />;
  return <FighterHome w={w} f={f} />;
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
  return (
    <>
      <Band word={f.surname} eyebrow="Retired" first={nameLines(f).first} title={nameLines(f).last} sub={rc.lines.join(" ")} right={<Mark label="Legacy" sub={`${legacyText(rc.legacy)}${rc.goat ? ` · #${rc.goat} all-time` : ""}`}>{Math.round(rc.legacy)}</Mark>} />
      <div className="wrap page-body">
        <div className="grid">
          <div className="c6 stack">
            <BoothPanel w={w} />
            <Panel title="What's next">
              <p className="muted">Fighters become managers, coaches, commentators. Open a management company in this world with your name, your savings ({money(w.career.money)}) and a reputation built on your career, then sign the next generation.</p>
              <div className="row" style={{ marginTop: 10 }}>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Agency name" />
                <button className="btn primary" onClick={() => { toast(becomeManager(w, name), "good"); changed(); go("/scouting"); }}>Open the agency</button>
              </div>
              <hr className="sep" />
              <p className="muted">Or coach: open a gym with your name on it and take on one young fighter with real potential. Everything you learned goes into them; the gym's coaching is your own game.</p>
              <div className="stack" style={{ marginTop: 8, gap: 6 }}>
                {protegeOptions(w).map((p) => (
                  <div key={p.id} className="row">
                    <span className="small" style={{ flex: 1 }}>{fullName(p)} · {Math.floor((w.day - p.birth) / 365.25)} · {recordText(p)} · {DIVISIONS[p.div].name.toLowerCase()}</span>
                    <button className="btn sm" onClick={() => { toast(becomeCoach(w, p.id), "good"); changed(); go("/agency"); }}>Coach</button>
                  </div>
                ))}
              </div>
              <hr className="sep" />
              <p className="muted">Or start again in the cage: a new fighter in this same world, made the way a new career is, with your savings behind them.</p>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn" onClick={() => setMaking(true)}>Start a new fighter</button>
              </div>
              <hr className="sep" />
              <p className="small dim">Or simply watch the sport go on: Continue keeps the world running, and the Legacy page follows the Hall of Fame.</p>
              <div className="row">
                <Link to={`/fighter/${f.id}/story`} className="textlink">{f.surname}'s life story</Link>
                <Link to="/legacy" className="textlink">Legacy and the Hall of Fame</Link>
              </div>
            </Panel>
          </div>
          <div className="c6"><TopStories w={w} items={storiesFor(w)} /></div>
        </div>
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
        <p className="muted" style={{ marginTop: 0 }}>{p.short}'s broadcast team wants a fighter's eye cageside: {money(offer.fee)} a card. Before each main event the producer asks for your call on air, who wins and how. Good calls build the name; too many bad ones and the seat goes to someone else.</p>
        <button className="btn primary" onClick={() => { toast(joinBooth(w), "good"); changed(); }}>Join the booth</button>
      </Panel>
    );
  }
  const p = PROMOTIONS[bt!.promo];
  const nx = boothNext(w);
  return (
    <Panel title="The booth" hint={`${p.short} · ${money(bt!.fee)} a card`}>
      <dl className="kv">
        <dt>Producers' opinion</dt><dd className={bt!.rating >= 60 ? "good" : bt!.rating < 35 ? "bad" : ""}>{bt!.rating}/100</dd>
        <dt>Calls on air</dt><dd>{bt!.calls ? `${bt!.right} right of ${bt!.calls}` : "None yet"}</dd>
        <dt>Next card</dt><dd>{nx ? <><Link to={`/event/${nx.ev.id}`}>{nx.ev.name}</Link> · {fmtDate(nx.ev.day, { year: false })}</> : "None announced"}</dd>
      </dl>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn sm ghost" onClick={() => { toast(leaveBooth(w), "info"); changed(); }}>Leave the booth</button>
      </div>
    </Panel>
  );
}

/**
 * The next fight as a broadcast graphic: red corner, blue corner, the countdown. On Home the camp's
 * readiness runs under it, and an offer stays in the band above (homeparts.tsx NeedsYou).
 */
export function NextFightCard({ w, f, home }: { w: World; f: Fighter; home?: boolean }) {
  const b = f.booked ? w.bouts[f.booked] : null;
  const offer = w.career.fightOffers.find((o) => o.fighter === f.id && o.status === "open");
  const [picking, setPicking] = useState<string | null>(null);
  if (b && b.status === "booked" && !b.pending) {
    const opp = w.fighters[b.a === f.id ? b.b : b.a];
    const ev = w.events[b.ev];
    const days = b.day - w.day;
    const title = isBeltFight(b);
    const me = cardStanding(w, f, ev?.promo);
    const them = cardStanding(w, opp, ev?.promo);
    const at = home ? campOf(w, f) : null;
    const camp = w.career.fc[f.id]?.camp;
    // Not at the fighter's own weight: a division up (or down), or a catchweight.
    const away = awayText(f, b.div);
    return (
      <section className="broadcast" aria-label="Next fight">
        <div className="scorebug">
          <div className="side a">
            <span className="label" style={{ color: "rgba(255,255,255,0.7)" }}>{me.rank} · {me.rec}{me.am ? " am" : ""}</span>
            <span className="nm">{f.surname}</span>
            <span className="rec">{f.first}</span>
          </div>
          <div className="mid">
            <div className="rd">{stakeFor(w, b, f.id) ?? (b.farewell === f.id ? "Farewell fight" : `${b.rounds} rounds`)}</div>
            <div className="clock">{days <= 0 ? "Tonight" : days}</div>
            <div className="pos">{days <= 0 ? `${title || b.kind === "eliminator" ? `${b.rounds} rounds` : b.order === 0 ? "Main event" : b.order === 1 ? "Co-main event" : `${DIVISIONS[b.div].name} bout`}` : days === 1 ? "day to go" : "days to go"}</div>
          </div>
          <div className="side b">
            <span className="label" style={{ color: "rgba(255,255,255,0.7)" }}>{them.rec}{them.am ? " am" : ""} · {them.rank}</span>
            <span className="nm"><Link to={`/fighter/${opp.id}`}>{opp.surname}</Link></span>
            <span className="rec">{opp.first}</span>
          </div>
        </div>
        {at && camp && <ReadyLine w={w} f={f} b={b} camp={camp} line={at.line} />}
        <div className="bc-ctrl" style={{ justifyContent: "space-between" }}>
          <span className="small" style={{ color: "var(--band-ink-2)" }}>
            <b style={{ color: "var(--band-ink)" }}>{ev?.name}</b> · {fmtDate(b.day, { dow: true })} · {ev?.venue}, {ev?.city}
            {b.limit || away ? <> · <b style={{ color: "var(--band-ink)" }}>{weightText(b)}{!b.limit && away ? `, ${away}` : ""}</b></> : null}
            {camp && !at ? ` · Preparation: ${prepText(campPrep(w, f, b))}` : ""}
          </span>
          {days <= 0 ? <Link to="/fightnight" className="btn primary sm">Fight night</Link> : <Link to={`/fight/${f.id}`} className="btn primary sm">Fight camp</Link>}
        </div>
      </section>
    );
  }
  if (offer && !home) {
    const opp = w.fighters[offer.opp];
    const msg = w.inbox.find((m) => m.ref === offer.id && m.needs);
    const yes = msg?.actions?.find((a) => a.id === "accept")?.label ?? "Accept";
    const no = msg?.actions?.find((a) => a.id === "decline")?.label ?? "Decline";
    return (
      <Panel title={offer.stay ? "New opponent" : offer.shortNotice ? "Short-notice call" : `${PROMOTIONS[offer.promo].short} fight offer`} hint={offer.expires <= w.day ? "answer today" : `answer by ${fmtDate(offer.expires)}`} className={offer.shortNotice ? "accent" : "gold"}>
        <FightOfferView w={w} o={offer} f={f} compact />
        {msg && picking !== offer.id && (
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn primary" onClick={() => { toast(answer(w, msg.id, "accept"), "good"); changed(); }}>{yes}</button>
            <button className="btn danger" onClick={() => setPicking(offer.id)}>{no}…</button>
            {canAsk(w, offer) && <button className="btn" onClick={() => setPicking(`ask:${offer.id}`)}>Ask for…</button>}
            <Link to={`/inbox/${msg.id}`} className="textlink">All the reasons</Link>
            <Link to={`/fighter/${opp.id}`} className="textlink">Scout {opp.surname}</Link>
          </div>
        )}
        {msg && picking === `ask:${offer.id}` && (
          <AskPicker
            w={w}
            o={offer}
            onCancel={() => setPicking(null)}
            onPick={(k) => {
              toast(answer(w, msg.id, `ask:${k}`));
              setPicking(null);
              changed();
            }}
          />
        )}
        {msg && picking === offer.id && (
          <DeclinePicker
            w={w}
            o={offer}
            onCancel={() => setPicking(null)}
            onPick={(r) => {
              toast(answer(w, msg.id, `decline:${r}`));
              setPicking(null);
              changed();
            }}
          />
        )}
      </Panel>
    );
  }
  const fc = w.career.fc[f.id];
  // An interim champion waits for a fight for the belts.
  const ps = f.promo ? w.promos[f.promo] : null;
  const champ = ps && ps.interim[f.div] === f.id && ps.champs[f.div] ? w.fighters[ps.champs[f.div]!] : null;
  const champOut = champ?.injury && champ.injury.until > w.day ? champ.injury.until : null;
  const waiting = champ
    ? `You hold the interim belt, and every fight is for it. ${champ.surname} ${champOut ? `is out until ${fmtDate(champOut)}: a long wait means an interim title defence first, then the unification.` : "is fit, so the next fight is the unification."}`
    : null;
  return (
    <Panel title="Next fight">
      <Empty title="No fight booked">
        {f.injury && f.injury.until > w.day ? (home ? "None until the injury heals." : `Injured until ${fmtDate(f.injury.until)}.`) : f.susp > w.day ? `${f.suspWhy ? "Suspended" : "Medically suspended"} until ${fmtDate(f.susp)}${f.suspWhy ? ` for ${f.suspWhy}` : ""}.` : offer ? `The ${PROMOTIONS[offer.promo].short} offer waits for your answer.` : waiting ?? (!f.promo ? "No contract: offers arrive at the start of each month." : fc?.asked ? "The matchmaker knows you want a fight." : "Offers come when the next cards are made.")}
      </Empty>
      {f.status === "active" && (rankLabel(w, f) === "C" || rankLabel(w, f) === "IC") && (
        <p className="small dim center">
          Champion's plan: {planLabel(f, planOf(w, f) ?? "usual")}
          {!planOf(w, f) && fc?.defPace ? ` (${fc.defPace} a year)` : ""} · <Link to={`/fighter/${f.id}`} className="textlink">Change</Link>
        </p>
      )}
      {!offer && !fc?.asked && f.promo && !(f.injury && f.injury.until > w.day) && f.susp <= w.day && (
        <div className="center" style={{ paddingBottom: 8 }}>
          <button className="btn" onClick={() => { toast(askForFight(w, f)); changed(); }}>Ask the matchmaker for a fight</button>
        </div>
      )}
    </Panel>
  );
}

/** `home`: with no fight booked, the card beside it gives the suspension (NextFightCard). */
export function ConditionPanel({ w, f, home }: { w: World; f: Fighter; home?: boolean }) {
  const limit = classLimit(f.promo, f.div);
  const over = Math.round((f.walk - limit) * 10) / 10;
  const wk = w.career.fc[f.id]?.week;
  const moved = wk?.from !== undefined ? Math.round(wk.fatigue) - wk.from : 0;
  const row = (k: string, v: number, kind?: "red" | "gold" | "info" | "warn", note?: string, chg = 0) => (
    <div>
      <div className="spread"><span className="label">{k}</span><span>{chg !== 0 && <span className="tiny dim" style={{ marginRight: 8 }}>{chg > 0 ? "+" : "−"}{Math.abs(chg)} over the week</span>}<b className="num" style={{ fontSize: 20 }}>{v}</b></span></div>
      <Bar v={v} kind={kind} thin />
      {note && <div className="tiny dim" style={{ marginTop: 3 }}>{note}</div>}
    </div>
  );
  return (
    <Panel title="Condition">
      <div className="stack" style={{ gap: 12 }}>
        {row("Fatigue", f.fatigue, f.fatigue > 70 ? "red" : f.fatigue > 55 ? "warn" : undefined, f.fatigue > 70 ? `${fatigueLabel(f.fatigue).text}: growth slows, injuries come` : f.fatigue > 55 ? "Tired: growth slows a little" : undefined, moved)}
        {row("Sharpness", f.sharp, "info")}
        {row("Morale", f.morale, "gold", (() => {
          const last = w.career.fc[f.id]?.moraleLog?.slice(-1)[0];
          return last ? `Last: ${last.d > 0 ? "+" : ""}${last.d}, ${last.why.charAt(0).toLowerCase()}${last.why.slice(1)}` : undefined;
        })())}
        <div className="spread small"><span className="label">Walking weight</span><b>{f.walk} lb <span className="dim">({over > 0 ? `${over} over` : over < 0 ? `${-over} under` : "on"} {limit})</span></b></div>
        {f.injury && f.injury.until > w.day && <InjuryCard w={w} f={f} />}
        {f.susp > w.day && !(home && !f.booked) && <div className="notice warn small">{f.suspWhy ? `Suspended for ${f.suspWhy}` : "Medical suspension"} until {fmtDate(f.susp)}</div>}
      </div>
    </Panel>
  );
}

/** Home in three bands: what needs you, your fight and your week, and what goes on around you. */
function FighterHome({ w, f }: { w: World; f: Fighter }) {
  if (!f) return <Empty title="No fighter">Start a new career from Settings.</Empty>;
  const fc = w.career.fc[f.id];
  const o = ovr(f.attrs);
  const rl = rankLabel(w, f);
  const r = f.amateur ? f.am : f.rec;
  const belt = heldBelt(w, f);
  const goat = goatRank(w, f);
  // Ranked at another weight too; the big number shows it when there's no rank at home.
  const others = otherRanks(w, f);
  const alt = !rl ? others[0] : undefined;
  const track = (fc?.progress ?? []).map((p) => p.ovr);
  return (
    <>
      <Band
        eyebrow={
          <>
            {rl === "C" ? <span className="tag gold">{isDoubleChamp(w, f) ? "Double champion" : "Champion"}</span> : rl === "IC" ? <span className="tag gold">Interim champion</span> : rl ? <span className="tag red">{rl}</span> : null}
            {p4pRank(w, f) && <span className="tag">#{p4pRank(w, f)} P4P</span>}
            <span>{DIVISIONS[f.div].name}</span>
            <span>{f.promo ? PROMOTIONS[f.promo].name : "Free agent"}</span>
            {others.map((x) => (
              <span key={x.div} className="also">
                {rl ? "Also" : "Ranked"} #{x.rank} at {DIVISIONS[x.div].name.toLowerCase()}
              </span>
            ))}
          </>
        }
        first={<>{f.nick && f.nickAt === "front" && <span style={{ color: "var(--band-ink-3)" }}>"{f.nick}"{nameLines(f).first ? " · " : ""}</span>}{nameLines(f).first ?? ""}{f.nick && f.nickAt !== "front" ? <span style={{ color: "var(--band-ink-3)" }}>{nameLines(f).first ? " · " : ""}"{f.nick}"</span> : null}</>}
        title={nameLines(f).last}
        word={f.surname}
        size="xs"
        right={
          <Mark
            gold={rl === "C"}
            label={rl === "C" ? `${PROMOTIONS[f.promo!].short} champion` : rl === "IC" ? "Interim champion" : rl ? `${DIVISIONS[f.div].name} rank` : alt ? `${DIVISIONS[alt.div].name} rank` : "Overall rating"}
            sub={belt ? reignLine(belt.reign, belt.interim) : `${legacyText(f.legacy ?? 0)}${goat ? ` · #${goat} all-time` : ""}`}
          >
            {rl === "C" ? "C" : rl || (alt ? `#${alt.rank}` : o)}
          </Mark>
        }
      >
        <div className="hfacts">
          <div>
            <b>{r.w}-{r.l}{r.d ? `-${r.d}` : ""}</b>
            <span>{f.amateur ? "Amateur record" : "Pro record"}</span>
            {!f.amateur && f.am.w + f.am.l + f.am.d > 0 && <small>Amateur {f.am.w}-{f.am.l}{f.am.d ? `-${f.am.d}` : ""}</small>}
          </div>
          {formOf(w, f, 1).length > 0 && <div><Form w={w} f={f} n={6} /><span>Form</span></div>}
          {/* The mark is the rating until there's a rank: said once, except on a phone, where the mark is left out. */}
          <div className={rl || alt ? "" : "said"}><b>{o}{track.length > 2 && <> <Spark points={track} w={72} h={18} color="#ea2e2c" /></>}</b><span>Overall</span></div>
          <div><b>{ageYears(f.birth, w.day)}</b><span>{primeText(f, w.day)}</span></div>
        </div>
      </Band>
      <div className="wrap page-body home">
        <NeedsYou w={w} needs={needsYou(w)} />
        <HomeNotes w={w} />
        <div className="grid">
          <div className="c8 stack">
            <NextFightCard w={w} f={f} home />
            <WeekCard w={w} f={f} />
          </div>
          <div className="c4 stack">
            <ConditionPanel w={w} f={f} home />
            <ChapterPanel w={w} f={f} home />
            <FollowPanel w={w} />
          </div>
        </div>
        <Around sum="Division, cards, news">
          <div className="c4"><DivisionTop w={w} f={f} /></div>
          <div className="c4"><ComingCards w={w} promos={f.promo ? [f.promo] : []} /></div>
          <div className="c4"><TopStories w={w} items={storiesFor(w)} /></div>
        </Around>
      </div>
    </>
  );
}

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

function ManagerHome({ w }: { w: World }) {
  const a = w.career.agency!;
  const clients = w.career.fighters.map((id) => w.fighters[id]).filter(Boolean);
  const nextFights = clients
    .map((f) => ({ f, b: f.booked ? w.bouts[f.booked] : undefined }))
    .filter((x): x is { f: Fighter; b: NonNullable<typeof x.b> } => !!x.b && x.b.status === "booked" && !x.b.pending)
    .sort((x, y) => x.b.day - y.b.day);
  const champs = clients.filter((f) => isChampion(w, f)).length;
  const ranked = clients.filter((f) => rankLabel(w, f)).length;
  const free = clients.filter((f) => f.status === "active" && !f.booked && !(f.injury && f.injury.until > w.day) && !w.career.fightOffers.some((o) => o.fighter === f.id && o.status === "open")).length;
  return (
    <>
      <Band size="xs" eyebrow="MMA management" title={a.name} sub={`${w.career.name} runs the stable. ${a.cut}% of purses, 20% of sponsorship.`}>
        <div className="hfacts">
          <div><b>{clients.length}</b><span>{clients.length === 1 ? "Client" : "Clients"}</span></div>
          <div><b>{champs}</b><span>{champs === 1 ? "Champion" : "Champions"}</span></div>
          <div><b>{ranked}</b><span>Ranked</span></div>
          <div><b>{Math.round(a.rep)}</b><span>Reputation</span></div>
        </div>
      </Band>
      <div className="wrap page-body home">
        <NeedsYou w={w} needs={needsYou(w)} />
        <HomeNotes w={w} />
        <div className="grid">
          <div className="c8 stack">
            <Panel title="The stable" hint={free ? `${free} fit and without a fight` : undefined} acts={<Link to="/scouting" className="btn sm">Sign fighters</Link>} flush>
              {clients.length === 0 ? (
                <Empty title="No clients">Sign fighters from Scouting.</Empty>
              ) : (
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead><tr><th>Fighter</th><th>Promotion</th><th className="r">Record</th><th className="c">Ovr</th><th>Form</th><th>Now</th></tr></thead>
                    <tbody>
                      {clients.map((f) => {
                        return (
                          <tr key={f.id} className="click" {...rowLink(() => go(`/fighter/${f.id}`))}>
                            <td><span className="row tight"><RankBadge w={w} f={f} /><FighterLink w={w} id={f.id} /></span><div className="tiny dim">{DIVISIONS[f.div].name}</div></td>
                            <td>{f.promo ? PROMOTIONS[f.promo].short : "Free agent"}</td>
                            <td className="r">{f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)}</td>
                            <td className="c"><Ovr v={ovr(f.attrs)} sm /></td>
                            <td><Form w={w} f={f} brief /></td>
                            <td className="small nowrap"><StateNow w={w} f={f} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
          <div className="c4 stack">
            {/* The clients' fights in date order. */}
            <Panel title="Next fights" acts={<Link to="/fight" className="textlink">Fights</Link>} flush>
              {nextFights.length === 0 ? (
                <Empty title="No fights booked">Fight offers for your clients arrive in the inbox.</Empty>
              ) : (
                nextFights.slice(0, 6).map(({ f, b }) => {
                  const t = ymd(b.day);
                  const opp = w.fighters[b.a === f.id ? b.b : b.a];
                  const ev = w.events[b.ev];
                  return (
                    <Link className="list-row" key={f.id} to={`/fight/${f.id}`}>
                      <div className="date"><b>{t.d}</b><span>{MONTHS[t.m]}</span></div>
                      <div style={{ minWidth: 0 }}>
                        <div className="disp up" style={{ fontSize: 17 }}>{f.surname} vs {opp?.surname}{billNo(w, b)}</div>
                        <div className="tiny dim">{ev?.name}{ev ? ` · ${ev.city}` : ""}</div>
                      </div>
                    </Link>
                  );
                })
              )}
            </Panel>
            <FollowPanel w={w} />
          </div>
        </div>
        <Around sum="Cards and news">
          <div className="c5"><ComingCards w={w} promos={[...new Set(clients.map((f) => f.promo).filter((p): p is NonNullable<typeof p> => !!p))]} /></div>
          <div className="c7"><TopStories w={w} items={storiesFor(w)} /></div>
        </Around>
      </div>
    </>
  );
}

export { fullName };

/** A new career: where to start. Later on: a nudge to keep a copy outside the browser. */
function HomeNotes({ w }: { w: World }) {
  const key = `mma.guide.${w.id}`;
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  // A fighter's first camp is guided step by step (career/guide.ts); an agency gets its list here.
  // The agency's guide (career/guide.ts) takes the place of the list while it runs.
  const guided = w.career.guide?.kind === "agency" && !w.career.guide.over;
  const fresh = w.career.mode === "manager" && w.day - w.start < 60 && !hidden && !guided;
  const remind = !fresh && w.day - w.start > 120 && w.day - (w.career.lastExport ?? w.start) > 240;
  if (fresh) {
    const hide = () => {
      try {
        localStorage.setItem(key, "1");
      } catch {
        /* private mode */
      }
      setHidden(true);
    };
    return (
      <div className="panel guide-card">
        <div className="panel-b">
          <div className="spread">
            <div className="label">Your first weeks</div>
            <button className="btn ghost sm" onClick={hide}>Hide</button>
          </div>
          <ol className="guide-steps">
            <li><Link to="/scouting">Scout and pitch fighters</Link>: an agency is its clients.</li>
            <li><Link to="/inbox">Read the inbox</Link>: offers and decisions wait there.</li>
            <li>When a fight is signed, <Link to="/fight">set the fight plan</Link>.</li>
            <li>Press Continue (or Ctrl+Space) to move the week on.</li>
          </ol>
          <Link to="/help" className="textlink">How to play: the whole game in one page</Link>
        </div>
      </div>
    );
  }
  if (!remind) return null;
  return (
    <div className="sn-strip calm export-nudge">
      <b>Back up</b>
      <span className="sn-why">This career hasn't been exported for a while. A copy outside the browser keeps it safe.</span>
      <button className="btn sm primary" onClick={() => { exportWorld(w); changed(); }}>Export now</button>
      <button className="btn ghost sm" onClick={() => { w.career.lastExport = w.day; changed(); }}>Later</button>
    </div>
  );
}
