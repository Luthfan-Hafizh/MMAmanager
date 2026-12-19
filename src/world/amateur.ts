// The amateur scene's own rankings: a top ten at every weight on each of the eight
// IMMAF circuits, kept apart from the professional rankings (no belts, no title
// fights behind them). The score is the record first (every win counts, a loss a
// little more), the medals of the last two years, wins over ranked fighters and the
// fights of the last year, with the rating every fighter carries only a light touch;
// and a fighter who beat another in the last year is ranked above them. The national
// federations pick their world championship teams from it, the circuits'
// championships take their top four, and the professional promotions sign from the
// top of it first.

import { ageAt, ymd } from "../core/time";
import { clamp } from "../core/util";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { CIRCUITS, PROMOTIONS, type PromoId } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Fighter, Medal, World } from "../model/types";
import { amRecordText, rankLabel, recordText, rosterOf } from "./core";

/** Places in an amateur ranking. */
export const AM_RANK_SIZE = 10;

/** A medal's worth, by colour and championship, for the rankings and the professional market. */
export function medalPoints(m: Medal): number {
  const base = m.kind === "worlds" ? 34 : m.kind === "gamma" ? 24 : m.kind === "continental" ? 14 : 18;
  const colour = m.color === "gold" ? 1 : m.color === "silver" ? 0.6 : 0.38;
  return base * colour * (m.age === "junior" || m.age === "youth" ? 0.7 : 1);
}

/** Medals won in the last `years` years (the world's own and the real ones). */
export function recentMedals(f: Fighter, year: number, years = 2): Medal[] {
  return (f.medals ?? []).filter((m) => m.year > year - years);
}

/** Amateur fights in the last year, and days since the last. */
function amActivity(w: World, f: Fighter): number {
  let recent = 0;
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done") continue;
    if (w.day - b.day > 365) break;
    if (PROMOTIONS[b.promo]?.tier === "amateur") recent++;
  }
  const idle = f.lastFight === null ? 400 : w.day - f.lastFight;
  let s = Math.min(4, recent) * 3;
  if (idle > 365) s -= (idle - 365) / 6;
  return s;
}

/** The amateur fights of the last year that a fighter won, newest first. */
function recentAmWins(w: World, f: Fighter): string[] {
  const out: string[] = [];
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done" || !b.res) continue;
    if (w.day - b.day > 365) break;
    if (PROMOTIONS[b.promo]?.tier !== "amateur") continue;
    const side = b.a === f.id ? "a" : "b";
    if (b.res.winner === side) out.push(side === "a" ? b.b : b.a);
  }
  return out;
}

/** Wins in the last year over fighters on the circuit's list: beating its number one counts most. */
function rankedWins(w: World, f: Fighter): number {
  const list = f.promo ? w.amRanks?.[f.promo]?.[f.div] ?? [] : [];
  if (!list.length) return 0;
  return recentAmWins(w, f).reduce((s, id) => {
    const i = list.indexOf(id);
    return s + (i >= 0 ? (AM_RANK_SIZE - i) * 1.5 : 0);
  }, 0);
}

/**
 * The score an amateur is ranked by: the record first. Every win counts, a loss a little
 * more, and a winning record over a few fights adds to it, so a 10-2 amateur is a
 * contender and a 5-6 one is not; then the medals, wins over ranked fighters and the
 * last year's activity. The rating (seeded from ability, moved by results) is a light
 * touch: it no longer ranks a 1-1 newcomer above fighters with real records.
 */
export function amScore(w: World, f: Fighter): number {
  const year = ymd(w.day).y;
  const medals = recentMedals(f, year).reduce((s, m) => s + medalPoints(m), 0);
  const n = f.am.w + f.am.l + f.am.d;
  const pct = n ? (f.am.w + f.am.d / 2) / n : 0.5;
  const record = f.am.w * 10 - f.am.l * 12 + f.am.d * 2 + (pct - 0.5) * 30 * Math.min(1, n / 5);
  const level = clamp((f.elo - 1000) * 0.1, -15, 15);
  return record + medals + rankedWins(w, f) + amActivity(w, f) + level;
}

/**
 * Head to head, as the professional rankings have it: a winner always moves above the
 * fighter beaten. The year's meetings on the circuit are played back in date order over
 * the list the score makes, and each win puts the winner in the place of a beaten fighter
 * ranked above him (who drops one). Beat the number two and you are the number two; lose
 * to the number nine and he goes above you; and a later win over someone ranked higher
 * lifts you above a fighter who beat you before, as a ranking panel would have it.
 */
