// The fighting styles, measured: does each one fight its own way, is a style worth
// mastering, does each style hunt the weak spot it should, do the counters work, and is
// no style simply better than the rest? One fighter, every attribute 12, the same body,
// only the styles changed (a test says when it changes an attribute).
//   npm run check:styles              (everything, round robins included: a few minutes)
//   npm run check:styles -- --quick   (the targets that matter most, about half a minute; fails on a miss)
//   npm run check:styles -- --part=shape|slots|mastery|hunts|counters|corner|ladder [--n=300]
import { FIGHT_STYLES, type StyleId, type StyleKind } from "../src/data/fightstyles";
import { COUNTERS, HUNTS, HUNT_CHECKS, WEAK_WORD } from "../src/data/matchups";
import { Rng, hashString } from "../src/core/rng";
import { FightSim } from "../src/engine/sim";
import { PLAN_TABLE } from "../src/data/plantable";
import { REF, byKind, fights, kitWith, ladder, make, restFor, winOf, type Agg } from "./style-lab";
import { STYLE_BALANCE } from "../src/data/stylebalance";

const args = process.argv.slice(2);
const quick = args.includes("--quick");
const part = args.find((a) => a.startsWith("--part="))?.split("=")[1] ?? "all";
const nArg = Number(args.find((a) => a.startsWith("--n="))?.split("=")[1] ?? 0);
const t0 = Date.now();
const failures: string[] = [];
const fail = (s: string) => failures.push(s);
const want = (p: string) => part === "all" || part === p;

const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
const share = (a: Agg, i: number) => a.place[i] / (a.place.reduce((x, y) => x + y, 0) || 1);
const slpm = (a: Agg) => a.sigL / Math.max(1, a.mins);
const legShare = (a: Agg) => a.leg / Math.max(1, a.head + a.body + a.leg);
const tdPer15 = (a: Agg, k: "tdA" | "tdL") => (a[k] / Math.max(1, a.mins)) * 15;
/** Takedown attempts per minute on the feet: how often a fighter shoots when there's a chance to (time on the mat isn't one). */
const shotsPerStandingMin = (a: Agg) => a.tdA / Math.max(1, (a.place[0] + a.place[1] + a.place[2] + a.place[3]) / 60);
function shape(a: Agg): string {
  const strikes = a.head + a.body + a.leg || 1;
  return `win ${pct(winOf(a)).padStart(4)} | KO ${pct(a.ko / a.n).padStart(3)} SUB ${pct(a.sub / a.n).padStart(3)} | long ${pct(share(a, 0)).padStart(3)} mid ${pct(share(a, 1)).padStart(3)} in ${pct(share(a, 2)).padStart(3)} cl ${pct(share(a, 3)).padStart(3)} gr ${pct(share(a, 4)).padStart(3)} | sig/min ${slpm(a).toFixed(1)} h/b/l ${pct(a.head / strikes)}/${pct(a.body / strikes)}/${pct(a.leg / strikes)} | TD/15 ${tdPer15(a, "tdL").toFixed(1)}/${tdPer15(a, "tdA").toFixed(1)} subA ${(a.subA / a.n).toFixed(2)}`;
}

let seed = 4100;
/** Each style's own fights, by its name: a style added to the list doesn't move the others' numbers. */
const styleSeed = (id: StyleId) => 4100 + (hashString(`style:${id}`) % 100000);

