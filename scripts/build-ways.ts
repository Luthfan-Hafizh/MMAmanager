// Fits how every real UFC fighter really fights (src/data/real-ways.json, read by
// src/engine/ways.ts). Each fighter meets the fighters rated around them in their division, in
// three differently seeded worlds at once, and their habits are moved a little after every round
// of fights until the statistics the engine gives them are their official ones: strikes landed
// and absorbed, accuracy and defence, takedowns and takedown defence, submission attempts,
// knockdowns, where the strikes go and where they're thrown. The opponents fight without habits
// meanwhile, as a generated fighter would. `hit` is moved so that they win exactly as often as
// they did before any of this: a fighter's rating still says how good they are, the habits only
// how they go about it. And `stop` and `tap`, `out` and `caught` are moved until their wins and
// their losses come by knockout, by submission and on the cards as often as their own do: in the
// UFC first, and what happened elsewhere read against how much more everyone finishes there. The
// PFL's and KSW's fighters have no official numbers, so only those last five are fitted to them.
//
// Official numbers over few fights say little: they are pulled towards what the fighter's
// attributes give, the more so the fewer the UFC fights behind them. The finishes in a record
// (public/data/history.json) become the fighter's own submissions and blows.
//
//   npm run build:ways            (about ten minutes; run it after a data refresh or an engine change)
//   npm run build:ways -- --test  (a short run that writes nothing)

import { fork } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createWorld } from "../src/world/create";
import { simulate } from "../src/engine/sim";
import { tryWays, WAY_KEYS, type BlowFamily, type WayKey, type WaysRow } from "../src/engine/ways";
import { PROMOTIONS, TIER_RANK } from "../src/data/promotions";
import { ovrOf } from "../src/model/attributes";
import { blowOf, subOf } from "../src/world/finishes";
import type { Fighter, World } from "../src/model/types";

const ROSTER = "public/data/roster.json";
const HISTORY = "public/data/history.json";
const OUT = "src/data/real-ways.json";
/** How far up and down the ratings a fighter's opponents are. */
const NEAR = 8;
const SEEDS = [5, 17, 29];

const KEYS = ["n", "won", "ko", "sub", "dec", "koL", "subL", "decL", "secs", "sigL", "sigA", "absL", "absA", "head", "body", "leg", "dist", "clinch", "ground", "kd", "tdL", "tdA", "tdAbsL", "tdAbsA", "subA"] as const;
type Sum = Record<(typeof KEYS)[number], number>;
const zero = (): Sum => Object.fromEntries(KEYS.map((k) => [k, 0])) as Sum;

function worldOf(seed: number): World {
  return createWorld(JSON.parse(readFileSync(ROSTER, "utf8")), { name: "Ways", seed, mode: "fighter", difficulty: "normal", created: { first: "Same", surname: "Fights", sex: "M", country: "US", div: "LW", age: 21, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "phenom", start: "debut" } } as never);
}

/** The promotions whose real fighters are fitted: enough of them at a weight to meet each other. */
const FITTED = ["ufc", "pfl", "ksw"] as const;
const fitted = (f: Fighter) => !!f.real && (FITTED as readonly (string | null)[]).includes(f.promo) && f.status === "active";

/** Who fights as themselves: neither (the attributes alone), one at a time against the other without habits, or both. */
type Kind = "none" | "one" | "both";

