// What is on the calendar: the days ahead with something on them, each under its topic. The strip in
// the bar, the calendar page and the line under Continue all read this. Only what's already known is
// here (a fight and the days its camp turns on, an answer somebody waits for, a cast coming off, a
// card): what a week brings by surprise stays a surprise.

import { habitOf } from "./habits";
import type { Bout, Fighter, Message, World } from "../model/types";
import { fmtDate, isMonday, nextDow, ymd } from "../core/time";
import { lowerStart, money, plural } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import { signedFight } from "../world/core";
import { isBeltFight, stakeFor } from "../world/belts";
import { onSeries } from "../world/oneseries";
import { openScenes, openVows, personOf } from "../story/engine";
import { chapterLabel } from "./chapters";
import { deadlineOf, invitations } from "./waiting";
import { followed } from "./follow";
import { ifwDates } from "./ifw";
import { blocking } from "./inbox";
import { scoutOf } from "./scout";
import { flightDay, tripOf } from "./trip";

/** What a thing is about. Each has one colour and one mark wherever it turns up (ui/topics.tsx). */
export type Topic = "fight" | "camp" | "people" | "money" | "press" | "body" | "sport";
export const TOPICS: Topic[] = ["fight", "camp", "body", "people", "press", "money", "sport"];
export const TOPIC_NAMES: Record<Topic, string> = { fight: "Fights", camp: "Camp and training", body: "Body and weight", people: "People", press: "Press", money: "Business", sport: "The sport" };

const KIND: Record<Message["kind"], Topic> = { offer: "fight", result: "fight", title: "fight", contract: "money", money: "money", sponsor: "money", camp: "camp", training: "camp", injury: "body", weighin: "body", media: "press", life: "people", client: "people", info: "sport", news: "sport", ranking: "sport" };
export const topicOf = (m: Pick<Message, "kind" | "from">): Topic => (m.kind === "info" && /coach|manager|team|analyst/i.test(m.from) ? "camp" : KIND[m.kind] ?? "sport");

export interface AgendaItem {
  day: number;
  topic: Topic;
  title: string;
  line?: string;
  to?: string;
  /** Good to know, and no more: it's on the calendar page, without a dot in the strip. */
  small?: true;
  /** The days stop there: what Continue says it goes to. */
  stop?: true;
  /** The night itself. */
  big?: true;
  /** What it's called where there's room for two words: a day in the calendar. */
  short?: string;
}

const MONTH = (day: number) => ymd(day);

/** The days a booked fight turns on, from the signing to the night. */
function fightDays(w: World, f: Fighter, b: Bout, many: boolean): AgendaItem[] {
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const ev = w.events[b.ev];
  const camp = w.career.fc[f.id]?.camp;
  const page = many ? `/fight/${f.id}` : "/fight";
  const who = many ? `${f.surname}: ` : "";
  const vs = opp?.surname ?? "the fight";
  const stake = isBeltFight(b) ? stakeFor(w, b, f.id) : null;
  const out: AgendaItem[] = [
    { day: b.day, topic: "fight", big: true, stop: true, title: `${f.surname} vs ${opp ? opp.surname : "to be named"}`, short: many ? f.surname : `vs ${opp ? opp.surname : "?"}`, line: [stake, ev?.name, ev?.city].filter(Boolean).join(" · "), to: ev ? `/event/${ev.id}` : page },
    { day: b.day - 1, topic: "body", stop: true, title: `${who}Weigh-in`, short: many ? `${f.surname}, scale` : "Weigh-in", line: `The scale and the face-off with ${vs}`, to: `${page}?tab=week` },
    { day: b.day - 3, topic: "press", ...(habitOf(w, "media") ? {} : { stop: true as const }), title: `${who}Media day`, short: many ? `${f.surname}, press` : "Media day", line: habitOf(w, "media") === "team" ? "The team takes the questions" : `Questions about ${vs}`, to: `${page}?tab=week` },
  ];
  if (!camp || camp.bout !== b.id) return out;
  const trip = tripOf(w, f, b);
  if (trip) out.push({ day: flightDay(b, camp), topic: "camp", title: `${who}Fly to ${trip.to.city}`, short: "Flight", to: `${page}?tab=week` });
  const len = b.day - camp.start;
  // (Reports come with the week's work, on a Monday.)
  if (w.career.mode === "fighter" && scoutOf(w, f).own) {
    if (len >= 21) out.push({ day: nextDow(b.day - Math.floor(len / 2), 0), topic: "camp", title: `Second report on ${vs}`, short: "Second report", to: `${page}?tab=opponent` });
    out.push({ day: nextDow(b.day - 7, 0), topic: "camp", title: `Last report on ${vs}`, short: "Last report", to: `${page}?tab=opponent` });
  }
  if (len > 49 && !camp.opened) out.push({ day: b.day - 42, topic: "camp", stop: true, title: `${who}Fight camp starts`, short: "Camp starts", line: `Six weeks to ${vs}`, to: `${page}?tab=camp` });
  if (len >= 28) out.push({ day: b.day - 15, topic: "camp", title: `${who}Last hard week`, short: "Last hard week", line: "Then the taper", to: `${page}?tab=camp`, small: true });
  return out;
}