// ---------- 0. The three slots count alike ----------
// Every style against a fighter with no style at all (the plain styles' traits set to nothing,
// on both sides): a style is never a handicap, and a striking style isn't worth more than a
// wrestling or a grappling one. The plain styles are real styles, the positional grappler a
// strong one, so they're not the yardstick for this.
if (want("slots") && !quick) {
  // The spread of three averages is pushed up by their noise: at 400 fights a style it read 4.8 points
  // where 1600 read 3.6, so the check plays 1600.
  const N = nArg || 1600;
  const keepRef = REF.map((id) => STYLE_BALANCE[id]);
  for (const id of REF) STYLE_BALANCE[id] = 0;
  console.log(`
== Each style against no style at all (${N} fights each), mastery 70 ==`);
  const avgs: number[] = [];
  for (const kind of ["strike", "wrestle", "grapple"] as StyleKind[]) {
    const rows: [StyleId, number][] = [];
    for (const id of byKind(kind)) {
      if (REF.includes(id)) continue;
      const rest = restFor(id);
      rows.push([id, winOf(fights(make("S", kitWith(id, rest)), make("N", rest), N, styleSeed(id) + 7))]);
    }
    rows.sort((a, b) => b[1] - a[1]);
    const avg = rows.reduce((s, r) => s + r[1], 0) / rows.length;
    avgs.push(avg);
    console.log(`-- ${kind}: average ${pct(avg, 1)}`);
    console.log("   " + rows.map(([id, p]) => `${FIGHT_STYLES[id].name} ${pct(p)}`).join(" · "));
    for (const [id, p] of rows) if (p < 0.46) fail(`${FIGHT_STYLES[id].name} wins ${pct(p)} against no style at all (target 46% or more: a style is never a handicap)`);
  }
  const spread = Math.max(...avgs) - Math.min(...avgs);
  console.log(`  the slots' averages ${avgs.map((a) => pct(a, 1)).join(", ")}: ${(spread * 100).toFixed(1)} points apart (target 4 or fewer)`);
  if (spread > 0.04) fail(`The three slots are ${(spread * 100).toFixed(1)} points apart against no style (target 4 or fewer)`);
  REF.forEach((id, i) => (STYLE_BALANCE[id] = keepRef[i]));
}

// ---------- 1. Each style fights its own way ----------
if (want("shape")) {
  const N = nArg || (quick ? 240 : 800);
  const ref = make("Ref", REF);
  const mirror = fights(make("Mirror", REF), ref, N, seed++);
  console.log(`\n== Each style against the plain one (${N} fights each), mastery 70 ==`);
  console.log(`${"plain mirror".padEnd(28)} ${shape(mirror)}`);
  const res: Partial<Record<StyleId, Agg>> = {};
  for (const kind of ["strike", "wrestle", "grapple"] as StyleKind[]) {
    console.log(`-- ${kind} --`);
    const rows: [string, number, string][] = [];
    for (const id of byKind(kind)) {
      if (REF.includes(id)) continue;
      const rest = restFor(id);
      const a = fights(make("S", kitWith(id, rest)), make("Ref", rest), N, styleSeed(id));
      res[id] = a;
      rows.push([FIGHT_STYLES[id].name, winOf(a), shape(a)]);
    }
    rows.sort((x, y) => y[1] - x[1]);
    for (const [name, , s] of rows) console.log(`${name.padEnd(28)} ${s}`);
  }
  const r = (id: StyleId) => res[id]!;
  const checks: [string, number, number, string][] = [
    ["Volume striker lands this many times the plain one's strikes", slpm(r("volume")) / slpm(mirror), 1.35, "x"],
    ["Leg-kick sniper's share of strikes to the legs", legShare(r("sniper")), 0.25, "%"],
    ["Dutch kickboxer's share of strikes to the legs", legShare(r("dutch")), 0.25, "%"],
    ["Knee fighter's clinch time over the Technical boxer's", share(r("khao"), 3) / share(r("outBoxer"), 3), 1.6, "x"],
    ["Elbow fighter's clinch time over the Technical boxer's", share(r("sok"), 3) / share(r("outBoxer"), 3), 1.3, "x"],
    ["Dirty boxer's clinch time over the Technical boxer's", share(r("clincher"), 3) / share(r("outBoxer"), 3), 1.6, "x"],
    ["Chain wrestler's shots on the feet over the plain one's", shotsPerStandingMin(r("chain")) / shotsPerStandingMin(mirror), 2, "x"],
    ["Power wrestler's shots on the feet over the plain one's", shotsPerStandingMin(r("blast")) / shotsPerStandingMin(mirror), 1.6, "x"],
    ["Top-control rider's shots on the feet over the plain one's", shotsPerStandingMin(r("rider")) / shotsPerStandingMin(mirror), 1.6, "x"],
    ["Chain wrestler's shots on the feet over the sprawl-and-brawler's", shotsPerStandingMin(r("chain")) / shotsPerStandingMin(r("sprawl")), 3, "x"],
    ["Top-control rider's time on the mat over the plain one's", share(r("rider"), 4) / share(mirror, 4), 1.25, "x"],
    ["Ground-and-pounder's time on the mat over the plain one's", share(r("pounder"), 4) / share(mirror, 4), 1.15, "x"],
  ];
  console.log(`\nFight shape targets:`);
  for (const [what, v, min, unit] of checks) {
    const ok = v >= min;
    console.log(`  ${ok ? "ok  " : "MISS"} ${what}: ${unit === "%" ? pct(v) : v.toFixed(2) + "x"} (target ${unit === "%" ? pct(min) : min + "x"} or more)`);
    if (!ok) fail(`${what}: ${unit === "%" ? pct(v) : v.toFixed(2)} (target ${unit === "%" ? pct(min) : min} or more)`);
  }
}

