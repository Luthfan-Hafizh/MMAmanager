// Build the quick model's tables (src/data/quickmodel.json, roadmap item 50) from the full
// engine's own far-off fights: sixteen worlds of two years, every far-off fight played three
// times, about 125,000 fights to train the net on, and eight more worlds kept apart to test it.
//   npm run build:quick            (about fifteen minutes; three worlds at a time, or --jobs=N)
//   npm run build:quick -- --small (a quick look, not for shipping)

import { writeFileSync } from "node:fs";
import type { FightOutcome } from "../src/engine/sim";
import { STAT_KEYS, SIDE_KEYS, SHAPES, TPL, TPL_LEN, VERDICTS } from "../src/engine/quick";
import { collectApart, collectedHere, compare, expected, fitLogit, lossOf, tablesOf, trainNet, type Pair } from "./quick-lab";

if (collectedHere()) process.exit(0);

const small = process.argv.includes("--small");
const TRAIN = small ? [4321, 777] : [4321, 777, 2024, 55, 31, 4096, 11, 22, 33, 44, 66, 88, 99, 101, 202, 303];
const TEST = small ? [9001] : [9001, 123, 606, 8080, 404, 505, 707, 909];
const DAYS = small ? 120 : 730;
const K = 3;
const PER_CELL = 30;

const t0 = Date.now();
const secs = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
console.log(`Playing far-off fights with the full engine: ${TRAIN.length} worlds of ${DAYS} days, each fight ${K} times...`);
const lab = await collectApart(TRAIN, DAYS, K);
console.log(`${lab.pairs.length} pairs, ${lab.rows.length} fights (${secs()})`);

// ---------- who wins, and how ----------
const net = trainNet(lab, { hidden: 48, epochs: small ? 300 : 30, decay: 0.3, skip: 0.1, seed: 50 });
console.log(`The net is trained: ${net.d} numbers read, ${net.h} units (${secs()})`);

// ---------- draws, no contests and disqualifications ----------
const opened = tablesOf({ net, draw: [], nc: 0, dq: 0 }).net;
const nPairs = lab.pairs.length;
const draws = new Float64Array(nPairs);
const fought = new Float64Array(nPairs);
let nc = 0;
let dq = 0;
for (const r of lab.rows) {
  if (r.o.method === "NC") nc++;
  else if (r.o.method === "DQ") dq++;
  else {
    fought[r.pair]++;
    if (r.o.method === "DRAW") draws[r.pair]++;
  }
}
const ahead = (p: Pair) => {
  const { pA } = expected({ net: opened, draw: [0, 0, 0, 0], nc: 0, dq: 0 }, p);
  return Math.abs(Math.log(pA / (1 - pA)));
};
const draw = [...fitLogit(lab.pairs.map((p) => Float64Array.from([1, ahead(p), p.tier === 0 ? 1 : 0, p.tier === 1 ? 1 : 0])), draws, fought, 1e-6)];
const T = { net: opened, draw, nc: nc / lab.rows.length, dq: dq / lab.rows.length };

// ---------- the finish details, by the winner's style ----------
const det: Record<"KO" | "TKO" | "SUB", Record<string, Record<string, number>>> = { KO: { "*": {} }, TKO: { "*": {} }, SUB: { "*": {} } };
for (const r of lab.rows) {
  const o = r.o;
  if (o.method !== "KO" && o.method !== "TKO" && o.method !== "SUB") continue;
  const p = lab.pairs[r.pair];
  const style = o.method === "SUB" ? (o.winner === "a" ? p.gA : p.gB) : o.winner === "a" ? p.sA : p.sB;
  for (const k of ["*", style]) {
    const t = (det[o.method][k] ??= {});
    t[o.detail] = (t[o.detail] ?? 0) + 1;
  }
}
const detOut: Record<string, Record<string, [string, number][]>> = {};
for (const [m, byStyle] of Object.entries(det)) {
  detOut[m] = {};
  for (const [s, t] of Object.entries(byStyle)) {
    const list = Object.entries(t).sort((x, y) => y[1] - x[1]);
    const n = list.reduce((a, [, v]) => a + v, 0);
    if (s !== "*" && n < 25) continue;
    detOut[m][s] = list;
  }
}