/** Everything known that falls on the days from `from`, `days` of them, in order. */
export function agenda(w: World, from: number, days: number): AgendaItem[] {
  const end = from + days;
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f);
  const many = mine.length > 1;
  const out: AgendaItem[] = [];
  const own = new Set<string>();
  for (const f of mine) {
    const fc = w.career.fc[f.id];
    const who = many ? `${f.surname}: ` : "";
    const b = f.booked ? w.bouts[f.booked] : undefined;
    if (b && b.status === "booked" && !b.pending) {
      own.add(b.ev);
      out.push(...fightDays(w, f, b, many));
    }
    if (f.injury && f.injury.until > w.day) out.push({ day: f.injury.until, topic: "body", stop: true, title: `${who}Fit again`, short: many ? `${f.surname}, fit` : "Fit again", line: f.injury.name, to: many ? `/training/${f.id}` : "/training" });
    if (f.susp > w.day) out.push({ day: f.susp, topic: "body", title: f.suspWhy ? `${who}The suspension ends` : `${who}Medical rest ends`, short: many ? `${f.surname}, cleared` : "Cleared", line: "Free to fight", to: many ? `/fighter/${f.id}` : "/fighter" });
    if (!fc) continue;
    if (fc.chapter && fc.chapter.until < end) out.push({ day: fc.chapter.until, topic: "press", title: `${who}The goal is due`, short: "Goal due", line: chapterLabel(fc.chapter), to: many ? `/fighter/${f.id}` : "/fighter" });
    if (fc.scholar) out.push({ day: fc.scholar.until, topic: "money", title: `${who}The scholarship ends`, short: "Scholarship", line: w.gyms[fc.scholar.gym]?.name, to: "/training" });
    if (fc.trip) out.push({ day: fc.trip.until, topic: "camp", title: `${who}Home from ${fc.trip.place}`, short: "Home again", to: "/training" });
    if (fc.weightAsk && !fc.weightAsk.outcome) out.push({ day: fc.weightAsk.due, topic: "fight", title: `${who}The answer about ${DIVISIONS[fc.weightAsk.to].name.toLowerCase()}`, short: "An answer", to: "/contracts" });
  }
  // Somebody waits for an answer, and until when.
  for (const m of blocking(w)) {
    const by = deadlineOf(w, m);
    if (by !== undefined && !m.past) out.push({ day: by, topic: topicOf(m), title: "Last day to answer", short: "Answer due", line: m.subject, to: `/inbox/${m.id}` });
  }
  for (const n of invitations(w)) if (n.by !== undefined) out.push({ day: n.by, topic: n.msg ? topicOf(n.msg) : "people", title: "Last day to say yes", short: "Last chance", line: n.title, to: n.to });
  for (const s of openScenes(w)) {
    if (s.until === undefined || s.done || !w.fighters[s.fighter]) continue;
    const p = personOf(w, w.fighters[s.fighter], s.who);
    if (p) out.push({ day: s.until, topic: "people", title: `${p.call} stops waiting`, short: "Talk, last day", line: "Then it settles itself", to: `/talk/${encodeURIComponent(p.key)}` });
  }
  for (const v of openVows(w)) out.push({ day: v.due, topic: "people", title: "Your word is due", short: "Your word", line: `You said you'd ${v.text}`, to: "/talk" });
  for (const s of w.career.sponsors) if (s.until !== undefined) out.push({ day: s.until, topic: "money", title: `${s.brand} runs out`, short: "Sponsor ends", line: s.monthly ? `${money(s.monthly)} a month` : `${money(s.perFight)} a fight`, to: "/finances", small: true });
  // The year's own dates.
  for (let y = MONTH(from).y; y <= MONTH(end).y; y++) {
    const { from: a, to: z } = ifwDates(y);
    if (w.career.mode === "manager" || w.career.fc[w.career.fighters[0]]?.manager) out.push({ day: a, topic: "money", title: "International Fight Week", short: "Fight Week", line: `Las Vegas, to ${fmtDate(z, { year: false })}`, to: "/contracts", small: true });
  }
  for (let d = Math.max(from, w.day + 1); d < end; d++) {
    const t = ymd(d);
    if (t.d === 1) out.push(t.m === 0 ? { day: d, topic: "money", title: "The tax return", short: "Tax return", line: `For ${t.y - 1}, and the month's bills`, to: "/finances" } : { day: d, topic: "money", title: "The month's bills", short: "Bills", to: "/finances", small: true });
    if (isMonday(d) && mine.some((f) => f.status === "active")) out.push({ day: d, topic: "camp", title: "A new training week", short: "New week", to: "/training", small: true });
  }
  // The sport: the UFC's cards, your own promotions', and the nights of the people you follow.
  const promos = new Set<PromoId>(["ufc", ...mine.map((f) => f.promo).filter((p): p is PromoId => !!p)]);
  const fans = new Map<string, Fighter[]>();
  for (const f of followed(w)) {
    const b = signedFight(w, f);
    if (b) fans.set(b.ev, [...(fans.get(b.ev) ?? []), f]);
  }
  for (const id of w.upcoming) {
    const e = w.events[id];
    if (!e || e.day < from) continue;
    if (e.day >= end) break;
    if (own.has(id)) continue;
    const theirs = fans.get(id);
    const ours = promos.has(e.promo) && (!e.series || mine.some((f) => f.promo === e.promo && onSeries(w, f, e)));
    if (!ours && !theirs) continue;
    const main = w.bouts[e.bouts[0]];
    const line = theirs ? `${theirs.map((f) => f.surname).slice(0, 3).join(", ")} ${theirs.length === 1 ? "fights" : "fight"}` : main && main.status === "booked" && !e.name.includes(": ") ? `${w.fighters[main.a]?.surname} vs ${w.fighters[main.b]?.surname}` : e.city;
    out.push({ day: e.day, topic: "sport", title: e.name, short: e.name.length <= 14 ? e.name : PROMOTIONS[e.promo].short, line, to: `/event/${id}`, ...(e.kind === "numbered" || theirs || (own.size === 0 && e.promo !== "ufc") ? {} : { small: true as const }) });
  }
  const rank = (x: AgendaItem) => (x.big ? -1 : TOPICS.indexOf(x.topic) + (x.small ? 10 : 0));
  return out.filter((x) => x.day >= from && x.day < end).sort((a, b) => a.day - b.day || rank(a) - rank(b));
}

/** Where Continue goes next, as far as anybody knows: the first day something stops it, or a week on. */
export function nextStop(w: World, max = 7): { day: number; title: string; known: boolean } {
  const first = agenda(w, w.day + 1, max).find((x) => x.stop);
  return first ? { day: first.day, title: first.big ? "fight night" : lowerStart(first.title.replace(/^[^:]+: /, "")), known: true } : { day: w.day + max, title: plural(max, "day"), known: false };
}
