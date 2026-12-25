// The PFL becomes MVP. The PFL and Most Valuable Promotions merged on 30 July 2026: PFL Lyon, on
// 19 December, was the last card under the PFL's name, and from 1 January 2027 the fighters, the
// contracts and the cards run as MVP. Here a world goes through that day (data/promotions.ts holds
// the two names, and which one a date uses): the news, a message, and the sport's history. A career
// saved before the game knew about it has its cards and its news since then renamed when it's opened.

import { ymd } from "../core/time";
import { MVP_DAY, PROMOTIONS, brandOn } from "../data/promotions";
import type { MMAEvent, World } from "../model/types";
import { notify } from "../career/inbox";
import { money } from "../core/util";
import { addNews, fullName } from "./core";
import { chronicle } from "./history";

const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Already MVP's own numbering ("MVP MMA 2"). */
const isNumbered = (ev: MMAEvent) => ev.number !== undefined && ev.name.startsWith(brandOn("pfl", MVP_DAY).cards ?? "MVP MMA");

/**
 * The cards from 2027 on still named by the PFL's way ("PFL Chicago 2") take MVP's numbers, in date
 * order. Returns what each was called, for the texts that name it.
 */
function renameCards(w: World): { was: string; now: string; day: number }[] {
  const ps = w.promos.pfl;
  if (!ps) return [];
  const cards = Object.values(w.events)
    .filter((ev) => ev.promo === "pfl" && ev.day >= MVP_DAY)
    .sort((a, b) => a.day - b.day);
  if (!cards.some((ev) => !isNumbered(ev))) return [];
  const label = brandOn("pfl", MVP_DAY).cards ?? "MVP MMA";
  const first = PROMOTIONS.pfl.firstNumber ?? 2;
  const out: { was: string; now: string; day: number }[] = [];
  cards.forEach((ev, i) => {
    const now = `${label} ${first + i}`;
    if (ev.name !== now) out.push({ was: ev.name, now, day: ev.day });
    ev.name = now;
    ev.number = first + i;
  });
  ps.counter = first + cards.length;
  return out;
}

/** What follows the name when it only says whose it is: "the PFL lightweight title", "the PFL deal". */
const WHOSE = /\b([Tt]he) PFL(?= (?:\w+weight|women|belt|title|interim|undisputed|champion|contract|deal|matchmaker|roster|ranking|record|list|offer|fighter|division|Grand Prix|\d{4})s?\b)/g;

/** A text written under the old name, in the new one's words: "the PFL signs him" becomes "MVP signs him". */
export function inMvpWords(s: string): string {
  return s.replace(WHOSE, "$1 MVP").replace(/\b[Tt]he PFL\b/g, "MVP").replace(/\bProfessional Fighters League\b/g, "Most Valuable Promotions").replace(/\bPFL\b/g, "MVP");
}

/** Every text dated since the change takes the new name, and one that names a renamed card names it right. */
function renameTexts(w: World, cards: { was: string; now: string; day: number }[]): void {
  const byName = new Map<string, { now: string; day: number }[]>();
  for (const c of cards) byName.set(c.was, [...(byName.get(c.was) ?? []), c]);
  // "PFL Chicago 2" before "PFL Chicago", so the longer name isn't cut in half.
  const names = [...byName.keys()].sort((a, b) => b.length - a.length);
  // Cards before the change share names with later ones (PFL Lyon): the nearest in date is meant.
  const before = new Map<string, number[]>();
  for (const ev of Object.values(w.events)) {
    if (ev.promo === "pfl" && ev.day < MVP_DAY) before.set(ev.name, [...(before.get(ev.name) ?? []), ev.day]);
  }
  const fix = (s: string, day: number): string => {
    if (!s.includes("PFL") && !s.includes("Professional Fighters League")) return s;
    let t = s;
    for (const n of names) {
      if (!t.includes(n)) continue;
      const to = byName.get(n)!.reduce((a, b) => (Math.abs(b.day - day) < Math.abs(a.day - day) ? b : a));
      if ((before.get(n) ?? []).some((d) => Math.abs(d - day) < Math.abs(to.day - day))) continue;
      t = t.split(n).join(to.now);
    }
    return day >= MVP_DAY ? inMvpWords(t) : t;
  };
  const walk = (o: unknown, day: number): void => {
    if (!o || typeof o !== "object") return;
    const own = (o as { day?: unknown }).day;
    const d = typeof own === "number" ? own : day;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (typeof v === "string") {
        const t = fix(v, d);
        if (t !== v) (o as Record<string, unknown>)[k] = t;
      } else walk(v, d);
    }
  };
  walk(w.news, w.day);
  walk(w.inbox, w.day);
  walk(w.hist, w.day);
  walk(w.needs, w.day);
  walk(w.stories, w.day);
  // The career's own papers: what the ledger paid for, the moments and the story so far.
  walk(w.career.ledger, w.day);
  walk(w.career.fc, w.day);
}

