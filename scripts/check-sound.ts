// Fight night's sound, its lines and its octagon against the fight itself. Fights are stepped the
// way FightNight.tsx shows them at Watch and at Quick (step until a new line, plan the screen with
// ui/fightsound.ts planScreen), and every place where what is heard, what is shown and what
// happened disagree is a failure: shots heard that the line doesn't say landed, a kick for a punch,
// a slam for a stuffed shot, a knockdown heard before its punch, a line shown after its own sounds,
// the octagon moving the wrong fighter. And the commentary and its sounds never change a result.
//   npm run check:sound            (300 fights)
//   npm run check:sound -- --quick (150)
import rosterJson from "../public/data/roster.json";
import { createWorld } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import { FightSim } from "../src/engine/sim";
import { planScreen, screenEnd, screenMs, type Beat, type Ear } from "../src/ui/fightsound";
import type { Fighter, FightLogLine } from "../src/model/types";

const quick = process.argv.includes("--quick");
const N = quick ? 150 : 300;
const t0 = Date.now();
const roster = rosterJson as unknown as RosterFile;
const w = createWorld(roster, { name: "Sound", seed: 777, mode: "fighter", difficulty: "normal", created: { first: "Sound", surname: "Check", sex: "F", country: "BR", div: "WFLY", age: 22, height: 66, reach: 67, stance: "southpaw", art: "bjj", talent: "prospect", start: "amateur" } });
const byDiv = new Map<string, Fighter[]>();
for (const f of Object.values(w.fighters)) {
  if (f.status !== "active" || f.promo !== "ufc" || f.ctrl) continue;
  const list = byDiv.get(f.div) ?? [];
  list.push(f);
  byDiv.set(f.div, list);
}
const divs = [...byDiv.keys()].filter((d) => byDiv.get(d)!.length >= 6);
/** The n-th pairing: two fighters of one division. */
function pair(n: number): [Fighter, Fighter] {
  const list = byDiv.get(divs[n % divs.length])!;
  const a = list[(n * 7) % list.length];
  let b = list[(n * 13 + 3) % list.length];
  if (b === a) b = list[(n * 13 + 4) % list.length];
  return [a, b];
}

// ---------- what a line says landed ----------
const NUM: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6 };
/** One item of a list of shots: "a jab" 1, "both jabs" 2, "all three hooks" 3, "two of the jabs" 2. */
function count(item: string): number {
  const m = item.match(/^(?:all )?(both|two|three|four|five|six)\b/);
  return m ? (m[1] === "both" ? 2 : NUM[m[1]]) : 1;
}
const sum = (list: string) => list.split(/, | and /).reduce((a, it) => a + count(it), 0);
/** Shots a landed line says landed. */
function shownLanded(text: string): number {
  let m = text.match(/^(?:(?:In the clinch|Against the fence), .+? lands|.+? finds room inside for|.+? gets through in the clinch with|Short work inside from .+?, who lands) (.+?)(?:; .+ blocks the rest)?\.$/);
  if (m) return sum(m[1]);
  m = text.match(/ (?:drops|lets go with) (.+?) from .+?: (it lands|both land|all of them land|([a-z]+) lands?)\.$/);
  if (m) return m[2] === "it lands" ? 1 : m[2] === "both land" ? 2 : m[2] === "all of them land" ? sum(m[1]) : NUM[m[3]] ?? 1;
  if (/, and both land\.$/.test(text)) return 2;
  m = text.match(/, and all ([a-z]+) land\.$/);
  if (m) return NUM[m[1]] ?? 1;
  m = text.match(/: (.+?) lands?\.$/);
  if (m) return sum(m[1]);
  return 1;
}

// ---------- the counts ----------
interface Tally {
  tdA: [number, number];
  tdL: [number, number];
  kd: [number, number];
  totL: [number, number];
}
function tally(sim: FightSim): Tally {
  const t: Tally = { tdA: [0, 0], tdL: [0, 0], kd: [0, 0], totL: [0, 0] };
  for (const i of [0, 1] as const)
    for (const r of sim.s[i].rs) {
      t.tdA[i] += r.tdA;
      t.tdL[i] += r.tdL;
      t.kd[i] += r.kd;
      t.totL[i] += r.totL;
    }
  return t;
}
const rose = (a: Tally, b: Tally, k: keyof Tally, i: 0 | 1) => b[k][i] - a[k][i];