// ---------- 2. Mastery is worth having ----------
if (want("mastery")) {
  // Two win rates 600 fights apart differ by about 3 points on chance alone, as much as the floor below:
  // the full check plays 1500 a side, so a style worth 8 points can't fall under 3 by luck. The short
  // one judges only the average of the eight, which 700 a side know to within a point.
  const N = nArg || (quick ? 700 : 1500);
  console.log(`\n== Mastery 25 against 85, the rest plain (${N} fights each) ==`);
  const ids: StyleId[] = ["outBoxer", "khao", "dutch", "pressure", "chain", "rider", "subHunter", "backTaker"];
  let sum = 0;
  for (const id of ids) {
    const kind = FIGHT_STYLES[id].kind;
    const rest = restFor(id);
    const m = (v: number): [number, number, number] => (kind === "strike" ? [v, 70, 70] : kind === "wrestle" ? [70, v, 70] : [70, 70, v]);
    const opp = make("Ref", rest);
    const lo = winOf(fights(make("Lo", kitWith(id, rest), m(25)), opp, N, seed++));
    const hi = winOf(fights(make("Hi", kitWith(id, rest), m(85)), opp, N, seed++));
    sum += hi - lo;
    console.log(`  ${FIGHT_STYLES[id].name.padEnd(26)} ${pct(lo)} -> ${pct(hi)}  (${hi - lo >= 0 ? "+" : ""}${((hi - lo) * 100).toFixed(0)})`);
    if (!quick && hi - lo < 0.03) fail(`${FIGHT_STYLES[id].name}: mastery 25 to 85 is worth ${((hi - lo) * 100).toFixed(0)} points (target 3 or more)`);
  }
  const avg = sum / ids.length;
  console.log(`  average ${avg >= 0 ? "+" : ""}${(avg * 100).toFixed(1)} points (target +8 to +13: about ten, as the guide says)`);
  const slack = quick ? 0.01 : 0;
  if (avg < 0.08 - slack || avg > 0.13 + slack) fail(`Mastery 25 to 85 is worth ${(avg * 100).toFixed(1)} points on average (target 8 to 13)`);
}

// ---------- 3. Every style hunts a weak spot ----------
if (want("hunts")) {
  const N = nArg || (quick ? 200 : 1500);
  // The engine's hunts, measured without the plan table: the table is each style pairing's
  // best answer at equal attributes, and some answers blunt a hunt for everyone (meeting a
  // pressure fighter in the middle; a rider relentless against anyone). It is rebuilt by a
  // script, so this check guards the mechanism instead of the table of the day.
  const table = { ...PLAN_TABLE };
  for (const k of Object.keys(PLAN_TABLE)) delete PLAN_TABLE[k];
  console.log(`\n== Weak spots: the cost of a weak attribute (7 against 15) against its hunter, over the cost against the plain style (${N} fights a cell) ==`);
  let sum = 0;
  for (const h of HUNT_CHECKS) {
    const rest = restFor(h.style);
    const hunter = make("Hunter", kitWith(h.style, rest));
    const plain = make("Plain", rest);
    const weak = make("Weak", rest, [70, 70, 70], { [h.attr]: 7 });
    const strong = make("Strong", rest, [70, 70, 70], { [h.attr]: 15 });
    // Paired seeds: the weak and the strong fighter meet the same opponent in the same fights,
    // so the difference is the attribute's, not the dice's.
    const sH = seed++;
    const sP = seed++;
    const cost = (opp: typeof hunter, n: number, s: number) => winOf(fights(strong, opp, n, s)) - winOf(fights(weak, opp, n, s));
    let vsHunter = cost(hunter, N, sH);
    let vsPlain = cost(plain, N, sP);
    // One cell carries about two points of dice either way: a miss is played again, four times as long.
    if (!quick && vsHunter - vsPlain < 0.02) {
      vsHunter = (vsHunter + 4 * cost(hunter, N * 4, sH + 60000)) / 5;
      vsPlain = (vsPlain + 4 * cost(plain, N * 4, sP + 60000)) / 5;
    }
    const extra = vsHunter - vsPlain;
    sum += extra;
    console.log(`  ${FIGHT_STYLES[h.style].name.padEnd(26)} hunts ${h.attr.padEnd(13)} costs ${((vsHunter) * 100).toFixed(0).padStart(3)} against it, ${(vsPlain * 100).toFixed(0).padStart(3)} against the plain style: extra ${extra >= 0 ? "+" : ""}${(extra * 100).toFixed(0)}`);
    // Per hunt only that it is there.
    if (!quick && extra < 0.02) fail(`${FIGHT_STYLES[h.style].name} hunting ${h.attr}: extra cost ${(extra * 100).toFixed(0)} points (target 2 or more; 5 on average)`);
  }
  Object.assign(PLAN_TABLE, table);
  const avg = sum / HUNT_CHECKS.length;
  console.log(`  average extra ${(avg * 100).toFixed(1)} points (target 5 or more)`);
  if (avg < 0.05) fail(`The weak spots cost ${(avg * 100).toFixed(1)} extra points on average against their hunters (target 5 or more)`);
}

