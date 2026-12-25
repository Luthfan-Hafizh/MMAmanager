// Wrestling and grappling are two different things: check the three styles keep them apart.
//   npm run check:grappling            (240 fights a fighter)
//   npm run check:grappling -- --quick (240)
//
// Real UFC fighters, simulated against their own division's ranked fighters, should
// take people down and hunt submissions in the order they really do: Belal Muhammad
// and Merab Dvalishvili wrestle all night and rarely try a submission, Charles Oliveira
// tries more than anyone, the kickboxers barely wrestle at all. The real rates are
// career numbers against everyone, so the bands below test the order and the gaps,
// not the exact values.
import rosterJson from "../public/data/roster.json";
import { createWorld } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import { simulate } from "../src/engine/sim";
import { suggestPlan } from "../src/engine/plan";
import { Rng } from "../src/core/rng";
import { FIGHT_STYLES, type GrappleStyle } from "../src/data/fightstyles";
import { fightStyle, gameTag, upgradeStyle } from "../src/world/fightstyle";
import type { Fighter, World } from "../src/model/types";

const quick = process.argv.includes("--quick");
// The quick run used 120 fights, too few for the 2.8 takedown line: Chimaev swung 2.6-2.8 on the draw.
const N = quick ? 240 : 360;
const roster = rosterJson as unknown as RosterFile;
const real = new Map(roster.fighters.map((rf) => [rf.id, rf]));
const t0 = Date.now();
const w: World = createWorld(roster, { name: "Check", seed: 1234, mode: "manager", difficulty: "normal", agency: "Check Agency" });

/** Real submission attempts at or under this are "rarely tries one"; at or over the next, a hunter. */
const POSITIONAL = ["Belal Muhammad", "Merab Dvalishvili", "Kamaru Usman", "Arman Tsarukyan", "Movsar Evloev", "Umar Nurmagomedov"];
const HUNTERS = ["Charles Oliveira", "Khamzat Chimaev", "Islam Makhachev", "Alexandre Pantoja"];
const CHAIN = ["Merab Dvalishvili", "Mateusz Gamrot", "Umar Nurmagomedov", "Khamzat Chimaev", "Movsar Evloev"];
const STRIKERS = ["Alex Pereira", "Max Holloway"];
const OTHERS = ["Kayla Harrison", "Mackenzie Dern", "Ilia Topuria", "Sean Strickland", "Tom Aspinall", "Dricus Du Plessis"];
const LOW_HUNT: GrappleStyle[] = ["positional", "getup", "passer"];
const HUNT: GrappleStyle[] = ["subHunter", "guard", "backTaker", "legLocker", "guardPuller", "judoFinisher"];

const byName = new Map(Object.values(w.fighters).map((f) => [`${f.first} ${f.surname}`, f]));
interface Row { f: Fighter; td: number; subA: number; subShare: number; realTd: number; realSub: number }
const rows = new Map<string, Row>();
const rng = new Rng(777);
const failures: string[] = [];
const fail = (s: string) => failures.push(s);

for (const name of [...new Set([...POSITIONAL, ...HUNTERS, ...CHAIN, ...STRIKERS, ...OTHERS])]) {
  const f = byName.get(name);
  if (!f) {
    console.log(`  ${name}: not in this world (the roster changed?), skipped`);
    continue;
  }
  const opps = (w.promos[f.promo ?? "ufc"]?.ranks[f.div] ?? []).filter((id) => id !== f.id).map((id) => w.fighters[id]).filter(Boolean);
  if (opps.length < 5) continue;
  let wins = 0, subs = 0, td = 0, subA = 0, secs = 0;
  for (let k = 0; k < N; k++) {
    const o = opps[k % opps.length];
    const meA = k % 2 === 0;
    const out = simulate({ a: meA ? f : o, b: meA ? o : f, rounds: 3, roundSec: 300, div: f.div, seed: rng.int(1, 2 ** 31), tier: 5 });
    const me = meA ? 0 : 1;
    if (out.winner === (meA ? "a" : "b")) {
      wins++;
      if (out.method === "SUB") subs++;
    }
    td += out.stats[me].tdL;
    subA += out.stats[me].subA;
    secs += (out.round - 1) * 300 + (out.time ?? 300);
  }
  const s = real.get(f.id)?.s;
  rows.set(name, { f, td: (td / secs) * 900, subA: (subA / secs) * 900, subShare: subs / Math.max(1, wins), realTd: s ? s[4] : NaN, realSub: s ? s[6] : NaN });
}

