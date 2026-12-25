// The agency's stable as its owner reads it: which client needs something, the one thing first; who out
// there is worth a call; and what each client has brought in.

import { ageYears, fmtDate } from "../core/time";
import { clamp, countWord, money, nth, plural } from "../core/util";
import { PROMOTIONS, the, The } from "../data/promotions";
import { ovr } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { agencyStables } from "../world/agencies";
import { amRankOf, bestMedal, medalTitle } from "../world/amateur";
import { availableFrom, firstName, fullName, lastBout, offeredFight, rankLabel, signedFight } from "../world/core";
import { outlookRoom, potentialText } from "../world/development";
import { pedigreeText } from "../world/pedigree";
import { AGENT_COST, AGENTS_MAX, clientCapacity, pitchChance, scoutAccuracy } from "./agency";
import { IFW_COST } from "./ifw";
import { openPromise, PROMISE } from "./promises";
import { cantSit } from "./signing";

export interface StableNote {
  k: string;
  title: string;
  text: string;
  act: string;
  to: string;
  /** The same, as part of a sentence. */
  short: string;
  /** The client it's about. */
  fighter?: string;
  v: number;
}

/** What waits in the stable, the most pressing first. */
export function stableNotes(w: World): StableNote[] {
  const out: StableNote[] = [];
  const clients = w.career.fighters.map((id) => w.fighters[id]).filter((f) => f?.status === "active");
  for (const f of clients) {
    const o = offeredFight(w, f);
    if (o) {
      const opp = w.fighters[o.a === f.id ? o.b : o.a];
      out.push({ fighter: f.id, v: 100, k: `A fight for ${f.surname}`, title: opp ? `${opp.surname}, ${fmtDate(o.day, { year: false })}` : fmtDate(o.day, { year: false }), text: `${The(o.promo)} wants an answer. ${firstName(f)} fights if you say so.`, act: "Answer it", to: `/fight/${f.id}`, short: `${f.surname} has a fight on offer` });
    }
    const co = w.career.contractOffers.find((x) => x.fighter === f.id && x.status === "open");
    if (co) out.push({ fighter: f.id, v: 96, k: `A contract for ${f.surname}`, title: `${PROMOTIONS[co.promo].short}, ${plural(co.fights, "fight")}`, text: `The offer runs until ${fmtDate(co.expires, { year: false })}. There's a table to sit at first.`, act: "Read the offer", to: `/contracts/${f.id}`, short: `${f.surname} has a contract to sign` });
    const p = openPromise(w, f);
    if (p && p.due - w.day <= 75) out.push({ fighter: f.id, v: 84 - (p.due - w.day) / 10, k: `You promised ${f.surname}`, title: PROMISE[p.kind].label.split(" within")[0].split(" in the")[0], text: `By ${fmtDate(p.due)}: ${plural(Math.max(0, p.due - w.day), "day")} left. A broken promise costs more than a lost fight.`, act: "Make the calls", to: `/contracts/${f.id}`, short: `a promise to ${f.surname} runs out on ${fmtDate(p.due, { year: false })}` });
    if (f.morale < 35) out.push({ fighter: f.id, v: 78 - f.morale / 5, k: `${fullName(f)} isn't happy`, title: "Talk to them", text: `Morale is down to ${Math.round(f.morale)}. Under 25, a client starts to answer when other agencies ring.`, act: `Sit down with ${firstName(f)}`, to: `/talk/client:${f.id}`, short: `${f.surname} isn't happy` });
    if (!f.promo) out.push({ fighter: f.id, v: 72, k: `${fullName(f)} has no contract`, title: "Find a promotion", text: "Nobody pays them, and nobody pays you. Every promotion's answer is on the Contracts page before you ask.", act: "Make the calls", to: `/contracts/${f.id}`, short: `${f.surname} has no contract` });
    else if (!signedFight(w, f) && !o && availableFrom(f) <= w.day) {
      const idle = w.day - (lastBout(w, f)?.day ?? w.day - 60);
      if (idle > 75) out.push({ fighter: f.id, v: 50 + Math.min(20, idle / 20), k: `${fullName(f)} is waiting`, title: "No fight booked", text: `${idle > 400 ? "More than a year" : `${plural(Math.round(idle / 30), "month")}`} since the last one, and healthy. Ask ${the(f.promo)} for a date.`, act: "Ask for a fight", to: `/contracts/${f.id}`, short: `${f.surname} has waited ${plural(Math.round(idle / 30), "month")} for a fight` });
    }
  }
  // Las Vegas in July: the invitation, then the week's meetings.
  const i = w.career.ifw;
  if (i && clients.length) {
    const mail = i.going === undefined && w.day <= i.to ? w.inbox.find((m) => m.ref === `ifw:${i.year}` && !m.done) : undefined;
    if (mail) out.push({ v: 60, k: `International Fight Week, ${fmtDate(i.from, { year: false })}`, title: "Go to Las Vegas?", text: `${money(IFW_COST)} for the trip and three meetings with the matchmakers: no waiting between calls, and better odds with each.`, act: "Answer the invitation", to: `/inbox/${mail.id}`, short: "the invitation to Las Vegas wants an answer" });
    else if (i.going && w.day >= i.from && w.day <= i.to && i.meetings > 0) out.push({ v: 88, k: "Fight Week is on", title: `${countWord(i.meetings)} ${i.meetings === 1 ? "meeting" : "meetings"} left`, text: `Every matchmaker is in Las Vegas until ${fmtDate(i.to, { year: false })}. A pitch this week lands more often, and nobody counts the days since your last call.`, act: "Pitch a client", to: `/contracts/${clients[0].id}`, short: `${plural(i.meetings, "meeting")} left in Las Vegas` });
  }
  const room = clientCapacity(w) - clients.length;
  if (room > 0) out.push({ v: clients.length ? 30 : 90, k: clients.length ? `${countWord(room)} free ${room === 1 ? "place" : "places"}` : "Nobody on the books", title: clients.length ? "Sign somebody" : "Find your first client", text: clients.length ? "Every fighter you could sign is on the scouting page, the ones worth a call first." : "An agency is its clients. The ones worth a call come first on the scouting page.", act: "Go scouting", to: "/scouting", short: "" });
  else if (clients.length && w.career.agency && w.career.agency.staff < AGENTS_MAX && w.career.money > 40000)
    out.push({ v: 20, k: "Every place is taken", title: "Another agent?", text: `Room for two more clients, for ${money(AGENT_COST)} a month. Until then, whoever you'd like to sign goes to somebody else.`, act: "To the office", to: "/agency?tab=office", short: "" });
  return out.sort((a, b) => b.v - a.v);
}

