// The real fighters fight, finish and are judged like the real thing (roadmap item 16).
//   npm run check:real              (two to five minutes)
//   npm run check:real -- --quick   (about forty seconds)
//
// One: every UFC fighter with five UFC fights or more meets the ones rated around them, and the
// statistics the engine gives them are held against their official ones. Two: their habits
// (engine/ways.ts) mustn't make anyone better or worse than their rating says. Three: what they
// finish with is what their record has. Four: in whole worlds, the UFC's fights end the way the
// UFC's fights have since 2014 (public/data/history.json), and the judges split as often as the
// real ones have since 2018 (2,189 three-round decisions with their scorecards on Wikipedia,
// scripts/measure-cards.mjs). Five: a new world's first of the month, the day after it begins,
// takes nobody real away (world/market.ts firstMonth). Six: the prime holds to about 32, as the
// real top lightweights' did, and the fade comes after it (world/development.ts).

import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/create";
import { advanceDay } from "../src/sim/advance";
import { ageAt, fmtDate, isFirstOfMonth } from "../src/core/time";
import { fullName } from "../src/world/core";
import { rosterContext } from "../src/world/real";
import { divisionCurve, fadeStart, growthPeak, primeWindow } from "../src/world/development";
import type { DivisionId } from "../src/data/divisions";
import { simulate } from "../src/engine/sim";
import { signatureOf, tryWays } from "../src/engine/ways";
import { ovrOf } from "../src/model/attributes";
import type { Fighter, World } from "../src/model/types";

const quick = process.argv.includes("--quick");
const t0 = Date.now();
let bad = 0;
const expect = (ok: boolean, what: string) => {
  if (!ok) {
    bad++;
    console.log(`  FAILED: ${what}`);
  }
};
const roster = JSON.parse(readFileSync("public/data/roster.json", "utf8"));
const worldOf = (seed: number): World =>
  createWorld(roster, { name: "Real", seed, mode: "fighter", difficulty: "normal", created: { first: "Same", surname: "Fights", sex: "M", country: "US", div: "LW", age: 21, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "phenom", start: "debut" } } as never);
const mean = (a: number[]) => a.reduce((x, v) => x + v, 0) / Math.max(1, a.length);
const corr = (a: number[], b: number[]) => {
  const ma = mean(a), mb = mean(b);
  return mean(a.map((v, i) => (v - ma) * (b[i] - mb))) / Math.sqrt(mean(a.map((v) => (v - ma) ** 2)) * mean(b.map((v) => (v - mb) ** 2)));
};

// ---------- the fighters against their own numbers ----------

const w = worldOf(41);
const byDiv = new Map<string, Fighter[]>();
for (const f of Object.values(w.fighters)) if (f.real && f.promo === "ufc" && f.status === "active") byDiv.set(f.div, [...(byDiv.get(f.div) ?? []), f]);
const pairs: [Fighter, Fighter][] = [];
for (const list of byDiv.values()) {
  list.sort((a, b) => ovrOf(b.attrs) - ovrOf(a.attrs));
  for (let i = 0; i < list.length; i++) for (let k = 1; k <= 8 && i + k < list.length; k++) pairs.push([list[i], list[i + k]]);
}