/** The message everybody gets on the day; a fighter (or a client) signed there hears what it means for the deal. */
function tell(w: World, late: boolean): void {
  const there = w.career.fighters.map((id) => w.fighters[id]).filter((f) => f && f.status === "active" && f.promo === "pfl");
  const mgr = w.career.mode === "manager";
  const mvp = brandOn("pfl", MVP_DAY);
  const since = late ? `Since 1 January 2027 the PFL runs as ${mvp.short}` : `From today the PFL runs as ${mvp.short}`;
  const f = there[0];
  const c = f?.contract;
  const deal = !f
    ? ""
    : mgr && there.length > 1
      ? ` ${there.map((x) => fullName(x)).join(", ")} are signed there: every contract carries over as it is, the fights left and the money.`
      : ` ${mgr ? `${fullName(f)}'s` : "Your"} contract carries over as it is${c ? `: ${c.left} fight${c.left === 1 ? "" : "s"} left at ${money(c.show)}${c.win ? ` + ${money(c.win)}` : " flat"}` : ""}.`;
  notify(w, {
    kind: f ? "contract" : "info",
    fighter: f?.id,
    from: f ? mvp.name : "Around the sport",
    subject: `The PFL is ${mvp.short} now`,
    body: `${since} (${mvp.name}): the two companies merged in July 2026, and the PFL's name went with its last card in Lyon.${deal} The roster, the rankings and the belts go on without a break, under the new name; what was won before 2027 stays the PFL's in the record books.`,
    facts: [
      { k: "Was", v: `${brandOn("pfl", 0).name} (PFL)` },
      { k: "Now", v: `${mvp.name} (${mvp.short})` },
      { k: "Its cards", v: `${mvp.cards} 2, 3, 4… (number 1 was Rousey vs. Carano in May 2026)` },
      { k: "Belts and rankings", v: "Carry over" },
      { k: "Contracts", v: "Carry over", tone: f ? "good" : undefined },
    ],
  });
}

/** The day itself, once, as the world reaches it. */
export function rebrandDaily(w: World): void {
  if (w.mvp || w.day < MVP_DAY) return;
  w.mvp = 1;
  if (!w.promos.pfl) return;
  renameTexts(w, renameCards(w));
  const mvp = brandOn("pfl", MVP_DAY);
  const text = `The PFL is gone: from today it runs as ${mvp.short}, ${mvp.name}. The fighters, the contracts, the rankings and the belts carry on under the new name.`;
  addNews(w, { kind: "other", promo: "pfl", big: true, text });
  chronicle(w, "promo", text);
  tell(w, false);
}

/** A world that begins before the change knows it's coming: the last card, and the day. */
export function rebrandAhead(w: World): void {
  if (w.day >= MVP_DAY || !w.promos.pfl) return;
  const mvp = brandOn("pfl", MVP_DAY);
  addNews(w, { kind: "other", promo: "pfl", text: `PFL Lyon on 19 December is the last card under the PFL's name. After July's merger, everything runs as ${mvp.short} (${mvp.name}) from 1 January 2027.` });
}

/** A career saved before the game knew: opened past the day, it has been MVP since then; before it, only its 2027 cards are renamed. */
export function rebrandOld(w: World): void {
  if (w.mvp || !w.promos.pfl) return;
  const cards = renameCards(w);
  if (w.day < MVP_DAY) {
    if (cards.length) renameTexts(w, cards);
    return;
  }
  w.mvp = 1;
  renameTexts(w, cards);
  // In the sport's history, under its own date.
  const list = ((w.hist ??= {}).timeline ??= []);
  const at = list.findIndex((x) => x.day < MVP_DAY);
  const line = { day: MVP_DAY, kind: "promo" as const, text: `The PFL is gone: from ${ymd(MVP_DAY).d} ${MONTH[ymd(MVP_DAY).m]} ${ymd(MVP_DAY).y} it runs as MVP, Most Valuable Promotions.` };
  if (at < 0) list.push(line);
  else list.splice(at, 0, line);
  tell(w, true);
}