function headToHead(w: World, ranked: { id: string; s: number }[]): string[] {
  const order = ranked.map((x) => x.id);
  for (const m of amMeetings(w, ranked)) {
    const iw = order.indexOf(m.win);
    const il = order.indexOf(m.lose);
    if (iw > il) {
      order.splice(iw, 1);
      order.splice(il, 0, m.win);
    }
  }
  return order;
}

/** The year's amateur meetings between fighters on a list, oldest first (each fight once): what the order is played back from. */
export function amMeetings(w: World, ranked: { id: string; s: number }[]): { day: number; win: string; lose: string }[] {
  const ids = new Set(ranked.map((x) => x.id));
  const seen = new Set<string>();
  const out: { day: number; win: string; lose: string }[] = [];
  for (const { id } of ranked) {
    const f = w.fighters[id];
    for (let k = f.bouts.length - 1; k >= 0; k--) {
      const bid = f.bouts[k];
      const b = w.bouts[bid];
      if (!b || b.status !== "done" || !b.res) continue;
      if (w.day - b.day > 365) break;
      if (seen.has(bid) || PROMOTIONS[b.promo]?.tier !== "amateur" || !b.res.winner) continue;
      seen.add(bid);
      const win = b.res.winner === "a" ? b.a : b.b;
      const lose = b.res.winner === "a" ? b.b : b.a;
      if (ids.has(win) && ids.has(lose)) out.push({ day: b.day, win, lose });
    }
  }
  // Oldest first; fights on the same day keep the order they were found in (the sort is stable).
  return out.sort((a, b) => a.day - b.day);
}

/** Every circuit's lists as the rules make them, with the scores they were made from (no change to the world). */
export function amRankPlan(w: World): { promo: PromoId; d: DivisionId; scored: { id: string; s: number }[]; order: string[] }[] {
  const out: { promo: PromoId; d: DivisionId; scored: { id: string; s: number }[]; order: string[] }[] = [];
  for (const promo of CIRCUITS) {
    for (const d of PROMOTIONS[promo].divisions) {
      const scored = rosterOf(w, promo, d)
        .filter((f) => rankable(w, f))
        .map((f) => ({ id: f.id, s: amScore(w, f) }))
        .sort((a, b) => b.s - a.s);
      out.push({ promo, d, scored, order: headToHead(w, scored) });
    }
  }
  return out;
}

/**
 * The rules the lists are made by: 3 is the record first, with the professional head to head (a
 * winner takes the place of a fighter beaten above him); 4 puts the circuit's champion on top.
 */
export const AM_RANK_RULES = 4;

/** Whether a fighter holds their amateur circuit's belt. */
export function amChampion(w: World, f: Fighter): boolean {
  return !!f.promo && PROMOTIONS[f.promo].tier === "amateur" && w.promos[f.promo]?.champs[f.div] === f.id;
}

/** Who can hold an amateur ranking: active, still amateur, with a win on the circuit (0-2 is not ranked). */
function rankable(w: World, f: Fighter): boolean {
  if (f.status !== "active" || !f.amateur) return false;
  if (f.am.w < 1) return false;
  return f.lastFight === null || w.day - f.lastFight < 548;
}

/** Monthly, and after a championship: every circuit's top ten at every weight. */
export function updateAmRanks(w: World, keepPrev = false): void {
  const prev = w.amRanks ?? {};
  const next: NonNullable<World["amRanks"]> = {};
  for (const promo of CIRCUITS) next[promo] = {};
  for (const plan of amRankPlan(w)) {
    // The champion is at the top of the list, as in every ranking with a belt; the rest follow by the rules.
    const champ = w.promos[plan.promo]?.champs[plan.d];
    const top = !!champ && plan.order.includes(champ);
    const order = top ? [champ, ...plan.order.filter((id) => id !== champ)] : plan.order;
    const list = order.slice(0, AM_RANK_SIZE + (top ? 1 : 0));
    if (list.length) next[plan.promo]![plan.d] = list;
  }
  // Re-made on loading an old save: last month's list stays the one the arrows compare with.
  if (!keepPrev) w.amPrev = prev;
  w.amRankV = AM_RANK_RULES;
  w.amRanks = next;
}

/** The place written beside a name on a circuit's list: "C" for the champion, and the numbers for the rest (a belt won since the list was made counts at once). */
export function amPlace(w: World, promo: PromoId, d: DivisionId, id: string): string {
  const champ = w.promos[promo]?.champs[d];
  if (champ === id) return "C";
  const i = (w.amRanks?.[promo]?.[d] ?? []).filter((x) => x !== champ).indexOf(id);
  return i >= 0 ? String(i + 1) : "";
}

