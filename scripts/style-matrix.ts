// Writes src/data/stylematrix.ts: every style against every other of its kind, the plain ones
// included (the style check leaves the plain striker out of its ladder), n fights a
// pairing, with the strength from the same round robin the style check uses.
//   node scripts/run.mjs scripts/style-matrix.ts [--n=200] [--kind=strike|wrestle|grapple] [--out=file.json] [--jobs=8]
//   node scripts/run.mjs scripts/style-matrix.ts --merge=a.json,b.json,c.json
import { readFileSync, writeFileSync } from "node:fs";
import type { StyleKind } from "../src/data/fightstyles";
import { byKind, ladderFrom, ladderPart, ladderParts, type LadderPart } from "./style-lab";
import { inThreads, jobsFrom, reply, threadPart } from "./pool";

const args = process.argv.slice(2);
const arg = (k: string, d: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

interface Table { vs: Record<string, Record<string, number>>; strength: Record<string, number> }

const share = threadPart<LadderPart>();
const merge = arg("merge", "");
if (share) reply(ladderPart(share));
else if (merge) {
  const all: Table = { vs: {}, strength: {} };
  for (const f of merge.split(",")) {
    const p = JSON.parse(readFileSync(f, "utf8")) as Table;
    Object.assign(all.vs, p.vs);
    Object.assign(all.strength, p.strength);
  }
  const head = readFileSync("src/data/stylematrix.ts", "utf8").split("export const STYLE_VS")[0];
  const vs = Object.keys(all.vs).map((a) => `  ${a}: { ${Object.entries(all.vs[a]).map(([b, v]) => `${b}: ${v}`).join(", ")} },`).join("\n");
  const st = Object.entries(all.strength).map(([a, v]) => `  ${a}: ${v},`).join("\n");
  writeFileSync("src/data/stylematrix.ts", `${head}export const STYLE_VS: Partial<Record<StyleId, Partial<Record<StyleId, number>>>> = {\n${vs}\n};\n\nexport const STYLE_STRENGTH: Partial<Record<StyleId, number>> = {\n${st}\n};\n`);
  console.log(`Wrote src/data/stylematrix.ts (${Object.keys(all.vs).length} styles)`);
} else {
  const kind = arg("kind", "strike") as StyleKind;
  const n = Number(arg("n", "200"));
  const jobs = jobsFrom(args);
  const parts = ladderParts(kind, n, 31337, jobs, byKind(kind));
  const L = ladderFrom(parts, await inThreads<LadderPart, number[]>(parts, jobs));
  const out: Table = { vs: {}, strength: {} };
  for (const a of L.ids) {
    out.vs[a] = {};
    for (const b of L.ids) if (a !== b) out.vs[a][b] = Math.round(L.win[a][b] * 100);
    out.strength[a] = Math.round(L.strength[a] * 1000) / 10;
  }
  writeFileSync(arg("out", `style-matrix-${kind}.json`), JSON.stringify(out));
  console.log(`${kind}: ${L.ids.length} styles, beyond the ladder ${(L.beyond * 100).toFixed(1)} points`);
}