/** One worker: its own world, and the fights it is asked for. */
function worker(seed: number): void {
  const w = worldOf(seed);
  const pairs: [Fighter, Fighter][] = [];
  const byDiv = new Map<string, Fighter[]>();
  for (const f of Object.values(w.fighters)) if (fitted(f)) byDiv.set(`${f.promo}${f.div}`, [...(byDiv.get(`${f.promo}${f.div}`) ?? []), f]);
  for (const list of byDiv.values()) {
    list.sort((a, b) => ovrOf(b.attrs) - ovrOf(a.attrs));
    for (let i = 0; i < list.length; i++) for (let k = 1; k <= NEAR && i + k < list.length; k++) pairs.push([list[i], list[i + k]]);
  }
  // Someone as good as each of them without a habit of their own: the table knows them by their id.
  const plain = new Map([...byDiv.values()].flat().map((f) => [f.id, { ...f, id: "" }]));
  process.on("message", (m: { rows: Record<string, WaysRow>; times: number; seed: number; kind: Kind }) => {
    tryWays(m.rows);
    const sums: Record<string, Sum> = {};
    // The UFC's fights only: the mix that is held against the UFC's.
    const all = { n: 0, ko: 0, sub: 0, dec: 0 };
    let s = (m.seed * 7919 + seed * 104729) >>> 0;
    for (const [x, y] of pairs) for (let t = 0; t < m.times * (m.kind === "one" ? 2 : 1); t++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const flip = (s >>> 16) & 1;
      // Against the plain one, each of the two in turn as themselves.
      const own = m.kind === "both" || (m.kind === "one" && t % 2 === 0);
      const other = m.kind === "both" || (m.kind === "one" && t % 2 === 1);
      const p = own ? x : plain.get(x.id)!;
      const q = other ? y : plain.get(y.id)!;
      const a = flip ? q : p;
      const b = flip ? p : q;
      const o = simulate({ a, b, rounds: 3, roundSec: 300, div: a.div, seed: (s ^ 0x9e3779b9) >>> 0, tier: TIER_RANK[PROMOTIONS[x.promo!].tier] } as never);
      const secs = (o.round - 1) * 300 + o.time;
      const way = o.method === "SUB" ? "sub" : o.method === "DEC" || o.method === "DQ" ? "dec" : "ko";
      if (x.promo === "ufc") {
        all.n++;
        if (o.method === "KO" || o.method === "TKO") all.ko++;
        else if (o.method === "SUB") all.sub++;
        else if (o.method === "DEC") all.dec++;
      }
      for (const i of [0, 1] as const) {
        const id = (i ? b : a).id || (m.kind === "none" ? (i === flip ? x : y).id : "");
        if (!id) continue;
        const z = (sums[id] ??= zero());
        const me = o.stats[i];
        const op = o.stats[1 - i];
        const won = o.winner === (i ? "b" : "a");
        z.n++;
        z.won += won ? 1 : o.winner ? 0 : 0.5;
        if (won) z[way]++;
        else if (o.winner) z[`${way}L`]++;
        z.secs += secs;
        z.sigL += me.sigL; z.sigA += me.sigA; z.absL += op.sigL; z.absA += op.sigA;
        z.head += me.head; z.body += me.body; z.leg += me.leg;
        z.dist += me.dist; z.clinch += me.clinch; z.ground += me.ground;
        z.kd += me.kd; z.tdL += me.tdL; z.tdA += me.tdA; z.tdAbsL += op.tdL; z.tdAbsA += op.tdA; z.subA += me.subA;
      }
    }
    process.send!({ sums, all });
  });
  process.send!({ ready: true });
}

// ---------- the record's finishes ----------

type Row = [string, string, string, string, string, number, string, string?, string?];

const detailOf = (method: string) => (/\(([^)]*)\)/.exec(method)?.[1] ?? "").toLowerCase();

/** What each fighter's wins were finished with, counted (engine/ways.ts weighs them against everyone's). */
function finishes(rows: Record<string, Row[]>): Record<string, WaysRow> {
  const out: Record<string, WaysRow> = {};
  for (const [id, h] of Object.entries(rows)) {
    const s: Record<string, number> = {};
    const k: Partial<Record<BlowFamily, number>> = {};
    for (const r of h) {
      if (r[0] !== "W") continue;
      const d = detailOf(r[2]);
      if (/^(technical )?submission/i.test(r[2])) {
        const x = subOf(d);
        if (x) s[x] = (s[x] ?? 0) + 1;
      } else if (/^T?KO/i.test(r[2])) {
        const x = blowOf(d);
        if (x) k[x] = (k[x] ?? 0) + 1;
      }
    }
    if (Object.keys(s).length || Object.keys(k).length) out[id] = { ...(Object.keys(s).length ? { s } : {}), ...(Object.keys(k).length ? { k } : {}) };
  }
  return out;
}

