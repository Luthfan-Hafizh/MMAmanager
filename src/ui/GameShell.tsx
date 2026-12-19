// The game shell, loaded once a career is open (ui/App.tsx): a dark sidebar with the career's pages and the
// sport's, a broadcast bar on top (where you are, the date, the bank, Continue), then the page under a poster band.
// Ctrl+K jumps to any page or fighter; on a phone a tab bar sits at the foot and the sidebar slides in.

import { SoundToggle } from "./Sound";
import { pushMusic } from "../state/sound";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { fmtDate, DOW, ymd } from "../core/time";
import { money, plainName } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import { blocking, unread } from "../career/inbox";
import { fightNight } from "../sim/advance";
import { decisions } from "../career/waiting";
import { guideNow } from "../career/guide";
import { headGuide } from "./guide";
import { continueOn } from "./continue";
import { weeksToCome } from "../career/campmix";
import { getState, skipAhead, toast, useStore, useVersion } from "../state/store";
import { underWay } from "../state/live";
import { Icons, Logo } from "./icons";
import { canFull, toggleFull, useFull } from "../state/screen";
import { go, Link, useRoute } from "./router";
import { Peek } from "./peek";
import { findOptions, focusPanel, matchesAll } from "./findable";
import { Band, SectionContext, type SectionNav } from "./art";
import { Loading } from "./components";
import { Home } from "./pages/Home";

// Pages load when first opened, so the first visit (on a phone above all) downloads less.
const Inbox = lazy(() => import("./pages/Inbox").then((m) => ({ default: m.Inbox })));
const FighterPage = lazy(() => import("./pages/FighterPage").then((m) => ({ default: m.FighterPage })));
const Training = lazy(() => import("./pages/Training").then((m) => ({ default: m.Training })));
const Team = lazy(() => import("./pages/Team").then((m) => ({ default: m.Team })));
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

import type { World } from "../model/types";
import { amRecordText, fOvr, fullName, recordText } from "../world/core";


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
      return { title: "Training", eyebrow: "The gym", sub: "The head coach builds the week from the focus you agree. Growth slows near the ceiling and with age.", el: <Training id={p1} /> };
    case "team":
      return { title: "Team", eyebrow: "Your people", sub: "The gym's coaches, the people of your own, and the manager.", el: <Team id={p1} /> };
    case "fight":
      return { title: mode === "manager" ? "Fights" : "Next fight", el: <NextFight id={p1} />, custom: true };
    case "fightnight":
      return { title: "Fight night", el: <FightNight />, custom: true };
    case "media":
      return p1 === "session" && p2 ? { title: "Press conference", el: <PressRoom sid={p2} />, custom: true } : { title: "Media", el: <Media id={p1} />, custom: true };
    case "contracts":
      return { title: "Contracts", eyebrow: "Business", sub: "Deals, offers, counter offers and the manager.", el: <Contracts id={p1} /> };
    case "promoter":
      return { title: w.career.promoter ? PROMOTIONS[w.career.promoter.id].name : "Own a promotion", eyebrow: w.career.promoter ? "Your promotion" : "Promoter", sub: "The tickets, the main events, the books.", el: <Promoter /> };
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
  const decide = decisions(w);
  const fn = fightNight(w);
  const onClick = () => void continueOn();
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
  // The guided first camp waits for the days to pass: this is the button it's about.
  const g = guideNow(w);
  return (
    <button className={`go${g && !g.to ? " gd-go" : ""}`} data-snd="continue" onClick={onClick} disabled={!!busy} title="Continue (Ctrl+Space)">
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
      <summary className="btn sm" aria-disabled={!!busy} title="Skip ahead, with a summary of what happened">Skip</summary>
      <div className="skip-pop">
        <button className="btn sm" onClick={() => void run(120, true)}>To fight week</button>
        <button className="btn sm" onClick={() => void run(14)}>Two weeks</button>
        <button className="btn sm" onClick={() => void run(30)}>A month</button>
        <button className="btn sm" onClick={() => void run(91)}>Three months</button>
        <p className="tiny dim">Stops early for a fight night, a decision or a fight camp starting.</p>
      </div>
    </details>
  );
}