const fmt = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : "-").padStart(5);
console.log(`Grappling check: ${N} fights a fighter against their division's ranked fighters`);
console.log(`${"".padEnd(20)}  TD/15 (real)   SubA/15 (real)  subs of wins  styles`);
for (const [name, r] of rows) {
  const st = fightStyle(r.f);
  console.log(`${name.padEnd(20)}  ${fmt(r.td)} (${fmt(r.realTd)})   ${fmt(r.subA)} (${fmt(r.realSub)})   ${`${Math.round(r.subShare * 100)}%`.padStart(4)}       ${FIGHT_STYLES[st.s].name} · ${FIGHT_STYLES[st.w].name} · ${FIGHT_STYLES[st.g].name}`);
}

const get = (names: string[]) => names.map((n) => rows.get(n)).filter((r): r is Row => !!r);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

// 1. The styles fit the fighters.
for (const r of get(POSITIONAL)) if (!LOW_HUNT.includes(fightStyle(r.f).g)) fail(`${r.f.surname}'s grappling style is ${FIGHT_STYLES[fightStyle(r.f).g].name}: should be one that rarely hunts`);
for (const n of ["Charles Oliveira", "Khamzat Chimaev", "Alexandre Pantoja"]) {
  const r = rows.get(n);
  if (r && !HUNT.includes(fightStyle(r.f).g)) fail(`${r.f.surname}'s grappling style is ${FIGHT_STYLES[fightStyle(r.f).g].name}: should be a hunting style`);
}
for (const r of get(STRIKERS)) if (!["sprawl", "wrestleBoxer", "clincher"].includes(fightStyle(r.f).w)) fail(`${r.f.surname}'s wrestling style is ${FIGHT_STYLES[fightStyle(r.f).w].name}: a striker's should be about staying up`);

// 2. Takedowns: the chain wrestlers shoot most, the kickboxers hardly ever.
const chainTd = mean(get(CHAIN).map((r) => r.td));
for (const r of get(CHAIN)) if (r.td < 2.8) fail(`${r.f.surname} lands ${r.td.toFixed(2)} takedowns a 15 minutes: a chain wrestler should be over 2.8`);
for (const r of get(STRIKERS)) if (r.td > 0.6) fail(`${r.f.surname} lands ${r.td.toFixed(2)} takedowns a 15 minutes: should be under 0.6`);
const merab = rows.get("Merab Dvalishvili"), belal = rows.get("Belal Muhammad"), oliveira = rows.get("Charles Oliveira");
if (merab && belal && merab.td <= belal.td) fail(`Merab (${merab.td.toFixed(2)}) should take people down more than Belal (${belal.td.toFixed(2)})`);

// 3. Submissions: the wrestlers rarely try one, the hunters often.
const posSub = mean(get(POSITIONAL).map((r) => r.subA));
const huntSub = mean(get(HUNTERS).map((r) => r.subA));
// Merab's own fit gives him 0.25-0.31 against the fighters rated around him (0.32 in real life), and about 0.49 against
// the whole fifteen, where he's on top for eight minutes a fight; a run of 360 fights is off by 0.04 either way.
for (const r of get(POSITIONAL)) if (r.subA > 0.6) fail(`${r.f.surname} tries ${r.subA.toFixed(2)} submissions a 15 minutes: a positional wrestler should be under 0.6`);
// Wins by submission: few, or no more than the real record has (Umar Nurmagomedov really wins a third that way).
for (const r of get(POSITIONAL)) {
  const rf = real.get(r.f.id);
  const limit = Math.max(0.2, rf ? rf.m[1] / Math.max(1, rf.r[0]) : 0);
  if (r.subShare > limit) fail(`${Math.round(r.subShare * 100)}% of ${r.f.surname}'s wins are submissions: should be under ${Math.round(limit * 100)}%`);
}
if (posSub < 0.06) fail(`The positional wrestlers try ${posSub.toFixed(2)} submissions a 15 minutes: they should still try some (real about 0.15)`);
if (huntSub < posSub * 4) fail(`The hunters try ${huntSub.toFixed(2)} submissions a 15 minutes, the positional wrestlers ${posSub.toFixed(2)}: should be at least four times as many`);
if (oliveira) {
  if (oliveira.subA < 1.8) fail(`Oliveira tries ${oliveira.subA.toFixed(2)} submissions a 15 minutes: should be over 1.8 (real 2.6)`);
  if (oliveira.subShare < 0.45) fail(`${Math.round(oliveira.subShare * 100)}% of Oliveira's wins are submissions: should be over 45%`);
  for (const r of rows.values()) if (r !== oliveira && r.subA > oliveira.subA * 1.05) fail(`${r.f.surname} (${r.subA.toFixed(2)}) tries more submissions than Oliveira (${oliveira.subA.toFixed(2)})`);
}

