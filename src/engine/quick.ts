// The quick model for far-off fights (roadmap item 50, world/faroff.ts says which). The full
// engine plays a fight exchange by exchange; this one goes straight to the result:
//   - who wins, and how, from a small neural net trained on the full engine's own fights
//     (data/quickmodel.json, built by scripts/build-quick.ts). It reads what the engine reads
//     before the bell: both fighters' attributes, their styles' traits and counters, how many moves
//     each knows, where each has the edge by range, each camp's plan, the condition on the night.
//     It gives the chance of each side winning each way;
//   - the round, the time, the numbers and the damage from one of the engine's own fights that
//     ended the same way between a pair like this one, so a record, a career's numbers and an
//     injury read the same as the full engine's would.
// No round-by-round statistics and no scorecards round by round: these fights keep no report.

import { Rng } from "../core/rng";
import { ATTRS, pillarRating } from "../model/attributes";
import type { Fighter, FightShape, Method, RoundStat } from "../model/types";
import { DIVISIONS } from "../data/divisions";
import { TECHNIQUES, type TechGroup, type TechId } from "../data/techniques";
import { TRAIT_KEYS, fightStyle } from "../world/fightstyle";
import { signatureFlags } from "../world/traits";
import type { BottomMode, DefMode, Target, TopMode } from "./plan";
import { RANGE_IDS } from "./range";
import { readFight, type Condition, type FightInput, type FightOutcome, type Reading, type Side, blankRound } from "./sim";
import MODEL from "../data/quickmodel.json";

/** The tables, as scripts/build-quick.ts writes them. */
export interface QuickTables {
  v: number;
  /** Full-engine fights the tables were built from. */
  n: number;
  net: StoredNet;
  /** The chance of a draw: a base, how far the favourite is ahead, amateur rules, the local scene. */
  draw: number[];
  nc: number;
  dq: number;
  /** Finish details by the winner's style (striking style for a knockout, grappling style for a submission); "*" for all. */
  det: Record<"KO" | "TKO" | "SUB", Record<string, [string, number][]>>;
  /** Strings the templates point at: details of decisions and draws, judges' leanings. */
  str: string[];
  /** `${method}|${rounds}x${roundSec}`: the full engine's own fights, as templates (see TPL below). */
  tpl: Record<string, number[][]>;
}

const T = MODEL as unknown as QuickTables;

// ---------- what the net reads ----------

const SIG = ["fast", "diesel", "bleeder", "comeback", "thinker"] as const;
const TARGETS: Target[] = ["head", "balanced", "body", "legs", "mix", "opening"];
const TOPS: TopMode[] = ["gnp", "balanced", "control", "subs"];
const BOTTOMS: BottomMode[] = ["getup", "balanced", "guard"];
const DEFENCES: DefMode[] = ["normal", "tdd", "guard", "move"];
/** What a fighter knows, counted by the kind of move: a deeper toolbox wins fights the attributes don't. */
const MOVES: TechGroup[] = ["Boxing", "Kicks", "Clinch", "Wrestling", "Top game", "Submissions", "Defence"];

const shortHurt = (c: Partial<Condition>) => (c.shortNotice ? 1 - Math.min(21, Math.max(0, c.notice ?? 21)) / 21 : 0);
const edgeSum = (r: Reading) => r.counters.reduce((s, c) => s + c.edge, 0);

/** One side's numbers: the fighter, the condition, the plan and the edges. */
const SIDE = ATTRS.length + TRAIT_KEYS.length + 2 + SIG.length + 10 + 9 + TARGETS.length + TOPS.length + BOTTOMS.length + DEFENCES.length + RANGE_IDS.length + MOVES.length;
/** How many numbers the net reads: both sides', the fight's five, and the counters'. */
export const INPUTS = 2 * SIDE + 6;