interface Sum { n: number; won: number; secs: number; sigL: number; sigA: number; absL: number; absA: number; head: number; body: number; leg: number; clinch: number; ground: number; kd: number; tdL: number; tdAbsL: number; tdAbsA: number; subA: number; subs: Record<string, number>; kos: Record<string, number>; w: [number, number, number]; l: [number, number, number] }
const play = (times: number, seed: number): Map<string, Sum> => {
  const out = new Map<string, Sum>();
  let s = seed >>> 0;
  for (const [x, y] of pairs) for (let t = 0; t < times; t++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const flip = (s >>> 16) & 1;
    const [a, b] = flip ? [y, x] : [x, y];
    const o = simulate({ a, b, rounds: 3, roundSec: 300, div: a.div, seed: (s ^ 0x9e3779b9) >>> 0, tier: 5 } as never);
    for (const i of [0, 1] as const) {
      const id = (i ? b : a).id;
      let z = out.get(id);
      if (!z) out.set(id, (z = { n: 0, won: 0, secs: 0, sigL: 0, sigA: 0, absL: 0, absA: 0, head: 0, body: 0, leg: 0, clinch: 0, ground: 0, kd: 0, tdL: 0, tdAbsL: 0, tdAbsA: 0, subA: 0, subs: {}, kos: {}, w: [0, 0, 0], l: [0, 0, 0] }));
      const me = o.stats[i], op = o.stats[1 - i];
      const won = o.winner === (i ? "b" : "a");
      z.n++; z.won += won ? 1 : o.winner ? 0 : 0.5; z.secs += (o.round - 1) * 300 + o.time;
      z.sigL += me.sigL; z.sigA += me.sigA; z.absL += op.sigL; z.absA += op.sigA; z.head += me.head; z.body += me.body; z.leg += me.leg; z.clinch += me.clinch; z.ground += me.ground;
      z.kd += me.kd; z.tdL += me.tdL; z.tdAbsL += op.tdL; z.tdAbsA += op.tdA; z.subA += me.subA;
      // Wins and losses by knockout, by submission and on the cards.
      const way = o.method === "SUB" ? 1 : o.method === "DEC" || o.method === "DQ" ? 2 : 0;
      if (o.winner) z[won ? "w" : "l"][way]++;
      if (won && o.method === "SUB") z.subs[o.detail] = (z.subs[o.detail] ?? 0) + 1;
      if (won && (o.method === "KO" || o.method === "TKO")) z.kos[o.detail] = (z.kos[o.detail] ?? 0) + 1;
    }
  }
  return out;
};

const times = quick ? 2 : 8;
const own = play(times, 1);
tryWays({});
const plain = play(times, 2);
tryWays(null);

const list = [...byDiv.values()].flat().filter((f) => f.official && (f.prior?.n ?? 0) >= 5 && own.has(f.id));
// How closely each has to follow: a little under what the fit reaches. A pace takes two, so the
// strikes landed follow least: the opponent has a say in them. The quick check plays a quarter of
// the fights, so it asks for less.
const rate: Record<string, [(f: Fighter) => number | undefined, (z: Sum) => number, number, number]> = {
  "strikes landed a minute": [(f) => f.official!.slpm, (z) => z.sigL / (z.secs / 60), 0.65, 2],
  "strikes absorbed a minute": [(f) => f.official!.sapm, (z) => z.absL / (z.secs / 60), 0.7, 2],
  "accuracy": [(f) => f.official!.acc, (z) => (100 * z.sigL) / z.sigA, 0.75, 0],
  "striking defence": [(f) => f.official!.def, (z) => 100 - (100 * z.absL) / z.absA, 0.75, 0],
  "takedowns per 15": [(f) => f.official!.td, (z) => (z.tdL / z.secs) * 900, 0.85, 2],
  "takedown defence": [(f) => f.official!.tdDef, (z) => 100 - (100 * z.tdAbsL) / Math.max(1, z.tdAbsA), 0.6, 0],
  "submission tries per 15": [(f) => f.official!.sub, (z) => (z.subA / z.secs) * 900, 0.75, 2],
  "knockdowns per 15": [(f) => f.official!.kd, (z) => (z.kd / z.secs) * 900, 0.65, 2],
  "share to the body": [(f) => f.official!.body, (z) => (100 * z.body) / z.sigL, 0.8, 0],
  "share to the legs": [(f) => f.official!.leg, (z) => (100 * z.leg) / z.sigL, 0.8, 0],
  "share in the clinch": [(f) => f.official!.clinch, (z) => (100 * z.clinch) / z.sigL, 0.7, 0],
  "share on the ground": [(f) => f.official!.ground, (z) => (100 * z.ground) / z.sigL, 0.75, 0],
};
console.log(`${list.length} UFC fighters with five UFC fights or more, ${Math.round(mean(list.map((f) => own.get(f.id)!.n)))} fights each against the ones rated around them`);
console.log("                              official        here         how closely it follows (1 is exactly): without the habits");
for (const [k, [real, sim, floor, dp]] of Object.entries(rate)) {
  const a = list.map((f) => real(f) ?? 0);
  const b = list.map((f) => sim(own.get(f.id)!));
  const c = corr(a, b);
  console.log(`  ${k.padEnd(27)} ${mean(a).toFixed(dp).padStart(6)}        ${mean(b).toFixed(dp).padStart(6)}        ${c.toFixed(2)}   (${corr(a, list.map((f) => sim(plain.get(f.id)!))).toFixed(2)})`);
  const want = quick ? floor * 0.88 : floor;
  expect(c >= want, `${k} follows the official numbers at ${c.toFixed(2)}, want ${want.toFixed(2)} or more`);
}

