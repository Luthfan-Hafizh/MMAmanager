// What Today is made of under its stage (ui/today.tsx): who waits for you, what's new since the last
// Continue, your week, the division, the cards coming up and the stories. What waits is worked out in career/waiting.ts and the team's
// week in career/teamweek.ts; this is how they read.

import { lowerStart, whole } from "../core/util";
import { useEffect, useRef, type CSSProperties } from "react";
import type { Bout, Fighter, News, SessionId, World } from "../model/types";
import { DOW, fmtDate, MONTHS, nextDow, ymd } from "../core/time";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, brandOn } from "../data/promotions";
import { TECHNIQUES } from "../data/techniques";
import { invitations, type Need } from "../career/waiting";
import { currentWeek } from "../career/coachweek";
import { INTENSITY_NAMES, planName, planPreview, riskLabel, SESSIONS, SLOT_NAMES } from "../career/training";
import { JOBS, jobOf, lostSlots } from "../career/grind";
import { wordsFor } from "../career/clientwords";
import { teamWeek } from "../career/teamweek";
import { rankLabel, rankNumber, signedFight } from "../world/core";
import { amPlace } from "../world/amateur";
import { upcomingOf } from "../world/calendar";
import { qualifyLine } from "../world/championships";
import { useStore } from "../state/store";
import { openScenes } from "../story/engine";
import { continueOn } from "./continue";
import { Link, useVisit } from "./router";
import { FighterLink, NEWS_KIND, Panel } from "./components";
import { guideNow } from "../career/guide";
import { skipGuide } from "./guide";
import { NeedBeat } from "./beat";
import { TalkBeat } from "./pages/Talk";
import { dayLine } from "./today";
import { onSeries } from "../world/oneseries";
import { sinceItems } from "../career/since";
import { TopicDot } from "./topics";

// ---------- who waits for you ----------

/** A phone, or a window too short for the whole page: fewer are shown at first. */
const small = () => typeof window !== "undefined" && (window.innerWidth <= 640 || window.innerHeight < 700);

/** Where the days go next when nothing waits. */
function nextLine(w: World): string {
  const monday = nextDow(w.day + 1, 0);
  const b = w.career.fighters
    .map((id) => w.bouts[w.fighters[id]?.booked ?? ""])
    .filter((x): x is Bout => !!x && x.status === "booked" && !x.pending)
    .sort((x, y) => x.day - y.day)[0];
  if (b && b.day <= monday) return `Next comes the fight, on ${fmtDate(b.day, { dow: true, year: false })}.`;
  return `Next comes the week's training, on ${fmtDate(monday, { dow: true, year: false })}.`;
}

/** Who would like a word (story/engine.ts). */
export const talksWaiting = (w: World) => openScenes(w).filter((s) => s.until !== undefined && !s.done);

/**
 * Everybody who waits for you, the most pressing first: what needs an answer (career/waiting.ts),
 * then who would like a word, then the offers that can be left alone. Nobody: where the days go
 * next and Continue, with the open offers under it.
 */
export function Waiting({ w, needs }: { w: World; needs: Need[] }) {
  const busy = useStore((s) => s.busy);
  const [all, setAll] = useVisit("home.needs", false);
  const talks = talksWaiting(w);
  const listed = new Set(needs.map((n) => n.msg?.id));
  const mail = w.inbox.filter((m) => !m.read && !m.past && !listed.has(m.id)).length;
  const post = <Link to="/inbox" className="textlink">{mail > 0 ? `${mail} unread ${mail === 1 ? "message" : "messages"}` : "All messages"}</Link>;
  // The guided first camp, while the days have to pass before its next step.
  const guide = guideNow(w);
  const open = invitations(w);
  const total = needs.length + talks.length + open.length;
  if (total === open.length)
    return (
      <Panel title="For you" jump="For you" acts={post} keep className="needs-you clear">
        <div className="nobody">
          {guide && <p className="small dim">{w.career.guide?.kind === "agency" ? "Guided first weeks" : w.career.guide?.kind === "owner" ? "Guided first card" : "Guided first camp"} · {guide.n} of {guide.of}</p>}
          <h4>{guide ? guide.title : "Nobody needs you today"}</h4>
          <p>{guide ? guide.say : nextLine(w)}</p>
          <div className="row">
            <button className="btn primary" data-snd="continue" onClick={() => void continueOn()} disabled={!!busy}>Continue</button>
            {guide && <button className="textlink" onClick={() => skipGuide(w)}>Skip the guide</button>}
            <Link to="/talk" className="textlink">Talk to somebody</Link>
          </div>
        </div>
        {open.map((n) => <NeedBeat key={n.key} w={w} n={n} first={false} />)}
      </Panel>
    );
  const first = small() ? 2 : 3;
  // One over the limit shows in full: a button to see one more takes the room it would.
  const cut = all || total <= first + 1 ? total : first;
  const shown = needs.slice(0, cut);
  const rest = talks.slice(0, Math.max(0, cut - shown.length));
  const last = open.slice(0, Math.max(0, cut - shown.length - rest.length));
  return (
    <Panel title="For you" jump="For you" hint={dayLine(needs.length, talks.length, open.length)} acts={post} keep className="needs-you">
      {shown.map((n, i) => <NeedBeat key={n.key} w={w} n={n} first={!i} />)}
      {rest.map((s, i) => <TalkBeat key={s.id} w={w} s={s} quiet={shown.length + i > 0} />)}
      {last.map((n) => <NeedBeat key={n.key} w={w} n={n} first={false} />)}
      {cut < total && <button className="btn needs-more" onClick={() => setAll(true)}>Show {total - cut} more</button>}
    </Panel>
  );
}