/** One side into `out` from `i` on, each number about as wide as the next. */
function sideNumbers(out: Float32Array, i: number, f: Fighter, r: Reading, c: Partial<Condition>): void {
  for (const k of ATTRS) out[i++] = (f.attrs[k] - 10) / 4;
  for (const k of TRAIT_KEYS) out[i++] = (r.traits[k] ?? 0) * 2;
  out[i++] = (f.reach - 72) / 4;
  out[i++] = (f.height - 70) / 4;
  const sg = signatureFlags(f);
  for (const k of SIG) out[i++] = sg[k] ? 1 : 0;
  out[i++] = c.rust ?? 0;
  out[i++] = c.cut ?? 0;
  out[i++] = c.injury ?? 0;
  out[i++] = c.prep ?? 0;
  out[i++] = c.size ?? 0;
  out[i++] = c.home ? 1 : 0;
  out[i++] = shortHurt(c);
  out[i++] = f.stance === "southpaw" ? 1 : 0;
  out[i++] = f.stance === "switch" ? 1 : 0;
  out[i++] = (f.dmg ?? 0) / 30;
  const p = r.plan;
  out[i++] = p.tempo / 2;
  out[i++] = p.risk / 2;
  out[i++] = p.range / 2;
  out[i++] = p.kicks / 2;
  out[i++] = p.counter / 2;
  out[i++] = p.takedowns / 2;
  out[i++] = p.clinch / 2;
  out[i++] = p.cage ? 0.5 : 0;
  out[i++] = p.finish ? 0.5 : 0;
  for (const k of TARGETS) out[i++] = p.target === k ? 1 : 0;
  for (const k of TOPS) out[i++] = p.top === k ? 1 : 0;
  for (const k of BOTTOMS) out[i++] = p.bottom === k ? 1 : 0;
  for (const k of DEFENCES) out[i++] = p.defense === k ? 1 : 0;
  for (const k of RANGE_IDS) out[i++] = r.edge[k] * 5;
  for (const t in f.tech) out[i + MOVES.indexOf(TECHNIQUES[t as TechId].group)] += (f.tech[t as TechId] ?? 0) / 4;
}

/** The fight from each corner: A's numbers, then B's, then the fight's; and the same with B first. */
export function quickInputs(input: FightInput): [Float32Array, Float32Array] {
  const [ra, rb] = readFight(input);
  const a = new Float32Array(INPUTS);
  sideNumbers(a, 0, input.a, ra, input.condA ?? {});
  sideNumbers(a, SIDE, input.b, rb, input.condB ?? {});
  const tier = input.tier ?? 2;
  let i = 2 * SIDE;
  a[i++] = Math.log(DIVISIONS[input.div].punch / 0.94) * 4;
  a[i++] = tier === 0 ? 1 : 0;
  a[i++] = tier === 1 ? 1 : 0;
  a[i++] = input.a.sex === "F" ? 1 : 0;
  a[i++] = input.roundSec !== 300 ? 1 : 0;
  a[i] = edgeSum(ra) - edgeSum(rb);
  const b = a.slice();
  b.copyWithin(0, SIDE, 2 * SIDE);
  b.set(a.subarray(0, SIDE), SIDE);
  b[i] = -a[i];
  return [a, b];
}

// ---------- the net ----------

/**
 * The net as it's kept: one layer of `h` units over the `d` numbers and a straight line past it,
 * to four outputs (winning by knockout, TKO, submission, decision). The big tables are one byte
 * a weight, a scale for each row, in base 64.
 */
export interface StoredNet {
  d: number;
  h: number;
  w: string;
  ws: number[];
  b: number[];
  /** h rows of four. */
  o: number[];
  s: string;
  ss: number[];
  c: number[];
}

export interface Net {
  d: number;
  h: number;
  /** h rows of d. */
  w: Float32Array;
  b: Float32Array;
  o: Float32Array;
  /** Four rows of d. */
  s: Float32Array;
  c: Float32Array;
}

