// Betting odds and fight previews. The line comes from what a bookmaker would
// look at: ratings, the record of the moment, the matchup of styles, reach,
// layoffs and age, with the bookmaker's margin added to the moneylines.

import { assists } from "../career/difficulty";
import { lowerStart, clamp } from "../core/util";
import { yearOf } from "../core/time";
import { PROMOTIONS, type Tier } from "../data/promotions";
import { ageAt } from "../core/time";
import { boutLimit, onNight, sizeGap } from "../career/shortnotice";
import { groupScore, ovrOf, ATTR_INFO, type AttrKey } from "../model/attributes";
import type { Bout, Fighter, World } from "../model/types";
import { ringRust, fullName } from "./core";
import { bestRange, craftWords, rangeEdges, rangeProfile, rangeSide } from "../engine/range";
import { fightStyle } from "./fightstyle";
import { knownLevels } from "./knowhow";

/**
 * What the overall leaves out: how deep the styles run and how many moves the fighter knows, in
 * points of the same scale. The books watch the tape: a fighter years ahead in both was priced like
 * anyone else of the same overall, and won two fights in three at an even line.
 */
export function craftWorth(f: Fighter): number {
  const s = fightStyle(f);
  return ((s.sm + s.wm + s.gm) / 3) * 1.6 + knownLevels(f) * 1.4;
}

/** Probability that A beats B. */
export function winProb(w: World, a: Fighter, b: Fighter, day = w.day): number {
  let d = (ovrOf(a.attrs) - ovrOf(b.attrs)) * 28 + (a.elo - b.elo) * 0.22;
  // Styles: a grappler who can get it down against a striker who can't stop it.
  const wrestleA = (a.attrs.takedowns + a.attrs.clinchControl) / 2 - b.attrs.tdd;
  const wrestleB = (b.attrs.takedowns + b.attrs.clinchControl) / 2 - a.attrs.tdd;
  d += clamp(wrestleA - wrestleB, -6, 6) * 6;
  // The craft: styles and moves.
  d += clamp(craftWorth(a) - craftWorth(b), -120, 120);
  // Reach, less what a shorter fighter built for close range minds it.
  const shorter = a.reach < b.reach ? a : b;
  d += clamp(a.reach - b.reach, -6, 6) * 3 * (1 - 0.6 * rangeProfile(shorter).inside);
  // Momentum and ring rust.
  d += clamp(a.streak - b.streak, -5, 5) * 6;
  const layA = a.lastFight === null ? 0 : day - a.lastFight;
  const layB = b.lastFight === null ? 0 : day - b.lastFight;
  d -= (ringRust(layA) - ringRust(layB)) * 45;
  // Age past 34 worries the books.
  const ageA = ageAt(a.birth, day);
  const ageB = ageAt(b.birth, day);
  d -= (Math.max(0, ageA - 34) - Math.max(0, ageB - 34)) * 8;
  return clamp(1 / (1 + Math.pow(10, -d / 400)), 0.04, 0.96);
}

/** American moneyline with a bookmaker's margin of about 4.5%. */
export function moneyline(p: number): string {
  const q = clamp(p * 1.045, 0.02, 0.985);
  if (q >= 0.5) return `-${Math.round(((q / (1 - q)) * 100) / 5) * 5}`;
  return `+${Math.round((((1 - q) / q) * 100) / 5) * 5}`;
}

export function oddsOf(b: Bout): { a: string; b: string } | null {
  if (b.odds === undefined) return null;
  return { a: moneyline(b.odds), b: moneyline(1 - b.odds) };
}

/**
 * How much surer of the favourite the books are than the plain estimate, by level.
 * Measured over two simulated years: the lines were about right in the UFC and the PFL
 * and on the regional scene, and too shy of the favourites on the local shows (who won
 * 71.6% at a 67.6% line), where the gaps in skill are wider.
 */