const fails = new Map<string, { n: number; ex: string[] }>();
function fail(what: string, ex: string) {
  const f = fails.get(what) ?? { n: 0, ex: [] };
  f.n++;
  if (f.ex.length < 3) f.ex.push(ex.slice(0, 240));
  fails.set(what, f);
}
const SOUND_KINDS = new Set(["land", "miss", "td", "tdd", "kd", "rock"]);
const text = (lines: FightLogLine[]) => lines.map((l) => l.text).join(" | ");
const isMatReturn = (l: FightLogLine) => /mat-returns .+ straight back down/.test(l.text);
const n = { screens: 0, multi: 0, flood: 0, landLines: 0, falls: 0, slams: 0, fx: 0, squeezedQuick: 0, panelWait: 0 };

for (let f = 0; f < N; f++) {
  const [a, b] = pair(f);
  const speed = f % 2 ? "quick" : "watch";
  const sim = new FightSim({ a, b, rounds: 3, roundSec: 300, div: a.div, seed: 1000 + f, log: true });
  const ear: Ear = { energy: 0.3, lastAct: 0, finished: false };
  let guard = 0;
  while (!sim.over && guard++ < 5000) {
    if (sim.between) {
      sim.nextRound();
      continue;
    }
    const n0 = sim.log.length;
    const before = tally(sim);
    let g = 0;
    while (!sim.over && !sim.between && sim.log.length === n0 && g++ < 80) sim.step();
    const fresh = sim.log.slice(n0);
    if (!fresh.length) continue;
    const after = tally(sim);
    const ms = screenMs(speed, fresh);
    const sc = planScreen(sim, n0, ear, { fast: false, ms });
    const last = sim.over || sim.between;
    const end = screenEnd(sc, ms, last, speed === "watch");
    const beats = sc.beats;
    n.screens++;
    if (fresh.length > 1) n.multi++;
    const says = text(fresh);

    // Every line of a kind that makes a sound has its sound from the engine.
    for (const l of fresh) if (l.kind && SOUND_KINDS.has(l.kind) && !sim.soundOf(l)) fail("a line of a sound kind has no sound from the engine", `${l.kind}: ${l.text}`);

    // Shown in order, each line before its own sounds, and inside the screen's time at Watch.
    for (let i = 1; i < sc.at.length; i++) if (sc.at[i] < sc.at[i - 1]) fail("lines shown out of order", says);
    for (const b of beats) if (b.line !== undefined && b.at * 1000 < sc.at[b.line] - 1) fail("a sound heard before its line shows", `${b.what} at ${Math.round(b.at * 1000)} ms, its line at ${sc.at[b.line]} ms: ${fresh[b.line].text}`);
    if (speed === "watch" && sc.at[sc.at.length - 1] > ms) fail("a line shown after its screen's time at Watch", `${sc.at[sc.at.length - 1]} of ${ms} ms: ${says}`);
    if (speed === "quick" && Math.max(sc.heard, sc.at[sc.at.length - 1]) > 0.85 * ms + 1) n.squeezedQuick++;
    // The last screen of a round or the fight: the bell or the result only after its last sound, and a moment to read it.
    if (last) {
      n.panelWait += end;
      if (end < Math.max(sc.heard, sc.at[sc.at.length - 1]) + 600) fail("the bell or the result comes before the last line is heard and read", `${end} ms, last sound ${sc.heard} ms: ${says}`);
    }
    if (fresh.length > 8) {
      // A long burst is heard as its big moments only (the same as a skip to the bell).
      n.flood++;
      continue;
    }

    // Each landed line: as many shots heard as it says landed; a kick only when the line has one.
    fresh.forEach((l, i) => {
      if (l.kind !== "land") return;
      n.landLines++;
      const mine = beats.filter((b) => b.line === i);
      const heard = mine.filter((b) => b.what.startsWith("hit:")).length;
      const said = shownLanded(l.text);
      if (heard !== Math.min(said, 6)) fail("shots heard are not the shots the line says landed", `heard ${heard} [${mine.map((b) => b.what).join(" ")}], says ${said}: ${l.text}`);
      if (mine.some((b) => b.what.startsWith("hit:kick")) && !/kick|teep/.test(l.text)) fail("a kick heard on a line with no kick", l.text);
    });

    // One slam for each takedown finished (a mat return is one too); a sprawl only for a stuffed shot.
    const slams = beats.filter((b) => b.what === "slam" || b.what === "td").length;
    const done = rose(before, after, "tdL", 0) + rose(before, after, "tdL", 1) + fresh.filter(isMatReturn).length;
    n.slams += slams;
    if (slams !== done) fail("slams heard are not the takedowns finished", `${slams} slams, ${done} takedowns: ${says}`);
    const stuffed = rose(before, after, "tdA", 0) + rose(before, after, "tdA", 1) - rose(before, after, "tdL", 0) - rose(before, after, "tdL", 1);
    if (beats.filter((b) => b.what === "sprawl").length > stuffed) fail("a sprawl heard with no shot stuffed", says);

    // A knockdown's fall after the punch that caused it, or the slam on its own line; a rocked roar after a punch.
    beats.forEach((b, j) => {
      if (b.what !== "fall") return;
      n.falls++;
      const hits = beats.slice(0, j).filter((x) => x.what.startsWith("hit:") || (x.what === "slam" && x.line === b.line));
      if (!hits.length) fail("a knockdown heard with no punch before it", says);
      else if (hits.some((x) => x.at >= b.at)) fail("a knockdown heard before its punch", says);
    });
    fresh.forEach((l, i) => {
      if (l.kind !== "rock") return;
      const roar = beats.findIndex((b) => b.line === i && b.what === "roar");
      if (roar < 0 || !beats.slice(0, roar).some((x) => x.what.startsWith("hit:"))) fail("a rocked fighter heard with no punch before it", says);
    });

    // The octagon: every shot, takedown, knockdown and tap moves someone, and the right one.
    const hitsBy: [number, number] = [0, 0];
    beats.forEach((b: Beat) => {
      const l = b.line === undefined ? undefined : fresh[b.line];
      const moves = /^(hit|miss):|^(fall|slam|td|sprawl|tap)$/.test(b.what);
      if (moves && l?.side !== undefined && !b.fx) fail("a sound the octagon doesn't move with", `${b.what}: ${l.text}`);
      const fx = b.fx;
      if (!fx) return;
      n.fx++;
      if (fx.k === "hit") hitsBy[fx.by]++;
      else if (fx.k === "fall" && rose(before, after, "kd", fx.who === 0 ? 1 : 0) <= 0) fail("the octagon drops the fighter who scored the knockdown", `${fx.who}: ${says}`);
      else if (fx.k === "slam" && rose(before, after, "tdL", fx.by) <= 0 && !(l && isMatReturn(l))) fail("the octagon takes down the wrong fighter", `${fx.by}: ${says}`);
      else if (fx.k === "sprawl" && rose(before, after, "tdA", fx.by === 0 ? 1 : 0) <= 0) fail("the octagon stuffs the wrong fighter's shot", `${fx.by}: ${says}`);
      else if (fx.k === "tap" && (sim.outcome().method !== "SUB" || sim.outcome().winner === (fx.who === 0 ? "a" : "b"))) fail("the octagon taps the wrong fighter", `${fx.who}: ${says}`);
    });
    for (const i of [0, 1] as const) if (hitsBy[i] > rose(before, after, "totL", i)) fail("the octagon lands shots for the wrong fighter", `side ${i}: ${hitsBy[i]} heard, ${rose(before, after, "totL", i)} landed: ${says}`);
  }
}