/**
 * What's waiting, under the top bar on every page: a fight night, the decisions, the next fight
 * and the camp for it, an injury, unread mail and an empty bank, each one click from where it
 * gets done. Nothing waiting: the bar says so and offers the matchmaker.
 */
function NowBar({ w }: { w: World }) {
  const items: { to: string; tone?: "red" | "warn" | "bad" | "guide" | "camp"; icon: () => ReactNode; text: ReactNode; key: string; fill?: number; onClick?: () => void }[] = [];
  const g = guideNow(w);
  if (g?.to) items.push({ key: "guide", to: g.to, tone: "guide", icon: Icons.help, text: <><b>Step {g.n} of {g.of}</b> {g.title}</>, onClick: () => headGuide(g) });
  const fn = fightNight(w);
  if (fn) items.push({ key: "fn", to: "/fightnight", tone: "red", icon: Icons.glove, text: <><b>Fight night</b> {fn.name}</> });
  const decide = blocking(w);
  if (decide.length) items.push({ key: "dec", to: `/inbox/${decide[0].id}`, tone: "warn", icon: Icons.alert, text: <><b>{decide.length}</b> {decide.length === 1 ? "decision" : "decisions"} waiting</> });
  // The next fight of each of your fighters, soonest first (a manager's stable shows the first three).
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f) => f && f.status === "active");
  const booked = mine
    .map((f) => ({ f, b: f.booked ? w.bouts[f.booked] : undefined }))
    .filter((x) => x.b && x.b.status === "booked" && !x.b.pending)
    .sort((x, y) => x.b!.day - y.b!.day);
  const one = mine.length === 1;
  for (const { f, b } of booked.slice(0, 3)) {
    const days = b!.day - w.day;
    const opp = w.fighters[b!.a === f.id ? b!.b : b!.a];
    const to = one ? "/fight" : `/fight/${f.id}`;
    if (days > 0) items.push({ key: `b-${f.id}`, to, tone: days <= 7 ? "red" : undefined, icon: Icons.calendar, text: <>{one ? "" : `${f.surname}: `}<b>{days === 1 ? "tomorrow" : `${days} days`}</b> to {opp ? opp.surname : "the fight"}</> });
    const camp = w.career.fc[f.id]?.camp;
    if (camp && camp.bout === b!.id && w.day >= camp.start) {
      // Counted as the camp's timeline counts them: a training week each Monday from the signing to the fight.
      const all = Math.max(1, weeksToCome(camp.start, b!.day));
      const wk = Math.max(1, all - weeksToCome(w.day, b!.day));
      // Inside seven weeks it's the fight camp proper, and the chip says so from any page.
      const on = days > 0 && days <= 49;
      items.push({ key: `c-${f.id}`, to: `${to}?tab=camp`, tone: on ? "camp" : undefined, fill: on ? wk / all : undefined, icon: Icons.training, text: <>{on ? <b>{one ? "Fight camp" : `${f.surname}'s camp`}</b> : one ? "Camp" : `${f.surname}'s camp`}{on ? " " : ": "}week <b>{wk}</b> of {all}</> });
    }
  }
  if (one && mine[0] && !booked.length && !fn) items.push({ key: "nofight", to: "/fight", icon: Icons.glove, text: <>No fight booked: <b>ask the matchmaker</b></> });
  for (const f of mine) {
    if (f.injury && f.injury.until > w.day) items.push({ key: `i-${f.id}`, to: `/fighter/${f.id}`, tone: "bad", icon: Icons.medkit, text: <>{one ? "Injured" : `${f.surname} injured`}: <b>{f.injury.until - w.day} days</b></> });
  }
  const un = unread(w) - decide.length;
  if (un > 0) items.push({ key: "mail", to: "/inbox", icon: Icons.inbox, text: <><b>{un}</b> unread</> });
  if (w.career.money < 0) items.push({ key: "money", to: "/finances", tone: "bad", icon: Icons.money, text: <>Bank <b>{money(w.career.money)}</b></> });
  if (!items.length) return null;
  return (
    <nav className="now-bar" aria-label="What's waiting">
      <span className="now-l">Now</span>
      {items.map((it) => (
        <Link key={it.key} to={it.to} className={`now-it${it.tone ? ` ${it.tone}` : ""}`} onClick={it.onClick}>
          <it.icon />
          <span>{it.text}</span>
          {it.fill !== undefined && <span className="now-fill" aria-hidden="true"><i style={{ width: `${Math.round(it.fill * 100)}%` }} /></span>}
        </Link>
      ))}
    </nav>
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

/** A page the menu can open. */
interface NavPage {
  to: string;
  label: string;
  icon: () => ReactNode;
  /** Words the quick jump also matches. */
  keys?: string;
  /** Addresses that belong to it besides its own (a card belongs to Events). */
  also?: string[];
}

interface NavItem extends NavPage {
  count?: number;
  /** The count is news rather than a decision: a quieter badge. */
  soft?: boolean;
  /** The entry's pages when it has several: a row across the top of each of them. */
  pages?: NavPage[];
}

const keyOf = (to: string) => to.split("/")[1];
const isAt = (at: string, p: NavPage) => at === keyOf(p.to) || !!p.also?.includes(at);
const navOn = (at: string, i: NavItem) => isAt(at, i) || !!i.pages?.some((p) => isAt(at, p));

/**
 * The menu: home and the inbox, then your own career and the sport around it. Pages that belong
 * together share an entry and are tabs of one another (docs/plans/roadmap.md, item 45). Owning a
 * promotion is a tab of Promotions from the start, so it can be found before it can be bought.
 */
function navGroups(w: World): { title?: string; items: NavItem[] }[] {
  const decide = blocking(w).length;
  const u = unread(w);
  const fighter = w.career.mode === "fighter";
  const media: NavPage = { to: "/media", label: "Media", icon: Icons.mic, keys: "press hype interview callout rivals social" };
  const training: NavItem = { to: "/training", label: "Training", icon: Icons.training, keys: "gym camp week drill technique rehab injury" };
  const business: NavItem = {
    to: "/contracts", label: "Business", icon: Icons.briefcase,
    pages: [
      { to: "/contracts", label: "Contracts", icon: Icons.contract, keys: "business deal offer sign manager standing orders" },
      { to: "/finances", label: "Money", icon: Icons.money, keys: "business finances bank purse sponsor tax cash loan budget jobs" },
    ],
  };
  const mine: NavItem[] = fighter
    ? [
        { to: "/fighter", label: "Profile", icon: Icons.user, pages: [{ to: "/fighter", label: "Profile", icon: Icons.user, keys: "me fighter stats attributes" }, media] },
        training,
        { to: "/team", label: "Team", icon: Icons.users, keys: "coach staff nutritionist hire people scout trust corner" },
        { to: "/fight", label: "Fight", icon: Icons.glove, keys: "next fight plan opponent camp scout weight cut scale", also: ["fightnight"] },
        business,
      ]
    : [
        { to: "/agency", label: "Clients", icon: Icons.users, pages: [{ to: "/agency", label: "Clients", icon: Icons.users, keys: "agency stable roster standing orders", also: ["fighter"] }, media] },
        { to: "/scouting", label: "Scouting", icon: Icons.binoculars, keys: "sign pitch prospect" },
        training,
        { to: "/fight", label: "Fights", icon: Icons.glove, keys: "next fight plan opponent camp scout weight cut scale", also: ["fightnight"] },
        business,
      ];
  const promotions: NavPage = { to: "/promotions", label: "Promotions", icon: Icons.building, keys: "ufc pfl one ladder" };
  const rankings: NavPage = { to: "/rankings", label: "Rankings", icon: Icons.trophy, keys: "top 15 champions divisions p4p" };
  const events: NavPage = { to: "/events", label: "Events", icon: Icons.calendar, keys: "schedule cards results", also: ["event"] };
  const athletes: NavPage = { to: "/fighters", label: "Athletes", icon: Icons.search, keys: "fighters search roster" };
  return [
    {
      items: [
        { to: "/home", label: "Home", icon: Icons.home, keys: "dashboard overview", also: ["away"] },
        { to: "/inbox", label: "Inbox", icon: Icons.inbox, count: decide || u, soft: !decide, keys: "messages decisions mail" },
      ],
    },
    { title: fighter ? "You" : "Your agency", items: mine },
    {
      title: "World",
      items: [
        { ...events, pages: [events, { to: "/news", label: "News", icon: Icons.news, keys: "headlines results" }] },
        { ...rankings, pages: [rankings, { to: "/titles", label: "Title history", icon: Icons.belt, keys: "champions belts lineage titles bmf" }, { to: "/amateur", label: "Amateur", icon: Icons.medal, keys: "immaf circuit gamma medals championships" }] },
        { ...athletes, pages: [athletes, { to: "/compare", label: "Compare", icon: Icons.scale, keys: "versus head to head" }] },
        { ...promotions, pages: [promotions, { to: "/promoter", label: w.career.promoter ? "Your promotion" : "Own a promotion", icon: Icons.briefcase, keys: "promoter own promotion tickets buy owner" }] },
        { to: "/legacy", label: "Legacy", icon: Icons.belt, keys: "records hall of fame history" },
      ],
    },
  ];
}

/** The row of pages the one you're on belongs to; nothing for a page that stands alone. */
function sectionFor(w: World, at: string, parts: string[]): SectionNav | null {
  const item = navGroups(w).flatMap((g) => g.items).find((i) => i.pages && navOn(at, i));
  // A look at another fighter isn't a page of the athletes' list: their hero keeps its whole height.
  if (!item?.pages || (at === "fighters" && parts[0] === "fighter")) return null;
  // From one client's page to the same client's media.
  const one = parts[1] && w.career.fighters.includes(parts[1]) ? parts[1] : null;
  return { label: item.label, pages: item.pages.map((p) => ({ to: p.to === "/media" && one ? `/media/${one}` : p.to, label: p.label, on: isAt(at, p) })) };
}

/** Who the career is about, at the top of the sidebar: the fighter (or the agency) at a glance. */
function SideCard({ w }: { w: World }) {
  const me = w.career.fighters[0] ? w.fighters[w.career.fighters[0]] : undefined;
  if (w.career.mode === "manager")
    return (
      <Link to="/agency" className="side-me" title="Your agency">
        <span className="side-me-ovr agency"><Icons.briefcase /></span>
        <span className="side-me-t">
          <b>{w.career.agency?.name ?? w.career.name}</b>
          <small>{w.career.fighters.length} client{w.career.fighters.length === 1 ? "" : "s"}</small>
        </span>
      </Link>
    );
  if (!me) return null;
  const o = Math.round(fOvr(me));
  return (
    <Link to="/fighter" className="side-me" title="Your profile">
      <span className="side-me-ovr">{o}</span>
      <span className="side-me-t">
        <b>{fullName(me)}</b>
        <small>{me.amateur ? amRecordText(me) : recordText(me)} · {DIVISIONS[me.div].short}{me.promo ? ` · ${PROMOTIONS[me.promo].short}` : ""}</small>
      </span>
    </Link>
  );
}

/**
 * The sidebar: the career's pages, then the sport's, with the guide and settings at the foot.
 * On a desktop it folds to a rail of icons; on a phone it slides in over the page.
 */
function Sidebar({ w, at, open, rail, onRail, onClose, onJump }: { w: World; at: string; open: boolean; rail: boolean; onRail: () => void; onClose: () => void; onJump: () => void }) {
  const groups = navGroups(w);
  const badge = (i: NavItem) => !!i.count && <span className={`side-dot${i.soft ? " soft" : ""}`}>{i.count}</span>;
  const item = (i: NavItem) => (
    <Link key={i.to} to={i.to} className={`side-a${navOn(at, i) ? " on" : ""}`} aria-current={navOn(at, i) ? "page" : undefined} title={rail ? i.label : undefined}>
      <span className="side-i">{i.icon()}</span>
      <span className="side-l">{i.label}</span>
      {badge(i)}
    </Link>
  );
  return (
    <>
      <div className={`side-scrim${open ? " open" : ""}`} onClick={onClose} aria-hidden="true" />
      <aside className={`side${open ? " open" : ""}`} aria-label="Main">
        <div className="side-top">
          <Link to="/home" className="side-brand" aria-label="MMA Manager: home">
            <Logo size={30} />
            <span className="side-word">MMA<b>Manager</b></span>
          </Link>
          <button className="side-close" onClick={onClose} aria-label="Close the menu"><Icons.x /></button>
        </div>
        <SideCard w={w} />
        <button className="side-jump" onClick={onJump} title="Jump to a page or a fighter (Ctrl+K)">
          <Icons.search />
          <span className="side-l">Jump to…</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav className="side-nav">
          {groups.map((g) => (
            <div key={g.title ?? "top"} className="side-g">
              {g.title && <div className="side-h">{g.title}</div>}
              {g.items.map(item)}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          {item({ to: "/help", label: "Guide", icon: Icons.help })}
          {item({ to: "/settings", label: "Settings", icon: Icons.settings })}
          <FullButton />
          <button className="side-a side-fold" onClick={onRail} aria-label={rail ? "Widen the menu" : "Fold the menu"} title={rail ? "Widen the menu" : "Fold the menu"}>
            <span className="side-i"><Icons.rail /></span>
            <span className="side-l">Fold the menu</span>
          </button>
        </div>
      </aside>
    </>
  );
}

/** Full screen, from the sidebar's foot (Alt+Enter does the same). */
function FullButton() {
  const full = useFull();
  if (!canFull()) return null;
  const label = full ? "Leave full screen" : "Full screen";
  return (
    <button className="side-a side-fold side-full" onClick={() => void toggleFull()} aria-label={label} title={`${label} (Alt+Enter)`}>
      <span className="side-i">{full ? <Icons.unfull /> : <Icons.full />}</span>
      <span className="side-l">{label}</span>
    </button>
  );
}

/** The phone's tab bar: the five places a career goes most, the rest under Menu. */
function TabBar({ w, at, onMenu }: { w: World; at: string; onMenu: () => void }) {
  const all = navGroups(w).flatMap((g) => g.items);
  const tabs = ["/home", "/inbox", "/fight", w.career.mode === "fighter" ? "/fighter" : "/agency"].map((to) => all.find((i) => i.to === to)!);
  return (
    <nav className="tabbar" aria-label="Quick">
      {tabs.map((i) => (
        <Link key={i.to} to={i.to} className={navOn(at, i) ? "on" : ""} aria-current={navOn(at, i) ? "page" : undefined}>
          <span className="tb-i">{i.icon()}{!!i.count && <span className={`side-dot${i.soft ? " soft" : ""}`}>{i.count}</span>}</span>
          {i.label}
        </Link>
      ))}
      <button onClick={onMenu}>
        <span className="tb-i"><Icons.menu /></span>
        Menu
      </button>
    </nav>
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
  // Every page by its own name, the ones that share a menu entry too.
  const all: { p: NavPage; sub: string }[] = navGroups(w).flatMap((g) => g.items).flatMap((i) => (i.pages ?? [i]).map((p) => ({ p, sub: p.to === i.to && p.label === i.label ? "Page" : `Page · ${i.label}` })));

  all.push({ p: { to: "/help", label: "Guide", icon: Icons.help, keys: "how to play help" }, sub: "Page" }, { p: { to: "/settings", label: "Settings", icon: Icons.settings, keys: "theme save quit" }, sub: "Page" });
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
      .filter((id) => norm(`${PROMOTIONS[id].name} ${PROMOTIONS[id].short}`).includes(t))
      .slice(0, 5)
      .map((id) => ({ key: `o:${id}`, to: `/promotions/${id}`, label: PROMOTIONS[id].name, sub: "Promotion", icon: <Icons.building /> }));
  }
  const hits = [...pages.slice(0, t ? 6 : 30), ...options, ...fighters, ...promos];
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
  const w = getState().world!;
  const route = useRoute();
  const page = pageFor(route.parts);
  const t = ymd(w.day);
  // Another fighter's page belongs under Athletes; your own under Profile.
  const p0 = route.parts[0] ?? "home";
  const at = p0 === "fighter" && route.parts[1] && !w.career.fighters.includes(route.parts[1]) ? "fighters" : p0;
  const section = sectionFor(w, at, route.parts);
  const mode = w.career.mode;
  const [open, setOpen] = useState(false);
  const [jump, setJump] = useState(false);
  const [rail, setRail] = useState(() => {
    try {
      return localStorage.getItem("mmam:rail") === "1";
    } catch {
      return false;
    }
  });
  const toggleRail = () =>
    setRail((r) => {
      try {
        localStorage.setItem("mmam:rail", r ? "0" : "1");
      } catch {
        /* private mode */
      }
      return !r;
    });
  useEffect(() => {
    document.title = `${page.title} · MMA Manager`;
  }, [page.title]);
  // A new page closes the phone's menu and starts at the top.
  useEffect(() => setOpen(false), [route.parts.join("/")]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setJump((j) => !j);
      } else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    document.body.classList.toggle("side-locked", open);
  }, [open]);
  const me = w.career.fighters[0] ? w.fighters[w.career.fighters[0]] : undefined;
  const week = Math.floor((w.day - w.start) / 7) + 1;
  return (
    <div className={`app${rail ? " rail" : ""}`}>
      <a className="skip" href="#main">Skip to content</a>
      <Sidebar w={w} at={at} open={open} rail={rail} onRail={toggleRail} onClose={() => setOpen(false)} onJump={() => { setOpen(false); setJump(true); }} />
      <div className="col">
        <header className="bar-top">
          <div className="inner">
            <button className="menu-btn" onClick={() => setOpen(true)} aria-label="Open the menu"><Icons.menu /></button>
            <Link to="/home" className="bar-logo" aria-label="MMA Manager: home"><Logo size={26} /></Link>
            <div className="bar-where">
              <span className="bar-crumb">{mode === "manager" ? w.career.agency?.name ?? "Agency" : me ? fullName(me) : "Career"}</span>
              <span className="bar-page">{page.title}</span>
            </div>
            <SoundToggle className="bar-snd" settingsHref="#/settings" />
            <button className="bar-search" onClick={() => setJump(true)} aria-label="Jump to a page or a fighter" title="Jump to (Ctrl+K)">
              <Icons.search />
              <span>Search</span>
              <kbd>Ctrl K</kbd>
            </button>
            <div className="bar-date" title={`Week ${week} of the career`}>
              <div className="d"><span className="dow">{DOW[t.dow]} </span>{fmtDate(w.day, { year: false })}<span className="yr"> {t.y}</span></div>
              <div className="s">Week {week}</div>
            </div>
            <div className={`bar-money${w.career.money < 0 ? " neg" : ""}`} title="Bank balance">
              <span className="s">Bank</span>
              {money(w.career.money)}
            </div>
            <SkipMenu />
            <ContinueButton />
          </div>
        </header>
        <Ticker w={w} />
        {/* Home opens with the same news, in full: what needs you (homeparts.tsx). */}
        {at !== "home" && <NowBar w={w} />}
        <main id="main" key={route.parts[0] ?? "home"}>
          <SectionContext.Provider value={section}>
            <Suspense fallback={<Loading />}>
              {page.custom ? (
                page.el
              ) : (
                <>
                  <Band eyebrow={page.eyebrow} title={page.title} sub={page.sub} word={page.title} />
                  <div className="wrap page-body">{page.el}</div>
                </>
              )}
            </Suspense>
          </SectionContext.Provider>
        </main>
      </div>
      <TabBar w={w} at={at} onMenu={() => setOpen(true)} />
      {jump && <Jump w={w} onClose={() => setJump(false)} />}
      <Peek w={w} />
    </div>
  );
}
