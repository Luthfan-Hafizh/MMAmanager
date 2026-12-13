// The quick model for far-off fights (roadmap item 50) against the full engine, on the far-off
// fights of worlds the net never saw:
//   - A's win chance within 1.5 points at each rating gap;
//   - each division's knockouts, submissions and decisions within 2 points;
//   - the quick fights themselves: every result one the full engine could give, the numbers in
//     range, the same shares as the net promises, and many times faster.
// A sample is allowed its noise on top: 2 standard errors, counted by fighter. The --quick version
// allows 3, since it makes some thirty comparisons on one small world; the whole check is the strict one.
// A pair's chance over one world's half-year (about 500 pairs) swings by about a point and a half
// either way, and any change to the world re-rolls it: in the --quick version a miss is judged again
// on the whole check's six worlds, so luck passes and a real fault doesn't.
//   npm run check:quick              (six worlds of two years, three at a time: a few minutes)
//   npm run check:quick -- --quick   (half a year of one, for npm run check)
//   npm run check:quick -- --world   (five years of two worlds, each with and without it: scripts/quick-world.ts)

import MODEL from "../src/data/quickmodel.json";
import { INPUTS, quickFight, quickHas, type QuickTables } from "../src/engine/quick";
import { simulate, type FightInput } from "../src/engine/sim";
import { collect, collectApart, collectedHere, compare, expected, lossOf, tablesOf } from "./quick-lab";
import { worldCheck } from "./quick-world";

if (collectedHere()) process.exit(0);
const short = process.argv.includes("--quick");
const M = MODEL as unknown as QuickTables;
const fails: string[] = [];
if (process.argv.includes("--world")) {
  worldCheck();
  process.exit(0);
}
if (M.net?.d !== INPUTS) {
  console.log(`FAIL: the quick model reads ${INPUTS} numbers and its net was built for ${M.net?.d ?? "none"}: build it again (npm run build:quick).`);
  process.exit(1);
}
const T = tablesOf(M);

const keep: { input: FightInput; pair: number }[] = [];
const t0 = performance.now();
const WORLDS = [31337, 271828, 161803, 141421, 173205, 223606];
const lab = collect([31337], short ? 180 : 120, short ? 6 : 1, false, keep);
const against = short ? lab : await collectApart(WORLDS, 730, 3);
const v = compare(against, T, 1.5, 2, short ? 3 : 2);
for (const l of v.lines) console.log(l);
let off = lossOf(against, T.net);
console.log(`A pair's chance to win is ${off.pair.toFixed(1)} points off the full engine's, on average`);
if (short && off.pair > 8.5) {
  console.log("Over one world's half-year that misses; the whole check's six worlds of two years settle it");
  off = lossOf(await collectApart(WORLDS, 730, 3), T.net);
  console.log(`Over six worlds of two years a pair's chance to win is ${off.pair.toFixed(1)} points off`);
}
if (off.pair > 8.5) fails.push(`a pair's chance to win is ${off.pair.toFixed(1)} points off (8.5 allowed): has the engine moved since the net was built?`);
if (v.winOver > 0) fails.push(`a win chance ${v.winOver.toFixed(1)} points past the allowance at a rating gap`);
if (v.methodOver > 0) fails.push(`a division's methods ${v.methodOver.toFixed(1)} points past the allowance`);

// The quick fights themselves.
const METHODS = ["KO", "TKO", "SUB", "DEC", "DRAW", "NC", "DQ"];
const got = METHODS.map(() => 0);
const want = METHODS.map(() => 0);
let n = 0;
let bad = 0;
let firstBad = "";
const tq = performance.now();
for (const { input, pair } of keep) {
  if (!quickHas(input.rounds, input.roundSec)) continue;
  for (let j = 0; j < 8; j++) {
    const o = quickFight({ ...input, seed: (input.seed + j * 104729) >>> 0 });
    if (!o) continue;
    n++;
    got[METHODS.indexOf(o.method)]++;
    const problem =
      o.round < 1 || o.round > input.rounds ? `round ${o.round}`
      : o.time < 0 || o.time > input.roundSec ? `time ${o.time}`
      : (o.winner === null) !== (o.method === "DRAW" || o.method === "NC") ? `winner ${o.winner} by ${o.method}`
      : (o.method === "DEC" || o.method === "DRAW") && o.round !== input.rounds && !/^technical/i.test(o.detail) ? `a decision in round ${o.round}`
      : !o.detail && o.method !== "NC" ? "no detail"
      : o.stats.some((s) => s.sigL < 0 || s.sigL > s.sigA || s.tdL > s.tdA || s.ctrl < 0) ? "numbers out of range"
      : o.sides.some((s) => s.head < 0 || s.head > 100 || s.body < 0 || s.body > 100) ? "state out of range"
      : "";
    if (problem) {
      bad++;
      firstBad ||= `${problem} (${o.method} ${o.detail})`;
    }
  }
  expected(T, lab.pairs[pair]).m.forEach((p, i) => (want[i] += p * 8));
}
const quickMs = performance.now() - tq;
console.log(`Quick fights: ${n}, ${METHODS.map((m, i) => `${m} ${((got[i] / n) * 100).toFixed(1)}% (the net ${((want[i] / n) * 100).toFixed(1)}%)`).join(", ")}`);
if (bad) fails.push(`${bad} quick fights with a result the full engine couldn't give, the first: ${firstBad}`);
for (let i = 0; i < METHODS.length; i++) {
  const p = want[i] / n;
  const se = Math.sqrt((p * (1 - p)) / n);
  if (Math.abs(got[i] / n - p) > 0.01 + 3 * se) fails.push(`the quick fights' ${METHODS[i]} share ${((got[i] / n) * 100).toFixed(1)}% against the net's ${(p * 100).toFixed(1)}%`);
}
// Speed: a sample of full-engine fights against the quick ones.
const tf = performance.now();
let full = 0;
for (const { input } of keep.slice(0, 300)) {
  simulate({ ...input, seed: (input.seed + 13) >>> 0, log: false });
  full++;
}
const fullMs = (performance.now() - tf) / full;
const quickEach = quickMs / Math.max(1, n);
console.log(`A fight: full engine ${fullMs.toFixed(2)} ms, quick ${(quickEach * 1000).toFixed(0)} µs (${(fullMs / quickEach).toFixed(0)} times faster); ${((performance.now() - t0) / 1000).toFixed(0)} s in all`);
if (quickEach * 8 > fullMs) fails.push(`a quick fight is only ${(fullMs / quickEach).toFixed(0)} times faster than the full engine`);

if (fails.length) {
  for (const f of fails) console.log(`FAIL: ${f}`);
  process.exit(1);
}
console.log("The quick model: ok.");
