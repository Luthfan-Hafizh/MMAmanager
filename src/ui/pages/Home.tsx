import { fmtDate, weeksText, ageYears, DOW, MONTHS, ymd } from "../../core/time";
import { SpotlightPanel } from "./Media";
import { styleNames } from "../../world/fightstyle";
import { money } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { countryOf } from "../../data/countries";
import { ovr } from "../../model/attributes";
import type { Fighter, News, World } from "../../model/types";
import { blocking, unread } from "../../career/inbox";
import { answer } from "../../career/actions";
import { askForFight } from "../../career/offers";
import { upcomingOf } from "../../world/calendar";
import { beltsOf, fullName, isChampion, otherRanks, p4pRank, rankLabel, rankNumber, recordText, nameLines } from "../../world/core";
import { billNo } from "../../world/stories";
import { changed, toast, useWorld } from "../../state/store";
import { Link, go } from "../router";
import { qualifyLine } from "../../world/championships";
import { cardStanding } from "../../world/amateur";
import { BalancedCols, Bar, Empty, FighterLink, Flag, Form, NEWS_KIND, Ovr, Panel, RankBadge, Spark, Tile, rowLink } from "../components";
import { Band, Mark } from "../art";
import { goatRank, legacyText } from "../../world/legacy";
import { prepText, campPrep } from "../../career/camp";
import { runwayMonths } from "../../career/money";
import { sponsorIncomeFor } from "../../career/sponsors";
import { primeText } from "../../world/development";
import { fatigueLabel, planName } from "../../career/training";
import { currentWeek } from "../../career/coachweek";
import { TECHNIQUES } from "../../data/techniques";
import { lazy, Suspense, useState } from "react";
import { Loading } from "../components";

const NextFighter = lazy(() => import("./NextFighter").then((m) => ({ default: m.NextFighter })));
import { AskPicker, DeclinePicker } from "../decline";
import { canAsk } from "../../career/snasks";
import { becomeManager, careerRecap } from "../../career/retire";
import { becomeCoach, protegeOptions } from "../../career/coach";
import { FightOfferView, InjuryCard } from "../advice";
import { heldBelt, isBeltFight, reignLine, stakeFor } from "../../world/belts";
import { exportWorld } from "../../state/persist";
import { ChapterPanel } from "../chapter";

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
          <div className="c6">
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
              <Link to="/legacy" className="textlink">Legacy and the Hall of Fame</Link>
            </Panel>
          </div>
          <div className="c6"><TopStories w={w} items={storiesFor(w)} /></div>
        </div>
      </div>
    </>
  );
}

/** The next fight as a broadcast graphic: red corner, blue corner, the countdown. */
export function NextFightCard({ w, f }: { w: World; f: Fighter }) {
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
        <div className="bc-ctrl" style={{ justifyContent: "space-between" }}>
          <span className="small" style={{ color: "var(--band-ink-2)" }}>
            <b style={{ color: "var(--band-ink)" }}>{ev?.name}</b> · {fmtDate(b.day, { dow: true })} · {ev?.venue}, {ev?.city}
            {w.career.fc[f.id]?.camp ? ` · Preparation: ${prepText(campPrep(w, f, b))}` : ""}
          </span>
          {days <= 0 ? <Link to="/fightnight" className="btn primary sm">Fight night</Link> : <Link to={`/fight/${f.id}`} className="btn primary sm">Fight camp</Link>}
        </div>
      </section>
    );
  }
  if (offer) {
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
        {f.injury && f.injury.until > w.day ? `Injured until ${fmtDate(f.injury.until)}.` : f.susp > w.day ? `${f.suspWhy ? "Suspended" : "Medically suspended"} until ${fmtDate(f.susp)}${f.suspWhy ? ` for ${f.suspWhy}` : ""}.` : waiting ?? (fc?.asked ? "The matchmaker knows you want a fight." : "Offers come when the next cards are made.")}
      </Empty>
      {!fc?.asked && f.promo && !(f.injury && f.injury.until > w.day) && f.susp <= w.day && (
        <div className="center" style={{ paddingBottom: 8 }}>
          <button className="btn" onClick={() => { toast(askForFight(w, f)); changed(); }}>Ask the matchmaker for a fight</button>
        </div>
      )}
    </Panel>
  );
}

