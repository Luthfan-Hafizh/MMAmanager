// Where everything is (docs/plans/version-6.md): the three pages of every day (Today, Messages, the
// calendar), and five places with their pages: the fight, the fighter, the people, the business, the
// sport. The menu, the phone's menu and the search all read this. Every place says in a few words how
// it stands, and so does a page where it can, so most of the time the menu itself is the answer.

import type { ReactNode } from "react";
import type { Bout, Fighter, World } from "../model/types";
import { guard } from "../core/faults";
import { DOW, fmtDate, ymd } from "../core/time";
import { money } from "../core/util";
import { PROMOTIONS } from "../data/promotions";
import { fightNight } from "../sim/advance";
import { campOf, doneTonight, needsYou } from "../career/waiting";
import { unread } from "../career/inbox";
import { guideNow } from "../career/guide";
import { amRecordText, fOvr, rankLabel, recordText } from "../world/core";
import { upcomingOf } from "../world/calendar";
import { getState } from "../state/store";
import { Icons } from "./icons";
import { fightTab, FIGHT_TABS, type FightTab } from "./fighttab";
import { wantsWord } from "../story/people";

/** A page the menus can open. */
export interface PlacePage {
  to: string;
  label: string;
  icon: () => ReactNode;
  /** Words the search also matches. */
  keys?: string;
  /** Addresses that belong to it besides its own (a card belongs to Events). */
  also?: string[];
  /** Something new there. */
  count?: number;
  /** The count is only for your information: nobody waits for an answer. */
  quiet?: boolean;
  /** How it stands, in a word or two: "Week 2 of 6". */
  note?: string;
  /** For a page that is one part of an address (the fight's four steps): whether it's the one open. */
  tab?: string;
}

export interface Place {
  id: "today" | "fight" | "fighter" | "talk" | "business" | "world";
  label: string;
  to: string;
  icon: () => ReactNode;
  /** How it stands, in two or three words. */
  line: string;
  /** Something there waits on you. */
  hot?: boolean;
  count?: number;
  pages: PlacePage[];
}

const keyOf = (to: string) => to.split("?")[0].split("/")[1];

/** Whether a page is the one at this address ("fight", and the fight's step). */
export const pageOn = (p: PlacePage, at: string, tab?: string): boolean => (at === keyOf(p.to) || !!p.also?.includes(at)) && (!p.tab || p.tab === tab);

/** The place an address belongs to. */
export const placeOf = (list: Place[], at: string): Place | undefined => list.find((x) => x.pages.some((p) => at === keyOf(p.to) || p.also?.includes(at)));

/** The booked fights of your fighters, the soonest first. */
export function fightsAhead(w: World): { f: Fighter; b: Bout }[] {
  return w.career.fighters
    .map((id) => w.fighters[id])
    .filter((f): f is Fighter => !!f && f.status === "active")
    .map((f) => ({ f, b: f.booked ? w.bouts[f.booked] : undefined }))
    .filter((x): x is { f: Fighter; b: Bout } => !!x.b && x.b.status === "booked" && !x.b.pending)
    .sort((x, y) => x.b.day - y.b.day || y.b.order - x.b.order);
}

function fightLine(w: World): { line: string; hot?: boolean } {
  if (fightNight(w)) return { line: "Tonight", hot: true };
  const next = fightsAhead(w)[0];
  if (next) {
    const days = next.b.day - w.day;
    const opp = w.fighters[next.b.a === next.f.id ? next.b.b : next.b.a];
    const who = w.career.fighters.length > 1 ? next.f.surname : opp?.surname ?? "booked";
    const when = days <= 0 ? "Tonight" : days === 1 ? "Tomorrow" : `${days} days`;
    // (A name the menu would have to cut stays off it: Today has it, large.)
    return { line: who.length + when.length > 13 ? when : `${when} · ${who}`, hot: days <= 7 };
  }
  if (w.career.fightOffers.some((o) => o.status === "open")) return { line: "Offer waiting", hot: true };
  const f = w.career.fighters.length === 1 ? w.fighters[w.career.fighters[0]] : undefined;
  if (f?.injury && f.injury.until > w.day) return { line: `Hurt, ${f.injury.until - w.day} days` };
  if (f && f.susp > w.day) return { line: `Out, ${f.susp - w.day} days` };
  return { line: "None booked" };
}

