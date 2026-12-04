// What you know about other fighters, and what they know about you.
//
// - The film room: a few tapes a week (the difficulty sets how many). A tape is a fight in this
//   world; watching it can show the habits ("tells", engine/planfit.ts) of both fighters in it, and
//   on Very hard it narrows the ranges their attributes show as. A fighter with no fight here
//   yet has a highlight reel instead.
// - The scouting sheet: on Hard and Very hard you say what kind of fighter the opponent is; a right
//   read sharpens the camp, a wrong one sends the wrong sparring partners.
// - The plan's sharpness: a camp drills the plan it was given; a big change late costs it.
// - Predictability: the plans of your last fights. On Very hard the opponent's camp studies them
//   and prepares, which takes the edge off a plan they've seen before.
// - The grade after the fight: what the plan did, what it missed.

import type { AttrKey } from "../model/attributes";
import { groupScore } from "../model/attributes";
import type { Bout, Camp, Fighter, World } from "../model/types";
import { hashString } from "../core/rng";
import { clamp } from "../core/util";
import { STYLE_NAMES, type FightPlan, type PlanStyle, type Target } from "../engine/plan";
import { fitOf, fitScore, fitWord, tellsOf, TELLS, type PlanFactor, type TellId } from "../engine/planfit";
import { assists, difficultyOf, studyGame } from "./difficulty";

export type FighterType = "striker" | "wrestler" | "grappler" | "allround";
export type Approach = "pressure" | "counter" | "outfight" | "balanced";
export type WeakSpot = "chin" | "cardio" | "tdd" | "legs" | "subDef" | "bottom" | "none";

export const TYPE_NAMES: Record<FighterType, string> = { striker: "Striker", wrestler: "Wrestler", grappler: "Grappler", allround: "All-rounder" };
export const APPROACH_NAMES: Record<Approach, string> = { pressure: "Pressure, comes forward", counter: "Counter-puncher, waits", outfight: "Out-fighter, stays long", balanced: "Balanced" };
export const WEAK_NAMES: Record<WeakSpot, string> = { chin: "The chin", cardio: "The gas tank", tdd: "Takedown defence", legs: "Leg defence", subDef: "Submission defence", bottom: "Off his back", none: "No clear weakness" };

export interface Sheet {
  bout: string;
  type?: FighterType;
  approach?: Approach;
  weak?: WeakSpot;
  fades?: boolean;
}

export interface Intel {
  /** Fights watched, by bout id. */
  tapes: string[];
  /** The highlight reel watched (fighters with no fight in this world yet). */
  reel?: boolean;
  /** Habits seen on tape. */
  seen: TellId[];
  sheet?: Sheet;
}

/** A plan as remembered: what opponents read from the tape of your fights. */
export interface PlanHabit {
  style: PlanStyle;
  td: number;
  range: number;
  target: Target;
  counter: number;
  tempo: number;
}

/** A grade for the plan after the fight. */
export interface PlanGrade {
  grade: "A" | "B" | "C" | "D" | "F";
  fit: number;
  worked: string[];
  hurt: string[];
  /** His habits the plan didn't walk through. */
  missed: TellId[];
  /** Habits found on tape before the fight. */
  found: TellId[];
  sheet?: { right: number; of: number };
  won: boolean;
}

// ---------- the film room ----------

export function intelOf(w: World, id: string): Intel {
  const all = (w.career.intel ??= {});
  return (all[id] ??= { tapes: [], seen: [] });
}

export function peekIntel(w: World, id: string): Intel | undefined {
  return w.career.intel?.[id];
}

const week = (w: World) => Math.floor(w.day / 7);

/** Tapes left this week. */
export function tapesLeft(w: World): number {
  const f = w.career.film;
  const used = f && f.week === week(w) ? f.used : 0;
  return Math.max(0, assists(w).tapes - used);
}

function useTape(w: World): void {
  const wk = week(w);
  if (!w.career.film || w.career.film.week !== wk) w.career.film = { week: wk, used: 0 };
  w.career.film.used++;
}

/** The fights of a fighter that can be watched: finished ones in this world, the newest first. */
export function tapesOf(w: World, f: Fighter): Bout[] {
  return f.bouts
    .map((id) => w.bouts[id])
    .filter((b): b is Bout => !!b && !!b.res && b.status === "done")
    .sort((a, b) => b.day - a.day);
}

/** Whether a habit shows in one fight: about half of them do, the same every time. */
const showsIn = (boutId: string, t: TellId) => hashString(`${boutId}:${t}`) % 100 < 55;

