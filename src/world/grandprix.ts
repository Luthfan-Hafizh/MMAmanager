// Grand Prix: an eight-fighter tournament at one weight, run over most of a year, where the real
// promotions run them: the PFL (Bellator's million-dollar Grand Prix, now under the PFL banner) in
// even years and ONE Championship (its World Grand Prix) in odd years. The UFC doesn't run them. The best-ranked contenders who aren't the champion are
// invited; the quarterfinals go on one card, the semifinals three or four months later, the
// final on a big card after that. A fighter in the bracket fights only in it until knocked out;
// an alternate steps in for a withdrawal. The winner takes the prize, the trophy, and the next
// shot at the belt.

import type { Rng } from "../core/rng";
import { fmtDate, ymd } from "../core/time";
import { money } from "../core/util";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../data/divisions";
import { PROMOTIONS, type PromoId, The } from "../data/promotions";
import type { Bout, Fighter, Message, MMAEvent, World } from "../model/types";
import { addLegacy, addNews, availableFrom, fullName, rosterOf, touch } from "./core";
import { makeBout, offerFight, orderCard } from "./matchmaking";
import { closeMessages, notify } from "../career/inbox";
import { acceptFight } from "../career/offers";
import { ledger } from "../career/money";
import { heldByRtu } from "./roadtoufc";
import { chronicle } from "./history";
import { bigCard } from "./oneseries";

export interface GpBracket {
  id: string;
  promo: PromoId;
  year: number;
  div: DivisionId;
  /** Round by round, in bracket order; the last list is the winner. */
  slots: (string | null)[][];
  alts: string[];
  evs: (string | null)[];
  made: boolean[];
  adv: Record<string, string | null>;
  winner?: string;
  done?: boolean;
  v: number;
  /** The prize to the winner. */
  prize: number;
}

const ROUNDS = ["quarterfinal", "semifinal", "final"];

export function gpLabel(t: { round: number }): string {
  return `Grand Prix ${ROUNDS[t.round] ?? "final"}`;
}

export function gpOf(w: World, id: string): GpBracket | undefined {
  return w.gp?.find((t) => t.id === id);
}

const heldCache = new WeakMap<World, { key: string; set: Set<string> }>();

/** In a Grand Prix still running: nothing else is booked for them. */
export function heldByGp(w: World, f: Fighter): boolean {
  const list = w.gp;
  if (!list?.length) return false;
  let key = "";
  for (const t of list) key += `${t.id}:${t.v},`;
  let h = heldCache.get(w);
  if (!h || h.key !== key) {
    const set = new Set<string>();
    for (const t of list) if (!t.done) for (const id of t.slots[t.slots.length - 1]) if (id) set.add(id);
    heldCache.set(w, (h = { key, set }));
  }
  return h.set.has(f.id);
}

/** In any bracket: Road to UFC's or a Grand Prix. */
export function heldByBracket(w: World, f: Fighter): boolean {
  return heldByRtu(w, f) || heldByGp(w, f);
}

function prizeFor(promo: PromoId): number {
  return promo === "pfl" ? 1_000_000 : 500_000;
}

/** The order a promotion picks its eight: the ranked first, then the rest by rating. */
function orderOf(w: World, promo: PromoId, div: DivisionId): string[] {
  const ranks = w.promos[promo].ranks[div] ?? [];
  const rest = rosterOf(w, promo, div).filter((f) => !ranks.includes(f.id)).sort((a, b) => b.elo - a.elo).map((f) => f.id);
  return [...ranks, ...rest];
}

/** Ranked, not a belt holder, fit, and free around the first night. */
function eligible(w: World, f: Fighter, promo: PromoId, day: number): boolean {
  if (f.status !== "active" || f.promo !== promo) return false;
  const ps = w.promos[promo];
  if (ps.champs[f.div] === f.id || ps.interim[f.div] === f.id) return false;
  if (availableFrom(f) > day - 21 || heldByBracket(w, f)) return false;
  if (f.contract && f.contract.left <= 0) return false;
  const b = f.booked ? w.bouts[f.booked] : undefined;
  if (b && b.status === "booked" && b.day > day - 40) return false;
  return true;
}

/** A division deep enough for eight and their stand-ins (a champion and a few injured aside): fifteen on the roster, not the ones run the last two times. */
function pickDiv(w: World, rng: Rng, promo: PromoId): DivisionId | null {
  const ps = w.promos[promo];
  const last = (w.gp ?? []).filter((t) => t.promo === promo).map((t) => t.div);
  const list = DIVISION_IDS.filter((d) => PROMOTIONS[promo].divisions.includes(d) && rosterOf(w, promo, d).length >= 15 && !last.slice(-2).includes(d));
  void ps;
  return list.length ? rng.pick(list) : null;
}

