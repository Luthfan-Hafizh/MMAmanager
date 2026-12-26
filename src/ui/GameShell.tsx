// The game's frame, loaded once a career is open (ui/App.tsx): the menu down the left side with every
// page of a career in it (ui/places.tsx), and the bar on top: the page's name, where you stand, the
// money, the date and Continue. Ctrl+K jumps to any page, option or fighter. On a phone four places are
// a bar at the foot, with Continue in the middle and every page one tap away under Menu.

import { SoundToggle } from "./Sound";
import { pushMusic } from "../state/sound";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { fmtDate, DOW, ymd } from "../core/time";
import { money, plainName } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, type PromoId, namesOf } from "../data/promotions";
import { blocking } from "../career/inbox";
import { fightNight } from "../sim/advance";
import { decisions } from "../career/waiting";
import { guideNow } from "../career/guide";
import { headGuide } from "./guide";
import { continueOn } from "./continue";
import { getState, skipAhead, toast, useStore, useVersion } from "../state/store";
import { underWay } from "../state/live";
import { Icons, Logo } from "./icons";
import { canFull, toggleFull, useFull } from "../state/screen";
import { go, Link, useRoute } from "./router";
import { Peek } from "./peek";
import { findOptions, focusPanel, matchesAll } from "./findable";
import type { searchHelp } from "./help/book";
import { Loading } from "./components";
import { Home } from "./pages/Home";
import { fightTab, OWN_PAGES, pageOn, placeOf, places, type Place, type PlacePage } from "./places";

// Pages load when first opened, so the first visit (on a phone above all) downloads less.
const Inbox = lazy(() => import("./pages/Inbox").then((m) => ({ default: m.Inbox })));
const FighterPage = lazy(() => import("./pages/FighterPage").then((m) => ({ default: m.FighterPage })));
const Training = lazy(() => import("./pages/Training").then((m) => ({ default: m.Training })));
const Team = lazy(() => import("./pages/Team").then((m) => ({ default: m.Team })));
const NextFight = lazy(() => import("./pages/NextFight").then((m) => ({ default: m.NextFight })));
const FightNight = lazy(() => import("./pages/FightNight").then((m) => ({ default: m.FightNight })));
const Contracts = lazy(() => import("./pages/Contracts").then((m) => ({ default: m.Contracts })));
const DealTable = lazy(() => import("./pages/Table").then((m) => ({ default: m.DealTable })));
const Finances = lazy(() => import("./pages/Finances").then((m) => ({ default: m.Finances })));
const Events = lazy(() => import("./pages/Events").then((m) => ({ default: m.Events })));
const EventPage = lazy(() => import("./pages/Event").then((m) => ({ default: m.EventPage })));
const Rankings = lazy(() => import("./pages/Rankings").then((m) => ({ default: m.Rankings })));
const News = lazy(() => import("./pages/News").then((m) => ({ default: m.News })));
const Fighters = lazy(() => import("./pages/Fighters").then((m) => ({ default: m.Fighters })));
const Promotions = lazy(() => import("./pages/Promotions").then((m) => ({ default: m.Promotions })));
const PromotionPage = lazy(() => import("./pages/Promotions").then((m) => ({ default: m.PromotionPage })));
const Settings = lazy(() => import("./pages/Settings").then((m) => ({ default: m.Settings })));
const Agency = lazy(() => import("./pages/Agency").then((m) => ({ default: m.Agency })));
const Scouting = lazy(() => import("./pages/Scouting").then((m) => ({ default: m.Scouting })));
const Signing = lazy(() => import("./pages/Signing").then((m) => ({ default: m.Signing })));
const Promoter = lazy(() => import("./pages/Promoter").then((m) => ({ default: m.Promoter })));
const Legacy = lazy(() => import("./pages/Legacy").then((m) => ({ default: m.Legacy })));
const Titles = lazy(() => import("./pages/Titles").then((m) => ({ default: m.Titles })));
const Media = lazy(() => import("./pages/Media").then((m) => ({ default: m.Media })));
const CallOut = lazy(() => import("./pages/CallOut").then((m) => ({ default: m.CallOut })));
const PressRoom = lazy(() => import("./pages/Press").then((m) => ({ default: m.PressRoom })));
const Help = lazy(() => import("./pages/Help").then((m) => ({ default: m.Help })));
const Compare = lazy(() => import("./pages/Compare").then((m) => ({ default: m.Compare })));
const Amateur = lazy(() => import("./pages/Amateur").then((m) => ({ default: m.Amateur })));
const Talk = lazy(() => import("./pages/Talk").then((m) => ({ default: m.Talk })));
const Away = lazy(() => import("./pages/Away").then((m) => ({ default: m.Away })));

