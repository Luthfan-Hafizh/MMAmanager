// Special cards: the nights that are not like the others. A summer stadium show (UFC 193 drew
// 56,214 to Melbourne's Etihad Stadium), a first card in a country the promotion has never been
// to, a December charity night, and, for a retired player's fighter, a one-off exhibition with
// a legend of the old days.

import type { Rng } from "../core/rng";
import { fmtDate, ymd } from "../core/time";
import { money } from "../core/util";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { simulate } from "../engine/sim";
import type { Fighter, Message, MMAEvent, World } from "../model/types";
import { addNews, fullName, isControlled, touch } from "./core";
import { offerFight } from "./matchmaking";
import { notify } from "../career/inbox";
import { ledger } from "../career/money";
import { chronicle } from "./history";
import { moraleShift } from "../career/trust";

export type SpecialKind = "stadium" | "debut" | "charity";

const STADIUMS: { city: string; country: string; venue: string; seats: number }[] = [
  { city: "Las Vegas", country: "US", venue: "Allegiant Stadium", seats: 61000 },
  { city: "Arlington", country: "US", venue: "AT&T Stadium", seats: 70000 },
  { city: "Melbourne", country: "AU", venue: "Marvel Stadium", seats: 56000 },
  { city: "London", country: "GB-ENG", venue: "Tottenham Hotspur Stadium", seats: 62000 },
  { city: "Toronto", country: "CA", venue: "Rogers Centre", seats: 55000 },
  { city: "São Paulo", country: "BR", venue: "Allianz Parque", seats: 45000 },
  { city: "Abu Dhabi", country: "AE", venue: "Etihad Park", seats: 40000 },
  { city: "Mexico City", country: "MX", venue: "Estadio Azteca", seats: 80000 },
];

/** Countries the UFC has never held a card in (as the world starts), with a big room in each. */
const NEW_LANDS: { city: string; country: string; venue: string }[] = [
  { city: "Jakarta", country: "ID", venue: "Indonesia Arena" },
  { city: "Mumbai", country: "IN", venue: "NSCI Dome" },
  { city: "Manila", country: "PH", venue: "Mall of Asia Arena" },
  { city: "Lagos", country: "NG", venue: "Eko Convention Centre" },
  { city: "Casablanca", country: "MA", venue: "Casablanca Arena" },
  { city: "Buenos Aires", country: "AR", venue: "Movistar Arena" },
  { city: "Johannesburg", country: "ZA", venue: "Ellis Park Arena" },
  { city: "Bangkok", country: "TH", venue: "Impact Arena" },
  { city: "Almaty", country: "KZ", venue: "Almaty Arena" },
  { city: "Cairo", country: "EG", venue: "Cairo Stadium Indoor Halls" },
  { city: "Tbilisi", country: "GE", venue: "Tbilisi Sports Palace" },
  { city: "Warsaw", country: "PL", venue: "Torwar Hall" },
];

export function specialLabel(ev: Pick<MMAEvent, "special" | "country">): string | null {
  if (ev.special === "stadium") return "Stadium show";
  if (ev.special === "debut") return `First card in ${countryOf(ev.country).name}`;
  if (ev.special === "charity") return "Charity night";
  return null;
}

function pickNight(w: World, rng: Rng, from: number, to: number, kinds: MMAEvent["kind"][]): MMAEvent | null {
  const list = w.upcoming
    .map((id) => w.events[id])
    .filter((e) => e && e.promo === "ufc" && e.status === "planned" && !e.special && !e.rtu && !e.real && !e.home && e.day >= from && e.day <= to && kinds.includes(e.kind) && e.bouts.length === 0);
  return list.length ? rng.pick(list) : null;
}

const visited = (w: World) => new Set(Object.values(w.events).filter((e) => e.promo === "ufc").map((e) => e.country));