function openRows(text: string, scale: number[], d: number): Float32Array {
  const raw = atob(text);
  const out = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = ((raw.charCodeAt(i) << 24) >> 24) * scale[Math.floor(i / d)];
  return out;
}

export const openNet = (n: StoredNet): Net => ({
  d: n.d, h: n.h, w: openRows(n.w, n.ws, n.d), b: Float32Array.from(n.b), o: Float32Array.from(n.o), s: openRows(n.s, n.ss, n.d), c: Float32Array.from(n.c),
});

/** The net's four numbers for the corner `x` is seen from, into `out` at `at`. */
function score(n: Net, x: Float32Array, out: Float64Array, at: number): void {
  const { d, h, w, s, o } = n;
  // Half the numbers are nothing (a style's traits, the plan's other choices): passed over.
  const on = new Uint16Array(d);
  let m = 0;
  for (let i = 0; i < d; i++) if (x[i] !== 0) on[m++] = i;
  for (let k = 0; k < 4; k++) {
    let z = n.c[k];
    const row = k * d;
    for (let e = 0; e < m; e++) z += s[row + on[e]] * x[on[e]];
    out[at + k] = z;
  }
  for (let j = 0; j < h; j++) {
    let z = n.b[j];
    const row = j * d;
    for (let e = 0; e < m; e++) z += w[row + on[e]] * x[on[e]];
    z = Math.tanh(z);
    for (let k = 0; k < 4; k++) out[at + k] += z * o[j * 4 + k];
  }
}

/** The ways to win, in the net's order. */
export const WAYS = ["KO", "TKO", "SUB", "DEC"] as const;

/** The chance of each result when someone wins: A by KO, TKO, submission, decision, then B by the same. */
export function netChances(n: Net, xa: Float32Array, xb: Float32Array): Float64Array {
  const p = new Float64Array(8);
  score(n, xa, p, 0);
  score(n, xb, p, 4);
  let top = p[0];
  for (const z of p) top = Math.max(top, z);
  let sum = 0;
  for (let k = 0; k < 8; k++) sum += p[k] = Math.exp(p[k] - top);
  for (let k = 0; k < 8; k++) p[k] /= sum;
  return p;
}

/** A net built for other numbers than these isn't used: the full engine plays the fights until the tables are built again. */
const NET = T.net?.d === INPUTS ? openNet(T.net) : null;

/** The chance of a draw, from A's chance to win when someone does. */
export function drawChance(draw: number[], pA: number, tier: number): number {
  const ahead = Math.abs(Math.log(pA / (1 - pA)));
  return 1 / (1 + Math.exp(-(draw[0] + draw[1] * ahead + draw[2] * (tier === 0 ? 1 : 0) + draw[3] * (tier === 1 ? 1 : 0))));
}

/** The three pillars, striking, wrestling and grappling, for matching a pair to a template. */
export function pillarsOf(f: Fighter): [number, number, number] {
  return [pillarRating(f.attrs, "striking"), pillarRating(f.attrs, "wrestling"), pillarRating(f.attrs, "grappling")];
}

// ---------- the templates ----------

/**
 * A template is one of the full engine's fights, the first side the winner (in a draw or a no
 * contest, the favourite). Its numbers, in this order:
 */
