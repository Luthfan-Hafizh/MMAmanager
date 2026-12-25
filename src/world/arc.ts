// A career's arc: once a month the world notes each UFC and PFL fighter's (and the
// player's) overall and place in the rankings, for the charts on the fighter page
// and the movers beside the rankings. Kept flat and small, as numbers in threes:
// day, overall times ten, place (0 a belt holder, 1-15 the ranking, 99 unranked).

import { PROMOTIONS, type PromoId } from "../data/promotions";
import type { DivisionId } from "../data/divisions";
import { ovrOf } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { isInterim, rankNumber, rankOf } from "./core";

export const UNRANKED = 99;
/** Months kept per fighter: fifteen years. */
const KEEP = 180;

export interface ArcPoint {
  day: number;
  ovr: number;
  /** 0 a belt holder (champion or interim), 1.. the ranking, null unranked. */
  rank: number | null;
}

/** Who the world keeps an arc for: the UFC, the PFL and the player's own. */
function tracked(f: Fighter): boolean {
  if (f.status !== "active") return false;
  if (f.ctrl) return true;
  const tier = f.promo ? PROMOTIONS[f.promo].tier : null;
  return tier === "major" || tier === "league";
}

/** Once a month, after the rankings are updated. Two years after an unremarkable fighter retires, the arc goes. */
export function arcMonthly(w: World): void {
  for (const f of Object.values(w.fighters)) {
    if (f.hx && f.status === "retired" && w.day - (f.retired ?? w.day) > 730 && !f.ctrl && !f.real && f.reigns === 0 && (f.legacy ?? 0) < 20 && !arcOf(f).some((p) => p.rank !== null)) {
      delete f.hx;
      continue;
    }
    if (!tracked(f)) continue;
    const r = rankOf(w, f);
    const place = r === 0 || isInterim(w, f) ? 0 : r ?? UNRANKED;
    const hx = (f.hx ??= []);
    hx.push(w.day, Math.round(ovrOf(f.attrs) * 10), place);
    if (hx.length > KEEP * 3) hx.splice(0, hx.length - KEEP * 3);
  }
}

/** A fighter's arc, oldest first. */
export function arcOf(f: Fighter): ArcPoint[] {
  const hx = f.hx ?? [];
  const out: ArcPoint[] = [];
  for (let i = 0; i + 2 < hx.length; i += 3) out.push({ day: hx[i], ovr: hx[i + 1] / 10, rank: hx[i + 2] === UNRANKED ? null : hx[i + 2] });
  return out;
}

/**
 * The arc as the charts draw it: the monthly places, the belts won and lost between two of them (a reign
 * of three weeks would never show) and today's place at the end.
 */
export function rankArc(w: World, f: Fighter): ArcPoint[] {
  const arc = arcOf(f);
  if (!arc.length) return arc;
  if (f.status === "active" && w.day > arc[arc.length - 1].day) {
    const r = rankOf(w, f);
    const now = r === 0 || isInterim(w, f) ? 0 : r;
    const last = arc[arc.length - 1];
    if (now !== last.rank) arc.push({ day: w.day, ovr: last.ovr, rank: now });
  }
  const reigns = Object.values(w.promos).flatMap((ps) => ps.reigns.filter((r) => r.fighter === f.id));
  const held = (day: number) => reigns.some((r) => r.won <= day && (r.lost ?? Infinity) > day);
  const add = (day: number, rank: number | null) => {
    if (day <= arc[0].day || day > w.day) return;
    const at = arc.findIndex((p) => p.day > day);
    const i = at < 0 ? arc.length : at;
    if (arc[i - 1].rank !== rank) arc.splice(i, 0, { day, ovr: arc[i - 1].ovr, rank });
  };
  for (const r of reigns) {
    add(r.won, 0);
    // After it: the next place noted, or none for a champion who left.
    if (r.lost !== undefined && !held(r.lost)) add(r.lost, r.ended === "moved" || r.ended === "retired" ? null : arc.find((p) => p.day >= r.lost! && !held(p.day))?.rank ?? null);
  }
  return arc;
}

/**
 * Where the fighter was and since when, the first from `from` on: from where a real fighter was when the
 * world began, the fights fought (the amateurs and the tryout nights aside) and the day of joining today's
 * promotion.
 */