export function ConditionPanel({ w, f }: { w: World; f: Fighter }) {
  const limit = DIVISIONS[f.div].limit;
  const over = f.walk - limit;
  const row = (k: string, v: number, kind?: "red" | "gold" | "info" | "warn", note?: string) => (
    <div>
      <div className="spread"><span className="label">{k}</span><b className="num" style={{ fontSize: 20 }}>{v}</b></div>
      <Bar v={v} kind={kind} thin />
      {note && <div className="tiny dim" style={{ marginTop: 3 }}>{note}</div>}
    </div>
  );
  return (
    <Panel title="Condition">
      <div className="stack" style={{ gap: 12 }}>
        {row("Fatigue", f.fatigue, f.fatigue > 70 ? "red" : f.fatigue > 55 ? "warn" : undefined, f.fatigue > 70 ? `${fatigueLabel(f.fatigue).text}: growth slows, injuries come` : f.fatigue > 55 ? "Tired: growth slows a little" : undefined)}
        {row("Sharpness", f.sharp, "info")}
        {row("Morale", f.morale, "gold")}
        <div className="spread small"><span className="label">Walking weight</span><b>{f.walk} lb <span className="dim">({over > 0 ? `${over} over` : "on"} {limit})</span></b></div>
        {f.injury && f.injury.until > w.day && <InjuryCard w={w} f={f} />}
        {f.susp > w.day && <div className="notice warn small">{f.suspWhy ? `Suspended for ${f.suspWhy}` : "Medical suspension"} until {fmtDate(f.susp)}</div>}
      </div>
    </Panel>
  );
}

export function TopStories({ w, items, title = "Top stories" }: { w: World; items: News[]; title?: string }) {
  return (
    <div className="stories">
      <h3>{title}</h3>
      {items.length === 0 && <p className="small" style={{ color: "var(--band-ink-3)" }}>Nothing yet.</p>}
      {items.map((n, i) => (
        <div key={n.id} className="story">
          <div className="no">{i + 1}</div>
          <div>
            <div className="k">{n.promo ? PROMOTIONS[n.promo].short : "MMA"} · {NEWS_KIND[n.kind] ?? n.kind} · {fmtDate(n.day, { year: false })}</div>
            <div className="t">{n.ev ? <Link to={`/event/${n.ev}`}>{n.text}</Link> : n.text}</div>
          </div>
        </div>
      ))}
      <div style={{ padding: "8px 0 12px" }}><Link to="/news" className="textlink">All news</Link></div>
    </div>
  );
}