import type { World } from "../model/types";
import { fOvr, fullName, recordText } from "../world/core";
import { Boundary } from "./fault";
import { needsFighter, Nobody, noFighter } from "./nobody";
import { ScoreStrip } from "./world/strip";

/** A page's name in the browser's tab, and the page: each draws its own stage. */
interface PageDef {
  title: string;
  el: ReactNode;
}

function pageFor(parts: string[]): PageDef {
  const w = getState().world!;
  const [p0, p1, p2, p3] = parts;
  const mode = w.career.mode;
  if (needsFighter(w, p0)) return { title: mode === "manager" ? "Nobody signed yet" : "Retired", el: <Nobody w={w} page={p0} /> };
  switch (p0) {
    case "away":
      return { title: "Since you were away", el: <Away id={p1} /> };
    case "inbox":
      return { title: "Messages", el: <Inbox id={p1} /> };
    case "fighter": {
      // "/fighter/story" is your own fighter's tab: the search points there without knowing who it is.
      const tab = p1 && !w.fighters[p1] && ["story", "stats", "fights", "legacy", "techniques"].includes(p1) ? p1 : p2;
      const id = p1 && tab !== p1 ? p1 : w.career.fighters[0] ?? w.career.retiredFighter ?? "";
      const f = w.fighters[id];
      return { title: f ? fullName(f) : "Fighter", el: <FighterPage key={id} id={id} tab={tab} /> };
    }
    case "training":
      return { title: "Training", el: <Training key={p1 ?? w.career.fighters[0]} id={p1} /> };
    case "team":
      return { title: "Team", el: <Team key={p1 ?? w.career.fighters[0]} id={p1} /> };
    case "fight":
      return { title: mode === "manager" ? "Fights" : "Next fight", el: <NextFight key={p1 ?? w.career.fighters[0]} id={p1} /> };
    case "fightnight":
      return { title: "Fight night", el: <FightNight /> };
    case "media":
      if (p1 === "session" && p2) return { title: "Press conference", el: <PressRoom sid={p2} /> };
      if (p1 === "callout" && p2) return { title: w.fighters[p2] ? `Calling out ${w.fighters[p2].surname}` : "Call-out", el: <CallOut key={p2} tid={p2} fid={p3} /> };
      return { title: "Press and rivals", el: <Media key={p1 ?? w.career.fighters[0]} id={p1} /> };
    case "talk":
      return { title: "Talk", el: <Talk who={p1 ? decodeURIComponent(p1) : undefined} /> };
    case "contracts":
      return p1 === "table" && p2 ? { title: "At the table", el: <DealTable key={p2} oid={p2} /> } : { title: "Contracts", el: <Contracts key={p1 ?? w.career.fighters[0]} id={p1} /> };
    case "promoter":
      return { title: w.career.promoter ? PROMOTIONS[w.career.promoter.id].name : "Own a promotion", el: <Promoter /> };
    case "finances":
      return { title: "Money", el: <Finances /> };
    case "events":
      return { title: "Events", el: <Events key={p1 ?? ""} promo={p1} /> };
    case "event":
      return { title: w.events[p1]?.name ?? "Event", el: <EventPage key={p1} id={p1} /> };
    case "rankings":
      return { title: "Rankings", el: <Rankings promo={p1} div={p2} /> };
    case "amateur":
      return { title: "Amateur", el: <Amateur tab={p1} sel={p2 ? decodeURIComponent(p2) : undefined} /> };
    case "news":
      return { title: "News", el: <News /> };
    case "fighters":
      return { title: "Athletes", el: <Fighters /> };
    case "promotions":
      return p1
        ? { title: PROMOTIONS[p1 as PromoId]?.name ?? "Promotion", el: <PromotionPage id={p1} /> }
        : { title: "Promotions", el: <Promotions /> };
    case "settings":
      return { title: "Settings", el: <Settings /> };
    case "titles":
      return { title: "Title history", el: <Titles promo={p1} div={p2} /> };
    case "compare":
      return { title: "Compare", el: <Compare a={p1 && p1 !== "-" ? p1 : undefined} b={p2 && p2 !== "-" ? p2 : undefined} /> };
    case "help":
      return { title: "How to play", el: <Help /> };
    case "legacy":
      return { title: "Legacy", el: <Legacy tab={p1} promo={p2} /> };
    case "agency":
      return { title: w.career.agency?.name ?? "Agency", el: <Agency /> };
    case "scouting":
      return p1 ? { title: "A meeting", el: <Signing key={p1} id={p1} /> } : { title: "Scouting", el: <Scouting /> };
    default:
      return { title: "Today", el: <Home /> };
  }
}

