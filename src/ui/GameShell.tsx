// The game shell, loaded once a career is open (ui/App.tsx): a black broadcast bar (date, bank, Continue) over a white navigation
// strip, then the page. Every page opens with a dark hero band.

import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fmtDate, DOW, ymd } from "../core/time";
import { money } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import { blocking, unread } from "../career/inbox";
import { fightNight } from "../sim/advance";
import { continueGame, getState, skipAhead, useStore, useVersion } from "../state/store";
import { underWay } from "../state/live";
import { Icons, Logo } from "./icons";
import { go, Link, useRoute } from "./router";
import { Band } from "./art";
import { Loading } from "./components";
import { Home } from "./pages/Home";

// Pages load when first opened, so the first visit (on a phone above all) downloads less.
const Inbox = lazy(() => import("./pages/Inbox").then((m) => ({ default: m.Inbox })));
const FighterPage = lazy(() => import("./pages/FighterPage").then((m) => ({ default: m.FighterPage })));
const Training = lazy(() => import("./pages/Training").then((m) => ({ default: m.Training })));
const NextFight = lazy(() => import("./pages/NextFight").then((m) => ({ default: m.NextFight })));
const FightNight = lazy(() => import("./pages/FightNight").then((m) => ({ default: m.FightNight })));
const Contracts = lazy(() => import("./pages/Contracts").then((m) => ({ default: m.Contracts })));
const Finances = lazy(() => import("./pages/Finances").then((m) => ({ default: m.Finances })));
const Events = lazy(() => import("./pages/Events").then((m) => ({ default: m.Events })));
const EventPage = lazy(() => import("./pages/Events").then((m) => ({ default: m.EventPage })));
const Rankings = lazy(() => import("./pages/Rankings").then((m) => ({ default: m.Rankings })));
const News = lazy(() => import("./pages/News").then((m) => ({ default: m.News })));
const Fighters = lazy(() => import("./pages/Fighters").then((m) => ({ default: m.Fighters })));
const Promotions = lazy(() => import("./pages/Promotions").then((m) => ({ default: m.Promotions })));
const PromotionPage = lazy(() => import("./pages/Promotions").then((m) => ({ default: m.PromotionPage })));
const Settings = lazy(() => import("./pages/Settings").then((m) => ({ default: m.Settings })));
const Agency = lazy(() => import("./pages/Agency").then((m) => ({ default: m.Agency })));
const Scouting = lazy(() => import("./pages/Agency").then((m) => ({ default: m.Scouting })));
const Promoter = lazy(() => import("./pages/Promoter").then((m) => ({ default: m.Promoter })));
const Legacy = lazy(() => import("./pages/Legacy").then((m) => ({ default: m.Legacy })));
const Titles = lazy(() => import("./pages/Titles").then((m) => ({ default: m.Titles })));
const Media = lazy(() => import("./pages/Media").then((m) => ({ default: m.Media })));
const PressRoom = lazy(() => import("./pages/Media").then((m) => ({ default: m.PressRoom })));
const Help = lazy(() => import("./pages/Help").then((m) => ({ default: m.Help })));
const Compare = lazy(() => import("./pages/Compare").then((m) => ({ default: m.Compare })));
const Amateur = lazy(() => import("./pages/Amateur").then((m) => ({ default: m.Amateur })));
const Away = lazy(() => import("./pages/Away").then((m) => ({ default: m.Away })));
const Editor = lazy(() => import("./pages/Editor").then((m) => ({ default: m.Editor })));

import type { World } from "../model/types";
import { fullName } from "../world/core";


interface PageDef {
  title: string;
  eyebrow?: ReactNode;
  sub?: ReactNode;
  el: ReactNode;
  /** The page draws its own hero band. */
  custom?: boolean;
}