const SHARP: Record<Tier, number> = { major: 1.05, league: 1.05, tryout: 1.05, regional: 1, local: 1.2, amateur: 1.1 };

/** The books' price on a fight: the estimate, sharpened for the level. */
export function lineFor(w: World, b: Bout): number | undefined {
  const a = w.fighters[b.a];
  const c = w.fighters[b.b];
  if (!a || !c) return undefined;
  let p = winProb(w, onNight(a, b), onNight(c, b), b.day);
  // One of them small for the weight, or away from their own: the books see the size gap too.
  const z = sizeGap(a, c, b.div, boutLimit(b));
  if (z) p = 1 / (1 + Math.exp(-(Math.log(p / (1 - p)) + 0.53 * z)));
  const k = SHARP[PROMOTIONS[b.promo]?.tier ?? "regional"] ?? 1;
  return clamp(1 / (1 + Math.exp(-k * Math.log(p / (1 - p)))), 0.03, 0.97);
}

/** A fresh line for a fight just made (or remade with a new opponent or date). */
export function setOdds(w: World, b: Bout): void {
  const p = lineFor(w, b);
  if (p === undefined) return;
  b.odds = Math.round(p * 1000) / 1000;
  delete b.open;
}

/** Fight week and fight night: the line moves with what's changed since it opened, and the opening price is kept. */
export function moveLine(w: World, b: Bout): void {
  if (b.status !== "booked" || b.odds === undefined || b.pending) return;
  const open = b.open ?? b.odds;
  setOdds(w, b);
  if (b.odds !== undefined && Math.abs(b.odds - open) >= 0.005) b.open = open;
}

/** Every line on the cards of the next `within` days. */
export function moveLines(w: World, within = 10): void {
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (!ev || ev.day - w.day > within) continue;
    for (const bid of ev.bouts) {
      const b = w.bouts[bid];
      if (b) moveLine(w, b);
    }
  }
}

/** How the books did in a year: the favourites' record and the biggest upsets, by the closing line. */
export interface BooksYear {
  year: number;
  fights: number;
  favWins: number;
  upsets: { b: Bout; p: number }[];
}

export function booksYear(w: World, year: number, tiers: Tier[] = ["major", "league"]): BooksYear {
  const out: BooksYear = { year, fights: 0, favWins: 0, upsets: [] };
  for (const b of Object.values(w.bouts)) {
    if (b.status !== "done" || !b.res?.winner || b.odds === undefined || b.res.method === "NC" || Math.abs(b.odds - 0.5) < 0.01) continue;
    if (yearOf(b.day) !== year || !tiers.includes(PROMOTIONS[b.promo].tier)) continue;
    out.fights++;
    const p = b.res.winner === "a" ? b.odds : 1 - b.odds;
    if (p > 0.5) out.favWins++;
    else out.upsets.push({ b, p });
  }
  out.upsets.sort((x, y) => x.p - y.p);
  out.upsets = out.upsets.slice(0, 3);
  return out;
}

export interface Preview {
  favourite: "a" | "b" | null;
  keys: [string[], string[]];
  summary: string;
}

const NAME = (k: AttrKey) => lowerStart(ATTR_INFO[k].name);