/** The next big card anywhere: "UFC Sat". */
function worldLine(w: World): string {
  const own = w.career.fighters.map((id) => w.fighters[id]?.promo).filter((p): p is NonNullable<typeof p> => !!p);
  const ev = [...new Set(["ufc" as const, ...own])].flatMap((p) => upcomingOf(w, p, 1)).sort((a, b) => a.day - b.day)[0];
  if (!ev) return "The sport";
  const t = ymd(ev.day);
  const name = PROMOTIONS[ev.promo].short;
  const days = ev.day - w.day;
  return `${name} ${days <= 0 ? "today" : days < 7 ? DOW[t.dow] : fmtDate(ev.day, { year: false })}`;
}

/** The fight's four steps in the menu. */
const STEP_ICON: Record<FightTab, () => ReactNode> = { camp: Icons.camp, opponent: Icons.target, plan: Icons.plan, week: Icons.scale };

let cache: { w: World; v: number; list: Place[] } | null = null;

/** The places as they stand now; worked out once for each change of the world. */
export function places(w: World): Place[] {
  const v = getState().version;
  if (cache && cache.w === w && cache.v === v) return cache.list;
  const list = build(w);
  cache = { w, v, list };
  return list;
}

/** One thing the menu says: if it can't be worked out, the menu stands without it (core/faults.ts). */
const told = <T,>(w: World, what: string, work: () => T, other: T): T => guard(w, `the menu, ${what}`, work) ?? other;