export function staysOf(w: World, f: Fighter, from: number): { day: number; p: PromoId }[] {
  const pro = (p: PromoId | null): p is PromoId => !!p && PROMOTIONS[p].tier !== "amateur" && PROMOTIONS[p].tier !== "tryout";
  const seen: { day: number; p: PromoId; joined?: boolean }[] = f.prior ? [{ day: w.start, p: f.prior.promo }] : [];
  let amateur = false;
  for (const id of f.bouts) {
    const b = w.bouts[id];
    if (b?.status !== "done") continue;
    if (pro(b.promo)) seen.push({ day: b.day, p: b.promo });
    else if (!seen.length) amateur = true;
  }
  if (pro(f.promo)) {
    // A league folded into another keeps no day of joining (0): then it's the first fight there, or today.
    const known = !seen.some((x) => x.p !== f.promo && x.day >= f.joined);
    if (known) seen.push({ day: f.joined, p: f.promo, joined: true });
    else if (seen[seen.length - 1].p !== f.promo) seen.push({ day: w.day, p: f.promo });
  }
  seen.sort((a, b) => a.day - b.day);
  const out: { day: number; p: PromoId }[] = [];
  for (const x of seen) {
    if (out.length && out[out.length - 1].p === x.p) continue;
    // Whoever fought there first was already there before it, unless it came after the amateurs, a signing or
    // (the world keeps arcs for the biggest promotions and the player's own) a bigger promotion nobody noted.
    const there = !x.joined && !amateur && (f.ctrl || PROMOTIONS[x.p].tier === "major" || PROMOTIONS[x.p].tier === "league");
    const day = !out.length && there ? from : Math.max(from, x.day);
    if (out.length && out[out.length - 1].day === day) out[out.length - 1] = { day, p: x.p };
    else out.push({ day, p: x.p });
  }
  return out;
}

/** The place a fighter held about `days` ago (the month nearest before), or undefined when there's no record that far back. */
export function placeAgo(f: Fighter, day: number, days: number): number | null | undefined {
  const arc = arcOf(f);
  const want = day - days;
  let best: ArcPoint | undefined;
  for (const p of arc) if (p.day <= want) best = p;
  return best ? best.rank : undefined;
}

/** A division's biggest movers over `days` (half a year): up three places or more, or new to the list; down three or more, or out of it. */
export function movers(w: World, promo: PromoId, div: DivisionId, days = 182): { up: Mover[]; down: Mover[] } {
  const ps = w.promos[promo];
  const list = ps?.ranks[div] ?? [];
  const ic = ps?.interim[div] ?? null;
  const now = new Map<string, number>();
  list.forEach((id, i) => now.set(id, ic && id === ic ? 0 : rankNumber(list, ic, i)));
  // The belt holders sit above the list: place 0, the top of it.
  const champ = ps?.champs[div] ?? null;
  if (champ) now.set(champ, 0);
  if (ic) now.set(ic, 0);
  const up: Mover[] = [];
  const down: Mover[] = [];
  for (const f of Object.values(w.fighters)) {
    if (f.status !== "active" || f.promo !== promo || f.div !== div || !f.hx) continue;
    const then = placeAgo(f, w.day, days);
    if (then === undefined) continue;
    const to = now.get(f.id) ?? null;
    // Up: a belt won, onto the list, or three places or more; down: a belt lost, off the list, or three or more.
    const rose = to !== null && (to === 0 ? then !== 0 : then === null || (then > 0 && then - to >= 3));
    const fell = then !== null && (then === 0 ? to !== 0 : to === null || (to > 0 && to - then >= 3));
    if (rose) up.push({ f, from: then, to });
    else if (fell) down.push({ f, from: then, to });
  }
  const gain = (m: Mover) => (m.from ?? UNRANKED) - (m.to ?? UNRANKED);
  up.sort((a, b) => gain(b) - gain(a));
  down.sort((a, b) => gain(a) - gain(b));
  return { up: up.slice(0, 3), down: down.slice(0, 3) };
}

export interface Mover {
  f: Fighter;
  /** The place then and now: null unranked. */
  from: number | null;
  to: number | null;
}
