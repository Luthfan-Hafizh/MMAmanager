// Balances the styles: plays every style of a kind against every other one (the round robin
// in style-lab.ts), then moves each style's trait strength toward an even chance against the
// average one of its kind, a few rounds over, and writes the table (src/data/stylebalance.ts).
// Run it after an engine change that moves the styles apart; the style check says when.
//   node scripts/run.mjs scripts/tune-styles.ts [--rounds=5] [--n=150] [--kind=strike|wrestle|grapple, or a list: wrestle,grapple] [--lo=0.6] [--hi=1.5] [--jobs=8]
import { readFileSync, writeFileSync } from "node:fs";
import { STYLE_BALANCE } from "../src/data/stylebalance";
import { FIGHT_STYLES, type StyleId, type StyleKind } from "../src/data/fightstyles";
import { REF, ladderFrom, ladderPart, ladderParts, type LadderPart } from "./style-lab";
import { inThreads, jobsFrom, reply, threadPart } from "./pool";

/** A round of one kind with the balance as it stands, in one thread's share. */
interface Part extends LadderPart { balance: Partial<Record<StyleId, number>> }
const part = threadPart<Part>();
if (part) {
  Object.assign(STYLE_BALANCE, part.balance);
  reply(ladderPart(part));
} else await tune();

async function tune(): Promise<void> {

const args = process.argv.slice(2);
const arg = (k: string, d: number) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d);
const rounds = arg("rounds", 5);
const n = arg("n", 150);
const jobs = jobsFrom(args);
const only = args.find((a) => a.startsWith("--kind="))?.split("=")[1];
const kinds: StyleKind[] = only ? (only.split(",") as StyleKind[]) : ["strike", "wrestle", "grapple"];
/** How far a style's strength moves per point of its distance from an even chance. */
const GAIN = 1.3;
/** The range a style's balance may move in: past it, the style needs a real change, not a bigger number. */
const LO = arg("lo", 0.35);
const HI = arg("hi", 2.2);

for (let it = 1; it <= rounds; it++) {
  for (const kind of kinds) {
    // The same fights every round: only the balance changes between them.
    const parts = ladderParts(kind, n, 9000 + (["strike", "wrestle", "grapple"] as const).indexOf(kind) * 1000, jobs);
    const L = ladderFrom(parts, await inThreads<Part, number[]>(parts.map((p) => ({ ...p, balance: { ...STYLE_BALANCE } })), jobs));
    const worst = Math.max(...L.ids.filter((i) => !REF.includes(i)).map((i) => Math.abs(L.strength[i] - 0.5)));
    console.log(`round ${it}, ${kind}: furthest from even ${(worst * 100).toFixed(1)} points`);
    for (const id of [...L.ids].sort((a, b) => L.strength[b] - L.strength[a])) {
      const v = L.strength[id];
      const b = STYLE_BALANCE[id] ?? 1;
      if (REF.includes(id)) {
        console.log(`  ${FIGHT_STYLES[id].name.padEnd(28)} ${(v * 100).toFixed(1)}%  (plain)`);
        continue;
      }
      const nb = it === rounds ? b : Math.max(LO, Math.min(HI, b * (1 - GAIN * (v - 0.5))));
      STYLE_BALANCE[id] = Math.round(nb * 1000) / 1000;
      console.log(`  ${FIGHT_STYLES[id].name.padEnd(28)} ${(v * 100).toFixed(1)}%  balance ${b.toFixed(3)}${it === rounds ? "" : ` -> ${STYLE_BALANCE[id]!.toFixed(3)}`}`);
    }
  }
}

// Only this run's kinds change: another run may be tuning the others at the same time, so the
// rest come from the file as it is now.
const onFile: Partial<Record<StyleId, number>> = {};
for (const m of readFileSync("src/data/stylebalance.ts", "utf8").matchAll(/^\s+(\w+): ([\d.]+),$/gm)) onFile[m[1] as StyleId] = Number(m[2]);
for (const id of Object.keys(FIGHT_STYLES) as StyleId[]) if (!kinds.includes(FIGHT_STYLES[id].kind)) STYLE_BALANCE[id] = onFile[id] ?? 1;
const ids = (Object.keys(FIGHT_STYLES) as StyleId[]).filter((id) => (STYLE_BALANCE[id] ?? 1) !== 1);
const body = ids.map((id) => `  ${id}: ${STYLE_BALANCE[id]},`).join("\n");
writeFileSync(
  "src/data/stylebalance.ts",
  `// How strong each style's traits run, so that no style is simply better than the others of
// its kind: the trait values in fightstyles.ts times this. Written by the tuning script
// (scripts/tune-styles.ts), which plays every style of a kind against every other one and
// moves these until each sits within a few points of an even chance. A style missing here
// runs at 1. The screens show the balanced values (styleTraits), so what they say is what
// the fights use.

import type { StyleId } from "./fightstyles";

export const STYLE_BALANCE: Partial<Record<StyleId, number>> = {
${body}
};
`,
);
console.log(`\nWrote src/data/stylebalance.ts (${ids.length} styles balanced)`);
}
