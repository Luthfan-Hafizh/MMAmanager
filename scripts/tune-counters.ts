// Tunes the counters (src/data/matchups.ts): each one is played between fighters who differ only
// in the two styles, every attribute 12, and its edge moved until the countering style wins about
// 56%: a lean, not a law. The edges go to src/data/counteredge.ts.
//   node scripts/run.mjs scripts/tune-counters.ts [--rounds=6] [--n=400] [--target=0.56] [--only=a>b,c>d] [--jobs=8] [--gain=4] [--seed=7700]
// --only tunes just those counters and keeps every other edge as it is. A last pass with more fights and
// another seed (--n=1000 --rounds=4 --gain=7 --seed=9100) keeps an edge from being tuned to one set of dice.
import { writeFileSync } from "node:fs";
import { COUNTERS } from "../src/data/matchups";
import { FIGHT_STYLES } from "../src/data/fightstyles";
import { fights, kitWith, make, restFor, winOf } from "./style-lab";
import { inThreads, jobsFrom, reply, threadPart } from "./pool";

/** Some of the counters, with every edge as it stands: one thread's share of a round. */
interface Part { ids: number[]; edges: number[]; n: number; seed: number }
const part = threadPart<Part>();
if (part) {
  part.edges.forEach((e, i) => { COUNTERS[i].edge = e; });
  reply(part.ids.map((i) => winFor(i, part.n, part.seed + i * 13)));
} else await tune();

/** How often the countering style wins. */
function winFor(i: number, n: number, seed: number): number {
  const c = COUNTERS[i];
  return winOf(fights(make("A", c.kitA ?? kitWith(c.a, restFor(c.a))), make("B", c.kitB ?? kitWith(c.b, restFor(c.a))), n, seed));
}

async function tune(): Promise<void> {

const args = process.argv.slice(2);
const arg = (k: string, d: number) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d);
const rounds = arg("rounds", 6);
const n = arg("n", 400);
const target = arg("target", 0.56);
const gain = arg("gain", 4);
const seed0 = arg("seed", 7700);
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");

const jobs = jobsFrom(args);
const mine = COUNTERS.map((_, i) => i).filter((i) => !only || only.includes(`${COUNTERS[i].a}>${COUNTERS[i].b}`));

for (let it = 1; it <= rounds; it++) {
  let sum = 0;
  let off = 0;
  const edges = COUNTERS.map((c) => c.edge);
  const parts: Part[] = Array.from({ length: Math.min(jobs, mine.length) }, (_, k) => ({ ids: mine.filter((_, j) => j % jobs === k), edges, n, seed: seed0 + it * 100_000 }));
  const wins = await inThreads<Part, number[]>(parts, jobs);
  const at = new Map(parts.flatMap((p, k) => p.ids.map((i, j) => [i, wins[k][j]] as const)));
  for (const i of mine) {
    const c = COUNTERS[i];
    const p = at.get(i)!;
    sum += p;
    off = Math.max(off, Math.abs(p - target));
    const last = it === rounds;
    if (!last) c.edge = Math.round(Math.max(0, Math.min(4, (c.edge + 0.05) * Math.exp(gain * (target - p)) - 0.05)) * 100) / 100;
    if (last || it === 1) console.log(`  ${FIGHT_STYLES[c.a].name.padEnd(26)} > ${FIGHT_STYLES[c.b].name.padEnd(26)} ${(p * 100).toFixed(1)}%  edge ${c.edge}`);
  }
  console.log(`round ${it}: average ${((sum / Math.max(1, mine.length)) * 100).toFixed(1)}%, furthest from ${(target * 100).toFixed(0)}% ${(off * 100).toFixed(1)} points`);
}

const body = COUNTERS.map((c) => `  "${c.a}>${c.b}": ${c.edge},`).join("\n");
writeFileSync(
  "src/data/counteredge.ts",
  `// Written by scripts/tune-counters.ts: each counter's edge, tuned so it wins about ${(target * 100).toFixed(0)}% at equal attributes.\nexport const COUNTER_EDGE: Record<string, number> = {\n${body}\n};\n`,
);
console.log("Written src/data/counteredge.ts");
}