// ---------- 4. The counters ----------
if (want("counters")) {
  const N = nArg || (quick ? 200 : 600);
  console.log(`\n== Counters: the style against the one it counters, everything else plain (${N} fights each) ==`);
  let sum = 0;
  for (const c of COUNTERS) {
    const [A, B] = [make("A", c.kitA ?? kitWith(c.a, restFor(c.a))), make("B", c.kitB ?? kitWith(c.b, restFor(c.a)))];
    let a = winOf(fights(A, B, N, seed++));
    // Six hundred fights are two points of dice either way: a miss is played again, four times as long.
    if (!quick && (a < 0.51 || a > 0.62)) a = (a + 4 * winOf(fights(A, B, N * 4, seed + 60000))) / 5;
    sum += a;
    console.log(`  ${FIGHT_STYLES[c.a].name.padEnd(26)} beats ${FIGHT_STYLES[c.b].name.padEnd(26)} ${pct(a)}`);
    // A lean, not a law: each about 56%, none a walkover.
    if (!quick && (a < 0.51 || a > 0.62)) fail(`${FIGHT_STYLES[c.a].name} against ${FIGHT_STYLES[c.b].name}: ${pct(a)} (target 51% to 62%)`);
  }
  const avg = sum / COUNTERS.length;
  console.log(`  average ${pct(avg, 1)} (target 54% to 59%)`);
  if (avg < 0.54 || avg > 0.59) fail(`The counters win ${pct(avg, 1)} on average (target 54% to 59%)`);
}