// ---------- the templates: the full engine's own fights, by how they ended and the schedule ----------
const str: string[] = [];
const strAt = (s: string | undefined) => {
  if (!s) return -1;
  let i = str.indexOf(s);
  if (i < 0) i = str.push(s) - 1;
  return i;
};
const groups = new Map<string, { r: (typeof lab.rows)[number]; prior: number; first: 0 | 1 }[]>();
for (const r of lab.rows) {
  const p = lab.pairs[r.pair];
  const pA = expected(T, p).pA;
  const first: 0 | 1 = r.o.winner === "a" ? 0 : r.o.winner === "b" ? 1 : pA >= 0.5 ? 0 : 1;
  const key = `${r.o.method}|${p.rounds}x${p.roundSec}`;
  let g = groups.get(key);
  if (!g) groups.set(key, (g = []));
  g.push({ r, prior: first === 0 ? pA : 1 - pA, first });
}
const tpl: Record<string, number[][]> = {};
const round1 = (v: number) => Math.round(v * 10) / 10;
for (const [key, g] of groups) {
  if (g.length < 8) continue;
  g.sort((x, y) => x.prior - y.prior);
  const take = Math.min(PER_CELL, g.length);
  const out: number[][] = [];
  for (let j = 0; j < take; j++) {
    const { r, prior, first } = g[Math.floor(((j + 0.5) / take) * g.length)];
    out.push(template(r.o, lab.pairs[r.pair], prior, first));
  }
  tpl[key] = out;
}

function template(o: FightOutcome, p: Pair, prior: number, first: 0 | 1): number[] {
  const pf = first === 0 ? p.pa : p.pb;
  const ps = first === 0 ? p.pb : p.pa;
  const t = new Array<number>(TPL_LEN).fill(0);
  t[TPL.round] = o.round;
  t[TPL.time] = o.time;
  t[TPL.prior] = Math.round(prior * 1000) / 1000;
  t[TPL.dS] = round1(pf[0] - ps[0]);
  t[TPL.dW] = round1(pf[1] - ps[1]);
  t[TPL.dG] = round1(pf[2] - ps[2]);
  t[TPL.perf1] = o.perf[first];
  t[TPL.perf2] = o.perf[1 - first];
  t[TPL.exc] = round1(o.excitement);
  t[TPL.shape] = o.shape ? SHAPES.indexOf(o.shape) : -1;
  t[TPL.verdict] = o.verdict ? VERDICTS.indexOf(o.verdict as (typeof VERDICTS)[number]) : -1;
  t[TPL.jt] = strAt(o.jt);
  t[TPL.detail] = o.method === "KO" || o.method === "TKO" || o.method === "SUB" ? -1 : strAt(o.detail);
  for (let j = 0; j < 3; j++) {
    const c = o.cards?.[j];
    t[TPL.cards + 2 * j] = c ? c[first] : 0;
    t[TPL.cards + 2 * j + 1] = c ? c[1 - first] : 0;
  }
  const s1 = o.stats[first] as unknown as Record<string, number>;
  const s2 = o.stats[1 - first] as unknown as Record<string, number>;
  STAT_KEYS.forEach((k, i) => {
    t[TPL.stats + i] = Math.round(s1[k] ?? 0);
    t[TPL.stats + STAT_KEYS.length + i] = Math.round(s2[k] ?? 0);
  });
  const e1 = o.sides[first] as unknown as Record<string, number>;
  const e2 = o.sides[1 - first] as unknown as Record<string, number>;
  SIDE_KEYS.forEach((k, i) => {
    t[TPL.sides + i] = Math.round(e1[k] ?? 0);
    t[TPL.sides + SIDE_KEYS.length + i] = Math.round(e2[k] ?? 0);
  });
  return t;
}

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
const model = { v: 2, n: lab.rows.length, net, draw: draw.map(r6), nc: r6(T.nc), dq: r6(T.dq), det: detOut, str, tpl };
const json = JSON.stringify(model);
if (!small) writeFileSync("src/data/quickmodel.json", json + "\n");
console.log(`${small ? "Not written (--small)" : "Written src/data/quickmodel.json"}: ${(json.length / 1024).toFixed(0)} KB, ${Object.keys(tpl).length} template groups (${Object.keys(tpl).join(", ")})`);
console.log(`No contests ${(T.nc * 100).toFixed(2)}%, disqualifications ${(T.dq * 100).toFixed(2)}%`);

// ---------- how it does on fights it never saw ----------
console.log(`\nWorlds kept apart (${TEST.join(", ")}):`);
const test = await collectApart(TEST, DAYS, K);
for (const l of compare(test, T).lines) console.log(l);
console.log("\nIn the fit itself:");
for (const l of compare(lab, T).lines) console.log(l);
for (const [name, of] of [["worlds kept apart", test], ["in the fit", lab]] as const) {
  const l = lossOf(of, opened);
  console.log(`Log loss, ${name}: ${l.all.toFixed(4)} for the eight endings, ${l.win.toFixed(4)} for the winner; a pair's chance ${l.pair.toFixed(1)} points off`);
}
console.log(`\n${secs()}`);