/** Each month: January names the summer stadium show, April a first card in a new country, October December's charity night. */
export function specialCardsMonthly(w: World, rng: Rng): void {
  if (!w.promos.ufc) return;
  const t = ymd(w.day);
  if (t.m === 0) {
    const ev = pickNight(w, rng, w.day + 120, w.day + 240, ["numbered"]);
    if (!ev) return;
    const s = rng.pick(STADIUMS);
    Object.assign(ev, { city: s.city, country: s.country, venue: s.venue, special: "stadium" as const });
    addNews(w, { kind: "other", promo: "ufc", ev: ev.id, big: true, text: `${ev.name} goes outdoors: ${s.venue} in ${s.city}, ${fmtDate(ev.day)}, with room for ${s.seats.toLocaleString("en-US")}. The biggest gate of the year, and a bigger crowd than most fighters will ever see.` });
  } else if (t.m === 3 && rng.chance(0.6)) {
    const been = visited(w);
    const lands = NEW_LANDS.filter((x) => !been.has(x.country));
    if (!lands.length) return;
    const ev = pickNight(w, rng, w.day + 100, w.day + 200, ["fightnight", "numbered"]);
    if (!ev) return;
    const s = rng.pick(lands);
    Object.assign(ev, { city: s.city, country: s.country, venue: s.venue, special: "debut" as const });
    if (ev.kind === "fightnight") ev.name = "UFC Fight Night";
    addNews(w, { kind: "other", promo: "ufc", ev: ev.id, big: true, text: `The UFC goes to ${countryOf(s.country).name} for the first time: ${s.venue}, ${s.city}, on ${fmtDate(ev.day)}. The country's own fighters will be first in line for the card.` });
    chronicle(w, "debut", `The UFC's first card in ${countryOf(s.country).name}: ${s.venue}, ${s.city}.`);
    // A fighter from there gets the call.
    for (const id of w.career.fighters) {
      const f = w.fighters[id];
      if (!f || f.country !== s.country || f.promo !== "ufc" || f.booked || f.status !== "active") continue;
      notify(w, { kind: "news", fighter: f.id, from: "UFC matchmaker", subject: `The first UFC card in ${countryOf(s.country).name}`, body: `The UFC is coming to ${s.city}, and a card there needs its home fighters. Expect a call for ${fmtDate(ev.day)}: fight in front of your own country, the first time it has ever seen the UFC.` });
      offerFight(w, rng, ev, f);
    }
  } else if (t.m === 9) {
    const ev = pickNight(w, rng, w.day + 45, w.day + 90, ["fightnight", "numbered"]);
    if (!ev) return;
    ev.special = "charity";
    addNews(w, { kind: "other", promo: "ufc", ev: ev.id, text: `${ev.name} on ${fmtDate(ev.day)} is the year's charity night: the promotion gives the gate to children's hospitals, and the fighters are asked to give a share of their purses.` });
  }
  if (t.m === 6) exhibitionOffer(w, rng);
}

/** After a special night: the crowd's lift for everyone on it, and the charity ask. */
export function specialResults(w: World, ev: MMAEvent): void {
  if (!ev.special) return;
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (b?.status !== "done" || !b.res) continue;
    for (const side of ["a", "b"] as const) {
      const f = w.fighters[side === "a" ? b.a : b.b];
      if (!f) continue;
      const won = b.res.winner === side;
      const home = ev.special === "debut" && f.country === ev.country;
      const lift = ev.special === "stadium" ? (won ? 3 : 1) : home ? (won ? 5 : 2) : ev.special === "charity" ? 1 : 0;
      f.pop = Math.min(100, f.pop + lift);
      if (!isControlled(w, f.id)) continue;
      if (ev.special === "charity") charityAsk(w, f, ev);
      else if (home && won) notify(w, { kind: "news", fighter: f.id, from: "The team", subject: `A hero at home`, body: `${fullName(f)} won on the first UFC card ${countryOf(ev.country).name} has ever seen. The country will remember the night, and the following back home just grew.`, facts: [{ k: "Popularity", v: `+${lift}`, tone: "good" }] });
      else if (ev.special === "stadium") notify(w, { kind: "news", fighter: f.id, from: "The team", subject: `${ev.venue}`, body: `${fullName(f)} fought in a stadium: tens of thousands of people, and a night most fighters never get. ${won ? "And won it." : "It didn't go the way it should have, but the crowd saw a fight."}`, facts: [{ k: "Popularity", v: `+${lift}`, tone: "good" }] });
    }
  }
}

function charityAsk(w: World, f: Fighter, ev: MMAEvent): void {
  const give = Math.max(2_000, Math.round((f.contract?.show ?? 10_000) * 0.25 / 1000) * 1000);
  notify(w, {
    kind: "money",
    fighter: f.id,
    ref: `charity:${ev.id}:${f.id}`,
    from: "UFC community team",
    subject: "Give a share of the purse?",
    body: `${ev.name} was the charity night. Most of the fighters on the card are giving a quarter of their show money to the children's hospitals. ${money(give)} from ${fullName(f)} would be named on the night's list. Nobody has to.`,
    data: { give },
    actions: [
      { id: "charity:give", label: `Give ${money(give)}`, primary: true },
      { id: "charity:keep", label: "Keep the purse" },
    ],
  });
}