// ---------- 5. No ladder: every style even with its side of the game ----------
// ---------- 6. The corner names the weak spot, and only one that is there ----------
// A mastered hunter (85) against a fighter weak (7) in what it hunts, read at the first two
// breaks: the corner should name the hunt in most fights, and never a weak spot that isn't
// weak. A fighter with nothing weak never hears "weak spot". Three pairs stay quiet by nature
// (Muay Lak and Sanda catching kicks, the sprawler's stuffed shots: a fighter weak there
// rarely kicks or shoots), so they aren't held to the rate.
if (want("corner")) {
  const N = nArg || (quick ? 16 : 30);
  const QUIET = new Set(["lak/kicks", "sanda/kicks", "sprawl/takedowns", "frontHead/takedowns", "guillotine/takedowns", "kneeShot/takedowns"]);
  const QUICK = new Set(["outBoxer", "pressure", "khao", "dutch", "rider", "subHunter", "passer", "sok"]);
  const notesAt = (sim: FightSim, cb: () => void) => {
    let b = 0, g = 0;
    while (!sim.over && b < 2 && g++ < 20000) {
      if (sim.between) { b++; cb(); if (b < 2) sim.nextRound(); } else sim.step();
    }
  };
  console.log(`
== The corner names the weak spot (${N} fights a pair, the first two breaks) ==`);
  let named = 0, reached = 0, wrong = 0, heard = 0;
  for (const id of Object.keys(HUNTS) as StyleId[]) {
    if (quick && !QUICK.has(id)) continue;
    for (const h of HUNTS[id]) {
      const kind = FIGHT_STYLES[id].kind;
      const m: [number, number, number] = [70, 70, 70];
      m[kind === "strike" ? 0 : kind === "wrestle" ? 1 : 2] = 85;
      const rest = restFor(id);
      const hunter = make("H", kitWith(id, rest), m);
      const victim = make("V", rest, [70, 70, 70], { [h.attr]: 7 });
      const word = WEAK_WORD[h.attr];
      const rng = new Rng(seed++);
      const quiet = QUIET.has(`${id}/${h.attr}`);
      let got = 0, n = 0;
      // Thirty fights (sixteen in the quick check) say little about a rare hunt: one under the rate is watched up to five times as long.
      for (let k = 0; k < N || (!quiet && k < N * 5 && got / Math.max(1, n) < 0.15); k++) {
        const hA = k % 2 === 0;
        const sim = new FightSim({ a: hA ? hunter : victim, b: hA ? victim : hunter, rounds: 3, roundSec: 300, div: "LW", seed: rng.int(1, 2 ** 31), tier: 5 });
        let hit = false, at = false;
        notesAt(sim, () => {
          at = true;
          for (const i of [0, 1] as const) for (const note of sim.cornerNotes(i)) {
            const w = /weak spot, (.*?):/.exec(note.text)?.[1];
            if (!w) continue;
            if (w === word) hit = true;
            else wrong++, fail(`The corner named "${w}" in a fighter weak only in ${word} (${FIGHT_STYLES[id].name})`);
          }
        });
        if (at) n++, got += hit ? 1 : 0;
      }
      if (!quiet) (named += got), (reached += n);
      console.log(`  ${FIGHT_STYLES[id].name.padEnd(28)} ${h.attr.padEnd(14)} named ${pct(got / Math.max(1, n)).padStart(4)}${quiet ? "  (quiet by nature)" : ""}`);
      if (!quiet && n >= 5 && got / n < 0.15) fail(`The corner almost never names ${FIGHT_STYLES[id].name}'s hunt on ${h.attr}: ${pct(got / n)} (target 15% or more)`);
      const ctl = new FightSim({ a: hunter, b: make("P", rest), rounds: 3, roundSec: 300, div: "LW", seed: seed++, tier: 5 });
      notesAt(ctl, () => { for (const i of [0, 1] as const) for (const note of ctl.cornerNotes(i)) if (/weak spot/.test(note.text)) heard++; });
    }
  }
  if (heard) fail(`A fighter with nothing weak heard "weak spot" ${heard} times (target never)`);
  const rate = named / Math.max(1, reached);
  console.log(`  named in ${pct(rate)} of fights (target 60% or more); wrong weak spots ${wrong}; "weak spot" with nothing weak ${heard}`);
  if (rate < 0.6) fail(`The corner names the hunt in ${pct(rate)} of fights (target 60% or more)`);
}

if (want("ladder") && !quick) {
  // 300 fights a pairing: at 150 one seed's luck can put a style 3-4 points off where it sits.
  const N = nArg || 300;
  for (const kind of ["strike", "wrestle", "grapple"] as StyleKind[]) {
    const L = ladder(kind, N, seed);
    seed += 1000;
    console.log(`\n== The ${kind} styles against each other (${N} fights a pairing): strength as the chance against an average one ==`);
    for (const i of [...L.ids].sort((a, b) => L.strength[b] - L.strength[a])) {
      const v = L.strength[i];
      const plain = REF.includes(i);
      console.log(`  ${FIGHT_STYLES[i].name.padEnd(28)} ${pct(v, 1)}${plain ? "  (plain)" : ""}`);
      if (!plain && (v < 0.465 || v > 0.535)) fail(`${FIGHT_STYLES[i].name} is ${pct(v, 1)} against the other ${kind} styles (target 47-53%)`);
    }
    console.log(`  matchups beyond the ladder: ${pct(L.beyond, 1)} (dice alone ~${pct(Math.sqrt(0.25 / N), 1)})`);
  }
}

console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (failures.length) {
  // A miss fails the full check too: it runs before any style change goes live.
  for (const s of failures) console.log(`FAIL ${s}`);
  process.exit(1);
} else console.log("All style checks passed");