/** An amateur's own circuit at their weight: where the championship places stand and who holds them. */
function AmateurScene({ w, f }: { w: World; f: Fighter }) {
  const list = f.promo ? w.amRanks?.[f.promo]?.[f.div] ?? [] : [];
  return (
    <Panel
      title={`${f.promo ? PROMOTIONS[f.promo].short : "Amateur"} ${DIVISIONS[f.div].name}`}
      hint="Amateur"
      acts={<Link to={`/amateur/rankings/${f.promo ?? ""}`} className="textlink">The amateur scene</Link>}
      flush
    >
      <p className="small am-home-q">{qualifyLine(w, f) ?? "A fight on the circuit puts you on its rankings: the top four go to its championship."}</p>
      {list.length > 0 && (
        <div className="rk-list">
          {list.slice(0, 8).map((id, i) => (
            <div key={id} className={`rk-item${w.fighters[id]?.ctrl ? " me" : ""}${i === 3 && list.length > 4 ? " cut" : ""}`}>
              <span className="n">{i + 1}</span>
              <FighterLink w={w} id={id} />
              {i === 3 && list.length > 4 ? <span className="tiny dim">Top four qualify</span> : <span />}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function storiesFor(w: World, n = 6): News[] {
  const mine = new Set(w.career.fighters);
  const score = (x: News) => (x.fighters?.some((id) => mine.has(id)) ? 3 : 0) + (x.promo === "ufc" ? 2 : x.promo === "pfl" ? 1 : 0) + (x.big ? 1 : 0) - (w.day - x.day) / 14;
  return w.news.slice(0, 120).filter((x) => score(x) > -1).sort((a, b) => score(b) - score(a)).slice(0, n);
}

function FighterHome({ w, f }: { w: World; f: Fighter }) {
  if (!f) return <Empty title="No fighter">Start a new career from Settings.</Empty>;
  const fc = w.career.fc[f.id];
  const o = ovr(f.attrs);
  const ps = f.promo ? w.promos[f.promo] : null;
  const champ = ps?.champs[f.div];
  const ranks = ps?.ranks[f.div] ?? [];
  const events = f.promo ? upcomingOf(w, f.promo, 4) : [];
  const age = ageYears(f.birth, w.day);
  const rl = rankLabel(w, f);
  const r = f.amateur ? f.am : f.rec;
  // Ranked at another weight too; the big number shows it when there's no rank at home.
  const others = otherRanks(w, f);
  const alt = !rl ? others[0] : undefined;
  return (
    <>
      <Band
        eyebrow={
          <>
            {rl === "C" ? <span className="tag gold">{beltsOf(w, f).length >= 2 ? "Double champion" : "Champion"}</span> : rl === "IC" ? <span className="tag gold">Interim champion</span> : rl ? <span className="tag red">{rl}</span> : null}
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
        size="sm"
        right={
          <Mark
            gold={rl === "C"}
            label={rl === "C" ? `${PROMOTIONS[f.promo!].short} champion` : rl === "IC" ? "Interim champion" : rl ? `${DIVISIONS[f.div].name} rank` : alt ? `${DIVISIONS[alt.div].name} rank` : "Overall rating"}
            sub={
              heldBelt(w, f) ? (
                <>
                  <div>{reignLine(heldBelt(w, f)!.reign, heldBelt(w, f)!.interim)}</div>
                  <div>Overall {o} · {legacyText(f.legacy ?? 0)}</div>
                </>
              ) : rl || alt ? (
                `Overall ${o} · ${legacyText(f.legacy ?? 0)}`
              ) : (
                `${legacyText(f.legacy ?? 0)}${goatRank(w, f) ? ` · #${goatRank(w, f)} all-time` : ""}`
              )
            }
          >
            {rl === "C" ? "C" : rl || (alt ? `#${alt.rank}` : o)}
          </Mark>
        }
      >
        <div className="factgrid">
          <div><div className="k">From</div><div className="v row tight" title={`${f.hometown}, ${countryOf(f.country).name}`}><Flag code={f.country} /> <span className="ellip">{f.hometown}, {countryOf(f.country).name}</span></div></div>
          <div><div className="k">Age</div><div className="v">{age} · {primeText(f, w.day).toLowerCase()}</div></div>
          <div><div className="k">Styles</div><div className="v v-lines">{styleNames(f).map((n, i) => <span key={i}>{n}</span>)}</div></div>
          <div><div className="k">Team</div><div className="v ellip">{w.gyms[f.gym]?.name}</div></div>
          <div><div className="k">Form</div><div className="v"><Form w={w} f={f} n={6} /></div></div>
          <div><div className="k">Overall</div><div className="v row tight">{o} <Spark points={(fc?.progress ?? []).map((p) => p.ovr)} w={90} h={20} color="#ea2e2c" /></div></div>
        </div>
        <div className="bignums">
          <div>
            <div className="n">{r.w}-{r.l}{r.d ? `-${r.d}` : ""}</div>
            <div className="k">{f.amateur ? "Amateur record" : "Pro record"}</div>
            {!f.amateur && f.am.w + f.am.l + f.am.d > 0 && <div className="k-sub">Amateur {f.am.w}-{f.am.l}{f.am.d ? `-${f.am.d}` : ""}</div>}
          </div>
          <div><div className="n">{r.koW}</div><div className="k">Wins by knockout</div></div>
          <div><div className="n">{r.subW}</div><div className="k">Wins by submission</div></div>
        </div>
      </Band>
      <div className="wrap page-body">
        <HomeNotes w={w} />
        <HomeCards w={w} />
        <BalancedCols
          left={
            <>
            <NextFightCard w={w} f={f} />
            <ChapterPanel w={w} f={f} />
            {/* The condition and the deal side by side at one height, the week under them: no hole beside a short panel. */}
            <div className="grid pair-grid">
              <div className="c6">
                <ConditionPanel w={w} f={f} />
              </div>
              <div className="c6">
                <Panel title="Deal" acts={<Link to="/contracts" className="textlink">Contracts</Link>}>
                  {f.contract && f.promo ? (
                    <dl className="kv">
                      <dt>Promotion</dt><dd>{PROMOTIONS[f.promo].short}</dd>
                      {PROMOTIONS[f.promo].tier !== "amateur" && (
                        <>
                          <dt>Fights left</dt><dd>{f.contract.left} of {f.contract.fights}</dd>
                          <dt>Purse</dt><dd>{money(f.contract.show)}{f.contract.win ? ` + ${money(f.contract.win)}` : " flat"}</dd>
                        </>
                      )}
                      <dt>Sponsors</dt><dd>{money(sponsorIncomeFor(w, f.id))}/mo</dd>
                      <dt>Runway</dt><dd className={w.career.money < 0 ? "bad" : ""}>{runwayMonths(w) > 60 ? "Years" : `${Math.max(0, Math.floor(runwayMonths(w)))} months`}</dd>
                    </dl>
                  ) : (
                    <Empty title="No contract">Offers arrive at the start of each month.</Empty>
                  )}
                </Panel>
              </div>
              <div className="c12">
                <Panel title="This week" acts={<Link to="/training" className="textlink">Training</Link>}>
                  {fc && (
                    <div className="small">
                      <p>
                        <b>{planName(currentWeek(w, f, fc.plan))}</b> at {["light", "normal", "hard"][currentWeek(w, f, fc.plan).intensity]} intensity{fc.plan.custom ? "" : ", built by the coach"}{fc.dayJob ? ", around a day job" : ""}.{fc.plan.drill ? ` Drilling the ${TECHNIQUES[fc.plan.drill].name.toLowerCase()}.` : ""}
                      </p>
                      {fc.week && <p className="muted">Last week: +{Object.values(fc.week.growth).reduce((a, b) => a + (b ?? 0), 0).toFixed(2)} attribute points, fatigue {Math.round(fc.week.fatigue)}.{fc.week.injury ? ` Injury: ${fc.week.injury}.` : ""}</p>}
                    </div>
                  )}
                </Panel>
              </div>
            </div>
            <Panel title="Inbox" acts={<Link to="/inbox" className="textlink">All messages</Link>} flush>
              {w.inbox.filter((m) => !m.past).slice(0, 5).map((m) => (
                <div key={m.id} className="list-row" onClick={() => go(`/inbox/${m.id}`)} style={{ cursor: "pointer" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="ellip" style={{ fontWeight: m.read ? 500 : 800 }}>{m.subject}</div>
                    <div className="tiny dim">{m.from} · {fmtDate(m.day)}</div>
                  </div>
                  {m.needs && !m.done && <span className="badge gold">Decide</span>}
                </div>
              ))}
            </Panel>
            </>
          }
          right={
            <>
            {f.status === "active" && <SpotlightPanel w={w} f={f} />}
            {f.amateur && f.status === "active" && <AmateurScene w={w} f={f} />}
            {ps && f.promo && PROMOTIONS[f.promo].rankSize > 0 && (
              <Panel title={`${PROMOTIONS[f.promo].short} ${DIVISIONS[f.div].name}`} acts={<Link to={`/rankings/${f.promo}`} className="textlink">Rankings</Link>} flush>
                <div className="rk-list">
                  {champ && (
                    <div className={`rk-item${w.fighters[champ]?.ctrl ? " me" : ""}`}><span className="rank c">C</span><FighterLink w={w} id={champ} /><span className="tiny dim">{w.fighters[champ] ? recordText(w.fighters[champ]) : ""}</span></div>
                  )}
                  {ranks.slice(0, 10).map((id, i) => (
                    <div key={id} className={`rk-item${w.fighters[id]?.ctrl ? " me" : ""}`}>{ps.interim[f.div] === id ? <span className="rank ic">IC</span> : <span className="n">{rankNumber(ranks, ps.interim[f.div] ?? null, i)}</span>}<FighterLink w={w} id={id} /></div>
                  ))}
                </div>
              </Panel>
            )}
            <TopStories w={w} items={storiesFor(w)} />
            </>
          }
          float={
            <Panel title="Coming up" flush>
              {events.map((e) => {
                const t = ymd(e.day);
                return (
                  <div className="list-row" key={e.id} onClick={() => go(`/event/${e.id}`)} style={{ cursor: "pointer" }}>
                    <div className="date"><b>{t.d}</b><span>{MONTHS[t.m]}</span></div>
                    <div style={{ minWidth: 0 }}>
                      <div className="disp up" style={{ fontSize: 17 }}>{e.name}</div>
                      <div className="tiny dim">{DOW[t.dow]} · {e.city}</div>
                    </div>
                  </div>
                );
              })}
            </Panel>
          }
        />
      </div>
    </>
  );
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
  return (
    <>
      <Band size="sm" eyebrow="MMA management" title={a.name} sub={`${w.career.name} runs the stable. ${a.cut}% of purses, 20% of sponsorship.`}>
        <div className="bignums">
          <div><div className="n">{clients.length}</div><div className="k">Clients</div></div>
          <div><div className="n">{champs}</div><div className="k">Champions</div></div>
          <div><div className="n">{ranked}</div><div className="k">Ranked</div></div>
          <div><div className="n">{Math.round(a.rep)}</div><div className="k">Reputation</div></div>
        </div>
      </Band>
      <div className="wrap page-body">
        <HomeNotes w={w} />
        <HomeCards w={w} />
        <div className="grid">
          <div className="c8 stack">
            <section className="sec">
              <div className="sec-h"><h2>The stable</h2><div className="acts"><Link to="/scouting" className="btn primary sm">Sign fighters</Link></div></div>
              <div className="panel">
                {clients.length === 0 ? (
                  <Empty title="No clients">Sign fighters from Scouting.</Empty>
                ) : (
                  <table className="tbl">
                    <thead><tr><th>Fighter</th><th>Promotion</th><th className="r">Record</th><th className="c">Ovr</th><th>Form</th><th>Next</th></tr></thead>
                    <tbody>
                      {clients.map((f) => {
                        const b = f.booked ? w.bouts[f.booked] : null;
                        const offer = w.career.fightOffers.find((o) => o.fighter === f.id && o.status === "open");
                        return (
                          <tr key={f.id} className="click" {...rowLink(() => go(`/fighter/${f.id}`))}>
                            <td><span className="row tight"><RankBadge w={w} f={f} /><FighterLink w={w} id={f.id} /></span><div className="tiny dim">{DIVISIONS[f.div].name}</div></td>
                            <td>{f.promo ? PROMOTIONS[f.promo].short : "Free agent"}</td>
                            <td className="r">{f.amateur ? `${f.am.w}-${f.am.l} am` : recordText(f)}</td>
                            <td className="c"><Ovr v={ovr(f.attrs)} sm /></td>
                            <td><Form w={w} f={f} /></td>
                            <td className="small">{b && !b.pending ? <>vs <b>{w.fighters[b.a === f.id ? b.b : b.a].surname}</b>, {weeksText(b.day - w.day)}</> : offer ? <span className="badge gold">Offer</span> : f.injury && f.injury.until > w.day ? <span className="badge bad">Injured</span> : <span className="dim">-</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
            <Panel title="Inbox" acts={<Link to="/inbox" className="textlink">All messages</Link>} flush>
              {w.inbox.filter((m) => !m.past).slice(0, 6).map((m) => (
                <div key={m.id} className="list-row" onClick={() => go(`/inbox/${m.id}`)} style={{ cursor: "pointer" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="ellip" style={{ fontWeight: m.read ? 500 : 800 }}>{m.subject}</div>
                    <div className="tiny dim">{m.from} · {fmtDate(m.day)}</div>
                  </div>
                  {m.needs && !m.done && <span className="badge gold">Decide</span>}
                </div>
              ))}
            </Panel>
          </div>
          <div className="c4 stack">
            {/* The clients' fights in date order: the side column carries what is coming, not only the news. */}
            <Panel title="Next fights" acts={<Link to="/fight" className="textlink">Fights</Link>} flush>
              {nextFights.length === 0 ? (
                <Empty title="No fights booked">Fight offers for your clients arrive in the inbox.</Empty>
              ) : (
                nextFights.map(({ f, b }) => {
                  const t = ymd(b.day);
                  const opp = w.fighters[b.a === f.id ? b.b : b.a];
                  const ev = w.events[b.ev];
                  return (
                    <div className="list-row" key={f.id} onClick={() => go(`/fight/${f.id}`)} style={{ cursor: "pointer" }}>
                      <div className="date"><b>{t.d}</b><span>{MONTHS[t.m]}</span></div>
                      <div style={{ minWidth: 0 }}>
                        <div className="disp up" style={{ fontSize: 17 }}>{f.surname} vs {opp?.surname}{billNo(w, b)}</div>
                        <div className="tiny dim">{ev?.name}{ev ? ` · ${ev.city}` : ""}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </Panel>
            <TopStories w={w} items={storiesFor(w, 7)} />
          </div>
        </div>
      </div>
    </>
  );
}

export { fullName };

/**
 * What wants doing, as cards a click from where it gets done: the decisions waiting, the
 * training week or the camp, the body, the money, the mail. Each one a number first.
 */
function HomeCards({ w }: { w: World }) {
  const decisions = blocking(w);
  const mail = Math.max(0, unread(w) - decisions.length);
  const runway = runwayMonths(w);
  const cards: JSX.Element[] = [];
  if (decisions.length > 0) {
    cards.push(<Tile key="dec" k="Decisions" v={decisions.length} tone="red" s={decisions[0].subject} to={`/inbox/${decisions[0].id}`} title="Answer it before the week moves on" />);
  }
  if (w.career.mode === "manager") {
    const clients = w.career.fighters.map((id) => w.fighters[id]).filter(Boolean);
    const free = clients.filter((f) => f.status === "active" && !f.booked && !(f.injury && f.injury.until > w.day));
    const hurt = clients.filter((f) => f.injury && f.injury.until > w.day);
    cards.push(<Tile key="free" k="Without a fight" v={free.length} tone={free.length ? "warn" : "good"} s={free.length ? free.slice(0, 3).map((f) => f.surname).join(", ") : "every fit client is booked"} to="/fight" />);
    if (hurt.length) cards.push(<Tile key="hurt" k="Injured" v={hurt.length} tone="bad" s={hurt.slice(0, 3).map((f) => f.surname).join(", ")} to="/fight" />);
  } else {
    const f = w.fighters[w.career.fighters[0]];
    const fc = f ? w.career.fc[f.id] : undefined;
    if (f && fc) {
      const b = f.booked ? w.bouts[f.booked] : undefined;
      const camp = fc.camp && b && fc.camp.bout === b.id && w.day >= fc.camp.start ? fc.camp : undefined;
      const wk = camp ? Math.min(camp.weeks, Math.floor((w.day - camp.start) / 7) + 1) : 0;
      const tw = currentWeek(w, f, fc.plan);
      cards.push(
        camp ? (
          <Tile key="tr" k="Fight camp" v={`Week ${wk} of ${camp.weeks}`} s={`${planName(tw)}, ${["light", "normal", "hard"][tw.intensity]}`} to="/training" />
        ) : (
          <Tile key="tr" k="Training" v={planName(tw)} s={`${["light", "normal", "hard"][tw.intensity]} intensity${fc.week ? ` · +${Object.values(fc.week.growth).reduce((a, x) => a + (x ?? 0), 0).toFixed(2)} last week` : ""}`} to="/training" />
        ),
      );
      cards.push(<Tile key="fat" k="Fatigue" v={Math.round(f.fatigue)} tone={f.fatigue > 70 ? "bad" : f.fatigue > 55 ? "warn" : "good"} s={f.fatigue > 70 ? "ease off: injuries come" : f.fatigue > 55 ? "tired: growth slows" : `sharp ${Math.round(f.sharp)} · morale ${Math.round(f.morale)}`} to="/training" />);
    }
  }
  cards.push(<Tile key="bank" k="Bank" v={money(w.career.money)} tone={w.career.money < 0 ? "bad" : runway < 3 ? "warn" : undefined} s={runway > 60 ? "years of living costs" : `${Math.max(0, Math.floor(runway))} months of living costs`} to="/finances" />);
  cards.push(<Tile key="mail" k="Inbox" v={mail ? `${mail} new` : "Read"} s={mail ? "messages, news, offers" : "nothing new"} to="/inbox" />);
  return <div className="tiles home-cards" aria-label="What wants doing">{cards}</div>;
}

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
  const fresh = w.day - w.start < 60 && !hidden;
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
    const manager = w.career.mode === "manager";
    return (
      <div className="panel guide-card">
        <div className="panel-b">
          <div className="spread">
            <div className="label">Your first weeks</div>
            <button className="btn ghost sm" onClick={hide}>Hide</button>
          </div>
          <ol className="guide-steps">
            {manager ? (
              <li><Link to="/scouting">Scout and pitch fighters</Link>: an agency is its clients.</li>
            ) : (
              <li><Link to="/training">Look over the training week</Link>: agree a focus with the coach, the intensity, a technique to drill.</li>
            )}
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