// ---------- nobody is better or worse for it ----------

const all = [...byDiv.values()].flat().filter((f) => own.has(f.id));
const was = all.map((f) => plain.get(f.id)!.won / plain.get(f.id)!.n);
const now = all.map((f) => own.get(f.id)!.won / own.get(f.id)!.n);
const noise = mean(all.map((f) => Math.sqrt((2 * 0.25) / own.get(f.id)!.n))) * 0.8;
const moved = mean(was.map((v, i) => Math.abs(v - now[i])));
console.log(`Win rate with the habits and without: ${corr(was, now).toFixed(2)} alike, ${(100 * moved).toFixed(1)} points apart on average (chance alone: about ${(100 * noise).toFixed(1)})`);
expect(moved < noise + 0.025, "the habits change how often fighters win");

// ---------- their own finishes ----------

const subKind = (t: string) => (/rear.?naked/i.test(t) ? "rnc" : /guillotine|ninja/i.test(t) ? "guillotine" : /arm.?triangle/i.test(t) ? "armTriangle" : /brabo|d'?arce/i.test(t) ? "darce" : /anaconda/i.test(t) ? "anaconda" : /triangle/i.test(t) ? "triangle" : /armbar/i.test(t) ? "armbar" : "other");
const history = (JSON.parse(readFileSync("public/data/history.json", "utf8")) as { f: Record<string, { h: string[][] }> }).f;
// How each one's own wins and losses came, over a whole record, against how they come here.
const ends = (f: Fighter, res: "W" | "L") => {
  const c = [0, 0, 0];
  for (const r of history[f.id]?.h ?? []) if (r[0] === res) {
    const m = String(r[2]);
    c[/^(technical )?submission/i.test(m) ? 1 : /^T?KO/i.test(m) ? 0 : 2]++;
  }
  return c;
};
console.log("Their wins and losses come as their records have them (1 is exactly), and without the habits");
for (const [what, res, k, i, floor] of [["wins by knockout", "W", "w", 0, 0.65], ["wins by submission", "W", "w", 1, 0.65], ["losses by knockout", "L", "l", 0, 0.3]] as const) {
  const least = res === "W" ? 8 : 4;
  const who = all.filter((f) => ends(f, res).reduce((a, v) => a + v, 0) >= least && own.get(f.id)![k].reduce((a, v) => a + v, 0) > 3 && plain.get(f.id)![k].reduce((a, v) => a + v, 0) > 3);
  const share = (c: number[]) => c[i] / c.reduce((a, v) => a + v, 0);
  const real = who.map((f) => share(ends(f, res)));
  const c = corr(real, who.map((f) => share(own.get(f.id)![k])));
  console.log(`  ${what.padEnd(27)} ${c.toFixed(2)}   (${corr(real, who.map((f) => share(plain.get(f.id)![k]))).toFixed(2)})   ${who.length} fighters`);
  expect(c >= floor * (quick ? 0.85 : 1), `${what} follow the records at ${c.toFixed(2)}, want ${floor} or more`);
}

/** Of the submissions they get here, how many are their own favourite: with their record behind them, and without. */
const favourites = { n: 0, own: [0, 0], rest: [0, 0] };
for (const f of all) {
  const wins = (history[f.id]?.h ?? []).filter((r) => r[0] === "W" && /^(technical )?submission/i.test(String(r[2]))).map((r) => subKind(String(r[2])));
  if (wins.length < 4 || !signatureOf(f)) continue;
  const counts: Record<string, number> = {};
  for (const k of wins) counts[k] = (counts[k] ?? 0) + 1;
  const top = Object.entries(counts).filter(([k]) => k !== "rnc" && k !== "other").sort((a, b) => b[1] - a[1])[0];
  if (!top || top[1] < 2) continue;
  favourites.n++;
  // Counted together: a share of each one's two or three submissions swings the average of a short check.
  for (const [m, into] of [[own, favourites.own], [plain, favourites.rest]] as const) for (const [d, v] of Object.entries(m.get(f.id)!.subs)) {
    into[1] += v;
    if (subKind(d) === top[0]) into[0] += v;
  }
}
const favShare = (x: number[]) => x[0] / Math.max(1, x[1]);
console.log(`Their favourite submission (${favourites.n} fighters with one, rear-naked chokes aside): ${(100 * favShare(favourites.own)).toFixed(1)}% of the ${favourites.own[1]} they get here, ${(100 * favShare(favourites.rest)).toFixed(1)}% of ${favourites.rest[1]} without their record`);
// The quick run counts about 420, where a share swings by two points: it only says when they come less often.
expect(favShare(favourites.own) > (quick ? 0.9 : 1.2) * favShare(favourites.rest), "their own submissions don't come more often");

// ---------- the world's UFC against the real one ----------

const koKind = (t: string) => (/retire|corner/.test(t) ? "corner" : /doctor|^cut$/.test(t) ? "doctor" : /injury|broken/.test(t) ? "injury" : /slam/.test(t) ? "slam" : /leg kick|calf/.test(t) ? "leg kicks" : /knees? to (the )?body/.test(t) ? "body" : /to the body|body (punch|shot|kick)/.test(t) ? "body"
  : /(fly|jump|switch).*knee/.test(t) ? "knee" : /spinning|wheel kick|hook kick|back ?fist/.test(t) ? "spinning" : /head kick|front kick|^kick/.test(t) ? "head kick" : /^knee|knees? and|and knees?/.test(t) ? "knee" : /elbow/.test(t) ? "elbow" : "punch");
type Mix = { n: number; KO: number; SUB: number; DEC: number; ko: Record<string, number>; sub: Record<string, number> };
const blank = (): Mix => ({ n: 0, KO: 0, SUB: 0, DEC: 0, ko: {}, sub: {} });
const add = (m: Mix, method: string, detail: string) => {
  m.n++;
  if (method === "SUB") { m.SUB++; const k = subKind(detail); m.sub[k] = (m.sub[k] ?? 0) + 1; }
  else if (method === "KO") { m.KO++; const k = koKind(detail.toLowerCase()); m.ko[k] = (m.ko[k] ?? 0) + 1; }
  else if (method === "DEC") m.DEC++;
};
const real = blank();
for (const x of Object.values(history)) for (const r of x.h) {
  const [res, , m, ev, date] = r.map(String);
  if (res !== "W" || date < "2014" || !/^UFC/.test(ev)) continue;
  const d = /\(([^)]*)\)/.exec(m)?.[1] ?? "";
  add(real, /^(technical )?submission/i.test(m) ? "SUB" : /^T?KO/i.test(m) ? "KO" : /decision/i.test(m) ? "DEC" : "", d);
}
const here = blank();
const verd: Record<string, number> = { unanimous: 0, split: 0, majority: 0, draw: 0 };
/** The five-round fights: title fights and main events, which end otherwise than the rest of a card (engine/sim.ts LONG). */
const long = { n: 0, KO: 0, SUB: 0, DEC: 0, first: 0, corner: 0 };
/** What the first year did to the overall of the big promotions' fighters, by their age when it began (section six). */
const aged = new Map<number, number[]>();
const top = (f: Fighter) => f.status === "active" && !f.ctrl && (f.promo === "ufc" || f.promo === "pfl" || f.promo === "one");
const playOut = (seeds: number[]) => seeds.forEach((seed) => {
  const x = worldOf(seed);
  const was = new Map(Object.values(x.fighters).filter(top).map((f) => [f.id, { o: ovrOf(f.attrs), age: Math.floor(ageAt(f.birth, x.day)) }]));
  for (let d = 0; d < (quick ? 365 : 730); d++) {
    advanceDay(x);
    if (d !== 364) continue;
    for (const [id, p] of was) {
      const f = x.fighters[id];
      if (f.status === "active") aged.set(p.age, [...(aged.get(p.age) ?? []), ovrOf(f.attrs) - p.o]);
    }
  }
  for (const b of Object.values(x.bouts)) {
    if (b.status !== "done" || !b.res || b.promo !== "ufc") continue;
    const m = b.res.method;
    add(here, m === "TKO" ? "KO" : m, b.res.detail);
    if (b.rounds === 5 && /^(T?KO|SUB|DEC|DRAW)$/.test(m)) {
      const how = m === "TKO" ? "KO" : m === "DRAW" ? "DEC" : (m as "KO" | "SUB" | "DEC");
      long.n++;
      long[how]++;
      if (how !== "DEC" && b.res.round === 1) long.first++;
      if (how === "KO" && koKind(b.res.detail.toLowerCase()) === "corner") long.corner++;
    }
    if (b.rounds === 3 && (m === "DEC" || m === "DRAW")) verd[m === "DRAW" ? "draw" : b.res.verdict ?? "unanimous"]++;
  }
});
const pc = (v: number, n: number) => (100 * v) / Math.max(1, n);
/** Every line: what it is, the real share, the share here and how far apart they may be; a heading has no shares. */
const lines = (): [string, number?, number?, number?][] => {
  const dn = Object.values(verd).reduce((a, v) => a + v, 0);
  return [
    ["by knockout", pc(real.KO, real.n), pc(here.KO, here.n), 4],
    ["by submission", pc(real.SUB, real.n), pc(here.SUB, here.n), 3],
    ["by decision", pc(real.DEC, real.n), pc(here.DEC, here.n), 5],
    [`of the knockouts (${here.KO})`],
    ...["punch", "elbow", "head kick", "knee", "body", "spinning", "leg kicks", "doctor", "corner", "injury", "slam"].map((k): [string, number, number, number] => [`  ${k}`, pc(real.ko[k] ?? 0, real.KO), pc(here.ko[k] ?? 0, here.KO), k === "punch" ? 6 : 3]),
    [`of the submissions (${here.SUB})`],
    ...["rnc", "guillotine", "armTriangle", "armbar", "darce", "anaconda", "triangle", "other"].map((k): [string, number, number, number] => [`  ${k}`, pc(real.sub[k] ?? 0, real.SUB), pc(here.sub[k] ?? 0, here.SUB), k === "rnc" ? 6 : k === "other" ? 5 : 4]),
    [`of the three-round decisions (${dn}; real: 2,189 since 2018)`],
    ...([["unanimous", 78.3], ["split", 18.5], ["majority", 1.6], ["draw", 1.6]] as const).map(([k, v]): [string, number, number, number] => [`  ${k}`, v, pc(verd[k], dn), k === "unanimous" || k === "split" ? 4 : 1.5]),
    // The real ones, counted in history.json: 192 title fights and 235 other main events over five rounds.
    [`of the five-round fights (${long.n}; real: 427 since 2012)`],
    ...([["by knockout", 41.5, long.KO, 7], ["by submission", 15.2, long.SUB, 6], ["by decision", 43.3, long.DEC, 7], ["over in the first round", 17.8, long.first, 6], ["stopped by the corner", 1.1, long.corner, 2.5]] as const).map(([k, v, x, room]): [string, number, number, number] => [`  ${k}`, v, pc(x, long.n), room]),
  ];
};
const off = ([, a, b, room]: [string, number?, number?, number?]) => a !== undefined && Math.abs(a - b!) > room! * (quick ? 2 : 1);
playOut(quick ? [1234] : [1234, 777, 2024]);
// Three worlds hold about 560 submissions, where a share of a third swings by two points either way: a
// line that misses is judged again on all of nine worlds, so luck passes and a real fault doesn't.
// The quick check's one world (about 230 three-round decisions, a share swinging by three points)
// is judged again on three.
const short = lines().filter(off).map(([k]) => k.trim());
if (short.length) {
  console.log(`\nOver ${quick ? "one world" : "three worlds"} ${short.join(", ")} missed; ${quick ? "two" : "six"} more settle it`);
  playOut(quick ? [777, 2024] : [31, 808, 4096, 62, 919, 5150]);
}
console.log(`\nHow the UFC's fights end: ${real.n} real wins since 2014, ${here.n} fights in this world's UFC`);
for (const l of lines()) {
  const [k, a, b] = l;
  console.log(a === undefined ? `  ${k}` : `  ${k.padEnd(27)} ${a.toFixed(1).padStart(6)}%       ${b!.toFixed(1).padStart(6)}%`);
  expect(!off(l), `${k.trim()}: ${b?.toFixed(1)}% here, ${a?.toFixed(1)}% in reality`);
}