/** The agency's month on average, over the last year or since it began: its share of the purses, and of the sponsors. */
export function monthlyIn(w: World): { purses: number; sponsors: number } {
  const led = w.career.ledger;
  const from = Math.max(led[led.length - 1]?.day ?? w.day, w.day - 365);
  const months = Math.max(1, (w.day - from) / 30.4);
  let purses = 0;
  let sponsors = 0;
  for (const e of led) {
    if (e.day < from || e.cat !== "commission" || e.amount <= 0) continue;
    if (/^20% of .+ deal$/.test(e.what)) sponsors += e.amount;
    else purses += e.amount;
  }
  return { purses: Math.round(purses / months), sponsors: Math.round(sponsors / months) };
}

/** What a client has brought the agency, in the days before today: the cut of the purses and a fifth of the sponsors. */
export function broughtIn(w: World, id: string, days = 365): number {
  return w.career.ledger.reduce((s, e) => s + (e.fighter === id && e.day >= w.day - days && e.cat === "commission" ? e.amount : 0), 0);
}

export interface Lead {
  f: Fighter;
  p: number;
  why: string;
}

/** What stands out about somebody, the strongest first; `kind` keeps a list from saying the same thing eight times. */
function points(w: World, f: Fighter): { kind: string; text: string }[] {
  const out: { kind: string; text: string }[] = [];
  const r = f.amateur ? f.am : f.rec;
  const age = ageYears(f.birth, w.day);
  const m = bestMedal(f);
  const rank = f.amateur ? "" : rankLabel(w, f);
  const am = f.amateur ? amRankOf(w, f) : null;
  const inside = r.koW + r.subW;
  if (rank === "C" || rank === "IC" || am?.champ) out.push({ kind: "belt", text: `${rank === "IC" ? "An interim champion" : "A champion"} at ${age}` });
  if (m) out.push({ kind: "medal", text: medalTitle(m) });
  if (!f.promo && f.freeSince !== undefined && w.day - f.freeSince <= 60) out.push({ kind: "free", text: `Free since ${fmtDate(f.freeSince, { year: false })}, and nobody has called` });
  if (r.l === 0 && r.w >= 3) out.push({ kind: "unbeaten", text: `${countWord(r.w)} fights, ${countWord(r.w).toLowerCase()} wins` });
  if (r.w >= 5 && inside / r.w >= 0.75) out.push({ kind: "finish", text: `${countWord(inside)} of ${countWord(r.w).toLowerCase()} wins inside the distance` });
  if (rank && /^#[1-5]$/.test(rank)) out.push({ kind: "rank", text: `${rank} in ${the(f.promo!)}` });
  if (am && !am.champ && am.rank <= 5) out.push({ kind: "rank", text: `Ranked ${nth(am.rank)} on the circuit` });
  if (f.pedigree) out.push({ kind: "past", text: pedigreeText(f.pedigree) });
  if (f.streak >= 3) out.push({ kind: "streak", text: `${countWord(f.streak)} wins in a row` });
  out.push({ kind: "age", text: r.w + r.l === 0 ? "Not a single fight yet" : age <= 21 ? `Only ${age}` : r.w ? `${countWord(r.w)} ${r.w === 1 ? "win" : "wins"} at ${age}` : "No wins yet" });
  return out;
}

/** Why somebody is worth a call, in a line. `said`: how often each kind of reason has been given already. */
export function leadWhy(w: World, f: Fighter, said: Record<string, number> = {}): string {
  const list = points(w, f);
  const x = list.find((p) => (said[p.kind] ?? 0) < 2) ?? list[0];
  said[x.kind] = (said[x.kind] ?? 0) + 1;
  const out = potentialText(f, w.day, scoutAccuracy(w));
  const grow = { "Could be special": "could be special", "Huge potential": "with huge potential", "Plenty of room to grow": "with plenty of room to grow", "Developing fast": "developing fast", "Still improving": "still improving" }[out] ?? "";
  const age = ageYears(f.birth, w.day);
  const aged = new RegExp(`\\b${age}\\b`).test(x.text);
  return `${x.text}${grow ? `${grow.startsWith("could") ? ", and" : ","} ${grow}${aged ? "" : ` at ${age}`}` : aged ? "" : `, and ${age} years old`}`;
}

/** The fighters worth a call today: good or about to be, and likely enough to listen. No more than two of a weight. */
export function leads(w: World, n = 8): Lead[] {
  const a = w.career.agency;
  if (!a) return [];
  const full = w.career.fighters.length >= clientCapacity(w);
  const all: (Lead & { v: number })[] = [];
  for (const f of Object.values(w.fighters)) {
    if (f.status !== "active" || f.ctrl) continue;
    const age = ageYears(f.birth, w.day);
    if (age > 34) continue;
    const r = f.amateur ? f.am : f.rec;
    const m = bestMedal(f);
    const good = clamp((ovr(f.attrs) - 42) / 40, 0, 1) * 0.62 + clamp(outlookRoom(f, w.day) / 16, 0, 1) * 0.5 + (m ? 0.1 : 0) + (r.l === 0 && r.w >= 3 ? 0.08 : 0) + (f.streak >= 3 ? 0.05 : 0) - Math.max(0, age - 29) * 0.04;
    if (good < 0.3) continue;
    const p = pitchChance(w, f, a.cut).p;
    if (p < 0.12 || (!full && cantSit(w, f))) continue;
    all.push({ f, p, why: "", v: good * (0.3 + p) });
  }
  all.sort((x, y) => y.v - x.v);
  const out: Lead[] = [];
  const by: Record<string, number> = {};
  const said: Record<string, number> = {};
  for (const x of all) {
    if (out.length >= n) break;
    if ((by[x.f.div] ?? 0) >= 2) continue;
    by[x.f.div] = (by[x.f.div] ?? 0) + 1;
    out.push({ f: x.f, p: x.p, why: leadWhy(w, x.f, said) });
  }
  return out;
}

/** How often the ten best prospects would say yes at a cut: what the commission does, in one number. */
export function yesAt(w: World, list: Lead[], cut: number): number {
  return list.length ? list.reduce((s, x) => s + pitchChance(w, x.f, cut).p, 0) / list.length : 0;
}


/** The agencies by name, the player's among them. */
export function standings(w: World): { id: string; name: string; rep: number; n: number; big: number; region?: string; mine?: boolean }[] {
  const a = w.career.agency;
  const stables = agencyStables(w);
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f) => f?.status === "active");
  const out = (w.agencies ?? []).map((x) => ({ id: x.id, name: x.name, rep: x.rep, n: stables.get(x.id)?.n ?? 0, big: stables.get(x.id)?.big ?? 0, region: x.region as string, mine: false }));
  if (a) out.push({ id: "mine", name: a.name, rep: Math.round(a.rep), n: mine.length, big: mine.filter((f) => f.promo === "ufc" || f.promo === "pfl" || f.promo === "one").length, region: "", mine: true });
  return out.sort((x, y) => y.rep - x.rep || (x.mine ? -1 : y.mine ? 1 : 0));
}