// ---------- the fit ----------

/** The limits a habit is kept in, in natural logs: past them it would be another sport. */
const LIMIT: Record<WayKey, [number, number]> = {
  vol: [-1.1, 1.1], opp: [-1.1, 1.1], acc: [-0.4, 0.4], def: [-0.4, 0.4], td: [-3, 2.1], tdd: [-1, 0.75], sub: [-3, 2.1], kd: [-1.6, 1.5],
  body: [-1.9, 1.6], leg: [-1.9, 1.6], clinch: [-1.9, 1.6], ground: [-1.9, 1.6], hit: [-0.9, 1.1], stop: [-1.6, 1.4], tap: [-1.6, 1.2], out: [-0.9, 0.8], caught: [-0.9, 0.8],
};
/** The habits that say how the wins and the losses come, for a fighter with a record and no official numbers. */
const ENDINGS: WayKey[] = ["hit", "stop", "tap", "out", "caught"];

interface Target {
  sigL: number; absL: number; acc: number; def: number; td: number; tdDef: number; sub: number; kd: number; body: number; leg: number; clinch: number; ground: number; won: number;
  /** The share of the wins, and of the losses, that come by knockout and by submission. */
  koW: number; subW: number; koL: number; subL: number;
}

const rates = (z: Sum) => {
  const m = z.secs / 60;
  const L = Math.max(1, z.sigL);
  return {
    sigL: z.sigL / m, absL: z.absL / m, acc: z.sigL / Math.max(1, z.sigA), def: 1 - z.absL / Math.max(1, z.absA), td: (z.tdL / m) * 15, tdDef: 1 - (z.tdAbsL + 0.4) / (z.tdAbsA + 1), sub: (z.subA / m) * 15, kd: (z.kd / m) * 15,
    body: z.body / L, leg: z.leg / L, clinch: z.clinch / L, ground: z.ground / L, head: z.head / L, dist: z.dist / L, won: z.won / Math.max(1, z.n),
    koW: z.ko / Math.max(1, z.ko + z.sub + z.dec), subW: z.sub / Math.max(1, z.ko + z.sub + z.dec),
    koL: z.koL / Math.max(1, z.koL + z.subL + z.decL), subL: z.subL / Math.max(1, z.koL + z.subL + z.decL),
  };
};
const logit = (p: number) => Math.log(p / (1 - p));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