// ---------- a new world's first month ----------

// The real fighters' losing runs, layoffs and ages are the real ones on the day a world begins, and
// its first of the month comes the next day: nobody real retires or is let go before a full month
// has been played. Before, about fifty did, each world, on its second day.
for (const seed of quick ? [1234] : [1234, 42, 2026]) {
  const v = worldOf(seed);
  const there = Object.values(v.fighters).filter((f) => f.real && f.status === "active").map((f) => ({ f, promo: f.promo }));
  do advanceDay(v);
  while (!isFirstOfMonth(v.day) && v.day - v.start < 28);
  const gone = there.filter(({ f, promo }) => f.status !== "active" || (promo && !f.promo)).map(({ f }) => fullName(f));
  console.log(`\nWorld ${seed} on ${fmtDate(v.day, { year: true })}, ${v.day - v.start} day${v.day - v.start === 1 ? "" : "s"} in: ${there.length - gone.length} of its ${there.length} real fighters still there`);
  expect(!gone.length, `${gone.length} real fighters retired or let go in world ${seed} by ${fmtDate(v.day, { year: true })}: ${gone.slice(0, 6).join(", ")}${gone.length > 6 ? ` and ${gone.length - 6} more` : ""}`);
}

// ---------- the prime holds to about 32 ----------