// ---------- your week ----------

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

/** A session's name where there's room for one word. */
const CELL: Partial<Record<SessionId, string>> = { sparring: "Spar", drilling: "Drills", conditioning: "Cardio", muaythai: "Muay Thai", kickboxing: "Kicks", film: "Film", strength: "Strength" };

/** The ten sessions of a week, two a day, each with the colour it has on the training page. */
export function WeekCells({ week, off, today }: { week: readonly SessionId[]; off?: readonly number[]; /** The day of the week it is, 0 Monday. */ today?: number }) {
  return (
    <ol className="wk" aria-label="The week's sessions">
      {DAYS.map((d, i) => (
        <li key={d} className={today === i ? "now" : undefined}>
          <b>{d}</b>
          {[i * 2, i * 2 + 1].map((k) => {
            const s = SESSIONS[week[k]] ?? SESSIONS.rest;
            const job = off?.includes(k);
            return (
              <span key={k} className={job || s.id === "rest" ? "rest" : undefined} style={{ "--c": job || s.id === "rest" ? "var(--line-2)" : s.color } as CSSProperties} title={`${SLOT_NAMES[k]}: ${job ? "the day job" : s.name}`}>
                {job ? "Job" : CELL[s.id] ?? s.name}
              </span>
            );
          })}
        </li>
      ))}
    </ol>
  );
}

const how = (i: 0 | 1 | 2) => INTENSITY_NAMES[i].toLowerCase();

/** What each of the team made of the week that ran: Training has them all, Today the ones worth a look. */
export function TeamLines({ w, f, max }: { w: World; f: Fighter; max?: number }) {
  const say = wordsFor(w, f);
  const all = teamWeek(w, f);
  const list = max === undefined ? all : [...all].sort((a, b) => Number(!b.tone === false) - Number(!a.tone === false)).slice(0, max);
  if (!list.length) return null;
  return (
    <ul className="tw" aria-label="What the team did">
      {list.map((t) => (
        <li key={t.role} className={t.tone ? `is-${t.tone}` : undefined}>
          <div><b>{t.name}</b>{!t.name.toLowerCase().endsWith(t.job.toLowerCase()) && <span>{t.job}</span>}</div>
          <p>{say(t.line)}</p>
        </li>
      ))}
    </ul>
  );
}