async function main(): Promise<void> {
  const test = process.argv.includes("--test");
  const t0 = Date.now();
  const history = (JSON.parse(readFileSync(HISTORY, "utf8")) as { f: Record<string, { h: Row[] }> }).f;
  const rows = Object.fromEntries(Object.entries(history).map(([id, v]) => [id, v.h]));
  const sigs = finishes(rows);
  const w = worldOf(SEEDS[0]);
  const list = Object.values(w.fighters).filter((f) => f.real && f.promo === "ufc" && f.status === "active" && f.official);
  // Everyone whose record says how they win, with official numbers or without.
  const ended = Object.values(w.fighters).filter((f) => fitted(f) && f.rec.koW + f.rec.subW + f.rec.decW >= 3);
  // UFC minutes behind each fighter's numbers, from the record; about ten and a half a fight where it isn't there.
  const ufc = new Map<string, { n: number; min: number }>();
  for (const f of list) {
    const fights = (rows[f.id] ?? []).filter((r) => /^UFC/.test(r[3]) && r[5] && r[6]);
    const n = Math.max(f.prior?.n ?? 0, fights.length);
    const min = fights.reduce((a, r) => { const [mm, ss] = r[6].split(":").map(Number); return a + (r[5] - 1) * 5 + (mm || 0) + (ss || 0) / 60; }, 0);
    ufc.set(f.id, { n, min: fights.length ? (min / fights.length) * n : n * 10.5 });
  }

  const kids = SEEDS.map((s) => fork(process.argv[1], ["worker", String(s)]));
  const answers: ((v: { sums: Record<string, Sum>; all: Record<string, number> }) => void)[] = [];
  await Promise.all(kids.map((k, i) => new Promise<void>((ready) => k.on("message", (m: { ready?: boolean; sums: Record<string, Sum>; all: Record<string, number> }) => (m.ready ? ready() : answers[i](m))))));
  // The finishes stay in place while the habits are fitted around them.
  const table = (ways: Map<string, number[]>): Record<string, WaysRow> => Object.fromEntries([...new Set([...Object.keys(sigs), ...ways.keys()])].sort().map((id) => [id, { ...(ways.has(id) ? { w: ways.get(id) } : {}), ...(sigs[id] ?? {}) }]));
  let round = 0;
  const play = async (ways: Map<string, number[]>, times: number, kind: Kind) => {
    round++;
    const parts = await Promise.all(kids.map((k, i) => new Promise<{ sums: Record<string, Sum>; all: Record<string, number> }>((done) => { answers[i] = done; k.send({ rows: table(ways), times, seed: round, kind }); })));
    const sums: Record<string, Sum> = {};
    const all = { n: 0, ko: 0, sub: 0, dec: 0 };
    for (const p of parts) {
      for (const [id, z] of Object.entries(p.sums)) { const t = (sums[id] ??= zero()); for (const k of KEYS) t[k] += z[k]; }
      for (const k of ["n", "ko", "sub", "dec"] as const) all[k] += p.all[k];
    }
    return { sums, all };
  };
  const mixOf = (a: { n: number; ko: number; sub: number; dec: number }) => `KO ${((100 * a.ko) / a.n).toFixed(1)}%  SUB ${((100 * a.sub) / a.n).toFixed(1)}%  DEC ${((100 * a.dec) / a.n).toFixed(1)}%`;

  // What the attributes and the styles give on their own.
  const base = await play(new Map(), test ? 2 : 14, "none");
  console.log(`${list.length} fighters, ${base.all.n} fights as the attributes have them: ${mixOf(base.all)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);

  // The official numbers on one scale: in a division everything landed is absorbed by someone, so
  // both are brought to their common mean, and accuracy and defence to a hundred between them.
  const groups = new Map<string, Fighter[]>();
  for (const f of list) if ((ufc.get(f.id)?.n ?? 0) >= 3) groups.set(f.div, [...(groups.get(f.div) ?? []), f]);
  const mean = (a: number[]) => a.reduce((x, v) => x + v, 0) / Math.max(1, a.length);
  const scale = new Map<string, { l: number; a: number; acc: number }>();
  for (const [div, fs] of groups) {
    const l = mean(fs.map((f) => f.official!.slpm));
    const a = mean(fs.map((f) => f.official!.sapm));
    const m = (l + a) / 2;
    scale.set(div, { l: m / l, a: m / a, acc: (100 - mean(fs.map((f) => f.official!.acc)) - mean(fs.map((f) => f.official!.def))) / 200 });
  }
  // How each one's wins and losses come. Those in the big shows count as they are; the rest are
  // brought to what they'd be there, since everyone finishes more on the way up; and the engine's
  // own idea of the fighter, brought to the real average, stands in for what a short record can't say.
  type Split = [number, number, number];
  const BIG = /^(UFC|PFL|Bellator|WEC|Strikeforce|Pride|The Ultimate Fighter)/i;
  // KSW's fighters have a stage of their own: their fights there are the ones that count as they are.
  const stage = { ufc: BIG, pfl: BIG, ksw: /^(UFC|PFL|Bellator|KSW)/i };
  const normal = (v: number[]): Split => { const t = v.reduce((a, n) => a + n, 0) || 1; return [v[0] / t, v[1] / t, v[2] / t]; };
  const plus = (a: Split, b: readonly number[]): Split => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const endsOf = (side: "W" | "L") => {
    const ends = new Map<string, Split>();
    const career = (f: Fighter): Split => (side === "W" ? [f.rec.koW, f.rec.subW, f.rec.decW] : [f.rec.koL, f.rec.subL, f.rec.decL]);
    const sim = (z: Sum): Split => (side === "W" ? [z.ko, z.sub, z.dec] : [z.koL, z.subL, z.decL]);
    for (const promo of FITTED) {
      const fs = ended.filter((f) => f.promo === promo && base.sums[f.id]);
      const big = new Map<string, Split>();
      const small = new Map<string, Split>();
      for (const f of fs) {
        const t: Split = [0, 0, 0];
        for (const r of rows[f.id] ?? []) if (r[0] === side && stage[promo].test(String(r[3]))) t[/^T?KO/i.test(r[2]) ? 0 : /submission/i.test(r[2]) ? 1 : 2]++;
        big.set(f.id, t);
        const c = career(f);
        small.set(f.id, [Math.max(0, c[0] - t[0]), Math.max(0, c[1] - t[1]), Math.max(0, c[2] - t[2])]);
      }
      const sum = (m: Iterable<Split>) => [...m].reduce((a, v) => plus(a, v), [0, 0, 0] as Split);
      const top = normal(sum(big.values()));
      const way = normal(sum(small.values()));
      const here = normal(sum(fs.map((f) => sim(base.sums[f.id]))));
      for (const f of fs) {
        const b = big.get(f.id)!, s = small.get(f.id)!, z = base.sums[f.id];
        const elsewhere = normal(normal(plus(s, way.map((v) => 3 * v))).map((v, i) => (v * top[i]) / way[i]));
        const engine = normal(sim(z).map((v, i) => ((v + 0.5) * top[i]) / here[i]));
        const n = b[0] + b[1] + b[2];
        ends.set(f.id, normal(plus(b, elsewhere.map((v, i) => 4 * (0.5 * v + 0.5 * engine[i]))).map((v) => v / (n + 4))));
      }
      const pct = (v: number[]) => v.map((x) => (100 * x).toFixed(1)).join("/");
      console.log(`${promo.toUpperCase()}: ${fs.length} records. ${side === "W" ? "Wins" : "Losses"} by knockout, submission and decision: ${pct(top)} in the big shows, ${pct(way)} elsewhere, ${pct(here)} in the engine, ${pct(normal(sum(fs.map((f) => ends.get(f.id)!))))} aimed at`);
    }
    return ends;
  };
  const winsBy = endsOf("W");
  const lossesBy = endsOf("L");

  const targets = new Map<string, Target>();
  /** Fighters without official numbers: their finishes are all there is to fit. */
  const few = new Set<string>();
  for (const f of list) {
    const u = ufc.get(f.id)!;
    const z = base.sums[f.id];
    if (!u.n || !z) continue;
    const o = f.official!;
    const b = rates(z);
    const k = scale.get(f.div) ?? { l: 1, a: 1, acc: 0 };
    const mix = (own: number, was: number, c: number) => (u.n * own + c * was) / (u.n + c);
    const share = (own: number | undefined, was: number) => (own === undefined ? was : mix(own / 100, was, 2));
    // A rare thing over a short time: three ordinary ones mixed in.
    const rare = (own: number, was: number, c: number) => { const t = u.min / 15; return (own * t + c) / (t + c / Math.max(0.05, was)); };
    targets.set(f.id, {
      sigL: mix(Math.max(0.3, o.slpm * k.l), b.sigL, 1.5), absL: mix(Math.max(0.3, o.sapm * k.a), b.absL, 1.5),
      acc: mix(clamp(o.acc / 100 + k.acc, 0.2, 0.75), b.acc, 2), def: mix(clamp(o.def / 100 + k.acc, 0.25, 0.8), b.def, 2),
      td: rare(o.td, b.td, 2), tdDef: mix(clamp(o.tdDef / 100, 0, 1), b.tdDef, 5), sub: rare(o.sub, b.sub, 1.5), kd: rare(o.kd, b.kd, 1.5),
      body: share(o.body, b.body), leg: share(o.leg, b.leg), clinch: share(o.clinch, b.clinch), ground: share(o.ground, b.ground),
      won: clamp(b.won, 0.04, 0.96),
      koW: winsBy.get(f.id)?.[0] ?? b.koW, subW: winsBy.get(f.id)?.[1] ?? b.subW, koL: lossesBy.get(f.id)?.[0] ?? b.koL, subL: lossesBy.get(f.id)?.[1] ?? b.subL,
    });
  }
  for (const f of ended) {
    const z = base.sums[f.id];
    if (targets.has(f.id) || !z || !winsBy.has(f.id)) continue;
    const b = rates(z);
    targets.set(f.id, { ...b, won: clamp(b.won, 0.04, 0.96), koW: winsBy.get(f.id)![0], subW: winsBy.get(f.id)![1], koL: lossesBy.get(f.id)![0], subL: lossesBy.get(f.id)![1] });
    few.add(f.id);
  }

  const x = new Map<string, number[]>([...targets.keys()].map((id) => [id, WAY_KEYS.map(() => 0)]));
  const avg = new Map<string, number[]>([...targets.keys()].map((id) => [id, WAY_KEYS.map(() => 0)]));
  const rounds = test ? 6 : 40;
  const from = Math.floor(rounds * 0.45);
  const at = Object.fromEntries(WAY_KEYS.map((k, i) => [k, i])) as Record<WayKey, number>;
  const line = (sums: Record<string, Sum>) => {
    const out: string[] = [];
    for (const k of ["sigL", "absL", "acc", "def", "td", "tdDef", "sub", "kd", "body", "leg", "clinch", "ground", "won", "koW", "subW", "koL", "subL"] as const) {
      const t: number[] = [], s: number[] = [];
      for (const [id, g] of targets) { if ((ufc.get(id)?.n ?? 0) < 5 || !sums[id] || few.has(id)) continue; t.push(g[k]); s.push(rates(sums[id])[k]); }
      const mt = mean(t), ms = mean(s);
      const c = mean(t.map((v, i) => (v - mt) * (s[i] - ms)));
      out.push(`${k} ${(c / Math.sqrt(mean(t.map((v) => (v - mt) ** 2)) * mean(s.map((v) => (v - ms) ** 2)))).toFixed(2)}`);
    }
    return out.join("  ");
  };
  /** The averages: the official numbers as they are, what's aimed at, and what the fights gave. */
  const means = (sums: Record<string, Sum>) => {
    const ids = [...targets.keys()].filter((id) => (ufc.get(id)?.n ?? 0) >= 5 && sums[id] && !few.has(id));
    const raw: Partial<Record<keyof Target, (f: Fighter) => number>> = { sigL: (f) => f.official!.slpm, absL: (f) => f.official!.sapm, acc: (f) => f.official!.acc / 100, def: (f) => f.official!.def / 100, td: (f) => f.official!.td, tdDef: (f) => f.official!.tdDef / 100, sub: (f) => f.official!.sub, kd: (f) => f.official!.kd, body: (f) => (f.official!.body ?? 0) / 100, leg: (f) => (f.official!.leg ?? 0) / 100, clinch: (f) => (f.official!.clinch ?? 0) / 100, ground: (f) => (f.official!.ground ?? 0) / 100 };
    return (["sigL", "absL", "acc", "def", "td", "tdDef", "sub", "kd", "body", "leg", "clinch", "ground"] as const).map((k) => `${k} ${mean(ids.map((id) => raw[k]!(byId.get(id)!))).toFixed(2)}/${mean(ids.map((id) => targets.get(id)![k])).toFixed(2)}/${mean(ids.map((id) => rates(sums[id])[k])).toFixed(2)}`).join("  ");
  };
  const byId = new Map(list.map((f) => [f.id, f]));
  /** How their wins and their losses come, in the record and here, for anyone with enough of them: how closely one follows the other. */
  const split = (sums: Record<string, Sum>) => {
    const some = ended.filter((f) => sums[f.id] && f.rec.koW + f.rec.subW + f.rec.decW >= 8 && sums[f.id].won > 3);
    const beaten = ended.filter((f) => sums[f.id] && f.rec.koL + f.rec.subL + f.rec.decL >= 5 && sums[f.id].n - sums[f.id].won > 3);
    const follow = (real: (f: Fighter) => number, sim: (z: Sum) => number, fs = some) => {
      const a = fs.map(real), b = fs.map((f) => sim(sums[f.id]));
      const ma = mean(a), mb = mean(b);
      return mean(a.map((v, i) => (v - ma) * (b[i] - mb))) / Math.sqrt(mean(a.map((v) => (v - ma) ** 2)) * mean(b.map((v) => (v - mb) ** 2)));
    };
    const won = (f: Fighter) => f.rec.koW + f.rec.subW + f.rec.decW;
    return `wins by knockout ${follow((f) => f.rec.koW / won(f), (z) => z.ko / Math.max(1, z.ko + z.sub + z.dec)).toFixed(2)}, by submission ${follow((f) => f.rec.subW / won(f), (z) => z.sub / Math.max(1, z.ko + z.sub + z.dec)).toFixed(2)}`
      + `; losses by knockout ${follow((f) => f.rec.koL / (f.rec.koL + f.rec.subL + f.rec.decL), (z) => z.koL / Math.max(1, z.koL + z.subL + z.decL), beaten).toFixed(2)}, by submission ${follow((f) => f.rec.subL / (f.rec.koL + f.rec.subL + f.rec.decL), (z) => z.subL / Math.max(1, z.koL + z.subL + z.decL), beaten).toFixed(2)}`;
  };
  console.log(`before       ${line(base.sums)}`);
  console.log(`official/aim/now: ${means(base.sums)}`);
  console.log(`their wins follow their records: ${split(base.sums)}`);
  for (let r = 1; r <= rounds; r++) {
    // Everyone against opponents without habits: each fit stands alone, and a real fighter stays
    // level with a generated one of the same rating.
    const got = await play(x, 1, "one");
    const step = r <= 10 ? 0.6 : 0.6 * Math.pow(10 / r, 0.8);
    for (const [id, t] of targets) {
      const z = got.sums[id];
      if (!z) continue;
      const s = rates(z);
      const v = x.get(id)!;
      const lr = (own: number, now: number, floor: number) => clamp(Math.log((own + floor) / (now + floor)), -0.7, 0.7);
      const head = Math.max(0.1, 1 - t.body - t.leg);
      const headNow = Math.max(0.1, 1 - s.body - s.leg);
      const move: Record<WayKey, number> = {
        vol: lr(t.sigL / t.acc, s.sigL / s.acc, 0.2), opp: lr(t.absL / (1 - t.def), s.absL / (1 - s.def), 0.2), acc: lr(t.acc, s.acc, 0), def: lr(1 - t.def, 1 - s.def, 0),
        td: lr(t.td, s.td, 0.08), tdd: lr(1 - t.tdDef, 1 - s.tdDef, 0.05), sub: lr(t.sub, s.sub, 0.06), kd: lr(t.kd, s.kd, 0.08),
        body: lr(t.body / head, s.body / headNow, 0.02), leg: lr(t.leg / head, s.leg / headNow, 0.02), clinch: lr(t.clinch, s.clinch, 0.015), ground: lr(t.ground, s.ground, 0.015),
        hit: clamp((logit(t.won) - logit(clamp(s.won, 0.03, 0.97))) / 3, -0.4, 0.4),
        // A round gives a fighter about twenty-five wins, so four of the right kind are mixed in.
        stop: clamp(Math.log(t.koW / ((z.ko + 4 * t.koW) / (z.ko + z.sub + z.dec + 4))), -0.6, 0.6),
        tap: clamp(Math.log(t.subW / ((z.sub + 4 * t.subW) / (z.ko + z.sub + z.dec + 4))), -0.6, 0.6),
        out: clamp(Math.log(t.koL / ((z.koL + 4 * t.koL) / (z.koL + z.subL + z.decL + 4))), -0.6, 0.6),
        caught: clamp(Math.log(t.subL / ((z.subL + 4 * t.subL) / (z.koL + z.subL + z.decL + 4))), -0.6, 0.6),
      };
      if (few.has(id)) for (const k of WAY_KEYS) if (!ENDINGS.includes(k)) move[k] = 0;
      for (const k of WAY_KEYS) v[at[k]] = clamp(v[at[k]] + step * move[k] * 100, LIMIT[k][0] * 100, LIMIT[k][1] * 100);
      if (r > from) { const a = avg.get(id)!; for (let i = 0; i < a.length; i++) a[i] += v[i] / (rounds - from); }
    }
    if (r % 8 === 0 || r === 1) console.log(`round ${String(r).padStart(2)}     ${line(got.sums)}  | ${mixOf(got.all)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  const final = new Map([...avg].map(([id, v]) => [id, v.map((n) => Math.round(n))]));
  const alone = await play(final, test ? 1 : 4, "one");
  console.log(`one at a time ${line(alone.sums)}  | ${mixOf(alone.all)}`);
  console.log(`official/aim/now: ${means(alone.sums)}`);
  const end = await play(final, test ? 1 : 8, "both");
  console.log(`against each other ${line(end.sums)}  | ${mixOf(end.all)}`);
  const apart = [...targets.keys()].filter((id) => end.sums[id]).map((id) => Math.abs(rates(end.sums[id]).won - targets.get(id)!.won));
  const edge = (id: string) => final.get(id)![at.hit] <= LIMIT.hit[0] * 100 + 3;
  const held = [...targets.keys()].filter((id) => end.sums[id] && edge(id));
  console.log(`${held.length} have as little behind a shot as is allowed, and win ${(100 * mean(held.map((id) => rates(end.sums[id]).won - targets.get(id)!.won))).toFixed(1)} points more often than their rating says`);
  console.log(`they win as often as their ratings say to ${(100 * mean(apart)).toFixed(1)} points (chance alone: about ${(100 * mean([...targets.keys()].filter((id) => end.sums[id]).map((id) => 0.4 * Math.sqrt(1 / end.sums[id].n + 1 / base.sums[id].n)))).toFixed(1)})`);
  console.log(`official/aim/now: ${means(end.sums)}`);
  console.log(`their wins follow their records: ${split(end.sums)}`);
  console.log(`the habits' spread (the middle two thirds): ${WAY_KEYS.map((k, i) => { const v = [...final.values()].map((r) => r[i]).sort((a, b) => a - b); return `${k} ${Math.exp(v[Math.floor(v.length / 6)] / 100).toFixed(2)}-${Math.exp(v[Math.floor((5 * v.length) / 6)] / 100).toFixed(2)}`; }).join("  ")}`);
  for (const k of kids) k.kill();
  if (!test) {
    const f = table(final);
    writeFileSync(OUT, `{"v":1,"f":{\n${Object.entries(f).map(([id, v]) => `${JSON.stringify(id)}:${JSON.stringify(v)}`).join(",\n")}\n}}\n`);
    console.log(`${Object.keys(f).length} fighters written to ${OUT} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
}

if (process.argv[2] === "worker") worker(Number(process.argv[3]));
else void main();
