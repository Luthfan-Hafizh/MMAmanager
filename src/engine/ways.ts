// How the real fighters really fight (roadmap item 16). The attributes and the styles say what a
// fighter can do; this says how a real one goes about it, as the official UFC statistics and the
// record have it: how much they throw and let the other throw, how often they shoot, where they
// aim, how often they finish and are finished, and what with. Fitted by scripts/build-ways.ts, which plays every fighter
// against the ones rated around them until the numbers in the engine are their own, and weighs
// what each landed shot counts for (`hit`) so that they win as often as their rating says.
//
// Kept by fighter id, so a save holds none of it and an old career has it too. Everyone without
// official numbers (every generated fighter) fights as the attributes and styles say: all 1.

import type { Fighter } from "../model/types";
import type { TechId } from "../data/techniques";
import data from "../data/real-ways.json";

/**
 * Each a multiplier, 1 for a fighter with no habit to speak of: strikes thrown, strikes the other
 * is let throw, the share that lands, the share of the other's that lands, takedown attempts, the
 * other's takedowns that land, submission attempts, knockdowns for a given shot, shots to the body
 * and to the legs, clinches, strikes on the ground, what a landed shot or a takedown counts for,
 * how often someone they've hurt is stopped and how often a submission they go for is the end of it,
 * and the same two the other way round: how often they are stopped when hurt, and caught when attacked.
 */
export const WAY_KEYS = ["vol", "opp", "acc", "def", "td", "tdd", "sub", "kd", "body", "leg", "clinch", "ground", "hit", "stop", "tap", "out", "caught"] as const;
export type WayKey = (typeof WAY_KEYS)[number];
export interface Ways extends Record<WayKey, number> {
  /** What a strike and a shot cost the gas tank: a fighter used to a high pace is built for it. */
  ease: number;
  shotEase: number;
  /** Submissions off a stuffed shot: their habit of trying them, at the rate it grows on the mat. */
  neck: number;
  /**
   * What their strikes take out of the other one. `hit` makes a fighter win as often as their rating
   * says; the judges see all of it, the body only the root of it. With all of it, a busy striker's
   * shots did up to three times the harm, and nobody was left standing for the cards: the best
   * volume punchers stopped seven opponents in ten over five rounds.
   */
  hurt: number;
}

/**
 * Two fighters with habits against each other: how often the one finishes and how often the other
 * is finished were each fitted against a fighter without any, so the two together would count what
 * is common to both twice. Set so that real fighters' fights end as often as everyone else's.
 */
export const BOTH = { ko: 0.72, sub: 0.82 };

/** The families of finishing blows a record is sorted into (sim.ts blowFamily). */
export type BlowFamily = "punch" | "elbow" | "knee" | "flyKnee" | "kneeBody" | "headKick" | "spinKick" | "spinFist" | "bodyKick" | "bodyPunch" | "legs" | "slam";

/** What a fighter finishes with more or less than most, from the real record: by submission and by blow. */
export interface Signature {
  sub: Record<string, number>;
  ko: Partial<Record<BlowFamily, number>>;
  /** How much they look for the choke once they have the back. */
  back: number;
}

/** One fighter's row in the table. */
export interface WaysRow {
  /** The ways in the order of WAY_KEYS, in hundredths of a natural log. */
  w?: number[];
  /** Wins in the real record by submission (ids in SUB_NAMES) and by the blow that did it. */
  s?: Record<string, number>;
  k?: Partial<Record<BlowFamily, number>>;
}

const ROWS = (data as { f: Record<string, WaysRow> }).f;

/** The multipliers from their logs; `share` 0.5 for a fighter whose corner the player runs, so the plan counts for more. */
export function waysFrom(logs: readonly number[], share = 1): Ways {
  const w = {} as Ways;
  for (let i = 0; i < WAY_KEYS.length; i++) w[WAY_KEYS[i]] = Math.exp(((logs[i] ?? 0) / 100) * share);
  w.ease = Math.pow(w.vol, -0.7);
  w.shotEase = Math.pow(w.td, -0.6);
  w.neck = Math.pow(w.sub, 0.75);
  w.hurt = Math.sqrt(w.hit);
  return w;
}

