// The amateur scene's own rankings: a top ten at every weight on each of the eight
// IMMAF circuits, kept apart from the professional rankings (no belts, no title
// fights behind them). The score is the rating every fighter carries, the fights of
// the last year, and the medals of the last two: the national federations pick their
// world championship teams from it, the circuits' championships take their top four,
// and the professional promotions sign from the top of it first.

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
  let s = Math.min(4, recent) * 6;
  if (idle > 365) s -= (idle - 365) / 6;
  return s;
}

/** The score an amateur is ranked by. */
export function amScore(w: World, f: Fighter): number {
  const year = ymd(w.day).y;
  const medals = recentMedals(f, year).reduce((s, m) => s + medalPoints(m), 0);
  const record = clamp((f.am.w - f.am.l * 1.5) * 3, -18, 24);
  return f.elo + amActivity(w, f) + medals + record;
}

/** Who can hold an amateur ranking: active, still amateur, with a fight on the circuit. */
function rankable(w: World, f: Fighter): boolean {
  if (f.status !== "active" || !f.amateur) return false;
  if (f.am.w + f.am.l + f.am.d < 1) return false;
  return f.lastFight === null || w.day - f.lastFight < 548;
}

/** Monthly, and after a championship: every circuit's top ten at every weight. */
export function updateAmRanks(w: World): void {
  const prev = w.amRanks ?? {};
  const next: NonNullable<World["amRanks"]> = {};
  for (const promo of CIRCUITS) {
    const byDiv: Partial<Record<DivisionId, string[]>> = {};
    for (const d of PROMOTIONS[promo].divisions) {
      const list = rosterOf(w, promo, d)
        .filter((f) => rankable(w, f))
        .map((f) => ({ f, s: amScore(w, f) }))
        .sort((a, b) => b.s - a.s)
        .slice(0, AM_RANK_SIZE)
        .map((x) => x.f.id);
      if (list.length) byDiv[d] = list;
    }
    next[promo] = byDiv;
  }
  w.amPrev = prev;
  w.amRanks = next;
}

/** A fighter's place on their circuit's ranking (1 is the top), or null. */
export function amRankOf(w: World, f: Fighter): { promo: PromoId; div: DivisionId; rank: number } | null {
  if (!f.amateur || !f.promo || PROMOTIONS[f.promo].tier !== "amateur") return null;
  const list = w.amRanks?.[f.promo]?.[f.div];
  const i = list ? list.indexOf(f.id) : -1;
  return i >= 0 ? { promo: f.promo, div: f.div, rank: i + 1 } : null;
}

/** "IMMAF Europe #3", or null. */
export function amRankLabel(w: World, f: Fighter): string | null {
  const r = amRankOf(w, f);
  return r ? `${PROMOTIONS[r.promo].short} #${r.rank}` : null;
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
  const now = w.amRanks?.[promo]?.[d]?.indexOf(id) ?? -1;
  const before = w.amPrev?.[promo]?.[d]?.indexOf(id) ?? -1;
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