function pageFor(parts: string[]): PageDef {
  const w = getState().world!;
  const [p0, p1, p2] = parts;
  const mode = w.career.mode;
  switch (p0) {
    case "away":
      return { title: "Since you were away", eyebrow: "The time skipped", sub: "The fights, your fighters before and after, the money and the headlines.", el: <Away id={p1} /> };
    case "inbox":
      return { title: "Inbox", eyebrow: "Messages and decisions", sub: "Offers, contracts, results and news from your team.", el: <Inbox id={p1} /> };
    case "fighter": {
      const f = w.fighters[p1 ?? w.career.fighters[0]];
      return { title: f ? fullName(f) : "Fighter", el: <FighterPage id={p1 ?? w.career.fighters[0]} tab={p2} />, custom: true };
    }
    case "training":
      return { title: "Training", eyebrow: "The gym", sub: "Ten sessions a week, an intensity and a technique to drill. Growth slows near the ceiling and with age.", el: <Training id={p1} /> };
    case "fight":
      return { title: mode === "manager" ? "Fights" : "Next fight", el: <NextFight id={p1} />, custom: true };
    case "fightnight":
      return { title: "Fight night", el: <FightNight />, custom: true };
    case "media":
      return p1 === "session" && p2 ? { title: "Press conference", el: <PressRoom sid={p2} />, custom: true } : { title: "Media", el: <Media id={p1} />, custom: true };
    case "contracts":
      return { title: "Contracts", eyebrow: "Business", sub: "Deals, offers, counter offers and the manager.", el: <Contracts id={p1} /> };
    case "promoter":
      return { title: "Promoter", eyebrow: "Business", sub: "Own a promotion: the tickets, the main events, the books.", el: <Promoter /> };
    case "finances":
      return { title: "Money", eyebrow: "Business", sub: "Purses, bonuses, sponsors and what comes out of them.", el: <Finances /> };
    case "events":
      return { title: "Events", eyebrow: p1 ? PROMOTIONS[p1 as PromoId]?.name : "Schedule and results", sub: "Every card of every promotion, from the IMMAF circuits to the UFC.", el: <Events promo={p1} /> };
    case "event":
      return { title: w.events[p1]?.name ?? "Event", el: <EventPage id={p1} />, custom: true };
    case "rankings":
      return { title: "Rankings", el: <Rankings promo={p1} div={p2} />, custom: true };
    case "amateur":
      return { title: "Amateur", el: <Amateur tab={p1} sel={p2 ? decodeURIComponent(p2) : undefined} />, custom: true };
    case "news":
      return { title: "News", eyebrow: "Around the sport", sub: "Results, title changes, signings and the fights that fell through.", el: <News /> };
    case "fighters":
      return { title: "Athletes", eyebrow: "Every fighter in the world", sub: "Search the UFC, the PFL, eight regional scenes and the amateur circuits.", el: <Fighters /> };
    case "promotions":
      return p1
        ? { title: PROMOTIONS[p1 as PromoId]?.name ?? "Promotion", eyebrow: PROMOTIONS[p1 as PromoId]?.short, el: <PromotionPage id={p1} /> }
        : { title: "Promotions", eyebrow: "The ladder", sub: "Amateur circuits, local shows, regional promotions, the Contender Series, the PFL and the UFC.", el: <Promotions /> };
    case "settings":
      return { title: "Settings", eyebrow: "The game", el: <Settings /> };
    case "editor":
      return { title: "Data editor", eyebrow: "The game", sub: "Change a fighter's or a gym's details in this world, and save the changes as a data pack for another career.", el: <Editor tab={p1} id={p2} /> };
    case "titles":
      return { title: "Title history", el: <Titles promo={p1} div={p2} />, custom: true };
    case "compare":
      return { title: "Compare", el: <Compare a={p1 && p1 !== "-" ? p1 : undefined} b={p2 && p2 !== "-" ? p2 : undefined} />, custom: true };
    case "help":
      return { title: "How to play", el: <Help />, custom: true };
    case "legacy":
      return { title: "Legacy", el: <Legacy tab={p1} promo={p2} />, custom: true };
    case "agency":
      return { title: w.career.agency?.name ?? "Agency", eyebrow: "Your management company", el: <Agency /> };
    case "scouting":
      return { title: "Scouting", eyebrow: "Fighters you could sign", sub: "Pitch to fighters at every level. Reputation, your cut and the stable you already have decide who says yes.", el: <Scouting /> };
    default:
      return { title: "Home", el: <Home />, custom: true };
  }
}