export const PLAIN_WAYS: Ways = Object.freeze(waysFrom([]));

/** The fitting script's numbers while it looks for them; nothing in the game sets this. */
let rows = ROWS;
export function tryWays(m: Record<string, WaysRow> | null): void {
  rows = m ?? ROWS;
  usual = usualOf(rows);
  made.clear();
}

export function waysOf(f: Fighter): Ways {
  const logs = rows[f.id]?.w;
  return logs ? waysFrom(logs, f.ctrl ? 0.5 : 1) : PLAIN_WAYS;
}

// ---------- the finishes in a record ----------

const total = (o: Record<string, number>) => Object.values(o).reduce((a, v) => a + v, 0);

/** Every finish in the records together: what most fighters finish with. */
function usualOf(t: Record<string, WaysRow>): { sub: Record<string, number>; ko: Record<string, number> } {
  const sub: Record<string, number> = {};
  const ko: Record<string, number> = {};
  for (const r of Object.values(t)) {
    for (const [k, n] of Object.entries(r.s ?? {})) sub[k] = (sub[k] ?? 0) + n;
    for (const [k, n] of Object.entries(r.k ?? {})) ko[k] = (ko[k] ?? 0) + n;
  }
  return { sub, ko };
}
let usual = usualOf(ROWS);
const made = new Map<string, Signature | null>();

/** A record's own finishes against everyone's, with four ordinary ones mixed in, so one odd finish doesn't make a habit. */
function against(own: Record<string, number> | undefined, all: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  const c = total(own ?? {});
  if (!own || c < 2) return out;
  const sum = total(all);
  for (const [k, n] of Object.entries(all)) {
    const p = n / sum;
    out[k] = Math.min(5, Math.max(0.25, ((own[k] ?? 0) + 4 * p) / ((c + 4) * p)));
  }
  return out;
}

export function signatureOf(f: Fighter): Signature | null {
  let s = made.get(f.id);
  if (s === undefined) {
    const r = rows[f.id];
    const sub = against(r?.s, usual.sub);
    const ko = against(r?.k as Record<string, number> | undefined, usual.ko);
    s = Object.keys(sub).length || Object.keys(ko).length ? { sub, ko, back: Math.min(2, Math.max(0.5, sub.rnc ?? 1)) } : null;
    made.set(f.id, s);
  }
  return s;
}

/** The real record's finishes by kind, most first; empty for anyone without one. */
export function finishesOf(id: string): { sub: [string, number][]; ko: [BlowFamily, number][] } {
  const by = (o: object | undefined) => (Object.entries(o ?? {}) as [string, number][]).sort((a, b) => b[1] - a[1]);
  return { sub: by(ROWS[id]?.s), ko: by(ROWS[id]?.k) as [BlowFamily, number][] };
}

/** The technique behind a finish, where there is one to learn. */
const SUB_PROOF: Record<string, TechId> = { rnc: "rnc", guillotine: "guillotine", darce: "darce", anaconda: "darce", armTriangle: "armTriangle", triangle: "triangle", armbar: "armbar", kimura: "kimura", heelHook: "heelHook" };
const KO_PROOF: Partial<Record<BlowFamily, TechId>> = { elbow: "elbows", knee: "plumKnees", kneeBody: "plumKnees", flyKnee: "flyingKnee", headKick: "headKick", spinKick: "spinningBackKick", spinFist: "spinningBackfist", bodyKick: "bodyKick", bodyPunch: "liverShot", legs: "legKick" };

/** Wins by each technique in the real record. */
export function provenOf(id: string): Partial<Record<TechId, number>> {
  const out: Partial<Record<TechId, number>> = {};
  const { sub, ko } = finishesOf(id);
  for (const [t, n] of [...sub.map(([k, v]) => [SUB_PROOF[k], v] as const), ...ko.map(([k, v]) => [KO_PROOF[k], v] as const)]) if (t) out[t] = (out[t] ?? 0) + n;
  return out;
}

/** The mastery that many wins with a technique show: one is working, two sharp, four second nature. */
export const provenLevel = (wins: number): number => (wins >= 4 ? 3 : wins >= 2 ? 2 : 1);