function build(w: World): Place[] {
  const fighter = w.career.mode === "fighter";
  const me = w.career.fighters[0] ? w.fighters[w.career.fighters[0]] : undefined;
  const needs = told(w, "what needs you", () => needsYou(w).length, 0);
  const mail = told(w, "the messages", () => unread(w), 0);
  const g = told(w, "the guide", () => guideNow(w), null);
  const ahead = told(w, "the fights ahead", () => fightsAhead(w), []);
  const one = w.career.fighters.length === 1;
  const words = told(w, "the talks", () => wantsWord(w), 0);
  const offers = w.career.contractOffers.filter((o) => o.status === "open").length;
  const night = fightNight(w);
  // The fight's four steps are the pages of its place; with no fight there is one page.
  const base = one || !ahead.length ? "/fight" : `/fight/${ahead[0].f.id}`;
  const first = ahead[0];
  const weeks = told(w, "the camp", () => (first ? campOf(w, first.f)?.line.weeks : undefined), undefined);
  const wk = weeks?.find((c) => c.state === "now");
  const stepNote: Partial<Record<FightTab, string>> = first ? { camp: wk && weeks ? `Week ${wk.n} of ${weeks.length}` : undefined, week: first.b.day - w.day > 7 ? fmtDate(first.b.day - 7, { year: false }) : "Now" } : {};
  const steps: PlacePage[] = ahead.length && !night ? FIGHT_TABS.map((t) => ({ to: `${base}?tab=${t.id}`, label: t.label, icon: STEP_ICON[t.id], tab: t.id, keys: t.keys, note: one ? stepNote[t.id] : undefined })) : [{ to: "/fight", label: "Next fight", icon: Icons.glove, keys: "next fight plan opponent camp scout weight cut scale" }];
  // (An amateur has no deal to count the fights of.)
  const deal = me?.contract && !me.amateur && me.contract.left !== undefined ? me.contract.left : undefined;
  const training: PlacePage = { to: "/training", label: "Training", icon: Icons.training, note: me && one ? `Fatigue ${Math.round(me.fatigue)}` : undefined, keys: "gym camp week drill technique rehab injury" };
  const team: PlacePage = { to: "/team", label: "Team", icon: Icons.users, keys: "coach staff nutritionist hire people scout trust corner" };
  // The gloves are off and nothing else picked yet: no camp, no team, nobody to talk to.
  const over = fighter && !me;
  const all: Place[] = [
    {
      id: "today",
      label: "Today",
      to: "/home",
      icon: Icons.home,
      line: g ? `Step ${g.n} of ${g.of}` : needs ? `${needs} ${needs === 1 ? "needs" : "need"} you` : mail ? `${mail} to read` : "All clear",
      hot: needs > 0,
      count: needs || undefined,
      pages: [
        { to: "/home", label: "Today", icon: Icons.home, keys: "home dashboard overview", also: ["away"] },
        { to: "/inbox", label: "Messages", icon: Icons.inbox, count: mail || undefined, quiet: true, keys: "inbox messages decisions mail" },
        { to: "/calendar", label: "Calendar", icon: Icons.calendar, keys: "calendar agenda dates diary schedule week month deadline" },
      ],
    },
    {
      id: "fight",
      label: fighter ? "Fight" : "Fights",
      to: night ? "/fightnight" : "/fight",
      icon: Icons.glove,
      ...told(w, "the next fight", () => fightLine(w), { line: "" }),
      pages: night ? [{ to: "/fightnight", label: "Fight night", icon: Icons.glove, keys: "fight night live watch" }, { to: "/fight", label: "Camp and plan", icon: Icons.training, keys: "next fight plan opponent camp" }] : [...(doneTonight(w) ? [{ to: "/fightnight", label: "Tonight's result", icon: Icons.trophy, keys: "result report fight night" }] : []), ...steps].map((s, i) => (i ? s : { ...s, also: ["fightnight"] })),
    },
    fighter
      ? {
          id: "fighter",
          label: "Fighter",
          to: "/fighter",
          icon: Icons.user,
          line: me ? told(w, "your fighter", () => [rankLabel(w, me), me.amateur ? amRecordText(me) : recordText(me), rankLabel(w, me) ? null : `${Math.round(fOvr(me))}`].filter(Boolean).join(" · "), "") : "Retired",
          pages: [{ to: "/fighter", label: "Profile", icon: Icons.user, keys: "me fighter stats attributes story record" }, ...(over ? [] : [training, team])],
        }
      : {
          id: "fighter",
          label: "Clients",
          to: "/agency",
          icon: Icons.users,
          line: w.career.fighters.length ? `${w.career.fighters.length} signed` : "None yet",
          hot: !w.career.fighters.length,
          pages: [
            { to: "/agency", label: "Clients", icon: Icons.users, keys: "agency stable roster standing orders", also: ["fighter"] },
            { to: "/scouting", label: "Scouting", icon: Icons.binoculars, keys: "sign pitch prospect" },
            training,
          ],
        },
    {
      id: "talk",
      label: "People",
      to: "/talk",
      icon: Icons.chat,
      line: words ? `${words} ${words === 1 ? "wants" : "want"} a word` : "All quiet",
      hot: words > 0,
      count: words || undefined,
      pages: [
        { to: "/talk", label: "Talk", icon: Icons.chat, keys: "talk people conversation coach manager matchmaker partner family", count: words || undefined },
        { to: "/media", label: "Press and rivals", icon: Icons.mic, keys: "media press hype interview callout rivals social" },
      ],
    },
    {
      id: "business",
      label: "Business",
      to: offers ? "/contracts" : "/finances",
      icon: Icons.briefcase,
      line: offers ? `${offers} ${offers === 1 ? "offer" : "offers"}` : money(w.career.money),
      hot: offers > 0 || w.career.money < 0,
      pages: [
        ...(over ? [] : [{ to: "/contracts", label: "Contracts", icon: Icons.contract, keys: "business deal offer sign manager standing orders", count: offers || undefined, note: deal !== undefined && one ? (deal ? `${deal} ${deal === 1 ? "fight" : "fights"} left` : "Done") : undefined }]),
        { to: "/finances", label: "Money", icon: Icons.bank, keys: "business finances bank purse sponsor tax cash loan budget jobs" },
        { to: "/promoter", label: w.career.promoter ? "Your promotion" : "Own a promotion", icon: Icons.briefcase, keys: "promoter own promotion tickets buy owner" },
      ],
    },
    {
      id: "world",
      label: "The sport",
      to: "/events",
      icon: Icons.trophy,
      line: told(w, "the next card", () => worldLine(w), "The sport"),
      pages: [
        { to: "/events", label: "Events", icon: Icons.cage, keys: "schedule cards results", also: ["event"] },
        { to: "/rankings", label: "Rankings", icon: Icons.ranks, keys: "top 15 champions divisions p4p" },
        { to: "/news", label: "News", icon: Icons.news, keys: "headlines results" },
        { to: "/fighters", label: "Athletes", icon: Icons.users, keys: "fighters search roster" },
        { to: "/compare", label: "Compare", icon: Icons.versus, keys: "versus head to head" },
        { to: "/promotions", label: "Promotions", icon: Icons.building, keys: "ufc pfl mvp one ladder" },
        { to: "/titles", label: "Titles", icon: Icons.belt, keys: "title history champions belts lineage bmf" },
        { to: "/amateur", label: "Amateur", icon: Icons.medal, keys: "immaf circuit gamma medals championships" },
        { to: "/legacy", label: "Legacy", icon: Icons.star, keys: "records hall of fame history" },
      ],
    },
  ];
  return over ? all.filter((x) => x.id !== "fight" && x.id !== "talk") : all;
}

/** What belongs to the game itself, at the end of the row. */
export const OWN_PAGES: PlacePage[] = [
  { to: "/help", label: "Guide", icon: Icons.help, keys: "how to play help" },
  { to: "/settings", label: "Settings", icon: Icons.settings, keys: "theme save quit" },
];

export { fightTab };