/** A night for a round: a card of the promotion's own in the window, a numbered one for the final if there is one. */
function nightFor(w: World, promo: PromoId, from: number, to: number, final: boolean): MMAEvent | null {
  let best: MMAEvent | null = null;
  let bestScore = -Infinity;
  for (const id of w.upcoming) {
    const e = w.events[id];
    // ONE's brackets are fought on its bigger cards, not on Friday Fights or the members' late show.
    if (!e || e.promo !== promo || e.status !== "planned" || e.rtu || e.champ || e.series === "friday" || e.series === "inner") continue;
    if (e.day < from) continue;
    if (e.day > to) break;
    const s = (final && bigCard(e) ? 20 : 0) + (bigCard(e) ? 4 : 0) - (e.day - from) / 30;
    if (s > bestScore) {
      best = e;
      bestScore = s;
    }
  }
  return best;
}

function nameField(w: World, rng: Rng, promo: PromoId, year: number): void {
  const div = pickDiv(w, rng, promo);
  if (!div) return;
  const qf = nightFor(w, promo, w.day + 70, w.day + 130, false);
  if (!qf) return;
  const ranks = orderOf(w, promo, div);
  const pool: Fighter[] = [];
  // The player's fighter, among the top ten contenders, is in.
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (f && f.div === div && ranks.indexOf(f.id) >= 0 && ranks.indexOf(f.id) < 10 && f.id !== w.promos[promo].champs[div] && eligible(w, f, promo, qf.day)) pool.push(f);
  }
  for (const id of ranks) {
    const f = w.fighters[id];
    if (!f || pool.includes(f) || !eligible(w, f, promo, qf.day)) continue;
    pool.push(f);
    if (pool.length >= 10) break;
  }
  if (pool.length < 8) return;
  const order = [0, 7, 3, 4, 2, 5, 1, 6].map((i) => pool[i].id);
  const t: GpBracket = { id: `gp-${promo}-${year}`, promo, year, div, slots: [order], alts: pool.slice(8).map((f) => f.id), evs: [qf.id, null, null], made: [false, false, false], adv: {}, v: 0, prize: prizeFor(promo) };
  (w.gp ??= []).push(t);
  const p = PROMOTIONS[promo];
  addNews(w, {
    kind: "other",
    promo,
    fighters: order.filter((x): x is string => !!x),
    big: true,
    text: `${The(p.id)} announces the ${year} ${DIVISIONS[div].name} Grand Prix: eight of the division's best, three fights from ${qf.name} on ${fmtDate(qf.day)}, and ${money(t.prize)} and the next title shot for the winner.`,
  });
  for (const id of order) if (id && w.fighters[id].ctrl) invite(w, t, w.fighters[id], qf);
  touch(w);
}

function invite(w: World, t: GpBracket, f: Fighter, qf: MMAEvent): void {
  const fc = w.career.fc[f.id];
  if (!fc) return;
  fc.gp = { id: t.id, day: w.day };
  const p = PROMOTIONS[t.promo];
  const who = w.career.mode === "manager" ? fullName(f) : "you";
  notify(w, {
    kind: "contract",
    fighter: f.id,
    ref: `gp:${t.id}:${f.id}`,
    from: `${p.short} matchmaker`,
    subject: `Invitation: the ${t.year} ${DIVISIONS[t.div].name} Grand Prix`,
    body: `${The(p.id)} wants ${who} in this year's Grand Prix: eight of the division's best, and three wins between ${w.career.mode === "manager" ? "the fighter" : "you"} and ${money(t.prize)} with the next title shot. The quarterfinals are at ${qf.name} on ${fmtDate(qf.day)}, the semifinals a few months later, the final on a big card. In the bracket, there are no other fights.`,
    needs: true,
    actions: [
      { id: "gp:yes", label: "Enter the Grand Prix", primary: true, hint: `Three wins for ${money(t.prize)} and the next title shot. No other fights while in it.` },
      { id: "gp:no", label: "Not this one", danger: true, hint: "Ordinary fights, and the ordinary way to the belt." },
    ],
    facts: [
      { k: "Quarterfinals", v: `${qf.name}, ${fmtDate(qf.day)}` },
      { k: "The prize", v: `${money(t.prize)} and the next title shot`, tone: "good" },
      { k: "Answer by", v: fmtDate(w.day + 14) },
    ],
  });
}