/** Keys to victory for each side, the way a broadcast preview reads them. */
export function preview(w: World, b: Bout): Preview {
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  const keys: [string[], string[]] = [[], []];
  // Very hard: the preview talks about the matchup, not the numbers.
  const fog = assists(w).fog;
  const sides: [Fighter, Fighter, 0 | 1][] = [
    [A, B, 0],
    [B, A, 1],
  ];
  for (const [me, op, i] of sides) {
    const k = keys[i];
    const myS = groupScore(me.attrs, "striking");
    const opS = groupScore(op.attrs, "striking");
    const wrestle = (me.attrs.takedowns + me.attrs.clinchControl) / 2;
    if (wrestle - op.attrs.tdd > 2) k.push(fog ? `Take it down: the wrestling is ahead of ${op.surname}'s defence.` : `Take it down: ${NAME("takedowns")} ${Math.round(me.attrs.takedowns)} against ${op.surname}'s ${NAME("tdd")} ${Math.round(op.attrs.tdd)}.`);
    if (myS - opS > 1.5) k.push(`Win the striking: the better hands and feet on paper${fog ? "" : ` (${myS.toFixed(1)} to ${opS.toFixed(1)})`}.`);
    if (op.attrs.tdd - (op.attrs.takedowns + op.attrs.clinchControl) / 2 > 2 && myS > opS) k.push(`Keep it standing and make ${op.surname} strike.`);
    if (me.attrs.power - op.attrs.chin > 3) k.push(fog ? "Land the big one: the power is there, and the chin may not be." : `Land the big one: power ${Math.round(me.attrs.power)} against a chin of ${Math.round(op.attrs.chin)}.`);
    if (me.attrs.cardio - op.attrs.cardio > 3) k.push(`Drag ${op.surname} into deep water: the better gas tank.`);
    if (me.attrs.subs - op.attrs.subDef > 3) k.push(fog ? "Hunt the neck: the submissions are better than the defence." : `Hunt the neck: submissions ${Math.round(me.attrs.subs)} against ${NAME("subDef")} ${Math.round(op.attrs.subDef)}.`);
    // The range battle: where this one has the edge, and the way to get it there.
    const e = rangeEdges(rangeSide(me), rangeSide(op));
    const best = bestRange(e);
    const tools = (r: "long" | "inside" | "clinch") => craftWords(me, r).join(" and ");
    if (best === "inside" && e.inside >= 0.05) {
      const t = tools("inside");
      k.push(op.reach - me.reach >= 2 ? `Get inside: ${op.surname}'s ${op.reach - me.reach}" of reach counts for nothing in close${t ? `, where the ${t} land` : ""}.` : `Win it in close${t ? `: the ${t}` : ""}.`);
    } else if (best === "long" && e.long >= 0.05) {
      const t = tools("long");
      k.push(me.reach - op.reach >= 2 ? `Use the ${me.reach - op.reach}" reach advantage at range${t ? `, behind ${t}` : ""}.` : `Keep it long${t ? `: ${t}` : ""}.`);
    }
    if (e.clinch >= 0.08 && k.length < 3) k.push(`Tie ${op.surname} up${tools("clinch") ? `: ${tools("clinch")} in the clinch` : " in the clinch"}.`);
    if (me.attrs.kicks - op.attrs.strikeDef > 3) k.push(`Chop the legs and kick the body.`);
    if (me.attrs.fightIQ - op.attrs.fightIQ > 3) k.push(`Out-think ${op.surname}: the smarter, more experienced fighter.`);
    if (k.length === 0) k.push(`Stay disciplined and win the minutes: little separates them on paper.`);
    keys[i] = k.slice(0, 3);
  }
  const p = b.odds ?? winProb(w, A, B, b.day);
  const fav = Math.abs(p - 0.5) < 0.04 ? null : p > 0.5 ? "a" : "b";
  const pf = fav === "a" ? A : fav === "b" ? B : null;
  const summary = pf
    ? `${fullName(pf)} is the ${Math.abs(p - 0.5) > 0.25 ? "heavy" : Math.abs(p - 0.5) > 0.12 ? "clear" : "slight"} favourite (${moneyline(fav === "a" ? p : 1 - p)}).`
    : "The books can't separate them: a pick'em fight.";
  return { favourite: fav, keys, summary };
}

/** Every meeting between two fighters in this world, oldest first. */
export function headToHead(w: World, a: string, b: string): Bout[] {
  const f = w.fighters[a];
  if (!f) return [];
  return f.bouts.map((id) => w.bouts[id]).filter((x) => x && x.status === "done" && (x.a === b || x.b === b));
}