/** Ctrl+Space goes on from anywhere. */
function useContinueKey(): void {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === " " && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void continueOn();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
}

/** The one red button: on with the days, or to what has to come first (a fight night, a decision). */
function ContinueButton() {
  const w = getState().world!;
  const busy = useStore((s) => s.busy);
  const decide = decisions(w);
  const fn = fightNight(w);
  const onClick = () => void continueOn();
  // A fight left mid-way waits on the fight-night screen, paused.
  const waiting = fn ? fn.bouts.map((id) => w.bouts[id]).some((b) => (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl) && underWay(w, b)) : false;
  if (fn)
    return (
      <button className="go fight" onClick={onClick} title={waiting ? "Back to your fight" : fn.name}>
        <span>{waiting ? "Back to the fight" : "Fight night"}</span>
        <Icons.glove />
      </button>
    );
  if (decide.length)
    return (
      <button className="go decide" onClick={onClick} title={["Waiting for your answer:", ...decide.map((m) => `· ${m.subject}`)].join("\n")}>
        <span>Answer</span>
        <i aria-label={`${decide.length} waiting`}>{decide.length}</i>
      </button>
    );
  // The guided first camp waits for the days to pass: this is the button it's about.
  const g = guideNow(w);
  return (
    <button className={`go${g && !g.to ? " gd-go" : ""}`} data-snd="continue" onClick={onClick} disabled={!!busy} title="Continue to the next event (Ctrl+Space)">
      <span>Continue</span>
      <Icons.arrow />
    </button>
  );
}