/** The week in one card: the ten sessions the coach has set, and what they leave in the body. */
export function WeekCard({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  if (!fc) return null;
  const path = w.career.fighters.length > 1 ? `/training/${f.id}` : "/training";
  const next = currentWeek(w, f, fc.plan);
  const monday = nextDow(w.day + 1, 0);
  const lost = lostSlots(w, f);
  const job = jobOf(fc);
  const ran = fc.week?.ran ? fc.week : undefined;
  const around = job !== "none" ? `, around the ${JOBS[job].short}` : "";
  const name = ran?.name ?? planName(next);
  const change = !!ran && (planName(next) !== name || (ran.i !== undefined && next.intensity !== ran.i));
  const p = planPreview(w, f, next);
  const risk = riskLabel(p.risk);
  return (
    <Panel title="This week" hint={`${name}${ran ? (ran.i !== undefined ? `, ${how(ran.i)}` : "") : `, ${how(next.intensity)}`}${around}`} acts={<Link to={path} className="textlink">Change it</Link>}>
      <WeekCells week={ran ? ran.ran! : next.week} off={ran ? lost.filter((k) => ran.ran![k] === "rest") : lost} today={ran ? ymd(w.day).dow : undefined} />
      <p className="wk-sum">
        <span>Fatigue {Math.round(f.fatigue)} now, <b>{Math.round(p.fatigue)}</b> after {fmtDate(monday, { dow: true, year: false })}</span>
        <span className={risk.tone === "bad" ? "bad" : undefined}>Injury risk {(p.risk * 100).toFixed(1)}%</span>
      </p>
      {ran?.injury && <p className="wk-n bad">Hurt in training: {lowerStart(ran.injury)}</p>}
      {fc.plan.drill && <p className="wk-n">Drilling the {lowerStart(TECHNIQUES[fc.plan.drill].name)}</p>}
      {change && <p className="wk-n">From {fmtDate(monday, { dow: true, year: false })}: <b>{planName(next).toLowerCase()}</b>, {how(next.intensity)}</p>}
      {!ran && <p className="wk-n">The first week runs on {fmtDate(monday, { dow: true, year: false })}. The coach builds it; the focus and the intensity are yours to set.</p>}
      <TeamLines w={w} f={f} max={2} />
    </Panel>
  );
}

// ---------- while the days passed ----------

/** What's new since the last Continue (career/since.ts); once it has been on the screen the next one starts afresh. */
export function SincePanel({ w }: { w: World }) {
  const got = sinceItems(w);
  const since = w.career.since;
  const read = useRef(since);
  useEffect(() => {
    read.current = since;
    return () => {
      if (read.current) read.current.seen = true;
    };
  }, [since]);
  if (!got || !got.items.length) return null;
  const shown = got.items.slice(0, 7);
  const more = got.items.length - shown.length;
  return (
    <Panel title={`Since ${fmtDate(got.from, { dow: true, year: false })}`} jump="What's new" acts={<Link to="/inbox" className="textlink">Messages</Link>}>
      <ul className="since">
        {shown.map((x) => {
          const row = <><TopicDot topic={x.topic} /><span><b className={x.tone}>{x.text}</b>{x.note && <small>{x.note}</small>}</span></>;
          return <li key={x.key}>{x.to ? <Link to={x.to}>{row}</Link> : <div>{row}</div>}</li>;
        })}
      </ul>
      {more > 0 && <p className="small dim since-m">And {more} more in the messages.</p>}
    </Panel>
  );
}

// ---------- around you ----------

interface Rung { id: string; at: string; belt?: "c" | "ic"; note?: string; cut?: boolean; far?: boolean }

/** A division as a ladder: the belt on top, your own rung marked. */
function Ladder({ w, rungs, me }: { w: World; rungs: Rung[]; me: string }) {
  return (
    <ol className="lad">
      {rungs.map((r) => (
        <li key={r.id} className={[r.id === me ? "me" : "", r.cut ? "cut" : "", r.far ? "far" : "", r.belt ? `is-${r.belt}` : ""].filter(Boolean).join(" ") || undefined}>
          <b>{r.at}</b>
          <FighterLink w={w} id={r.id} />
          {r.note && <span>{r.note}</span>}
        </li>
      ))}
    </ol>
  );
}

/** The division's champion and its top five, with your own place under them when it's further down. */
export function DivisionTop({ w, f }: { w: World; f: Fighter }) {
  const own = f.promo && PROMOTIONS[f.promo].rankSize > 0 ? f.promo : null;
  if (f.amateur) {
    const list = f.promo ? w.amRanks?.[f.promo]?.[f.div] ?? [] : [];
    const me = list.indexOf(f.id);
    const at = (id: string) => String(amPlace(w, f.promo!, f.div, id) ?? "–");
    return (
      <Panel title={DIVISIONS[f.div].name} hint={`${f.promo ? PROMOTIONS[f.promo].short : ""} amateurs`} acts={<Link to={`/amateur/rankings/${f.promo ?? ""}`} className="textlink">Rankings</Link>}>
        <p className="lad-q">{qualifyLine(w, f) ?? "A fight on the circuit puts you on its rankings: the top four go to its championship."}</p>
        {list.length > 0 && (
          <Ladder
            w={w}
            me={f.id}
            rungs={[
              ...list.slice(0, 5).map((id, i): Rung => ({ id, at: at(id), belt: at(id) === "C" ? "c" : undefined, cut: i === 3 && list.length > 4, note: i === 3 && list.length > 4 ? "Top four qualify" : undefined })),
              ...(me >= 5 ? [{ id: f.id, at: at(f.id), far: true }] : []),
            ]}
          />
        )}
      </Panel>
    );
  }
  // Nobody is ranked in a small promotion: the UFC's division is where the road leads.
  const promo = own ?? "ufc";
  const ps = w.promos[promo];
  if (!ps) return null;
  const champ = ps.champs[f.div];
  const ic = ps.interim[f.div] ?? null;
  const ranks = ps.ranks[f.div] ?? [];
  const me = ranks.indexOf(f.id);
  const ours = own && w.promos[own] ? rankLabel(w, f) : null;
  return (
    <Panel title={DIVISIONS[f.div].name} hint={PROMOTIONS[promo].short} acts={<Link to={`/rankings/${promo}`} className="textlink">Rankings</Link>}>
      <Ladder
        w={w}
        me={f.id}
        rungs={[
          ...(champ ? [{ id: champ, at: "C", belt: "c" as const }] : []),
          ...ranks.slice(0, 5).map((id, i): Rung => (ic === id ? { id, at: "IC", belt: "ic" } : { id, at: String(rankNumber(ranks, ic, i)) })),
          ...(me >= 5 ? [{ id: f.id, at: String(rankNumber(ranks, ic, me)), far: true }] : []),
          ...(me < 0 && champ !== f.id && !ours ? [{ id: f.id, at: "–", far: true, note: own ? "Not ranked yet" : `In ${f.promo ? PROMOTIONS[f.promo].short : "no promotion"}` }] : []),
        ]}
      />
    </Panel>
  );
}

/** The next cards: your promotion's, and the UFC's between them. `wide`: in the main column, two abreast. */
export function ComingCards({ w, promos, wide }: { w: World; promos: string[]; wide?: boolean }) {
  const seen = new Set<string>();
  const ours = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f);
  const list = [...new Set([...promos, "ufc"])]
    // At ONE, the series your fighters are on: Friday Fights every week would push everything else off.
    .flatMap((p) => upcomingOf(w, p as never).filter((e) => !e.series || ours.some((f) => f.promo === e.promo && onSeries(w, f, e))).slice(0, 4))
    .filter((e) => !seen.has(e.id) && seen.add(e.id))
    .sort((a, b) => a.day - b.day)
    .slice(0, wide ? 6 : 5);
  const mine = new Set(w.career.fighters.map((id) => (w.fighters[id] ? signedFight(w, w.fighters[id])?.ev : undefined)).filter(Boolean));
  return (
    <Panel title="Coming cards" acts={<Link to="/events" className="textlink">Events</Link>}>
      {list.length === 0 && <p className="small dim">No cards announced yet.</p>}
      <div className={wide ? "cards-2" : undefined}>
      {list.map((e) => {
        const t = ymd(e.day);
        // "UFC Fight Night: Royval vs. Taira": the fight leads, the series goes with the place.
        const cut = e.name.indexOf(": ");
        const series = cut > 0 ? e.name.slice(0, cut) : null;
        return (
          <Link className={`list-row${mine.has(e.id) ? " mine" : ""}`} key={e.id} to={`/event/${e.id}`}>
            <div className="date"><b>{t.d}</b><span>{MONTHS[t.m]}</span></div>
            <div style={{ minWidth: 0 }}>
              <b className="card-n ellip" title={e.name}>{series ? e.name.slice(cut + 2) : e.name}</b>
              <div className="small dim ellip">{[series, DOW[t.dow], e.city, mine.has(e.id) ? "your card" : null].filter(Boolean).join(" · ")}</div>
            </div>
          </Link>
        );
      })}
      </div>
    </Panel>
  );
}