export const TPL = {
  round: 0,
  time: 1,
  /** The first side's chance before the fight, by the net. */
  prior: 2,
  /** Striking, wrestling, grappling: first side's less the second's. */
  dS: 3,
  dW: 4,
  dG: 5,
  perf1: 6,
  perf2: 7,
  exc: 8,
  /** Index into SHAPES, -1 none. */
  shape: 9,
  /** Index into VERDICTS, -1 none. */
  verdict: 10,
  /** Index into str: the judges' leanings, -1 none. */
  jt: 11,
  /** Index into str: the detail of a decision, a draw or a no contest, -1 for a finish (the style tables say). */
  detail: 12,
  /** Three judges' totals, first side then second, or zeros. */
  cards: 13,
  /** The first side's numbers (STAT_KEYS), then the second's. */
  stats: 19,
  /** The first side's state at the end (SIDE_KEYS), then the second's. */
  sides: 19 + 2 * 13,
} as const;
export const STAT_KEYS = ["sigL", "sigA", "head", "body", "leg", "dist", "clinch", "ground", "kd", "tdL", "tdA", "subA", "ctrl"] as const;
export const SIDE_KEYS = ["head", "body", "legs", "cut", "kd"] as const;
export const TPL_LEN = TPL.sides + 2 * SIDE_KEYS.length;
export const SHAPES: FightShape[] = ["war", "grind", "chess", "blowout", "quick", "kickboxing", "scramble", "close"];
export const VERDICTS = ["unanimous", "split", "majority", "draw"] as const;

/** The template closest to this pair, by the first side's chance and the pillars, one of the nearest three at random. */
function pickTemplate(list: number[][], prior: number, d: [number, number, number], rng: Rng): number[] {
  const best: { t: number[]; s: number }[] = [];
  for (const t of list) {
    const dp = (t[TPL.prior] - prior) / 0.08;
    const s = dp * dp + ((t[TPL.dS] - d[0]) ** 2 + (t[TPL.dW] - d[1]) ** 2 + (t[TPL.dG] - d[2]) ** 2) / 64;
    if (best.length < 3) best.push({ t, s });
    else {
      let worst = 0;
      for (let k = 1; k < 3; k++) if (best[k].s > best[worst].s) worst = k;
      if (s < best[worst].s) best[worst] = { t, s };
    }
  }
  return best[rng.int(0, best.length - 1)].t;
}

function weightedPick(rng: Rng, list: [string, number][]): string {
  let total = 0;
  for (const [, n] of list) total += n;
  let u = rng.next() * total;
  for (const [s, n] of list) {
    u -= n;
    if (u <= 0) return s;
  }
  return list[list.length - 1][0];
}

/** How a finish is told, from the winner's style: the striking style for a knockout, the grappling style for a submission. Amateur rules allow no elbows to the head. */
function finishDetail(rng: Rng, m: "KO" | "TKO" | "SUB", W: Fighter, amateur?: boolean): string {
  const st = fightStyle(W);
  const by = T.det[m];
  const own = by[m === "SUB" ? st.g : st.s];
  const enough = own && own.reduce((s, [, n]) => s + n, 0) >= 25;
  const list = enough ? own : by["*"];
  return weightedPick(rng, amateur ? list.filter(([s]) => !/elbow/i.test(s)) : list);
}

function statOf(t: number[], at: number): RoundStat {
  const s = {} as Record<string, number>;
  STAT_KEYS.forEach((k, i) => (s[k] = t[at + i]));
  return { ...s, totL: s.sigL, totA: s.sigA, headA: 0, bodyA: 0, legA: 0, rev: 0 } as unknown as RoundStat;
}

function sideOf(t: number[], at: number, f: Fighter): Side {
  const s: Record<string, unknown> = { f };
  SIDE_KEYS.forEach((k, i) => (s[k] = t[at + i]));
  return s as unknown as Side;
}

/** A fight stopped with nothing decided: what's left to say of one the engine can't finish (core/faults.ts). */
export function noContest(a: Fighter, b: Fighter): FightOutcome {
  const side = (f: Fighter) => ({ f, ...Object.fromEntries(SIDE_KEYS.map((k) => [k, k === "head" || k === "body" ? 100 : 0])) }) as unknown as Side;
  return { winner: null, method: "NC", detail: "Stopped by the commission", round: 1, time: 0, stats: [blankRound(), blankRound()], rounds: [], perf: [5, 5], excitement: 0, sides: [side(a), side(b)] };
}