// The top lightweights of the last decade won 72% of their fights from 30 to 32 and 71% from 32 to 34,
// then 49% from 34 (Poirier, Oliveira, Makhachev, Gaethje, Dariush... in public/data/history.json). An
// ordinary fighter is at their best from the end of the twenties to about 32 at every weight from
// flyweight to welterweight, a little longer for the heavier men and the women, and fades after it;
// the growing before it is as it was. Real fighters' primes run to 32 or later (the snapshot's own
// peak ages, Poirier's 24.4 among them, mean nothing), and none in the real rankings at 31 or more
// is an early burner (one the world ranks only to fill a short list, Jamahal Hill at 35, may be). In
// the worlds played above, the fighters of 29 to 31 gain a little in a year and those of 35 to 37 lose
// a lot (before the prime held, those of 29 to 31 lost about half a point).
{
  const typical = (div: DivisionId) => ({ id: `typical:${div}`, div, real: true, ctrl: false, dmg: 0, hid: { peak: 29.3, aging: "normal", lon: 0, pot: 70 } }) as unknown as Fighter;
  const divs: DivisionId[] = ["FLY", "BW", "FW", "LW", "WW", "MW", "LHW", "HW", "WSW", "WFLY", "WBW"];
  console.log(`\nAn ordinary fighter's fade starts at ${divs.map((d) => `${d} ${fadeStart(typical(d)).toFixed(1)}`).join(", ")}`);
  for (const d of divs) {
    const at = fadeStart(typical(d));
    const latest = d === "MW" || d === "LHW" || d === "HW" ? 34 : 33;
    expect(at >= 31.5 && at <= latest, `an ordinary ${d} starts to fade at ${at.toFixed(1)} (31.5 to ${latest})`);
  }
  expect(fadeStart(typical("HW")) > fadeStart(typical("LW")), "an ordinary heavyweight fades no later than a lightweight");
  const grown = growthPeak(typical("LW"));
  expect(Math.abs(grown - 29.9) < 0.01, `an ordinary lightweight's growing is done at ${grown.toFixed(2)}, not 29.9 as before`);
  const curve = divisionCurve("LW");
  const v = (a: number) => curve.find((p) => p.age === a)?.v ?? NaN;
  console.log(`An ordinary lightweight's curve (peak 100): ${[30, 32, 34, 36, 38, 40].map((a) => `${a} ${v(a).toFixed(1)}`).join(", ")}`);
  expect(v(32) >= 99.5 && v(36) < 95 && v(40) < 85, `an ordinary lightweight's curve is ${v(32).toFixed(1)} at 32, ${v(36).toFixed(1)} at 36 and ${v(40).toFixed(1)} at 40`);

  const x = worldOf(1234);
  const named = ["Dustin Poirier", "Benoît Saint Denis", "Paddy Pimblett", "Charles Oliveira", "Max Holloway"];
  const primes = named.map((n) => ({ n, f: Object.values(x.fighters).find((f) => `${f.first} ${f.surname}` === n) }));
  console.log(`Real lightweights' primes: ${primes.map(({ n, f }) => (f ? `${n} ${primeWindow(f).join(" to ")}` : `${n} missing`)).join(", ")}`);
  for (const { n, f } of primes) expect(!!f && primeWindow(f)[1] >= 32, `${n}'s prime ends at ${f ? primeWindow(f)[1] : "?"}`);
  const realRank = rosterContext(roster).rankOf;
  const burners = Object.values(x.fighters).filter((f) => f.real && f.status === "active" && f.hid.aging === "early" && realRank(f.id) !== null && ageAt(f.birth, x.day) >= 31);
  expect(!burners.length, `${burners.length} real fighters in the real rankings at 31 or more are early burners: ${burners.slice(0, 5).map(fullName).join(", ")}`);

  const change = (from: number, to: number) => {
    const xs: number[] = [];
    for (let a = from; a <= to; a++) xs.push(...(aged.get(a) ?? []));
    return { m: mean(xs), n: xs.length };
  };
  const hold = change(29, 31), fade = change(35, 37);
  console.log(`A year in the worlds above: aged 29 to 31, ${hold.m >= 0 ? "+" : ""}${hold.m.toFixed(2)} overall (${hold.n} fighters); 35 to 37, ${fade.m.toFixed(2)} (${fade.n})`);
  expect(hold.m > 0, `fighters of 29 to 31 lost ${(-hold.m).toFixed(2)} overall in a year: the prime should hold`);
  expect(fade.m < -1.5, `fighters of 35 to 37 lost only ${(-fade.m).toFixed(2)} overall in a year: the fade should be under way`);
}

console.log(`\n${bad ? `${bad} things wrong` : "The real fighters: ok"} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
if (bad) process.exit(1);
