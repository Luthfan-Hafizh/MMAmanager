// Speed and size: a year of the same world, timed, and its save measured, against the last
// numbers kept (scripts/speed-baseline.json). A year more than 10% slower, or a save more than
// 10% bigger, fails. The year is counted in yardsticks, a fixed piece of work timed between its
// weeks, so a slower computer, or one that is hot or busy, isn't taken for a slower game; a slow
// year is run twice more before it fails, and the best of the three counts. The fingerprint (every
// result in the year) says whether the fights changed: a change meant to be faster should leave it
// as it was.
//   npm run check:speed
//   npm run check:speed -- --update   (keep these numbers as the new baseline)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import rosterJson from "../public/data/roster.json";
import { createWorld } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import { advance, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { autoAnswer } from "../src/career/actions";
import { packNow } from "../src/state/codec";
import type { World } from "../src/model/types";

const FILE = "scripts/speed-baseline.json";
const update = process.argv.includes("--update");
const roster = rosterJson as unknown as RosterFile;

interface Run {
  ms: number;
  /** The same year in yardsticks. */
  yards: number;
  save: number;
  fights: number;
  print: string;
}

/** A fixed piece of work of the game's kind (numbers, small objects, a sort, a map), timed: how fast this computer is at the moment. */
function yardstick(): number {
  let s = 123456789;
  const next = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  let sum = 0;
  const t = performance.now();
  for (let k = 0; k < 4; k++) {
    const list: { id: number; v: number; tags: string[] }[] = [];
    for (let i = 0; i < 4000; i++) list.push({ id: i, v: Math.exp(next() * 2 - 1) * Math.sqrt(next()), tags: i % 7 ? [] : [`t${i % 13}`] });
    list.sort((a, b) => b.v - a.v || a.id - b.id);
    const by = new Map<string, number>();
    for (const x of list) {
      sum += x.v;
      for (const g of x.tags) by.set(g, (by.get(g) ?? 0) + x.v);
    }
    sum += by.size;
  }
  const ms = performance.now() - t;
  if (!Number.isFinite(sum)) throw new Error("the yardstick went wrong");
  return ms;
}

function year(): Run {
  const w: World = createWorld(roster, {
    name: "Speed",
    seed: 4321,
    mode: "fighter",
    difficulty: "normal",
    created: { first: "Speed", surname: "Check", sex: "M", country: "US", div: "LW", age: 21, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "phenom", start: "debut" } as never,
  });
  const start = w.day;
  // Warm, as the game's own code is by then.
  for (let k = 0; k < 60; k++) yardstick();
  let ms = 0;
  const sticks: number[] = [];
  let guard = 0;
  while (w.day < start + 365 && guard++ < 5000) {
    sticks.push(yardstick());
    const t = performance.now();
    const r = advance(w, 7);
    if (r.stop?.kind === "decision") autoAnswer(w);
    const ev = fightNight(w);
    if (ev) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
    ms += performance.now() - t;
    if (r.stop?.kind === "retired") break;
  }
  // The middle one: now and then a piece pays for clearing up the game's memory.
  const yards = ms / sticks.sort((a, b) => a - b)[sticks.length >> 1] / 100;
  let h = 2166136261;
  let fights = 0;
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  };
  for (const b of Object.values(w.bouts).sort((x, y) => x.day - y.day || (x.id < y.id ? -1 : 1))) {
    if (b.status !== "done" || !b.res) continue;
    fights++;
    mix(`${b.id}:${b.res.winner}:${b.res.method}:${b.res.round}:${b.res.time}`);
  }
  for (const f of Object.values(w.fighters)) mix(`${f.id}:${f.rec.w}-${f.rec.l}:${Math.round(f.pop * 100)}`);
  return { ms, yards, save: packNow(w).length, fights, print: h.toString(16) };
}

const kept = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as Run) : null;
let run = year();
const slow = () => !!kept && run.yards > kept.yards * 1.1;
// A new baseline keeps the middle one of three, not the luckiest.
if (update) run = [run, year(), year()].sort((a, b) => a.yards - b.yards)[1];
for (let k = 0; k < 2 && !update && slow(); k++) {
  const again = year();
  if (again.yards < run.yards) run = again;
}
const pct = (now: number, was: number) => `${now >= was ? "+" : ""}${(((now - was) / was) * 100).toFixed(1)}%`;
console.log(`A year: ${(run.ms / 1000).toFixed(2)} s here, ${run.yards.toFixed(1)} yardsticks, ${run.fights} fights; the save ${(run.save / 1e6).toFixed(2)} MB; fingerprint ${run.print}`);
if (update || !kept) {
  writeFileSync(FILE, JSON.stringify({ ms: Math.round(run.ms), yards: Math.round(run.yards * 100) / 100, save: run.save, fights: run.fights, print: run.print }, null, 2) + "\n");
  console.log(`Kept as the baseline (${FILE}).`);
  process.exit(0);
}
console.log(`Against the baseline: the year ${pct(run.yards, kept.yards)}, the save ${pct(run.save, kept.save)}; ${run.print === kept.print ? "the same fights" : "the fights changed (expected after a change to the engine, the styles or the world)"}`);
const fails: string[] = [];
if (slow()) fails.push(`a year is ${pct(run.yards, kept.yards)} slower than the baseline (${kept.yards.toFixed(1)} yardsticks)`);
if (run.save > kept.save * 1.1) fails.push(`the save is ${pct(run.save, kept.save)} bigger than the baseline (${(kept.save / 1e6).toFixed(2)} MB)`);
if (fails.length) {
  console.log(`FAIL: ${fails.join("; ")}. If it's meant, keep the new numbers: npm run check:speed -- --update`);
  process.exit(1);
}
console.log("Speed and size: ok.");