/** Skip ahead: two weeks, a month, three months, or to the next fight week, with a summary at the end. */
function SkipMenu() {
  const w = getState().world!;
  const busy = useStore((s) => s.busy);
  const ref = useRef<HTMLDetailsElement>(null);
  if (fightNight(w) || blocking(w).length) return null;
  const alone = noFighter(w);
  const run = async (days: number, untilFight = false) => {
    if (ref.current) ref.current.open = false;
    // A guide step done on a page comes first: the skip stops before it would pass it.
    const g = guideNow(w);
    if (g?.to) {
      headGuide(g);
      go(g.to);
      toast(`First, step ${g.n} of the guide: ${g.title.replace(/^The /, "the ")}. Skip the guide to skip past it.`, "info");
      return;
    }
    const r = await skipAhead(days, untilFight);
    if (!r) return;
    const next = guideNow(w);
    if (r.stop?.kind === "fight") go("/fightnight");
    else if ((r.stop?.kind === "decision" || r.stop?.kind === "message") && r.stop.ref) go(`/inbox/${r.stop.ref}`);
    else if (next?.to) {
      headGuide(next);
      go(next.to);
    } else if (r.summary) go(`/away/${r.summary}`);
  };
  return (
    <details className="skip-menu" ref={ref}>
      <summary aria-disabled={!!busy} title="Skip ahead, with a summary of what happened">Skip</summary>
      <div className="skip-pop">
        {!alone && <button onClick={() => void run(120, true)}>To fight week</button>}
        <button onClick={() => void run(14)}>Two weeks</button>
        <button onClick={() => void run(30)}>A month</button>
        <button onClick={() => void run(91)}>Three months</button>
        <p className="small dim">Stops early for {alone ? "a decision" : "a fight night, a decision or a fight camp starting"}.</p>
      </div>
    </details>
  );
}

/** Full screen (Alt+Enter does the same). */
function FullButton({ words }: { words?: boolean }) {
  const full = useFull();
  if (!canFull()) return null;
  const label = full ? "Leave full screen" : "Full screen";
  return (
    <button className={words ? "btn sm" : undefined} onClick={() => void toggleFull()} aria-label={label} title={`${label} (Alt+Enter)`}>
      {full ? <Icons.unfull /> : <Icons.full />}
      {words && label}
    </button>
  );
}