/** The opponent of the camp under way for one of yours, if it's this fighter. */
function campFor(w: World, oppId: string): Camp | null {
  for (const id of w.career.fighters) {
    const c = w.career.fc[id]?.camp;
    const b = c ? w.bouts[c.bout] : undefined;
    if (c && b && (b.a === oppId || b.b === oppId)) return c;
  }
  return null;
}

/** Watch a fight: the habits it shows, for both fighters in it. */
export function watchTape(w: World, b: Bout): { ok: boolean; found: { id: string; tell: TellId }[]; why?: string } {
  if (tapesLeft(w) <= 0) return { ok: false, found: [], why: "No tapes left this week: the film room opens again next week." };
  useTape(w);
  const found: { id: string; tell: TellId }[] = [];
  for (const id of [b.a, b.b]) {
    const f = w.fighters[id];
    if (!f || w.career.fighters.includes(id)) continue;
    const it = intelOf(w, id);
    if (!it.tapes.includes(b.id)) it.tapes.push(b.id);
    for (const t of tellsOf(f)) {
      if (showsIn(b.id, t) && !it.seen.includes(t)) {
        it.seen.push(t);
        found.push({ id, tell: t });
      }
    }
    const camp = campFor(w, id);
    if (camp) camp.study = clamp(camp.study + 0.1, 0, 1);
  }
  return { ok: true, found };
}

/** A fighter with no fight in this world: the highlight reel shows one habit. */
export function watchReel(w: World, f: Fighter): { ok: boolean; found: TellId[]; why?: string } {
  const it = intelOf(w, f.id);
  if (it.reel) return { ok: false, found: [], why: "Already watched." };
  if (tapesLeft(w) <= 0) return { ok: false, found: [], why: "No tapes left this week: the film room opens again next week." };
  useTape(w);
  it.reel = true;
  const t = tellsOf(f).find((x) => !it.seen.includes(x));
  if (t) it.seen.push(t);
  const camp = campFor(w, f.id);
  if (camp) camp.study = clamp(camp.study + 0.08, 0, 1);
  return { ok: true, found: t ? [t] : [] };
}

/** Habits known about a fighter. On Easy and Normal the coaches tell you; on Hard you find them. */
export function knownTells(w: World, f: Fighter): TellId[] {
  if (!studyGame(w)) return tellsOf(f);
  return peekIntel(w, f.id)?.seen.filter((t) => tellsOf(f).includes(t)) ?? [];
}

// ---------- the ranges (Very hard) ----------

/** How well a fighter is known, 0..1: tapes, the reel, a camp's study, a fight against him. */
export function knowledge(w: World, f: Fighter): number {
  const it = peekIntel(w, f.id);
  const met = w.career.fighters.some((id) => w.fighters[id]?.bouts.some((bid) => {
    const b = w.bouts[bid];
    return !!b?.res && (b.a === f.id || b.b === f.id);
  }));
  const camp = campFor(w, f.id);
  return clamp((it?.tapes.length ?? 0) * 0.18 + (it?.reel ? 0.12 : 0) + (met ? 0.35 : 0) + (camp ? camp.study * 0.35 : 0), 0, 1);
}

/** How wide a fighter's attribute ranges are (0: exact). Only on Very hard, never for your own. */
export function fogWidth(w: World, f: Fighter): number {
  if (!assists(w).fog || w.career.fighters.includes(f.id)) return 0;
  return Math.round(6 * (1 - knowledge(w, f)));
}

/** The range an attribute shows as: the true value inside it, not always in the middle. */
export function attrRange(w: World, f: Fighter, k: AttrKey | string, width = fogWidth(w, f)): [number, number] {
  const v = Math.round((f.attrs as Record<string, number>)[k] ?? 10);
  if (width <= 0) return [v, v];
  // The same share of the range below the truth at any width: a range only narrows as he is studied.
  const lo = Math.round(((hashString(`${w.id}:${f.id}:${k}`) % 1000) / 999) * width);
  const a = clamp(v - lo, 1, 20);
  return [a, clamp(a + width, 1, 20)];
}

// ---------- the scouting sheet ----------

