// Tunes the counters (src/data/matchups.ts): each one is played between fighters who differ only
// in the two styles, every attribute 12, and its edge moved until the countering style wins about
// 56%: a lean, not a law. The edges go to src/data/counteredge.ts.
//   node scripts/run.mjs scripts/tune-counters.ts [--rounds=6] [--n=400] [--target=0.56] [--only=a>b,c>d]
// --only tunes just those counters and keeps every other edge as it is.
import { writeFileSync } from "node:fs";
import { COUNTERS } from "../src/data/matchups";
import { FIGHT_STYLES } from "../src/data/fightstyles";
import { fights, kitWith, make, restFor, winOf } from "./style-lab";

const args = process.argv.slice(2);
const arg = (k: string, d: number) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d);
const rounds = arg("rounds", 6);
const n = arg("n", 400);
const target = arg("target", 0.56);
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");

const winFor = (i: number, seed: number) => {
  const c = COUNTERS[i];
  return winOf(fights(make("A", c.kitA ?? kitWith(c.a, restFor(c.a))), make("B", c.kitB ?? kitWith(c.b, restFor(c.a))), n, seed));
};

for (let it = 1; it <= rounds; it++) {
  let sum = 0;
  let off = 0;
  let count = 0;
  COUNTERS.forEach((c, i) => {
    if (only && !only.includes(`${c.a}>${c.b}`)) return;
    count++;
    const p = winFor(i, 7700 + i * 13);
    sum += p;
    off = Math.max(off, Math.abs(p - target));
    const last = it === rounds;
    if (!last) c.edge = Math.round(Math.max(0, Math.min(4, (c.edge + 0.05) * Math.exp(4 * (target - p)) - 0.05)) * 100) / 100;
    if (last || it === 1) console.log(`  ${FIGHT_STYLES[c.a].name.padEnd(26)} > ${FIGHT_STYLES[c.b].name.padEnd(26)} ${(p * 100).toFixed(1)}%  edge ${c.edge}`);
  });
  console.log(`round ${it}: average ${((sum / Math.max(1, count)) * 100).toFixed(1)}%, furthest from ${(target * 100).toFixed(0)}% ${(off * 100).toFixed(1)} points`);
}

const body = COUNTERS.map((c) => `  "${c.a}>${c.b}": ${c.edge},`).join("\n");
writeFileSync(
  "src/data/counteredge.ts",
  `// Written by scripts/tune-counters.ts: each counter's edge, tuned so it wins about ${(target * 100).toFixed(0)}% at equal attributes.\nexport const COUNTER_EDGE: Record<string, number> = {\n${body}\n};\n`,
);
console.log("Written src/data/counteredge.ts");
