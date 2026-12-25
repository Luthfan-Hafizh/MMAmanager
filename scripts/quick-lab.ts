// The quick model's lab (roadmap item 50): far-off fights caught from running worlds, each
// played by the full engine several times. scripts/build-quick.ts trains the net on them;
// scripts/check-quick.ts compares the shipped one with the full engine on fresh ones.

import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import rosterJson from "../public/data/roster.json";
import { createWorld } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import { advance, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { autoAnswer } from "../src/career/actions";
import { fightInputFor } from "../src/world/results";
import { simulate, type FightInput, type FightOutcome } from "../src/engine/sim";
import { farCard, farOff, setQuick } from "../src/world/faroff";
import { INPUTS, WAYS, drawChance, netChances, openNet, pillarsOf, quickInputs, type Net, type StoredNet } from "../src/engine/quick";
import { fightStyle } from "../src/world/fightstyle";
import { ovrOf } from "../src/model/attributes";
import { Rng } from "../src/core/rng";
import type { DivisionId } from "../src/data/divisions";
import type { Method, World } from "../src/model/types";

const roster = rosterJson as unknown as RosterFile;

/** One far-off pair, as it stood the week of the fight. */
export interface Pair {
  /** What the net reads, from A's corner and from B's. */
  x: [Float32Array, Float32Array];
  /** The two fighters, the world in front: a fighter's fights go together when the noise is counted. */
  a: string;
  b: string;
  div: DivisionId;
  tier: number;
  rounds: number;
  roundSec: number;
  ovrA: number;
  ovrB: number;
  pa: [number, number, number];
  pb: [number, number, number];
  /** Striking and grappling styles, for the finish details. */
  sA: string;
  gA: string;
  sB: string;
  gB: string;
}

/** One full-engine fight of a pair. */
export interface Row {
  pair: number;
  o: FightOutcome;
}

export interface Lab {
  pairs: Pair[];
  rows: Row[];
}

/**
 * Worlds run with the full engine everywhere: every far-off fight of the coming week caught
 * and played `k` times, before the world plays it once itself.
 */
export function collect(seeds: number[], days: number, k: number, log = true, keep?: { input: FightInput; pair: number }[]): Lab {
  setQuick(false);
  const pairs: Pair[] = [];
  const rows: Row[] = [];
  for (const seed of seeds) {
    const w: World = createWorld(roster, {
      name: "Quick",
      seed,
      mode: "fighter",
      difficulty: "normal",
      created: { first: "Quick", surname: "Lab", sex: "M", country: "US", div: "LW", age: 21, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "phenom", start: "debut" } as never,
    } as never);
    const start = w.day;
    const seen = new Set<string>();
    const crng = new Rng(seed ^ 0x5bd1e995);
    let guard = 0;
    const t0 = Date.now();
    while (w.day < start + days && guard++ < 5000) {
      for (const id of w.upcoming) {
        const ev = w.events[id];
        if (!ev || ev.day < w.day || ev.day - w.day >= 7 || !farCard(w, ev)) continue;
        for (const bid of ev.bouts) {
          const b = w.bouts[bid];
          if (!b || seen.has(bid) || b.status !== "booked" || b.pending) continue;
          seen.add(bid);
          if (!farOff(w, b)) continue;
          const input = fightInputFor(w, b, crng, crng.int(1, 2 ** 31 - 1), false);
          const A = input.a;
          const B = input.b;
          const sa = fightStyle(A);
          const sb = fightStyle(B);
          const p: Pair = {
            x: quickInputs(input),
            a: `${seed}:${A.id}`,
            b: `${seed}:${B.id}`,
            div: input.div,
            tier: input.tier ?? 2,
            rounds: input.rounds,
            roundSec: input.roundSec,
            ovrA: ovrOf(A.attrs),
            ovrB: ovrOf(B.attrs),
            pa: pillarsOf(A),
            pb: pillarsOf(B),
            sA: sa.s,
            gA: sa.g,
            sB: sb.s,
            gB: sb.g,
          };
          const at = pairs.push(p) - 1;
          if (keep) keep.push({ input: { ...input, a: structuredClone(A), b: structuredClone(B) }, pair: at });
          for (let j = 0; j < k; j++) rows.push({ pair: at, o: slim(simulate({ ...input, seed: (input.seed + j * 7919) >>> 0, log: false })) });
        }
      }
      const r = advance(w, 7);
      if (r.stop?.kind === "decision") autoAnswer(w);
      const ev = fightNight(w);
      if (ev) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
      if (r.stop?.kind === "retired") break;
    }
    if (log) console.log(`  world ${seed}: ${pairs.length} pairs so far, ${rows.length} fights (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  setQuick(true);
  return { pairs, rows };
}

/** What the lab keeps of a fight: the result, the totals and the state at the end, not the sides' whole engine. */
function slim(o: FightOutcome): FightOutcome {
  const side = (s: FightOutcome["sides"][number]) => ({ head: s.head, body: s.body, legs: s.legs, cut: s.cut, kd: s.kd }) as unknown as FightOutcome["sides"][number];
  return { ...o, rounds: [], rcards: undefined, log: undefined, sides: [side(o.sides[0]), side(o.sides[1])] };
}

/** Each world in a process of its own, three at a time: the same fights as `collect`, in a third of the time. */
export async function collectApart(seeds: number[], days: number, k: number): Promise<Lab> {
  const dir = mkdtempSync(join(tmpdir(), "mma-quick-"));
  const left = [...seeds];
  const t0 = Date.now();
  try {
    const worker = async () => {
      for (let seed = left.shift(); seed !== undefined; seed = left.shift()) {
        const args = ["--max-old-space-size=800", process.argv[1], "--collect", String(seed), String(days), String(k), join(dir, `w${seed}.json`)];
        const code = await new Promise<number | null>((done) => spawn(process.execPath, args, { stdio: "inherit" }).on("exit", done));
        if (code !== 0) throw new Error(`world ${seed} stopped (${code})`);
        console.log(`  world ${seed} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      }
    };
    // Three worlds at a time; `--jobs=N` for more, or for fewer beside other work.
    const jobs = Math.max(1, Number(process.argv.find((a) => a.startsWith("--jobs="))?.slice(7)) || 3);
    await Promise.all(Array.from({ length: jobs }, worker));
    const out: Lab = { pairs: [], rows: [] };
    for (const seed of seeds) {
      const f = JSON.parse(readFileSync(join(dir, `w${seed}.json`), "utf8")) as { pairs: Omit<Pair, "x">[]; x: string; rows: Row[] };
      const raw = Buffer.from(f.x, "base64");
      const xs = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
      const at = out.pairs.length;
      f.pairs.forEach((p, i) => out.pairs.push({ ...p, x: [xs.subarray(2 * i * INPUTS, (2 * i + 1) * INPUTS), xs.subarray((2 * i + 1) * INPUTS, (2 * i + 2) * INPUTS)] }));
      for (const r of f.rows) out.rows.push({ ...r, pair: r.pair + at });
    }
    return out;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** In a process started by `collectApart`: collect its world, and say so. Call it first. */
export function collectedHere(): boolean {
  if (process.argv[2] !== "--collect") return false;
  const [seed, days, k, file] = process.argv.slice(3);
  const lab = collect([Number(seed)], Number(days), Number(k), false);
  const xs = new Float32Array(lab.pairs.length * 2 * INPUTS);
  lab.pairs.forEach((p, i) => {
    xs.set(p.x[0], 2 * i * INPUTS);
    xs.set(p.x[1], (2 * i + 1) * INPUTS);
  });
  writeFileSync(file, JSON.stringify({ pairs: lab.pairs.map((p) => ({ ...p, x: undefined })), x: Buffer.from(xs.buffer).toString("base64"), rows: lab.rows }));
  return true;
}

export const isWin = (o: FightOutcome) => o.winner !== null && o.method !== "NC";

// ---------- fitting ----------

/**
 * A logistic regression on counts (k of n at each row) by Newton's method, with a light ridge
 * that keeps a feature nobody's fights ever move from wandering off.
 */
export function fitLogit(X: Float64Array[], k: ArrayLike<number>, n: ArrayLike<number>, l2 = 1e-4, iters = 30): Float64Array {
  const d = X[0].length;
  const beta = new Float64Array(d);
  let total = 0;
  for (let i = 0; i < X.length; i++) total += n[i];
  const lam = l2 * total;
  for (let it = 0; it < iters; it++) {
    const H = new Float64Array(d * d);
    const g = new Float64Array(d);
    for (let i = 0; i < X.length; i++) {
      if (!n[i]) continue;
      const x = X[i];
      let z = 0;
      for (let j = 0; j < d; j++) z += x[j] * beta[j];
      const p = 1 / (1 + Math.exp(-z));
      const r = k[i] - n[i] * p;
      const s = n[i] * p * (1 - p);
      for (let j = 0; j < d; j++) {
        const xj = x[j];
        if (xj === 0) continue;
        g[j] += r * xj;
        const sx = s * xj;
        for (let m = j; m < d; m++) H[j * d + m] += sx * x[m];
      }
    }
    for (let j = 0; j < d; j++) {
      for (let m = 0; m < j; m++) H[j * d + m] = H[m * d + j];
      H[j * d + j] += lam;
      g[j] -= lam * beta[j];
    }
    const step = solve(H, g, d);
    let big = 0;
    for (let j = 0; j < d; j++) {
      beta[j] += step[j];
      big = Math.max(big, Math.abs(step[j]));
    }
    if (big < 1e-7) break;
  }
  return beta;
}

/** H x = g for a symmetric positive definite H (Cholesky). */
function solve(H: Float64Array, g: Float64Array, d: number): Float64Array {
  const L = new Float64Array(d * d);
  for (let i = 0; i < d; i++) {
    for (let j = 0; j <= i; j++) {
      let s = H[i * d + j];
      for (let m = 0; m < j; m++) s -= L[i * d + m] * L[j * d + m];
      L[i * d + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * d + j];
    }
  }
  const y = new Float64Array(d);
  for (let i = 0; i < d; i++) {
    let s = g[i];
    for (let m = 0; m < i; m++) s -= L[i * d + m] * y[m];
    y[i] = s / L[i * d + i];
  }
  const x = new Float64Array(d);
  for (let i = d - 1; i >= 0; i--) {
    let s = y[i];
    for (let m = i + 1; m < d; m++) s -= L[m * d + i] * x[m];
    x[i] = s / L[i * d + i];
  }
  return x;
}

// ---------- the net ----------

/** How often each pair's fights ended each way: A by KO, TKO, submission, decision, then B (the net's eight). */
export function endings(lab: Lab): Float32Array {
  const y = new Float32Array(lab.pairs.length * 8);
  for (const { pair, o } of lab.rows) {
    const way = (WAYS as readonly string[]).indexOf(o.method);
    if (isWin(o) && way >= 0) y[pair * 8 + (o.winner === "a" ? 0 : 4) + way]++;
  }
  return y;
}

/**
 * Train the net: one layer of `hidden` units and a straight line past it, the same from both
 * corners, so swapping the fighters swaps the chances. Small batches, Adam, the steps eased
 * down to nothing, and the weights pulled towards zero (`decay`, `skip` for the line).
 */
export function trainNet(lab: Lab, o: { hidden: number; epochs: number; decay: number; skip: number; seed: number }): StoredNet {
  const d = INPUTS;
  const h = o.hidden;
  const rng = new Rng(o.seed);
  const y = endings(lab);
  const n = lab.pairs.length;
  const init = (len: number, sd: number) => Float32Array.from({ length: len }, () => (sd ? rng.normal(0, sd) : 0));
  // The weights, and how hard each set is pulled towards zero.
  const P = [init(h * d, 1 / Math.sqrt(d)), init(h, 0), init(h * 4, 0.1 / Math.sqrt(h)), init(4 * d, 0), init(4, 0)];
  const pull = [o.decay, 0, o.decay, o.skip, 0];
  const G = P.map((p) => new Float32Array(p.length));
  const M = P.map((p) => new Float32Array(p.length));
  const V = P.map((p) => new Float32Array(p.length));
  // Half the numbers are zeros: each corner keeps the places of the rest.
  const on = lab.pairs.map((p) => p.x.map((x) => Uint16Array.from([...x.keys()].filter((i) => x[i] !== 0))) as [Uint16Array, Uint16Array]);
  const hid = [new Float64Array(h), new Float64Array(h)];
  const z = new Float64Array(8);
  const order = Uint32Array.from({ length: n }, (_, i) => i);
  let step = 0;
  for (let ep = 0; ep < o.epochs; ep++) {
    for (let i = n - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const ease = 0.5 * (1 + Math.cos((Math.PI * ep) / o.epochs));
    for (let from = 0; from < n; from += 512) {
      const to = Math.min(n, from + 512);
      let fights = 0;
      for (let q = from; q < to; q++) for (let k = 0; k < 8; k++) fights += y[order[q] * 8 + k];
      if (!fights) continue;
      for (const g of G) g.fill(0);
      for (let q = from; q < to; q++) {
        const i = order[q];
        let m = 0;
        for (let k = 0; k < 8; k++) m += y[i * 8 + k];
        if (!m) continue;
        for (let c = 0; c < 2; c++) {
          const x = lab.pairs[i].x[c];
          const at = on[i][c];
          const H = hid[c];
          for (let k = 0; k < 4; k++) {
            let v = P[4][k];
            for (let e = 0; e < at.length; e++) v += P[3][k * d + at[e]] * x[at[e]];
            z[c * 4 + k] = v;
          }
          for (let j = 0; j < h; j++) {
            let v = P[1][j];
            for (let e = 0; e < at.length; e++) v += P[0][j * d + at[e]] * x[at[e]];
            H[j] = Math.tanh(v);
            for (let k = 0; k < 4; k++) z[c * 4 + k] += H[j] * P[2][j * 4 + k];
          }
        }
        let top = -Infinity;
        for (let k = 0; k < 8; k++) top = Math.max(top, z[k]);
        let sum = 0;
        for (let k = 0; k < 8; k++) sum += z[k] = Math.exp(z[k] - top);
        for (let k = 0; k < 8; k++) z[k] = ((m * z[k]) / sum - y[i * 8 + k]) / fights;
        for (let c = 0; c < 2; c++) {
          const x = lab.pairs[i].x[c];
          const at = on[i][c];
          const H = hid[c];
          for (let k = 0; k < 4; k++) {
            const r = z[c * 4 + k];
            G[4][k] += r;
            for (let e = 0; e < at.length; e++) G[3][k * d + at[e]] += r * x[at[e]];
          }
          for (let j = 0; j < h; j++) {
            let r = 0;
            for (let k = 0; k < 4; k++) {
              r += z[c * 4 + k] * P[2][j * 4 + k];
              G[2][j * 4 + k] += z[c * 4 + k] * H[j];
            }
            r *= 1 - H[j] * H[j];
            G[1][j] += r;
            for (let e = 0; e < at.length; e++) G[0][j * d + at[e]] += r * x[at[e]];
          }
        }
      }
      step++;
      const rate = 2e-3 * Math.min(1, step / 200) * ease;
      const m1 = 1 - 0.9 ** step;
      const v1 = 1 - 0.999 ** step;
      P.forEach((p, s) => {
        const g = G[s];
        const mo = M[s];
        const ve = V[s];
        for (let i = 0; i < p.length; i++) {
          mo[i] = 0.9 * mo[i] + 0.1 * g[i];
          ve[i] = 0.999 * ve[i] + 0.001 * g[i] * g[i];
          p[i] -= rate * (mo[i] / m1 / (Math.sqrt(ve[i] / v1) + 1e-8) + pull[s] * p[i]);
        }
      });
    }
  }
  const r4 = (v: number) => Number(v.toPrecision(4));
  /** Rows of weights as one byte each, and what a step is worth in each row. */
  const rows = (w: Float32Array): [string, number[]] => {
    const scale: number[] = [];
    const bytes = new Int8Array(w.length);
    for (let at = 0; at < w.length; at += d) {
      let big = 0;
      for (let i = 0; i < d; i++) big = Math.max(big, Math.abs(w[at + i]));
      const s = r4(big / 127) || 1e-6;
      scale.push(s);
      for (let i = 0; i < d; i++) bytes[at + i] = Math.max(-127, Math.min(127, Math.round(w[at + i] / s)));
    }
    return [Buffer.from(bytes.buffer).toString("base64"), scale];
  };
  const [w, ws] = rows(P[0]);
  const [s, ss] = rows(P[3]);
  return { d, h, w, ws, b: [...P[1]].map(r4), o: [...P[2]].map(r4), s, ss, c: [...P[4]].map(r4) };
}

/** How far the net is off, on average: the log loss of the eight endings, of the winner alone, and a pair's chance against the engine's (points, the noise of a few fights taken out). */
export function lossOf(lab: Lab, net: Net): { all: number; win: number; pair: number } {
  const y = endings(lab);
  let n = 0;
  let all = 0;
  let win = 0;
  let sq = 0;
  let pairs = 0;
  lab.pairs.forEach((p, i) => {
    const q = netChances(net, p.x[0], p.x[1]);
    const pA = q[0] + q[1] + q[2] + q[3];
    let a = 0;
    let m = 0;
    for (let k = 0; k < 8; k++) {
      const c = y[i * 8 + k];
      if (!c) continue;
      m += c;
      if (k < 4) a += c;
      all -= c * Math.log(q[k]);
      win -= c * Math.log(k < 4 ? pA : 1 - pA);
    }
    n += m;
    if (m < 2) return;
    pairs++;
    sq += (a / m - pA) ** 2 - (a * (m - a)) / (m * m * (m - 1));
  });
  return { all: all / n, win: win / n, pair: 100 * Math.sqrt(Math.max(0, sq / Math.max(1, pairs))) };
}

// ---------- the comparison ----------

export interface Tables {
  net: Net;
  draw: number[];
  nc: number;
  dq: number;
}

export const tablesOf = (m: { net: StoredNet; draw: number[]; nc: number; dq: number }): Tables => ({ net: openNet(m.net), draw: m.draw, nc: m.nc, dq: m.dq });

/** A's chance and the methods' shares for a pair, by the tables: KO, TKO, SUB, DEC, DRAW, NC, DQ. */
export function expected(T: Tables, p: Pair): { pA: number; m: number[] } {
  const q = netChances(T.net, p.x[0], p.x[1]);
  const pA = q[0] + q[1] + q[2] + q[3];
  const pDraw = drawChance(T.draw, pA, p.tier);
  const rest = 1 - T.nc - T.dq;
  return { pA, m: [...[0, 1, 2, 3].map((i) => rest * (1 - pDraw) * (q[i] + q[4 + i])), rest * pDraw, T.nc, T.dq] };
}

const METHOD_ORDER: Method[] = ["KO", "TKO", "SUB", "DEC", "DRAW", "NC", "DQ"];

/**
 * The noise (a standard error) of a gap between fights and forecast, summed by pair in `off`:
 * the fights of a pair go together, and so do all of a fighter's, whatever the net misses about
 * that fighter.
 */
function noiseOf(lab: Lab, off: Map<number, number>, n: number): number {
  const by = new Map<string, number>();
  let own = 0;
  for (const [pair, e] of off) {
    const p = lab.pairs[pair];
    by.set(p.a, (by.get(p.a) ?? 0) + e);
    by.set(p.b, (by.get(p.b) ?? 0) + e);
    own += e * e;
  }
  let sum = 0;
  for (const e of by.values()) sum += e * e;
  return Math.sqrt(Math.max(own, sum - own)) / n;
}

export interface Verdict {
  lines: string[];
  /** The worst gap at a rating gap and in a division's methods, beyond the noise allowance (points; 0 when within). */
  winOver: number;
  methodOver: number;
}

/**
 * The tables against the full engine on the lab's fights: A's win chance at each rating gap,
 * within `winTol` points, and each division's knockouts, submissions and decisions, within
 * `methodTol`. A small sample is allowed its noise: `noise` standard errors on top.
 */
export function compare(lab: Lab, T: Tables, winTol = 1.5, methodTol = 2, noise = 0): Verdict {
  const lines: string[] = [];
  const exp = lab.pairs.map((p) => expected(T, p));
  // The win chance at each rating gap.
  const edges = [-Infinity, -8, -4, -1.5, 1.5, 4, 8, Infinity];
  let winOver = 0;
  lines.push("A's win chance by rating gap (A less B): full engine / quick, points");
  for (let i = 0; i + 1 < edges.length; i++) {
    let n = 0;
    let won = 0;
    let pred = 0;
    const off = new Map<number, number>();
    for (const r of lab.rows) {
      const p = lab.pairs[r.pair];
      const gap = p.ovrA - p.ovrB;
      if (gap < edges[i] || gap >= edges[i + 1] || !isWin(r.o) || r.o.method === "DQ") continue;
      n++;
      const k = r.o.winner === "a" ? 1 : 0;
      won += k;
      pred += exp[r.pair].pA;
      off.set(r.pair, (off.get(r.pair) ?? 0) + k - exp[r.pair].pA);
    }
    if (!n) continue;
    const full = won / n;
    const quick = pred / n;
    const se = noiseOf(lab, off, n);
    const diff = (quick - full) * 100;
    const allow = winTol + noise * se * 100;
    winOver = Math.max(winOver, Math.abs(diff) - allow);
    lines.push(`  ${String(edges[i]).padStart(9)} to ${String(edges[i + 1]).padEnd(9)} ${String(n).padStart(6)} fights, ${String(off.size).padStart(5)} pairs: ${(full * 100).toFixed(1)}% / ${(quick * 100).toFixed(1)}%  ${diff >= 0 ? "+" : ""}${diff.toFixed(1)} (noise ±${(se * 100).toFixed(1)})${Math.abs(diff) > allow ? "  OUT" : ""}`);
  }
  // Methods by division: knockouts (KO and TKO), submissions, decisions (with draws).
  let methodOver = 0;
  const beyond: number[] = [];
  lines.push("Methods by division: full engine / quick, KO+TKO, SUB, DEC+DRAW (points)");
  const divs = [...new Set(lab.pairs.map((p) => p.div))].sort();
  for (const d of divs) {
    let n = 0;
    const full = [0, 0, 0];
    const quick = [0, 0, 0];
    const off = [new Map<number, number>(), new Map<number, number>(), new Map<number, number>()];
    for (const r of lab.rows) {
      const p = lab.pairs[r.pair];
      if (p.div !== d) continue;
      n++;
      const m = r.o.method;
      const at = m === "KO" || m === "TKO" ? 0 : m === "SUB" ? 1 : m === "DEC" || m === "DRAW" ? 2 : -1;
      const e = exp[r.pair].m;
      [e[0] + e[1], e[2], e[3] + e[4]].forEach((share, j) => {
        const k = j === at ? 1 : 0;
        full[j] += k;
        quick[j] += share;
        off[j].set(r.pair, (off[j].get(r.pair) ?? 0) + k - share);
      });
    }
    if (n < 200) continue;
    const cells = [0, 1, 2].map((i) => {
      const f = full[i] / n;
      const q = quick[i] / n;
      const se = noiseOf(lab, off[i], n);
      const diff = (q - f) * 100;
      const allow = methodTol + noise * se * 100;
      methodOver = Math.max(methodOver, Math.abs(diff) - allow);
      beyond.push((q - f) / Math.max(se, 1e-9));
      return `${(f * 100).toFixed(1)}/${(q * 100).toFixed(1)} ±${(se * 100).toFixed(1)}${Math.abs(diff) > allow ? " OUT" : ""}`;
    });
    lines.push(`  ${d.padEnd(5)} ${String(n).padStart(6)} fights: ${cells.join("  ")}`);
  }
  lines.push(`  the gaps in standard errors, squared: ${(beyond.reduce((a, v) => a + v * v, 0) / Math.max(1, beyond.length)).toFixed(2)} on average (1 is noise alone)`);
  // Every method, all fights.
  const all = METHOD_ORDER.map(() => 0);
  const allQ = METHOD_ORDER.map(() => 0);
  for (const r of lab.rows) {
    all[METHOD_ORDER.indexOf(r.o.method)]++;
    exp[r.pair].m.forEach((v, i) => (allQ[i] += v));
  }
  lines.push(`All ${lab.rows.length} fights, full engine / quick: ${METHOD_ORDER.map((m, i) => `${m} ${((all[i] / lab.rows.length) * 100).toFixed(1)}/${((allQ[i] / lab.rows.length) * 100).toFixed(1)}`).join(", ")}`);
  return { lines, winOver: Math.max(0, winOver), methodOver: Math.max(0, methodOver) };
}