/** What the opponent really is, as the sheet asks it. */
export function truthOf(f: Fighter): Required<Omit<Sheet, "bout">> {
  const a = f.attrs;
  const s = groupScore(a, "striking");
  const wr = groupScore(a, "wrestling");
  const g = groupScore(a, "grappling");
  const top = Math.max(s, wr, g);
  const second = [s, wr, g].sort((x, y) => y - x)[1];
  const type: FighterType = top - second < 0.8 ? "allround" : top === s ? "striker" : top === wr ? "wrestler" : "grappler";
  const approach: Approach = a.aggression >= 14 && a.workRate >= 12 ? "pressure" : a.counters >= a.boxing && a.aggression < 12 ? "counter" : a.footwork >= 15 && a.aggression < 13 ? "outfight" : "balanced";
  const spots: [WeakSpot, number][] = [
    ["chin", a.chin],
    ["cardio", a.cardio],
    ["tdd", a.tdd],
    ["legs", (a.footwork + a.toughness) / 2],
    ["subDef", a.subDef],
    ["bottom", a.bottomGame],
  ];
  spots.sort((x, y) => x[1] - y[1]);
  const weak: WeakSpot = spots[0][1] < 11.5 ? spots[0][0] : "none";
  return { type, approach, weak, fades: a.cardio < 12 };
}

export function sheetFor(w: World, opp: Fighter, b: Bout): Sheet {
  const it = intelOf(w, opp.id);
  if (!it.sheet || it.sheet.bout !== b.id) it.sheet = { bout: b.id };
  return it.sheet;
}

/** How many of the sheet's four answers are right. */
export function sheetScore(sheet: Sheet | undefined, opp: Fighter): { right: number; of: number; filled: number } {
  if (!sheet) return { right: 0, of: 4, filled: 0 };
  const t = truthOf(opp);
  let right = 0;
  let filled = 0;
  if (sheet.type) { filled++; if (sheet.type === t.type) right++; }
  if (sheet.approach) { filled++; if (sheet.approach === t.approach) right++; }
  if (sheet.weak) { filled++; if (sheet.weak === t.weak) right++; }
  if (sheet.fades !== undefined) { filled++; if (sheet.fades === t.fades) right++; }
  return { right, of: 4, filled };
}

/** The camp's preparation from the sheet, -0.2..0.2 (double on Very hard). Only on Hard and Very hard. */
export function sheetPrep(w: World, opp: Fighter, b: Bout): number {
  if (!studyGame(w)) return 0;
  const sh = peekIntel(w, opp.id)?.sheet;
  if (!sh || sh.bout !== b.id) return -0.04;
  const s = sheetScore(sh, opp);
  const wrong = s.filled - s.right;
  const v = (s.right - wrong) * 0.04 - (4 - s.filled) * 0.02;
  return clamp(v * (difficultyOf(w) === "veryhard" ? 2 : 1), -0.32, 0.32);
}

/** The sheet got the kind of fighter wrong: the partners the camp brought in fight like somebody else. */
export function sheetMisread(w: World, opp: Fighter, b: Bout): boolean {
  if (!studyGame(w)) return false;
  const sh = peekIntel(w, opp.id)?.sheet;
  return !!sh && sh.bout === b.id && !!sh.type && sh.type !== truthOf(opp).type;
}

// ---------- sharpness ----------

/** A change big enough to cost the camp's drilling: another style, the wrestling or the range turned round, a new target. */
export function bigChange(a: FightPlan, b: FightPlan): boolean {
  return a.style !== b.style || Math.abs(a.takedowns - b.takedowns) >= 2 || Math.abs(a.range - b.range) >= 2 || a.target !== b.target || a.top !== b.top;
}

/** Set a camp's plan; a big change costs sharpness, more in fight week. */
export function setCampPlan(w: World, camp: Camp, p: FightPlan): void {
  if (bigChange(camp.plan, p)) {
    const b = w.bouts[camp.bout];
    const late = b ? b.day - w.day <= 7 : false;
    camp.sharp = Math.max(0.1, (camp.sharp ?? 0.35) * (late ? 0.4 : 0.6));
  }
  camp.plan = p;
}

export function sharpOf(camp: Camp | null | undefined): number {
  return camp?.sharp ?? 0.6;
}

export function sharpWord(s: number): string {
  return s >= 0.85 ? "Drilled to perfection" : s >= 0.6 ? "Sharp" : s >= 0.4 ? "Getting there" : "Barely drilled";
}

// ---------- predictability (Very hard) ----------

export function habitOf(p: FightPlan): PlanHabit {
  return { style: p.style, td: p.takedowns, range: p.range, target: p.target, counter: p.counter, tempo: p.tempo };
}