/**
 * A far-off fight, straight to the result. Null when the tables have nothing for the schedule
 * (a five-round fight, say): the full engine plays it.
 */
export function quickFight(input: FightInput): FightOutcome | null {
  const cell = `${input.rounds}x${input.roundSec}`;
  if (!NET || !T.tpl[`DEC|${cell}`]?.length) return null;
  const rng = new Rng(input.seed);
  const p = netChances(NET, ...quickInputs(input));
  const pA = p[0] + p[1] + p[2] + p[3];
  let method: Method;
  let winner: 0 | 1 | null;
  const u = rng.next();
  if (u < T.nc) {
    method = "NC";
    winner = null;
  } else if (u < T.nc + T.dq) {
    method = "DQ";
    winner = rng.chance(pA) ? 0 : 1;
  } else if (rng.chance(drawChance(T.draw, pA, input.tier ?? 2))) {
    method = "DRAW";
    winner = null;
  } else {
    let v = rng.next();
    let k = 0;
    while (k < 7 && (v -= p[k]) >= 0) k++;
    winner = k < 4 ? 0 : 1;
    method = WAYS[k % 4];
  }
  const list = T.tpl[`${method}|${cell}`]?.length ? T.tpl[`${method}|${cell}`] : T.tpl[`DEC|${cell}`];
  // The first side: the winner, or the favourite when nobody won.
  const first: 0 | 1 = winner ?? (pA >= 0.5 ? 0 : 1);
  const F = first === 0 ? input.a : input.b;
  const S = first === 0 ? input.b : input.a;
  const pf = pillarsOf(F);
  const ps = pillarsOf(S);
  const t = pickTemplate(list, first === 0 ? pA : 1 - pA, [pf[0] - ps[0], pf[1] - ps[1], pf[2] - ps[2]], rng);
  // [a, b] from [first, second].
  const ab = <X>(x1: X, x2: X): [X, X] => (first === 0 ? [x1, x2] : [x2, x1]);
  const detail =
    method === "KO" || method === "TKO" || method === "SUB"
      ? finishDetail(rng, method, F, input.amateur)
      : t[TPL.detail] >= 0
        ? T.str[t[TPL.detail]]
        : method === "DEC"
          ? "Unanimous"
          : method === "DRAW"
            ? "Split draw"
            : "";
  const verdict = method === "DEC" || method === "DRAW" ? (t[TPL.verdict] >= 0 ? VERDICTS[t[TPL.verdict]] : method === "DRAW" ? "draw" : "unanimous") : undefined;
  const c = TPL.cards;
  const cards =
    (method === "DEC" || method === "DRAW") && t[c] > 0
      ? [0, 1, 2].map((j) => ab(t[c + 2 * j], t[c + 2 * j + 1]))
      : undefined;
  const sh = t[TPL.shape];
  return {
    winner: winner === null ? null : winner === 0 ? "a" : "b",
    method,
    detail,
    round: Math.min(t[TPL.round], input.rounds),
    time: t[TPL.time],
    cards,
    verdict,
    jt: (method === "DEC" || method === "DRAW") && t[TPL.jt] >= 0 ? T.str[t[TPL.jt]] : undefined,
    stats: ab(statOf(t, TPL.stats), statOf(t, TPL.stats + STAT_KEYS.length)),
    rounds: [],
    perf: ab(t[TPL.perf1], t[TPL.perf2]),
    shape: sh >= 0 ? SHAPES[sh] : undefined,
    sides: ab(sideOf(t, TPL.sides, F), sideOf(t, TPL.sides + SIDE_KEYS.length, S)),
    excitement: t[TPL.exc],
  };
}

/** Whether the tables cover a schedule (rounds of so many seconds): if not, or never built, the full engine plays it. */
export function quickHas(rounds: number, roundSec: number): boolean {
  return !!NET && !!T.tpl[`DEC|${rounds}x${roundSec}`]?.length;
}