/** An exhibition, years after the last fight: a retired player's fighter against a legend. */
function exhibitionOffer(w: World, rng: Rng): void {
  const id = w.career.retiredFighter;
  const f = id ? w.fighters[id] : null;
  if (!f || f.status !== "retired" || !f.retired) return;
  const since = (w.day - f.retired) / 365;
  if (since < 1 || since > 10 || f.pop < 25) return;
  if ((w.career.exhibitions ?? []).some((x) => x.day > w.day - 700)) return;
  const near = (x: Fighter) => Math.abs(DIVISIONS[x.div].limit - DIVISIONS[f.div].limit) <= 20;
  const pool = Object.values(w.fighters)
    .filter((x) => x.id !== f.id && x.status === "retired" && x.sex === f.sex && near(x) && x.pop >= 30)
    .sort((a, b) => (b.legacy ?? 0) + b.pop * 0.3 - ((a.legacy ?? 0) + a.pop * 0.3));
  const opp = pool.length ? rng.pick(pool.slice(0, 5)) : null;
  if (!opp) return;
  const purse = Math.round((150_000 + (f.pop + opp.pop) * 4_000) / 10_000) * 10_000;
  (w.career.exhibitions ??= []).push({ day: w.day, opp: opp.id, purse });
  notify(w, {
    kind: "offer",
    fighter: f.id,
    ref: `exh:${f.id}:${w.day}`,
    from: "Exhibition promoter",
    subject: `One more night: ${f.surname} v ${opp.surname}`,
    body: `A promoter wants ${fullName(f)} back for one night: an exhibition with ${fullName(opp)}, three rounds, no record, no rankings, a big crowd who remember them both. ${money(purse)} to show up. Retired fighters' bodies don't always say yes.`,
    data: { opp: opp.id, purse },
    facts: [
      { k: "Opponent", v: `${fullName(opp)}, ${opp.rec.w}-${opp.rec.l}` },
      { k: "Purse", v: money(purse), tone: "good" },
    ],
    actions: [
      { id: "exh:yes", label: "Take the exhibition", primary: true },
      { id: "exh:no", label: "Stay retired" },
    ],
  });
}

export function answerSpecial(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : null;
  if (!f) return "";
  if (action === "charity:give") {
    const give = Number(m.data?.give ?? 0);
    ledger(w, { amount: -give, what: "Charity night donation", cat: "other", fighter: f.id });
    f.pop = Math.min(100, f.pop + 2);
    moraleShift(w, f, 3, "Gave to the charity night");
    addNews(w, { kind: "other", fighters: [f.id], text: `${fullName(f)} gives ${money(give)} of the purse to the charity night's children's hospitals.` });
    touch(w);
    return `${money(give)} given. The fans noticed.`;
  }
  if (action === "charity:keep") return "The purse is kept.";
  if (action === "exh:no") return "Retired stays retired.";
  if (action === "exh:yes") {
    const opp = w.fighters[String(m.data?.opp)];
    const purse = Number(m.data?.purse ?? 0);
    if (!opp) return "";
    const out = simulate({ a: f, b: opp, rounds: 3, roundSec: 300, div: f.div, seed: (w.day * 7919 + f.id.length) % 2 ** 31, tier: 4 });
    const won = out.winner === "a";
    const lost = out.winner === "b";
    const how = out.winner ? `${out.method === "DEC" ? "a decision" : out.method === "SUB" ? "a submission" : "a stoppage"} in round ${out.round}` : "a draw";
    ledger(w, { amount: purse, what: `Exhibition with ${fullName(opp)}`, cat: "purse", fighter: f.id });
    f.pop = Math.min(100, f.pop + (won ? 4 : 2));
    const x = (w.career.exhibitions ?? []).find((e) => e.opp === opp.id && !e.res);
    if (x) x.res = won ? "W" : lost ? "L" : "D";
    const text = won ? `${fullName(f)} beats ${fullName(opp)} by ${how} in an exhibition: the old timing still there.` : lost ? `${fullName(opp)} beats ${fullName(f)} by ${how} in an exhibition between two retired fighters.` : `${fullName(f)} and ${fullName(opp)} go the distance in their exhibition: called a draw, and nobody minded.`;
    addNews(w, { kind: "other", fighters: [f.id, opp.id], big: true, text });
    notify(w, { kind: "result", fighter: f.id, from: "Exhibition promoter", subject: `Exhibition: ${won ? "a win" : lost ? "a loss" : "a draw"} with ${opp.surname}`, body: `${text} ${money(purse)} paid. It goes on no record.`, facts: [{ k: "Result", v: won ? "Win" : lost ? "Loss" : "Draw", tone: won ? "good" : lost ? "bad" : undefined }, { k: "Purse", v: money(purse), tone: "good" }] });
    touch(w);
    return `The exhibition: ${won ? "won" : lost ? "lost" : "a draw"}, by ${how}.`;
  }
  return "";
}