/** 0..1: how alike the last plans were. Needs two fights. */
export function predictability(log: PlanHabit[] | undefined): number {
  const l = (log ?? []).slice(-5);
  if (l.length < 2) return 0;
  let same = 0;
  let pairs = 0;
  for (let i = 0; i < l.length; i++)
    for (let j = i + 1; j < l.length; j++) {
      pairs++;
      const a = l[i];
      const b = l[j];
      same += (a.style === b.style ? 0.35 : 0) + (Math.abs(a.td - b.td) <= 1 ? 0.25 : 0) + (a.target === b.target ? 0.2 : 0) + (Math.abs(a.range - b.range) <= 1 ? 0.2 : 0);
    }
  return clamp(same / pairs, 0, 1);
}

/** What the tape of your fights says you do, in a line. */
export function habitWords(log: PlanHabit[] | undefined): string {
  const l = (log ?? []).slice(-5);
  if (!l.length) return "No fights on tape yet.";
  const td = l.reduce((a, x) => a + x.td, 0) / l.length;
  const styles = new Map<PlanStyle, number>();
  for (const x of l) styles.set(x.style, (styles.get(x.style) ?? 0) + 1);
  const main = [...styles.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return `Mostly ${STYLE_NAMES[main].toLowerCase()}, takedowns ${td >= 3 ? "often" : td >= 1.5 ? "sometimes" : "rarely"}.`;
}

/** The opponent's camp, prepared for the way you fight: its plan turned against your habits. */
export function preparedPlan(p: FightPlan, log: PlanHabit[] | undefined): FightPlan {
  const l = (log ?? []).slice(-5);
  if (l.length < 2) return p;
  const q = { ...p };
  const avg = (f: (x: PlanHabit) => number) => l.reduce((a, x) => a + f(x), 0) / l.length;
  if (avg((x) => x.td) >= 2.6) {
    q.defense = "tdd";
    q.clinch = Math.min(q.clinch, 0);
    if (q.bottom === "guard") q.bottom = "balanced";
  }
  if (avg((x) => x.td) <= 1.2 && avg((x) => x.range) >= 0.5) {
    q.counter = Math.min(2, q.counter + 1);
    if (q.defense === "normal") q.defense = "guard";
  }
  if (l.filter((x) => x.target === "legs").length >= l.length / 2) q.checkLegs = true;
  if (avg((x) => x.counter) >= 1) q.counter = Math.max(-2, q.counter - 1);
  if (avg((x) => x.tempo) >= 1) q.tempo = Math.max(-2, q.tempo - 1);
  return q;
}

// ---------- the grade ----------

export function gradePlan(w: World, f: Fighter, opp: Fighter, b: Bout, plan: FightPlan, won: boolean): PlanGrade {
  const fs: PlanFactor[] = fitOf(plan, f, opp);
  const fit = fitScore(fs);
  const all = tellsOf(opp);
  const beaten = new Set(fs.filter((x) => x.tell).map((x) => x.tell!));
  const sh = peekIntel(w, opp.id)?.sheet;
  const s = studyGame(w) && sh && sh.bout === b.id ? sheetScore(sh, opp) : undefined;
  let score = fit + (s ? (s.right - 2) * 0.12 : 0) + (won ? 0.1 : -0.05);
  score = clamp(score, -1, 1);
  const grade = score >= 0.6 ? "A" : score >= 0.3 ? "B" : score >= 0 ? "C" : score >= -0.3 ? "D" : "F";
  return {
    grade,
    fit,
    worked: fs.filter((x) => x.good).slice(0, 4).map((x) => x.text),
    hurt: fs.filter((x) => !x.good).slice(0, 3).map((x) => x.text),
    missed: all.filter((t) => !beaten.has(t)),
    found: knownTells(w, opp),
    sheet: s ? { right: s.right, of: s.of } : undefined,
    won,
  };
}

export function gradeLine(g: PlanGrade, oppSex?: "M" | "F"): string {
  const he = oppSex === "F" ? "she" : "he";
  const parts = [`The game plan: ${g.grade} (${fitWord(g.fit).toLowerCase()}).`];
  if (g.worked[0]) parts.push(`What worked: ${g.worked[0].charAt(0).toLowerCase()}${g.worked[0].slice(1)}.`);
  if (g.hurt[0]) parts.push(`What hurt: ${g.hurt[0].charAt(0).toLowerCase()}${g.hurt[0].slice(1)}.`);
  if (g.missed.length) parts.push(`Missed on the tape: ${he} ${TELLS[g.missed[0]].text}${g.missed.length > 1 ? `, and ${g.missed.length - 1} more` : ""}.`);
  if (g.sheet) parts.push(`Scouting sheet ${g.sheet.right} of ${g.sheet.of} right.`);
  return parts.join(" ");
}