/** The stories worth a look first: your own, the big shows', the newest. */
export function storiesFor(w: World, n = 5): News[] {
  const mine = new Set(w.career.fighters);
  const score = (x: News) => (x.fighters?.some((id) => mine.has(id)) ? 3 : 0) + (x.promo === "ufc" ? 2 : x.promo === "pfl" ? 1 : 0) + (x.big ? 1 : 0) - (w.day - x.day) / 14;
  return w.news.slice(0, 120).filter((x) => score(x) > -1).sort((a, b) => score(b) - score(a)).slice(0, n);
}

const storyKind = (n: News) => `${n.promo ? brandOn(n.promo, n.day).short : "MMA"}, ${(NEWS_KIND[n.kind] ?? n.kind).toLowerCase()}`;

/** The day's stories as a front page: the first one large, the rest under it. `narrow`: beside the page, in one column. */
export function TopStories({ w, items, title = "The talk of the sport", narrow }: { w: World; items: News[]; title?: string; narrow?: boolean }) {
  const text = (n: News) => (n.ev && w.events[n.ev] ? <Link to={`/event/${n.ev}`}>{whole(n.text)}</Link> : whole(n.text));
  const [lead, ...rest] = items;
  return (
    <Panel title={title} jump="Stories" acts={<Link to="/news" className="textlink">All news</Link>}>
      {!lead && <p className="small dim">Nothing yet.</p>}
      {lead && (
        <div className={`front${narrow ? " narrow" : ""}`}>
          <article className="lead">
            <p className="kick"><b>{storyKind(lead)}</b> {fmtDate(lead.day, { year: false })}</p>
            <h4>{text(lead)}</h4>
          </article>
          {rest.map((n) => (
            <article key={n.id}>
              <p className="kick"><b>{storyKind(n)}</b> {fmtDate(n.day, { year: false })}</p>
              <p>{text(n)}</p>
            </article>
          ))}
        </div>
      )}
    </Panel>
  );
}