function ContinueButton() {
  const w = getState().world!;
  const busy = useStore((s) => s.busy);
  const decide = blocking(w);
  const fn = fightNight(w);
  const onClick = async () => {
    if (fn) return go("/fightnight");
    if (decide.length) return go(`/inbox/${decide[0].id}`);
    const r = await continueGame(7);
    const stop = r?.stop;
    if (!stop) return;
    if (stop.kind === "fight") go("/fightnight");
    else if ((stop.kind === "decision" || stop.kind === "message") && stop.ref) go(`/inbox/${stop.ref}`);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === " " && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void onClick();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // A fight left mid-way waits on the fight-night screen, paused.
  const waiting = fn ? fn.bouts.map((id) => w.bouts[id]).some((b) => (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl) && underWay(w, b)) : false;
  if (fn)
    return (
      <button className="go fight" onClick={onClick}>
        <span>Fight night<small>{waiting ? "Back to your fight" : fn.name}</small></span>
        <Icons.glove />
      </button>
    );
  if (decide.length)
    return (
      <button className="go decide" onClick={onClick} title={["Waiting for you:", ...decide.map((m) => `· ${m.subject}`)].join("\n")}>
        <span>Decide<small>{decide.length} waiting</small></span>
        <Icons.alert />
      </button>
    );
  return (
    <button className="go" onClick={onClick} disabled={!!busy} title="Continue (Ctrl+Space)">
      <span>Continue<small>to the next event</small></span>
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
  const run = async (days: number, untilFight = false) => {
    if (ref.current) ref.current.open = false;
    const r = await skipAhead(days, untilFight);
    if (!r) return;
    if (r.stop?.kind === "fight") go("/fightnight");
    else if (r.stop?.kind === "decision" && r.stop.ref) go(`/inbox/${r.stop.ref}`);
    else if (r.summary) go(`/away/${r.summary}`);
  };
  return (
    <details className="skip-menu" ref={ref}>
      <summary className="btn sm" aria-disabled={!!busy} title="Skip ahead, with a summary of what happened">Skip</summary>
      <div className="skip-pop">
        <button className="btn sm" onClick={() => void run(120, true)}>To fight week</button>
        <button className="btn sm" onClick={() => void run(14)}>Two weeks</button>
        <button className="btn sm" onClick={() => void run(30)}>A month</button>
        <button className="btn sm" onClick={() => void run(91)}>Three months</button>
        <p className="tiny dim">Stops early for a fight night or a decision.</p>
      </div>
    </details>
  );
}

/** The results ticker: the latest from the UFC, the PFL and your own fighters. */
function Ticker({ w }: { w: World }) {
  const mine = new Set(w.career.fighters);
  const items = w.news
    .filter((n) => (n.kind === "result" || n.kind === "title" || n.kind === "upset" || n.kind === "signing") && (n.promo === "ufc" || n.promo === "pfl" || n.promo === "one" || n.big || n.fighters?.some((id) => mine.has(id))))
    .slice(0, 14);
  if (items.length < 3) return null;
  const tag = (k: string) => (k === "title" ? "Title" : k === "upset" ? "Upset" : k === "signing" ? "Signed" : "Result");
  return (
    <div className="ticker" aria-label="Latest results">
      <div className="lab">Latest</div>
      <div className="track">
        {[...items, ...items].map((n, i) => (
          <span key={`${n.id}-${i}`} className="it" aria-hidden={i >= items.length}>
            <b>{tag(n.kind)}</b>
            {n.text}
          </span>
        ))}
      </div>
    </div>
  );
}

interface NavItem {
  to: string;
  label: string;
  count?: number;
  /** The count is news rather than a decision: a quieter badge. */
  soft?: boolean;
  /** A rule before it: the career's pages, then the sport's. */
  sep?: boolean;
}

const navOn = (at: string, to: string) => at === to.split("/")[1];

/**
 * The main navigation: as many pages as fit on one line, in order, and the rest under
 * More (the guide and the settings sit in the top bar, or under More on a phone). A
 * hidden row measures every item, so the line is worked out before it is painted.
 */
function MainNav({ items, at }: { items: NavItem[]; at: string }) {
  const innerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(items.length);
  const [open, setOpen] = useState(false);
  const active = items.findIndex((i) => navOn(at, i.to));
  const sig = `${items.map((i) => `${i.label}:${i.count ?? ""}`).join("|")}|${active}`;
  useLayoutEffect(() => {
    const inner = innerRef.current;
    const m = measureRef.current;
    if (!inner || !m) return;
    const calc = () => {
      const cs = getComputedStyle(inner);
      const room = inner.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 8;
      const kids = Array.from(m.children) as HTMLElement[];
      // The last two measure More as it reads normally, and as it reads holding the page you're on.
      const [plain, holding] = kids.splice(-2, 2).map((k) => k.offsetWidth + 2);
      const widths = kids.map((k) => k.offsetWidth + 2);
      if (widths.reduce((s, x) => s + x, 0) <= room) return setFit(widths.length);
      const place = (moreW: number) => {
        let used = 0;
        let n = 0;
        for (const x of widths) {
          if (used + x + moreW > room) break;
          used += x;
          n++;
        }
        return Math.max(1, n);
      };
      let n = place(plain);
      if (active >= n) n = place(holding);
      setFit(n);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(inner);
    ro.observe(m);
    void document.fonts?.ready.then(calc);
    return () => ro.disconnect();
  }, [sig]);
  // The menu closes on a new page, a click or a tap elsewhere, Escape, or when everything fits.
  useEffect(() => setOpen(false), [at]);
  useEffect(() => {
    if (fit >= items.length) setOpen(false);
  }, [fit, items.length]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        moreRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const shown = items.slice(0, fit);
  const hidden = items.slice(fit);
  const activeHidden = active >= fit;
  // On a phone the guide and the settings live under More (the top bar has no room for them).
  const toolOn = navOn(at, "/help") || navOn(at, "/settings");
  const hiddenCount = hidden.reduce((s, i) => s + (i.count ?? 0), 0);
  const badge = (i: NavItem) => !!i.count && <span className={`dot${i.soft ? " soft" : ""}`}>{i.count}</span>;
  return (
    <nav className="bar-nav" aria-label="Main">
      <div className="inner" ref={innerRef}>
        <div className="nav-row">
          {shown.map((i) => (
            <Fragment key={i.to}>
              {i.sep && <span className="sep" />}
              <Link to={i.to} className={navOn(at, i.to) ? "on" : ""} aria-current={navOn(at, i.to) ? "page" : undefined}>
                {i.label}
                {badge(i)}
              </Link>
            </Fragment>
          ))}
        </div>
        {hidden.length > 0 && (
          <div className="nav-more" ref={boxRef}>
            <button ref={moreRef} type="button" className={`nav-more-btn${activeHidden ? " on" : ""}${toolOn ? " on-phone" : ""}`} aria-expanded={open} aria-controls="nav-more-menu" onClick={() => setOpen((o) => !o)}>
              {activeHidden ? items[active].label : "More"}
              {hiddenCount > 0 && !activeHidden && <span className="dot soft">{hiddenCount}</span>}
              <Icons.chevron />
            </button>
            {open && (
              <div className="nav-menu" id="nav-more-menu">
                {hidden.map((i, k) => (
                  <Fragment key={i.to}>
                    {i.sep && k > 0 && <span className="nav-menu-sep" />}
                    <Link to={i.to} className={navOn(at, i.to) ? "on" : ""} aria-current={navOn(at, i.to) ? "page" : undefined}>
                      {i.label}
                      {badge(i)}
                    </Link>
                  </Fragment>
                ))}
                <span className="nav-menu-sep phone-only" />
                <Link to="/help" className={`phone-only${navOn(at, "/help") ? " on" : ""}`} aria-current={navOn(at, "/help") ? "page" : undefined}>
                  Guide
                  <Icons.help />
                </Link>
                <Link to="/settings" className={`phone-only${navOn(at, "/settings") ? " on" : ""}`} aria-current={navOn(at, "/settings") ? "page" : undefined}>
                  Settings
                  <Icons.settings />
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="nav-measure-box" aria-hidden="true">
        <div className="nav-measure" ref={measureRef}>
          {items.map((i) => (
            <span key={i.to} className="nm">
              {i.sep && <span className="sep" />}
              <a>
                {i.label}
                {badge(i)}
              </a>
            </span>
          ))}
          <span className="nm">
            <span className="nav-more-btn">More<Icons.chevron /></span>
          </span>
          <span className="nm">
            <span className="nav-more-btn">{active >= 0 ? items[active].label : "More"}<Icons.chevron /></span>
          </span>
        </div>
      </div>
    </nav>
  );
}

export function Shell() {
  useVersion();
  const w = getState().world!;
  const route = useRoute();
  const page = pageFor(route.parts);
  const t = ymd(w.day);
  const at = route.parts[0] ?? "home";
  const decide = blocking(w).length;
  const u = unread(w);
  const mode = w.career.mode;
  useEffect(() => {
    document.title = `${page.title} · MMA Manager`;
  }, [page.title]);
  const me = w.career.fighters[0] ? w.fighters[w.career.fighters[0]] : undefined;
  const items: NavItem[] = [
    { to: "/home", label: "Home" },
    { to: "/inbox", label: "Inbox", count: decide || u, soft: !decide },
    ...(mode === "fighter"
      ? [
          { to: "/fighter", label: "Profile" },
          { to: "/training", label: "Training" },
          { to: "/fight", label: "Fight" },
          { to: "/media", label: "Media" },
          { to: "/contracts", label: "Contracts" },
          { to: "/finances", label: "Money" },
        ]
      : [
          { to: "/agency", label: "Clients" },
          { to: "/scouting", label: "Scouting" },
          { to: "/training", label: "Training" },
          { to: "/fight", label: "Fights" },
          { to: "/media", label: "Media" },
          { to: "/contracts", label: "Contracts" },
          { to: "/finances", label: "Money" },
        ]),
    { to: "/events", label: "Events", sep: true },
    { to: "/rankings", label: "Rankings" },
    { to: "/amateur", label: "Amateur" },
    { to: "/fighters", label: "Athletes" },
    { to: "/news", label: "News" },
    { to: "/promotions", label: "Promotions" },
    { to: "/promoter", label: "Promoter" },
    { to: "/legacy", label: "Legacy" },
  ];
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="bar-top">
        <div className="inner">
          <Link to="/home" className="wordmark" aria-label="MMA Manager: home">
            <Logo size={28} />
            <span className="full">MMA <b>Manager</b></span>
          </Link>
          <div className="bar-tools">
            <Link to="/help" className={navOn(at, "/help") ? "on" : ""} aria-label="Guide: how to play" title="Guide: how to play" aria-current={navOn(at, "/help") ? "page" : undefined}>
              <Icons.help />
              <span>Guide</span>
            </Link>
            <Link to="/settings" className={navOn(at, "/settings") ? "on" : ""} aria-label="Settings" title="Settings" aria-current={navOn(at, "/settings") ? "page" : undefined}>
              <Icons.settings />
              <span>Settings</span>
            </Link>
          </div>
          <div className="bar-date">
            <div className="d"><span className="dow">{DOW[t.dow]} </span>{fmtDate(w.day, { year: false })}<span className="yr"> {t.y}</span></div>
            <div className="s">
              {mode === "manager" ? w.career.agency?.name : me ? `${me.surname} · ${DIVISIONS[me.div].short}${me.promo ? ` · ${PROMOTIONS[me.promo].short}` : ""}` : "Career"}
            </div>
          </div>
          <div className={`bar-money${w.career.money < 0 ? " neg" : ""}`} title="Bank balance">{money(w.career.money)}</div>
          <SkipMenu />
          <ContinueButton />
        </div>
      </header>
      <MainNav items={items} at={at} />
      <Ticker w={w} />
      <main id="main">
        <Suspense fallback={<Loading />}>
          {page.custom ? (
            page.el
          ) : (
            <>
              <Band eyebrow={page.eyebrow} title={page.title} sub={page.sub} />
              <div className="wrap page-body">{page.el}</div>
            </>
          )}
        </Suspense>
      </main>
    </>
  );
}