// ---------- the commentary never changes a result ----------
let differ = 0;
for (let f = 0; f < N; f++) {
  const [a, b] = pair(f);
  const run = (log: boolean) => {
    const sim = new FightSim({ a, b, rounds: 3, roundSec: 300, div: a.div, seed: 5000 + f, log });
    let guard = 0;
    while (!sim.over && guard++ < 20000) {
      if (sim.between) sim.nextRound();
      else sim.step();
    }
    const o = sim.outcome();
    return JSON.stringify([o.winner, o.method, o.round, o.time, sim.s[0].rs, sim.s[1].rs, sim.cards]);
  };
  if (run(true) !== run(false)) {
    differ++;
    if (differ <= 3) fail("a result changes with the commentary on", `${a.surname} vs ${b.surname}, seed ${5000 + f}`);
  }
}

const pct = (x: number, of: number) => `${((100 * x) / Math.max(1, of)).toFixed(1)}%`;
console.log(`${N} fights at Watch and Quick: ${n.screens} screens (${pct(n.multi, n.screens)} with more than one line, ${n.flood} long bursts heard as their big moments)`);
console.log(`${n.landLines} landed lines, ${n.slams} slams, ${n.falls} knockdowns and knockouts heard; ${n.fx} moves on the octagon`);
console.log(`Quick: ${pct(n.squeezedQuick, n.screens / 2)} of screens squeezed to fit; ${N} fights with the commentary off: ${differ} results differ`);
console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (fails.size) {
  for (const [what, f] of fails) console.log(`FAIL ${what}: ${f.n}\n  ${f.ex.join("\n  ")}`);
  process.exit(1);
}
console.log("All sound checks passed");