export function answerGp(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : null;
  const inv = f ? w.career.fc[f.id]?.gp : undefined;
  if (!f || !inv || inv.yes !== undefined) return "";
  const t = gpOf(w, inv.id);
  if (m.ref) closeMessages(w, m.ref, action === "gp:yes" ? "Entered" : "Declined");
  if (action === "gp:yes" && t && !t.made[0]) {
    inv.yes = true;
    touch(w);
    return `In the ${t.year} ${DIVISIONS[t.div].name.toLowerCase()} Grand Prix.`;
  }
  inv.yes = false;
  if (t && !t.made[0]) {
    const i = t.slots[0].indexOf(f.id);
    if (i >= 0) t.slots[0][i] = nextAlt(w, t, w.day + 60);
    t.v++;
  }
  touch(w);
  return "Not this one. The matchmaker books the usual way.";
}

function fitFor(w: World, t: GpBracket, id: string | null, day: number): boolean {
  const f = id ? w.fighters[id] : null;
  if (!f || f.status !== "active" || f.promo !== t.promo || availableFrom(f) > day - 14) return false;
  return !f.booked || w.bouts[f.booked]?.status !== "booked";
}

function nextAlt(w: World, t: GpBracket, day: number): string | null {
  while (t.alts.length) {
    const id = t.alts.shift()!;
    if (fitFor(w, t, id, day) && !heldByBracket(w, w.fighters[id])) return id;
  }
  // The next ranked fighter who can make it.
  for (const id of orderOf(w, t.promo, t.div)) {
    const f = w.fighters[id];
    if (f && !t.slots.some((s) => s.includes(id)) && fitFor(w, t, id, day) && eligible(w, f, t.promo, day)) return id;
  }
  return null;
}

function roundNight(w: World, t: GpBracket, r: number): MMAEvent | null {
  if (t.evs[r]) return w.events[t.evs[r]!] ?? null;
  const prev = t.evs[r - 1] ? w.events[t.evs[r - 1]!] : null;
  if (!prev || prev.status !== "done") return null;
  const ev = nightFor(w, t.promo, prev.day + 75, prev.day + 160, r === 2);
  if (ev) t.evs[r] = ev.id;
  return ev;
}

function bookRound(w: World, rng: Rng, t: GpBracket): void {
  const r = t.slots.length - 1;
  if (t.done || r > 2 || t.made[r]) return;
  const ev = roundNight(w, t, r);
  if (!ev || ev.status === "done") return;
  if (ev.day - w.day > (PROMOTIONS[t.promo].lead ?? 60)) return;
  // An invitation still open: the answer first.
  if (r === 0 && t.slots[0].some((id) => id && w.career.fc[id]?.gp?.id === t.id && w.career.fc[id].gp!.yes === undefined) && ev.day - w.day > 21) return;
  const list = t.slots[r];
  for (let p = 0; p < list.length / 2; p++) {
    for (const i of [2 * p, 2 * p + 1]) {
      if (list[i] && fitFor(w, t, list[i], ev.day)) continue;
      list[i] = nextAlt(w, t, ev.day);
    }
    const a = list[2 * p];
    const b = list[2 * p + 1];
    if (a && b) book(w, rng, t, ev, r, p, w.fighters[a], w.fighters[b]);
    else t.adv[`${r}:${p}`] = a ?? b ?? null;
  }
  t.made[r] = true;
  t.v++;
  orderCard(w, ev);
}

function book(w: World, rng: Rng, t: GpBracket, ev: MMAEvent, r: number, p: number, a: Fighter, b: Fighter): void {
  const tag = { id: t.id, round: r, slot: p };
  const mine = a.ctrl ? a : b.ctrl ? b : null;
  let bout: Bout | undefined;
  if (mine) {
    const o = offerFight(w, rng, ev, mine, mine === a ? b : a, "regular");
    bout = o ? Object.values(w.bouts).find((x) => x.pending === o.id) : undefined;
    if (o && bout) acceptFight(w, o.id);
  }
  if (!bout) bout = makeBout(w, ev, a, b, "regular");
  bout.gp = tag;
  // The final is five rounds, like a main event.
  if (r === 2) bout.rounds = 5;
}

function through(w: World, b: Bout, ev: MMAEvent): string | null {
  if (b.status === "done" && b.res) {
    if (b.res.winner) return b.res.winner === "a" ? b.a : b.b;
    return (b.res.perf?.[0] ?? 0) >= (b.res.perf?.[1] ?? 0) ? b.a : b.b;
  }
  const can = [b.a, b.b].filter((id) => {
    const f = w.fighters[id];
    return !!f && f.status === "active" && availableFrom(f) <= ev.day + 14 && b.replaced !== id;
  });
  return can[0] ?? null;
}

export function gpResults(w: World, ev: MMAEvent): void {
  if (!w.gp?.length) return;
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (!b?.gp) continue;
    const t = gpOf(w, b.gp.id);
    const key = `${b.gp.round}:${b.gp.slot}`;
    if (!t || t.done || key in t.adv) continue;
    t.adv[key] = through(w, b, ev);
    t.v++;
  }
  for (const t of w.gp) settle(w, t);
}

