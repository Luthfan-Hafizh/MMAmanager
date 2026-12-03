// The plan table (src/data/plantable.ts): for every pair of styles of a kind, the change to
// the camp's usual plan that wins clearly more often. The fighters differ only in their
// styles (scripts/style-lab.ts). Stage one tries every change over a few paired fights (the
// same fights for the usual plan and the changed one); stage two re-tests the best two on
// fresh fights and keeps the better one if it still wins by 3.5 points or more.
//
//   node scripts/run.mjs scripts/plan-table.ts --kind=strike [--slice=0/4] [--n=60] [--n2=300] [--out=file.json]
//   node scripts/run.mjs scripts/plan-table.ts --merge=a.json,b.json,...   (writes src/data/plantable.ts)

import { readFileSync, writeFileSync } from "node:fs";
import { Rng } from "../src/core/rng";
import { FightSim } from "../src/engine/sim";
import { tweakPlan, type FightPlan, type PlanTweak } from "../src/engine/plan";
import { PLAN_TABLE } from "../src/data/plantable";
import type { StyleId, StyleKind } from "../src/data/fightstyles";
import type { Fighter } from "../src/model/types";
import { byKind, GROUND_REST, kitWith, make, REF } from "./style-lab";

const args = process.argv.slice(2);
const arg = (k: string, d: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

const CANDIDATES: Record<StyleKind, PlanTweak[]> = {
  strike: [
    { tempo: 1 }, { tempo: -1 }, { range: 1 }, { range: -1 }, { counter: 1 }, { counter: -1 }, { kicks: 1 }, { kicks: -1 },
    { risk: 1 }, { target: "legs" }, { target: "body" }, { jab: true }, { clinch: 1 }, { checkLegs: true },
  ],
  wrestle: [{ takedowns: 1 }, { takedowns: -1 }, { clinch: 1 }, { clinch: -1 }, { cage: true }, { defense: "tdd" }],
  grapple: [{ top: "subs" }, { top: "control" }, { top: "gnp" }, { top: "balanced" }, { bottom: "guard" }, { bottom: "getup" }, { bottom: "balanced" }],
};

/** The plan the sim would give the fighter on side A: the camp's usual plan. */
function basePlan(me: Fighter, opp: Fighter): FightPlan {
  const sim = new FightSim({ a: me, b: opp, rounds: 3, roundSec: 300, div: "LW", seed: 1, tier: 5 });
  return { ...(sim as unknown as { s: { base: FightPlan }[] }).s[0].base };
}

/** My win rate over n fights with a plan, sides alternating, the fights set by the seed. */
function rate(me: Fighter, opp: Fighter, plan: FightPlan, n: number, seed: number): number {
  const rng = new Rng(seed);
  let win = 0;
  for (let k = 0; k < n; k++) {
    const meA = k % 2 === 0;
    const sim = new FightSim({ a: meA ? me : opp, b: meA ? opp : me, rounds: 3, roundSec: 300, div: "LW", seed: rng.int(1, 2 ** 31), tier: 5, ...(meA ? { planA: plan } : { planB: plan }) });
    const out = sim.run();
    if (out.winner === (meA ? "a" : "b")) win++;
    else if (out.winner === null) win += 0.5;
  }
  return win / n;
}

type Found = Record<string, { t: PlanTweak; gain: number }>;

const merge = arg("merge", "");
if (merge) {
  const all: Found = {};
  for (const f of merge.split(",")) Object.assign(all, JSON.parse(readFileSync(f, "utf8")) as Found);
  const keys = Object.keys(all).sort();
  const head = readFileSync("src/data/plantable.ts", "utf8").split("export const PLAN_TABLE")[0];
  const body = keys.map((k) => `  "${k}": ${JSON.stringify(all[k].t).replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ")}, // +${(all[k].gain * 100).toFixed(1)}`).join("\n");
  writeFileSync("src/data/plantable.ts", `${head}export const PLAN_TABLE: Record<string, PlanTweak> = {\n${body}\n};\n`);
  console.log(`Wrote src/data/plantable.ts (${keys.length} pairs)`);
} else {
  // The usual plan is measured without the table it is about to replace.
  for (const k of Object.keys(PLAN_TABLE)) delete PLAN_TABLE[k];
  const kind = arg("kind", "strike") as StyleKind;
  const [si, sn] = arg("slice", "0/1").split("/").map(Number);
  const n = Number(arg("n", "60"));
  const n2 = Number(arg("n2", "300"));
  const ids = byKind(kind);
  const rest = kind === "grapple" ? GROUND_REST : REF;
  const pairs: [StyleId, StyleId][] = [];
  for (const x of ids) for (const y of ids) if (x !== y) pairs.push([x, y]);
  const out: Found = {};
  pairs.forEach(([x, y], i) => {
    if (i % sn !== si) return;
    const me = make("A", kitWith(x, rest));
    const opp = make("B", kitWith(y, rest));
    const base = basePlan(me, opp);
    const s1 = 1000 + i * 7;
    const b1 = rate(me, opp, base, n, s1);
    const tried: { t: PlanTweak; p: FightPlan; g: number }[] = [];
    for (const t of CANDIDATES[kind]) {
      // A positional grappler holds position: the camp never sends one hunting submissions (engine/plan.ts).
      if (x === "positional" && t.top === "subs") continue;
      const p = tweakPlan({ ...base }, t);
      if (JSON.stringify(p) === JSON.stringify(base)) continue;
      tried.push({ t, p, g: rate(me, opp, p, n, s1) - b1 });
    }
    tried.sort((a, b) => b.g - a.g);
    let best: { t: PlanTweak; gain: number } | null = null;
    const top = tried.slice(0, 2).filter((c) => c.g >= 0.03);
    if (top.length) {
      const s2 = 9000000 + i * 13;
      const b2 = rate(me, opp, base, n2, s2);
      for (const c of top) {
        const g = rate(me, opp, c.p, n2, s2) - b2;
        if (g >= 0.035 && (!best || g > best.gain)) best = { t: c.t, gain: g };
      }
    }
    if (best) out[`${x}>${y}`] = { t: best.t, gain: Math.round(best.gain * 1000) / 1000 };
    console.log(`${x} > ${y}: ${best ? `${JSON.stringify(best.t)} +${(best.gain * 100).toFixed(1)}` : "the usual plan"}`);
  });
  writeFileSync(arg("out", `plan-table-${kind}-${si}.json`), JSON.stringify(out));
}
