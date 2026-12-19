// Home's three bands (roadmap item 44): what needs you, your fight and your week, and what goes on
// around you. What waits is worked out in career/waiting.ts and the team's week in
// career/teamweek.ts; this is how they read.

import { useState, type ReactNode } from "react";
import type { Bout, Camp, Fighter, News, SessionId, World } from "../model/types";
import { DOW, fmtDate, MONTHS, nextDow, ymd } from "../core/time";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import { TECHNIQUES } from "../data/techniques";
import { deadlineText, type Need } from "../career/waiting";
import { readiness, PHASE_NAMES, type CampLine } from "../career/campline";
import { prepText } from "../career/camp";
import { currentWeek } from "../career/coachweek";
import { INTENSITY_NAMES, planName, SESSIONS, SLOT_NAMES } from "../career/training";
import { JOBS, jobOf, lostSlots } from "../career/grind";
import { teamWeek } from "../career/teamweek";
import { rankLabel, rankNumber, signedFight } from "../world/core";
import { amPlace } from "../world/amateur";
import { upcomingOf } from "../world/calendar";
import { qualifyLine } from "../world/championships";
import { useStore } from "../state/store";
import { fixWarning } from "./camptimeline";
import { continueOn } from "./continue";
import { go, Link } from "./router";
import { FighterLink, NEWS_KIND, Panel } from "./components";
import { Icons } from "./icons";
import { MSG_ICON } from "./messages";
import { guideNow } from "../career/guide";
import { showGuide, skipGuide } from "./guide";

// ---------- what needs you ----------

const NEED_ICON: Record<Need["kind"], () => JSX.Element> = { guide: Icons.help, fight: Icons.glove, decision: Icons.inbox, camp: Icons.training, report: Icons.binoculars, team: Icons.alert, money: Icons.money };

/** A phone, or a window too short for the whole page: less is shown at first. */
const small = () => typeof window !== "undefined" && (window.innerWidth <= 640 || window.innerHeight < 700);

/** Where the days go next when nothing waits. */
function nextLine(w: World): string {
  const monday = nextDow(w.day + 1, 0);
  const b = w.career.fighters
    .map((id) => w.bouts[w.fighters[id]?.booked ?? ""])
    .filter((x): x is Bout => !!x && x.status === "booked" && !x.pending)
    .sort((x, y) => x.day - y.day)[0];
  if (b && b.day <= monday) return `Next: the fight on ${fmtDate(b.day, { dow: true, year: false })}.`;
  return `Next: the week's training on ${fmtDate(monday, { dow: true, year: false })}.`;
}

/** Only what waits, the most pressing first, one button each; or nothing, and Continue. */
export function NeedsYou({ w, needs }: { w: World; needs: Need[] }) {
  const busy = useStore((s) => s.busy);
  const [all, setAll] = useState(false);
  const first = small() ? 3 : 4;
  // One over the limit shows in full: a button to see one more row takes the row's place.
  const shown = all || needs.length <= first + 1 ? needs : needs.slice(0, first);
  const listed = new Set(needs.map((n) => n.msg?.id));
  const mail = w.inbox.filter((m) => !m.read && !m.past && !listed.has(m.id)).length;
  const post = mail > 0 && <Link to="/inbox" className="needs-mail">{mail} unread {mail === 1 ? "message" : "messages"}</Link>;
  // The guided first camp, while the days have to pass before its next step.
  const guide = guideNow(w);
  if (!needs.length)
    return (
      <section className="needs-you clear" aria-label="What needs you">
        <div className="need-r lead">
          <span className="need-i"><Icons.check /></span>
          <div className="need-t">
            {guide && <div className="need-k"><span>{w.career.guide?.kind === "agency" ? "Guided first weeks" : w.career.guide?.kind === "owner" ? "Guided first card" : "Guided first camp"} · {guide.n} of {guide.of}</span></div>}
            <h2>{guide ? guide.title : "Nothing waits on you"}</h2>
            <div className="need-l">{guide ? <>{guide.say} <button className="need-skip" onClick={() => skipGuide(w)}>Skip the guide</button></> : nextLine(w)} {post}</div>
          </div>
          <button className="btn primary" data-snd="continue" onClick={() => void continueOn()} disabled={!!busy}>Continue</button>
        </div>
      </section>
    );
  return (
    <section className="needs-you" aria-label="What needs you">
      <div className="needs-h">
        <h2>Needs you</h2>
        <span className="needs-n" aria-label={`${needs.length} waiting`}>{needs.length}</span>
        {post}
      </div>
      <ul className="needs-l">
        {shown.map((n, i) => {
          const Ic = n.kind === "decision" && n.msg ? MSG_ICON[n.msg.kind] ?? Icons.inbox : NEED_ICON[n.kind];
          const f = n.fighter ? w.fighters[n.fighter] : undefined;
          const cls = `btn${i ? "" : " primary"}`;
          const days = n.by === undefined ? null : n.by - w.day;
          return (
            <li key={n.key} className={`need-r k-${n.kind}${n.tone ? ` is-${n.tone}` : ""}`}>
              <span className="need-i"><Ic /></span>
              <div className="need-t">
                <div className="need-k">
                  <span>{n.from}</span>
                  {n.by !== undefined && <b className={days! <= 1 ? "soon" : ""}>Answer {deadlineText(w, n.by)}</b>}
                </div>
                <div className="need-s">{n.title}</div>
                {n.line && <div className="need-l">{n.line}</div>}
              </div>
              {n.kind === "guide" ? (
                <span className="need-acts">
                  <button className={cls} onClick={() => showGuide(guide)}>{n.label}</button>
                  <button className="need-skip" onClick={() => skipGuide(w)}>Skip the guide</button>
                </span>
              ) : n.fix && f ? (
                <button className={cls} onClick={() => fixWarning(w, f, n.fix!, () => go(`${w.career.fighters.length > 1 ? `/fight/${f.id}` : "/fight"}?tab=opponent`))}>{n.label}</button>
              ) : (
                <Link to={n.to ?? "/inbox"} className={cls}>{n.label}</Link>
              )}
            </li>
          );
        })}
      </ul>
      {shown.length < needs.length && <button className="needs-more" onClick={() => setAll(true)}>Show {needs.length - shown.length} more</button>}
    </section>
  );
}