function settle(w: World, t: GpBracket): void {
  const r = t.slots.length - 1;
  if (t.done || r > 2 || !t.made[r]) return;
  const pairs = t.slots[r].length / 2;
  for (let p = 0; p < pairs; p++) if (!(`${r}:${p}` in t.adv)) return;
  const next = Array.from({ length: pairs }, (_, p) => t.adv[`${r}:${p}`] ?? null);
  t.slots.push(next);
  t.v++;
  if (r === 2) crown(w, t, next[0]);
  else {
    const left = next.filter((x): x is string => !!x).map((x) => w.fighters[x]);
    if (left.length) addNews(w, { kind: "other", promo: t.promo, fighters: left.map((f) => f.id), text: `The ${DIVISIONS[t.div].name.toLowerCase()} Grand Prix is down to ${left.length === 2 ? "two" : "four"}: ${left.map((f) => fullName(f)).join(", ")}.` });
  }
}

function crown(w: World, t: GpBracket, id: string | null): void {
  t.done = true;
  t.winner = id ?? undefined;
  t.v++;
  const f = id ? w.fighters[id] : null;
  if (!f) return;
  f.tags = [...new Set([...(f.tags ?? []), "gp"])];
  f.pop = Math.min(100, f.pop + 6);
  addLegacy(f, { gp: 8 });
  const ps = w.promos[t.promo];
  // The next shot at the belt.
  if (ps.champs[t.div] !== f.id) ps.contender[t.div] = f.id;
  addNews(w, { kind: "title", promo: t.promo, fighters: [f.id], big: true, text: `${fullName(f)} wins the ${t.year} ${DIVISIONS[t.div].name} Grand Prix: three wins, ${money(t.prize)}, and the next shot at the title.` });
  chronicle(w, "gp", `${fullName(f)} wins the ${t.year} ${PROMOTIONS[t.promo].short} ${DIVISIONS[t.div].name.toLowerCase()} Grand Prix.`);
  if (f.ctrl) {
    if (w.career.mode === "fighter") ledger(w, { amount: t.prize, what: `${t.year} Grand Prix prize`, cat: "bonus", fighter: f.id });
    notify(w, { kind: "title", fighter: f.id, from: `${PROMOTIONS[t.promo].short} matchmaker`, subject: `Grand Prix champion: ${t.year} ${DIVISIONS[t.div].name}`, body: `You won the Grand Prix: three fights, three wins. ${w.career.mode === "fighter" ? `The ${money(t.prize)} prize is paid, ` : "The prize goes to the fighter, "}and the next title fight is ${w.career.mode === "fighter" ? "yours" : "theirs"}.`, facts: [{ k: "Prize", v: money(t.prize), tone: "good" }, { k: "Next", v: "A title shot" }] });
  }
  touch(w);
}

export function gpReplacement(w: World, b: Bout, outId: string): Fighter | null {
  const t = b.gp ? gpOf(w, b.gp.id) : undefined;
  if (!t) return null;
  const id = nextAlt(w, t, b.day);
  if (!id) return null;
  const i = t.slots[b.gp!.round].indexOf(outId);
  if (i >= 0) t.slots[b.gp!.round][i] = id;
  t.v++;
  return w.fighters[id];
}

export function gpDaily(w: World, rng: Rng): void {
  const t = ymd(w.day);
  // February: the year's tournaments are named.
  if (t.m === 1 && t.d >= 1) {
    for (const promo of ["pfl", "one"] as PromoId[]) {
      if ((promo === "pfl") !== (t.y % 2 === 0)) continue;
      if (!w.promos[promo] || (w.gp ?? []).some((g) => g.promo === promo && g.year === t.y)) continue;
      // One try a day through February.
      nameField(w, rng, promo, t.y);
    }
  }
  if (!w.gp?.length) return;
  for (const fid of w.career.fighters) {
    const inv = w.career.fc[fid]?.gp;
    if (!inv || inv.yes !== undefined || w.day <= inv.day + 14) continue;
    const m = w.inbox.find((x) => x.ref === `gp:${inv.id}:${fid}`);
    if (m) answerGp(w, m, "gp:no");
    else inv.yes = false;
  }
  for (const g of w.gp) bookRound(w, rng, g);
  if (w.gp.some((g) => g.done && g.year < t.y - 4)) w.gp = w.gp.filter((g) => !g.done || g.year >= t.y - 4);
}

/** The latest tournaments, newest first. */
export function latestGps(w: World): GpBracket[] {
  return (w.gp ?? []).slice().sort((a, b) => b.year - a.year || a.promo.localeCompare(b.promo));
}