/** The menu down the side: every page of the career, grouped as the places are, with what waits beside it. */
function SideMenu({ list, at, tab }: { list: Place[]; at: string; tab: string }) {
  return (
    <aside className="side">
      <Link to="/home" className="side-logo" aria-label="MMA Manager: today"><Logo /><span>MMA Manager</span></Link>
      <nav className="side-nav" aria-label="Main">
        {list.map((p) => (
          <div key={p.id} className="side-g">
            {p.pages.map((x) => {
              const is = pageOn(x, at, tab);
              // Today has its own count: what needs you. Unread mail only says how much there is.
              const n = x.count ?? (x === p.pages[0] ? p.count : undefined);
              return (
                <Link key={x.to} to={x.to} className={is ? "on" : ""} aria-current={is ? "page" : undefined} title={x.label}>
                  {x.icon()}
                  <span>{x.label}</span>
                  {!!n && <i className={x.quiet ? "quiet" : undefined} aria-label={`${n} waiting`}>{n}</i>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="side-own">
        {OWN_PAGES.map((p) => <Link key={p.to} to={p.to} className={at === p.to.slice(1) ? "on" : ""} title={p.label}><span>{p.label}</span></Link>)}
        <SoundToggle settingsHref="#/settings" />
        <FullButton />
      </div>
    </aside>
  );
}

/** The bar on top: the page's name, where you stand, the money, the date, Continue. */
function TopBar({ w, title, list, here, onJump }: { w: World; title: string; list: Place[]; here?: Place; onJump: () => void }) {
  const t = ymd(w.day);
  const week = Math.floor((w.day - w.start) / 7) + 1;
  const who = list.find((p) => p.id === "fighter");
  const fight = list.find((p) => p.id === "fight");
  const me = w.career.mode === "fighter" ? w.fighters[w.career.fighters[0] ?? ""] : undefined;
  return (
    <header className="bar-top">
      <div className="bar-here">
        <b>{title}</b>
        <small>
          {who && <Link to={who.to}>{me ? `${fullName(me)}, ${who.line}` : `${w.career.agency?.name ?? w.career.name}, ${who.line.toLowerCase()}`}</Link>}
          {fight?.line && fight !== here && <Link to={fight.to} className={fight.hot ? "hot" : undefined}>{fight.line}</Link>}
        </small>
      </div>
      <button className="bar-find" onClick={onJump} aria-label="Search for a page or a fighter" title="Search for a page, an option or a fighter (Ctrl+K)"><Icons.search /><span>Search</span><kbd>Ctrl K</kbd></button>
      <Link to="/finances" className="bar-fact"><b>{money(w.career.money)}</b><small>In the bank</small></Link>
      <div className="bar-fact bar-date" title={`Week ${week} of the career`}>
        <b>{DOW[t.dow]} {fmtDate(w.day, { year: false })}</b>
        <small>{t.y} · week {week}</small>
      </div>
      <div className="bar-go">
        <Boundary quiet where="the Skip menu"><SkipMenu /></Boundary>
        <Boundary quiet where="the Continue button"><ContinueButton /></Boundary>
      </div>
    </header>
  );
}

/** On a phone, the pages of the place you're in: a row under the bar. */
function SubRow({ here, at, tab }: { here?: Place; at: string; tab: string }) {
  const row = useRef<HTMLElement>(null);
  const on = here?.pages.find((p) => pageOn(p, at, tab))?.to;
  // The row scrolls: the page you're on is brought into view, without moving the page.
  useEffect(() => {
    const el = row.current;
    const it = el?.querySelector<HTMLElement>(".on");
    if (el && it && el.scrollWidth > el.clientWidth) el.scrollTo({ left: Math.max(0, it.offsetLeft - (el.clientWidth - it.offsetWidth) / 2), behavior: "instant" as ScrollBehavior });
  }, [on]);
  return (
    <div className="subrow">
      <nav className="sub-pages" aria-label={here?.label ?? "Pages"} ref={row}>
        {(here?.pages ?? OWN_PAGES).map((p) => {
          const is = pageOn(p, at, tab);
          return (
            <Link key={p.to} to={p.to} className={is ? "on" : ""} aria-current={is ? "page" : undefined}>
              {p.label}
              {!!p.count && <i>{p.count}</i>}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** The phone's bar at the foot: Continue in the middle, under the thumb. */
function TabBar({ list, here, open, onMenu }: { list: Place[]; here?: Place; open: boolean; onMenu: () => void }) {
  // The first of these the career has: once the gloves are off there's no fight, and nobody to talk to.
  const tab = (...ids: Place["id"][]) => {
    const p = ids.map((id) => list.find((x) => x.id === id)).find((x) => x) ?? list[0];
    return (
      <Link key={p.id} to={p.to} className={p === here && !open ? "on" : ""} aria-current={p === here ? "page" : undefined}>
        <span className="tb-i">{p.icon()}{!!p.count && <i>{p.count}</i>}</span>
        {p.label}
      </Link>
    );
  };
  return (
    <nav className="tabbar" aria-label="Quick">
      {tab("today")}
      {tab("fight", "fighter")}
      <ContinueButton />
      {tab("talk", "world")}
      <button onClick={onMenu} className={open ? "on" : ""} aria-expanded={open}>
        <span className="tb-i">{open ? <Icons.x /> : <Icons.menu />}</span>
        Menu
      </button>
    </nav>
  );
}

/** Every page on one sheet: the phone's menu. */
function MenuSheet({ list, at, tab, open, onJump }: { list: Place[]; at: string; tab: string; open: boolean; onJump: () => void }) {
  return (
    <div className={`menu-sheet${open ? " open" : ""}`} aria-hidden={!open}>
      <div className="menu-top">
        <span className="label">Every page</span>
        <button className="btn sm" onClick={onJump}>Search</button>
        <SkipMenu />
      </div>
      {list.map((p) => (
        <div key={p.id} className="menu-g">
          <small>{p.label} · {p.line}</small>
          <ul>
            {p.pages.map((x) => (
              <li key={x.to}><Link to={x.to} className={pageOn(x, at, tab) ? "on" : ""}>{x.icon()}{x.label}{!!x.count && <i>{x.count}</i>}</Link></li>
            ))}
          </ul>
        </div>
      ))}
      <div className="menu-own">
        {OWN_PAGES.map((p) => <Link key={p.to} to={p.to} className="btn sm">{p.label}</Link>)}
        <FullButton words />
        <SoundToggle settingsHref="#/settings" />
      </div>
    </div>
  );
}

interface JumpHit {
  key: string;
  to: string;
  label: string;
  sub: string;
  icon: ReactNode;
  /** An option inside a page: the panel to open there. */
  panel?: string[];
}

/** Jump to: a page, an option inside one (findable.ts), a fighter or a promotion, typed. Ctrl+K anywhere. */
function Jump({ w, onClose }: { w: World; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => input.current?.focus(), []);
  const norm = plainName;
  const t = norm(q);
  // Every page by its own name.
  const all: { p: PlacePage; sub: string }[] = [
    ...places(w).flatMap((i) => i.pages.map((p) => ({ p, sub: p.label === i.label ? "Page" : `In ${i.label}` }))),
    ...OWN_PAGES.map((p) => ({ p, sub: "Page" })),
  ];
  const pages: JumpHit[] = all
    .filter(({ p }) => !t || matchesAll(`${p.label} ${p.keys ?? ""}`, t))
    .map(({ p, sub }) => ({ key: `p:${p.to}`, to: p.to, label: p.label, sub, icon: p.icon() }));
  // The options inside the pages: "gym", "buyout", "own promotion", "save".
  const pageOf = (to: string) => all.find((x) => x.p.to === to)?.p;
  const options: JumpHit[] = t
    ? findOptions(w, t)
        .filter((x) => !pages.some((p) => p.label === x.label))
        .slice(0, 6)
        .map((x) => ({ key: `x:${x.label}`, to: x.to, label: x.label, sub: `In ${pageOf(x.to)?.label ?? "the game"}`, icon: (pageOf(x.to)?.icon ?? Icons.search)(), panel: x.panel }))
    : [];
  let fighters: JumpHit[] = [];
  let promos: JumpHit[] = [];
  if (t.length >= 2) {
    const mine = new Set(w.career.fighters);
    fighters = Object.values(w.fighters)
      .filter((f) => f.status !== "retired" && matchesAll(`${fullName(f)} ${f.nick ?? ""}`, t))
      .sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)) || b.pop - a.pop)
      .slice(0, 8)
      .map((f) => ({ key: `f:${f.id}`, to: `/fighter/${f.id}`, label: fullName(f), sub: `${recordText(f)} · ${DIVISIONS[f.div].name}${f.promo ? ` · ${PROMOTIONS[f.promo].short}` : ""}`, icon: <span className="jump-ovr">{Math.round(fOvr(f))}</span> }));
    promos = (Object.keys(PROMOTIONS) as PromoId[])
      .filter((id) => norm(namesOf(id)).includes(t))
      .slice(0, 5)
      .map((id) => ({ key: `o:${id}`, to: `/promotions/${id}`, label: PROMOTIONS[id].name, sub: "Promotion", icon: <Icons.building /> }));
  }
  // What the guide says about it: its words come with the first search.
  const [ask, setAsk] = useState<{ find: typeof searchHelp } | null>(null);
  useEffect(() => void import("./help/book").then((m) => setAsk({ find: m.searchHelp })).catch(() => {}), []);
  const said: JumpHit[] = t.length >= 3 && ask ? ask.find(q).filter((x) => x.score >= 5).slice(0, 3).map((x) => ({ key: `g:${x.part.id}/${x.line.id}`, to: `/help?part=${x.part.id}&at=${x.line.id}`, label: x.line.h, sub: `In the guide, ${x.part.title}`, icon: <Icons.help /> })) : [];
  const hits = [...pages.slice(0, t ? 6 : 30), ...options, ...fighters, ...promos, ...said];
  const pick = (h: JumpHit | undefined) => {
    if (!h) return;
    onClose();
    go(h.to);
    if (h.panel) focusPanel(h.panel);
  };
  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);
  return (
    <div className="jump-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="jump" role="dialog" aria-modal="true" aria-label="Jump to">
        <div className="jump-in">
          <Icons.search />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="A page, an option, a fighter, a promotion…"
            aria-label="Jump to"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === "Enter") pick(hits[sel]);
              else if (e.key === "Escape") onClose();
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="jump-list" ref={list} role="listbox">
          {hits.length === 0 && <div className="jump-none">Nothing by that name. Try a surname, or a word like gym, contract, promotion or save.</div>}
          {hits.map((h, i) => (
            <button key={h.key} data-i={i} role="option" aria-selected={i === sel} className={`jump-hit${i === sel ? " on" : ""}`} onMouseMove={() => setSel(i)} onClick={() => pick(h)}>
              <span className="jump-i">{h.icon}</span>
              <span className="jump-t"><b>{h.label}</b><small>{h.sub}</small></span>
              {i === sel && <Icons.arrow />}
            </button>
          ))}
        </div>
        <div className="jump-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Ctrl</kbd><kbd>Space</kbd> continues the week</span></div>
      </div>
    </div>
  );
}

export function Shell() {
  // Quiet music in a career, if it's switched on in Settings.
  useEffect(() => pushMusic("game"), []);
  useVersion();
  useContinueKey();
  const w = getState().world!;
  const route = useRoute();
  const page = pageFor(route.parts);
  // Another fighter's page belongs under Athletes; your own under your own place.
  const p0 = route.parts[0] ?? "home";
  const yours = (id: string) => w.career.fighters.includes(id) || (!w.career.fighters.length && id === w.career.retiredFighter);
  const at = p0 === "fighter" && w.fighters[route.parts[1]] && !yours(route.parts[1]) ? "fighters" : p0;
  const list = places(w);
  const here = placeOf(list, at);
  const tab = fightTab(route.query);
  const [open, setOpen] = useState(false);
  const [jump, setJump] = useState(false);
  useEffect(() => {
    document.title = `${page.title} · MMA Manager`;
  }, [page.title]);
  // A new page closes the phone's menu and the search, and starts at the top.
  useEffect(() => {
    setOpen(false);
    setJump(false);
  }, [route.parts.join("/"), tab]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setJump((j) => !j);
      } else if (e.key === "Escape") {
        // The search too, wherever the focus is in it.
        setOpen(false);
        setJump(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    document.body.classList.toggle("side-locked", open);
    return () => document.body.classList.remove("side-locked");
  }, [open]);
  const find = () => {
    setOpen(false);
    setJump(true);
  };
  return (
    <div className="app">
      <a className="skip" href="#main">Skip to content</a>
      <SideMenu list={list} at={at} tab={tab} />
      <div className="app-main">
        <TopBar w={w} title={here?.id === "fight" ? here.pages.find((p) => pageOn(p, at, tab))?.label ?? page.title : page.title} list={list} here={here} onJump={find} />
        <SubRow here={here} at={at} tab={tab} />
        <main id="main" key={route.parts[0] ?? "home"}>
          {["events", "news"].includes(at) && <Boundary quiet where="the latest results"><ScoreStrip w={w} /></Boundary>}
          <Boundary where={`the page ${route.path}`}>
            <Suspense fallback={<Loading />}>{page.el}</Suspense>
          </Boundary>
        </main>
      </div>
      <TabBar list={list} here={here} open={open} onMenu={() => setOpen(!open)} />
      <MenuSheet list={list} at={at} tab={tab} open={open} onJump={find} />
      {jump && <Jump w={w} onClose={() => setJump(false)} />}
      <Boundary quiet where="the hover card"><Peek w={w} /></Boundary>
    </div>
  );
}