// ---------- your fight ----------

/** Where the gauge sits: -0.75..0.75 across the track, as on the camp page. */
const at = (v: number) => `${((Math.max(-0.75, Math.min(0.75, v)) + 0.75) / 1.5) * 100}%`;

/** Readiness now and on the night, in a line under the fight: the parts are on the camp page. */
export function ReadyLine({ w, f, b, camp, line }: { w: World; f: Fighter; b: Bout; camp: Camp; line: CampLine }) {
  const r = readiness(w, f, b, line);
  const now = line.weeks.find((c) => c.state === "now") ?? line.weeks[line.weeks.length - 1];
  const day = w.day >= camp.start ? now : undefined;
  return (
    <Link to={`${w.career.fighters.length > 1 ? `/fight/${f.id}` : "/fight"}?tab=camp`} className="ready" title="Readiness, part by part, on the camp page">
      <span className="ready-k">
        <b>Readiness</b>
        {day && <span>Week {day.n} of {line.weeks.length}, {PHASE_NAMES[day.phase].toLowerCase()}</span>}
      </span>
      <span className="ready-g">
        <span className="rd-gauge" role="img" aria-label={`Readiness now: ${prepText(r.now)}. On the night: ${prepText(r.night)}.`}>
          <span className="rd-track"><i className="z0" /><i className="z1" /><i className="z2" /><i className="z3" /><i className="z4" /></span>
          <span className="rd-mark now" style={{ left: at(r.now) }} />
          <span className="rd-mark night" style={{ left: at(r.night) }} />
        </span>
        <span className="ready-v">
          <span><i className="rd-key now" aria-hidden="true" /> Now <b>{prepText(r.now)}</b></span>
          <span><i className="rd-key night" aria-hidden="true" /> On the night <b>{prepText(r.night)}</b></span>
        </span>
      </span>
    </Link>
  );
}

// ---------- your week ----------

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