/** A fighter's place on their circuit's ranking (1 is the top, the champion above it), or null. */
export function amRankOf(w: World, f: Fighter): { promo: PromoId; div: DivisionId; rank: number; champ?: boolean } | null {
  if (!f.amateur || !f.promo || PROMOTIONS[f.promo].tier !== "amateur") return null;
  if (amChampion(w, f)) return { promo: f.promo, div: f.div, rank: 1, champ: true };
  const n = Number(amPlace(w, f.promo, f.div, f.id));
  return n > 0 ? { promo: f.promo, div: f.div, rank: n } : null;
}

/** "IMMAF EE #3", "IMMAF EE champion", or null. */
export function amRankLabel(w: World, f: Fighter): string | null {
  const r = amRankOf(w, f);
  return r ? `${PROMOTIONS[r.promo].short} ${r.champ ? "champion" : `#${r.rank}`}` : null;
}

/**
 * The record and the standing that count on a card: on an amateur show, the amateur
 * record and the circuit's ranking ("1-0", "IMMAF NA #2"), not the pro "0-0, unranked".
 */
export function cardStanding(w: World, f: Fighter, promo?: PromoId): { rec: string; rank: string; am: boolean } {
  if (promo && PROMOTIONS[promo].tier === "amateur") return { rec: amRecordText(f), rank: amRankLabel(w, f) ?? "Unranked", am: true };
  return { rec: recordText(f), rank: rankLabel(w, f) || "Unranked", am: false };
}

/** The move since last month: up (positive), down, "new", or 0. */
export function amMove(w: World, promo: PromoId, d: DivisionId, id: string): number | "new" {
  // Places among the numbered contenders: the champion above them doesn't count.
  const champ = w.promos[promo]?.champs[d];
  const numbered = (list: string[] | undefined) => (list ?? []).filter((x) => x !== champ);
  const now = numbered(w.amRanks?.[promo]?.[d]).indexOf(id);
  const before = numbered(w.amPrev?.[promo]?.[d]).indexOf(id);
  if (now < 0) return 0;
  if (before < 0) return "new";
  return before - now;
}

/** The best medal a fighter holds, for a chip ("IMMAF world champion 2027"). */
export function bestMedal(f: Fighter): Medal | null {
  const order = (m: Medal) => medalPoints(m) + (m.year - 2000) * 0.01;
  return [...(f.medals ?? [])].sort((a, b) => order(b) - order(a))[0] ?? null;
}

/** "IMMAF world champion 2027", "GAMMA world silver 2027", "IMMAF Western Europe champion 2028". */
export function medalTitle(m: Medal): string {
  const what =
    m.kind === "worlds" ? `IMMAF ${m.age === "junior" ? "junior " : m.age === "youth" ? "youth " : ""}world` : m.kind === "gamma" ? "GAMMA world" : m.kind === "continental" ? m.comp.replace(/ Championships.*$/, "") : m.comp;
  const colour = m.color === "gold" ? (m.kind === "other" ? "gold" : "champion") : m.color;
  return `${what} ${colour} ${m.year}`;
}

/**
 * The prospect watch: the best amateurs anywhere, by their ranking score, their medals
 * and the room they have to grow (the young count for more).
 */
export function prospectWatch(w: World, n = 50): { f: Fighter; score: number; rank: { promo: PromoId; rank: number } | null }[] {
  const out: { f: Fighter; score: number; rank: { promo: PromoId; rank: number } | null }[] = [];
  for (const promo of CIRCUITS) {
    for (const d of PROMOTIONS[promo].divisions) {
      for (const f of rosterOf(w, promo, d)) {
        if (!rankable(w, f) || f.ctrl) continue;
        const age = ageAt(f.birth, w.day);
        const youth = clamp(23 - age, 0, 6) * 4;
        const score = amScore(w, f) + youth + ovrOf(f.attrs) * 0.6;
        const r = amRankOf(w, f);
        out.push({ f, score, rank: r ? { promo: r.promo, rank: r.rank } : null });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, n);
}

/** Every division an amateur ranking could exist for, women's last. */
export function amDivisions(promo: PromoId): DivisionId[] {
  return [...PROMOTIONS[promo].divisions].sort((a, b) => DIVISIONS[a].order - DIVISIONS[b].order);
}