// 4. The order agrees with the real numbers (rank correlation over every fighter with real numbers).
function spearman(xs: number[], ys: number[]): number {
  const rank = (v: number[]) => {
    const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
    const out = new Array<number>(v.length);
    idx.forEach(([, i], k) => (out[i] = k));
    return out;
  };
  const rx = rank(xs), ry = rank(ys);
  const mx = mean(rx), my = mean(ry);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < xs.length; i++) {
    num += (rx[i] - mx) * (ry[i] - my);
    dx += (rx[i] - mx) ** 2;
    dy += (ry[i] - my) ** 2;
  }
  return num / Math.sqrt(dx * dy);
}
const withReal = [...rows.values()].filter((r) => Number.isFinite(r.realSub) && Number.isFinite(r.realTd));
const rhoSub = spearman(withReal.map((r) => r.subA), withReal.map((r) => r.realSub));
const rhoTd = spearman(withReal.map((r) => r.td), withReal.map((r) => r.realTd));
if (rhoSub < 0.7) fail(`Submission attempts agree with the real order only ${rhoSub.toFixed(2)} (rank correlation): should be 0.7 or more`);
if (rhoTd < 0.6) fail(`Takedowns agree with the real order only ${rhoTd.toFixed(2)} (rank correlation): should be 0.6 or more`);

// 5. The camps plan by the styles.
const planOf = (r: Row) => {
  const o = w.fighters[(w.promos[r.f.promo ?? "ufc"]?.ranks[r.f.div] ?? []).find((id) => id !== r.f.id) ?? ""];
  return o ? suggestPlan(r.f.attrs, o.attrs, r.f.reach - o.reach, undefined, { me: fightStyle(r.f), opp: fightStyle(o) }) : null;
};
if (belal && fightStyle(belal.f).g === "positional" && planOf(belal)?.top !== "control") fail(`Belal's camp should plan to hold position on top (got ${planOf(belal)?.top})`);
if (oliveira && planOf(oliveira)?.top !== "subs") fail(`Oliveira's camp should plan to hunt submissions on top (got ${planOf(oliveira)?.top})`);
for (const r of get(STRIKERS)) if ((planOf(r)?.takedowns ?? 0) > 1) fail(`${r.f.surname}'s camp plans takedowns at ${planOf(r)?.takedowns}: a kickboxer's should be 0 or 1`);

// 6. A two-style fighter from an older save gets a third style that fits.
const probe = rows.get("Belal Muhammad")?.f ?? [...rows.values()][0]?.f;
if (probe) {
  const old = { ...probe, id: `${probe.id}-old`, style: { s: fightStyle(probe).s, sm: 60, g: "chain", gm: 70 } as never };
  upgradeStyle(old as Fighter, 0x5f1e);
  const st = (old as Fighter).style!;
  if (st.w !== "chain" || st.wm !== 70 || !st.g || FIGHT_STYLES[st.g].kind !== "grapple" || !(st.gm > 0)) fail(`An old save's wrestling style should move to the wrestling slot and a grappling style be added (got ${JSON.stringify(st)})`);
}

// 7. The game in a word (the athletes list, the scouting report): the positional wrestlers read as
// wrestlers, the submission hunters as grapplers, the kickboxers as strikers.
const tagged = (names: string[], kind: string) => {
  for (const r of get(names)) if (gameTag(r.f).kind !== kind) fail(`${r.f.surname} reads as "${gameTag(r.f).tag}": should be a ${kind}`);
};
tagged(["Belal Muhammad", "Merab Dvalishvili", "Kamaru Usman", "Umar Nurmagomedov"], "wrestler");
tagged(["Charles Oliveira", "Alexandre Pantoja", "Mackenzie Dern"], "grappler");
tagged(STRIKERS, "striker");
console.log(`Tags: ${[...get(["Belal Muhammad", "Khamzat Chimaev", "Charles Oliveira", "Alex Pereira"])].map((r) => `${r.f.surname} ${gameTag(r.f).tag}`).join(", ")}`);

console.log(`Chain wrestlers ${chainTd.toFixed(2)} takedowns a 15 minutes; submission attempts: positional ${posSub.toFixed(2)}, hunters ${huntSub.toFixed(2)}; agreement with the real order: submissions ${rhoSub.toFixed(2)}, takedowns ${rhoTd.toFixed(2)}`);
console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (failures.length) {
  for (const s of failures) console.log(`FAIL ${s}`);
  process.exit(1);
}
console.log("All grappling checks passed");