/** The ten sessions of a week, two a day: the colours of the training page, the name in words. */
export function WeekCells({ week, off }: { week: readonly SessionId[]; off?: readonly number[] }) {
  return (
    <div className="wkc" role="list" aria-label="The week's sessions">
      {DAYS.map((d, i) => (
        <div className="wkc-d" key={d}>
          <span className="wkc-h">{d}</span>
          {[i * 2, i * 2 + 1].map((k) => {
            const s = SESSIONS[week[k]] ?? SESSIONS.rest;
            const job = off?.includes(k);
            return (
              <span key={k} role="listitem" className={`wkc-s${job || s.id === "rest" ? " rest" : ""}`} style={{ borderTopColor: job ? "var(--line-2)" : s.color }} title={`${SLOT_NAMES[k]}: ${job ? "the day job" : s.name}`}>
                <span className="full">{job ? "Day job" : s.name}</span>
                <span className="abbr" aria-hidden="true">{job ? "JOB" : s.short}</span>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

const how = (i: 0 | 1 | 2) => INTENSITY_NAMES[i].toLowerCase();

/** The week in one card: what ran on Monday and what each of the team made of it; before the first, what will. */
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
  if (!ran)
    return (
      <Panel title="Your week" hint={`${planName(next)}, ${how(next.intensity)} intensity${around}`} acts={<Link to={path} className="textlink">Training</Link>}>
        <WeekCells week={next.week} off={lost} />
        <p className="small muted wk-next">The first week runs on {fmtDate(monday, { dow: true, year: false })}. The coach builds it; the focus and the intensity are yours to set.</p>
      </Panel>
    );
  const gain = Object.values(ran.growth).reduce((a, v) => a + (v ?? 0), 0);
  const name = ran.name ?? planName(next);
  const change = planName(next) !== name || (ran.i !== undefined && next.intensity !== ran.i);
  const team = teamWeek(w, f);
  return (
    <Panel
      title="Your week"
      hint={`${name}${ran.i !== undefined ? `, ${how(ran.i)} intensity` : ""}${around}`}
      acts={<Link to={path} className="textlink">Training</Link>}
    >
      <WeekCells week={ran.ran!} off={lost.filter((k) => ran.ran![k] === "rest")} />
      <div className="wk-sum">
        <span><b className={gain >= 0.005 ? "good" : "dim"}>{gain >= 0.005 ? `+${gain.toFixed(2)}` : "No"}</b> attribute growth</span>
        {fc.plan.drill && <span>Drilling the {TECHNIQUES[fc.plan.drill].name.toLowerCase()}</span>}
        {ran.injury && <span className="bad">Hurt in training: {ran.injury.toLowerCase()}</span>}
        {change && <span className="wk-chg">From {fmtDate(monday, { dow: true, year: false })}: <b>{planName(next).toLowerCase()}</b>, {how(next.intensity)} intensity</span>}
      </div>
      {team.length > 0 && (
        <ul className="tw" aria-label="What the team did">
          {team.map((t) => (
            <li key={t.role} className={t.tone ? `is-${t.tone}` : undefined}>
              <div><b>{t.name}</b>{!t.name.toLowerCase().endsWith(t.job.toLowerCase()) && <span>{t.job}</span>}</div>
              <p>{t.line}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------- around you ----------

const FOLD = "mmam:home-around";

/** The third band: folded away on a short screen or a phone until asked for, remembered either way. */
export function Around({ sum, children }: { sum: string; children: ReactNode }) {
  const [open, setOpen] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      const v = localStorage.getItem(FOLD);
      if (v) return v === "1";
    } catch {
      /* private mode */
    }
    return window.innerHeight >= 820 && window.innerWidth > 860;
  });
  const flip = () => {
    const v = !open;
    setOpen(v);
    try {
      localStorage.setItem(FOLD, v ? "1" : "0");
    } catch {
      /* private mode */
    }
  };
  return (
    <section className={`around${open ? " open" : ""}`}>
      <button className="around-h" aria-expanded={open} onClick={flip}>
        <h2>Around you</h2>
        <span>{sum}</span>
        <Icons.chevron />
      </button>
      {open && <div className="grid">{children}</div>}
    </section>
  );
}

/** The division's champion and its top five, with your own place under them when it's further down. */
export function DivisionTop({ w, f }: { w: World; f: Fighter }) {
  const own = f.promo && PROMOTIONS[f.promo].rankSize > 0 ? f.promo : null;
  if (f.amateur) {
    const list = f.promo ? w.amRanks?.[f.promo]?.[f.div] ?? [] : [];
    const me = list.indexOf(f.id);
    return (
      <Panel title={`${f.promo ? PROMOTIONS[f.promo].short : "Amateur"} ${DIVISIONS[f.div].name}`} hint="Amateur" acts={<Link to={`/amateur/rankings/${f.promo ?? ""}`} className="textlink">Rankings</Link>} flush>
        <p className="small am-home-q">{qualifyLine(w, f) ?? "A fight on the circuit puts you on its rankings: the top four go to its championship."}</p>
        {list.length > 0 && (
          <div className="rk-list">
            {list.slice(0, 5).map((id, i) => (
              <div key={id} className={`rk-item${id === f.id ? " me" : ""}${i === 3 && list.length > 4 ? " cut" : ""}`}>{amPlace(w, f.promo!, f.div, id) === "C" ? <span className="rank c">C</span> : <span className="n">{amPlace(w, f.promo!, f.div, id)}</span>}<FighterLink w={w} id={id} /><span className="tiny dim">{i === 3 && list.length > 4 ? "Top four qualify" : ""}</span></div>
            ))}
            {me >= 5 && <div className="rk-item me far"><span className="n">{amPlace(w, f.promo!, f.div, f.id)}</span><FighterLink w={w} id={f.id} /><span /></div>}
          </div>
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
    <Panel title={`${PROMOTIONS[promo].short} ${DIVISIONS[f.div].name}`} acts={<Link to={`/rankings/${promo}`} className="textlink">Rankings</Link>} flush>
      <div className="rk-list">
        {champ && <div className={`rk-item${champ === f.id ? " me" : ""}`}><span className="rank c">C</span><FighterLink w={w} id={champ} /><span /></div>}
        {ranks.slice(0, 5).map((id, i) => (
          <div key={id} className={`rk-item${id === f.id ? " me" : ""}`}>{ic === id ? <span className="rank ic">IC</span> : <span className="n">{rankNumber(ranks, ic, i)}</span>}<FighterLink w={w} id={id} /><span /></div>
        ))}
        {me >= 5 && <div className="rk-item me far"><span className="n">{rankNumber(ranks, ic, me)}</span><FighterLink w={w} id={f.id} /><span /></div>}
        {me < 0 && champ !== f.id && !ours && (
          <div className="rk-item me far"><span className="n">–</span><FighterLink w={w} id={f.id} /><span className="tiny dim">{own ? "Not ranked yet" : `In ${f.promo ? PROMOTIONS[f.promo].short : "no promotion"}`}</span></div>
        )}
      </div>
    </Panel>
  );
}

/** The next cards: your promotion's, and the UFC's between them. */
export function ComingCards({ w, promos }: { w: World; promos: string[] }) {
  const seen = new Set<string>();
  const list = [...new Set([...promos, "ufc"])]
    .flatMap((p) => upcomingOf(w, p as never, 4))
    .filter((e) => !seen.has(e.id) && seen.add(e.id))
    .sort((a, b) => a.day - b.day)
    .slice(0, 5);
  const mine = new Set(w.career.fighters.map((id) => (w.fighters[id] ? signedFight(w, w.fighters[id])?.ev : undefined)).filter(Boolean));
  return (
    <Panel title="Coming cards" acts={<Link to="/events" className="textlink">Events</Link>} flush>
      {list.length === 0 && <p className="small muted" style={{ padding: "12px 18px", margin: 0 }}>No cards announced yet.</p>}
      {list.map((e) => {
        const t = ymd(e.day);
        // "UFC Fight Night: Royval vs. Taira": the fight leads, the series goes with the place.
        const cut = e.name.indexOf(": ");
        const series = cut > 0 ? e.name.slice(0, cut) : null;
        return (
          <Link className={`list-row${mine.has(e.id) ? " mine" : ""}`} key={e.id} to={`/event/${e.id}`}>
            <div className="date"><b>{t.d}</b><span>{MONTHS[t.m]}</span></div>
            <div style={{ minWidth: 0 }}>
              <div className="disp up ellip" style={{ fontSize: 17 }} title={e.name}>{series ? e.name.slice(cut + 2) : e.name}</div>
              <div className="tiny dim ellip">{[series, DOW[t.dow], e.city, mine.has(e.id) ? "your card" : null].filter(Boolean).join(" · ")}</div>
            </div>
          </Link>
        );
      })}
    </Panel>
  );
}

/** The stories worth a look first: your own, the big shows', the newest. */
export function storiesFor(w: World, n = 5): News[] {
  const mine = new Set(w.career.fighters);
  const score = (x: News) => (x.fighters?.some((id) => mine.has(id)) ? 3 : 0) + (x.promo === "ufc" ? 2 : x.promo === "pfl" ? 1 : 0) + (x.big ? 1 : 0) - (w.day - x.day) / 14;
  return w.news.slice(0, 120).filter((x) => score(x) > -1).sort((a, b) => score(b) - score(a)).slice(0, n);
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
            <div className="t">{n.ev && w.events[n.ev] ? <Link to={`/event/${n.ev}`}>{n.text}</Link> : n.text}</div>
          </div>
        </div>
      ))}
      <div style={{ padding: "8px 0 12px" }}><Link to="/news" className="textlink">All news</Link></div>
    </div>
  );
}
