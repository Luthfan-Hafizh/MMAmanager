// The scouting report, from the data: how an opponent wins and loses (method and
// round, over every fight on record: the real ones before this world and the ones in
// it), what the numbers say on the feet and on the mat (the official UFC career
// statistics or this world's, whichever has seen more of the fighter), whether the
// output fades late (round by round in recent fights), and what a camp would take
// from all of it.

import { EPOCH_UTC, yearOf } from "../core/time";
import type { Fighter, World } from "../model/types";
import { roundsOf } from "./report";
import { fullName } from "./core";
import type { FighterHistory } from "../state/history";
import { plural } from "../core/util";

export interface MethodSplit {
  ko: number;
  sub: number;
  dec: number;
}

export interface ScoutNumbers {
  /** Where the numbers come from, in words: "UFC career, 14 fights" or "this world, 3 fights". */
  source: string;
  slpm: number;
  sapm: number;
  acc: number;
  def: number;
  td15: number;
  tdDef: number;
  /** Not in the official numbers. */
  tdAcc?: number;
  sub15: number;
  /** Seconds of control a fight, this world only. */
  ctrl?: number;
  /** Shares of significant strikes landed, 0..1. */
  head?: number;
  body?: number;
  leg?: number;
  dist?: number;
  clinch?: number;
  ground?: number;
}

export interface ScoutReport {
  wins: MethodSplit;
  losses: MethodSplit;
  /** Finishes won and lost by round (index 0 is round one), over the fights whose round is known. */
  finishedIn: number[];
  stoppedIn: number[];
  /** Fights the rounds were read from. */
  known: number;
  recentLosses: { opp: string; how: string; year: number }[];
  numbers: ScoutNumbers | null;
  /** Significant strikes by round in recent fights that went three rounds or more, and how many fights. */
  byRound: { r: number[]; fights: number } | null;
  /** What a camp takes from it, for the side facing them ("good" is good for that side). */
  notes: { t: string; good: boolean; weight: number }[];
}

const kind = (m: string): keyof MethodSplit | null => (/^(KO|TKO)/i.test(m) ? "ko" : /^Sub/i.test(m) ? "sub" : /^Dec/i.test(m) ? "dec" : null);
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** The scouting report on `f`, for `me` to read. `hist` is the real record before this world, when there is one. */
export function scoutReport(w: World, f: Fighter, me: Fighter | null, hist?: FighterHistory | null): ScoutReport {
  const finishedIn = [0, 0, 0, 0, 0];
  const stoppedIn = [0, 0, 0, 0, 0];
  let known = 0;
  const losses: { opp: string; how: string; day: number; year: number }[] = [];
  // This world's fights.
  for (const id of f.bouts) {
    const b = w.bouts[id];
    if (!b || b.status !== "done" || !b.res) continue;
    const r = b.res;
    const side = b.a === f.id ? "a" : "b";
    const won = r.winner === side;
    const lost = !!r.winner && r.winner !== side;
    const k = kind(r.method === "SUB" ? "Sub" : r.method === "DEC" ? "Dec" : r.method);
    if (!k) continue;
    known++;
    const ri = Math.min(4, Math.max(0, r.round - 1));
    if (won && k !== "dec") finishedIn[ri]++;
    if (lost && k !== "dec") stoppedIn[ri]++;
    if (lost) {
      const o = w.fighters[side === "a" ? b.b : b.a];
      losses.push({ opp: o ? fullName(o) : "?", how: k === "ko" ? "KO/TKO" : k === "sub" ? "submission" : "decision", day: b.day, year: yearOf(b.day) });
    }
  }
  // The real record before this world.
  for (const row of hist?.rows ?? []) {
    const k = kind(row.method);
    if (!k || (row.r !== "W" && row.r !== "L")) continue;
    known++;
    const ri = Math.min(4, Math.max(0, (row.round || 1) - 1));
    if (row.r === "W" && k !== "dec") finishedIn[ri]++;
    if (row.r === "L" && k !== "dec") stoppedIn[ri]++;
    if (row.r === "L") {
      const t = Date.parse(row.date);
      losses.push({ opp: row.opp, how: k === "ko" ? "KO/TKO" : k === "sub" ? "submission" : "decision", day: Number.isFinite(t) ? Math.floor((t - EPOCH_UTC) / 86400000) : -1e6, year: Number(row.date.slice(0, 4)) || 0 });
    }
  }
  losses.sort((a, b) => b.day - a.day || b.year - a.year);
  // The numbers: the official UFC career or this world's, whichever has seen more fights.
  const s = f.stats;
  const o = f.official;
  // The UFC fights behind the official numbers: the real record table counts them best (the
  // snapshot's count is sometimes the whole professional record).
  const inUfc = (hist?.rows ?? []).filter((x) => /^(UFC|The Ultimate Fighter)/.test(x.event) && x.r !== "NC").length;
  const ufcN = inUfc > 0 ? inUfc : f.prior?.promo === "ufc" ? f.prior.n : 0;
  let numbers: ScoutNumbers | null = null;
  const mins = s.secs / 60;
  if (o && ufcN >= Math.max(3, s.fights)) {
    const share = (v?: number) => (v === undefined ? undefined : v / 100);
    numbers = {
      source: `UFC career, ${plural(ufcN, "fight")}`,
      slpm: o.slpm, sapm: o.sapm, acc: o.acc / 100, def: o.def / 100, td15: o.td, tdDef: o.tdDef / 100, sub15: o.sub,
      head: share(o.head), body: share(o.body), leg: share(o.leg), dist: share(o.stand), clinch: share(o.clinch), ground: share(o.ground),
    };
  } else if (s.fights >= 1 && mins >= 3) {
    const landed = s.head + s.body + s.leg || 1;
    const pos = s.dist + s.clinch + s.ground || 1;
    numbers = {
      source: `this world, ${s.fights} fight${s.fights === 1 ? "" : "s"}`,
      slpm: s.sigL / mins, sapm: s.sigAbs / mins, acc: s.sigA ? s.sigL / s.sigA : 0, def: s.sigAbsA ? 1 - s.sigAbs / s.sigAbsA : 0,
      td15: s.tdL / (mins / 15), tdDef: s.tdAbsA ? 1 - s.tdAbs / s.tdAbsA : 1, tdAcc: s.tdA ? s.tdL / s.tdA : undefined, sub15: s.subA / (mins / 15),
      ctrl: s.ctrl / s.fights, head: s.head / landed, body: s.body / landed, leg: s.leg / landed, dist: s.dist / pos, clinch: s.clinch / pos, ground: s.ground / pos,
    };
  }
  // Output by round, from recent fights kept round by round.
  let byRound: ScoutReport["byRound"] = null;
  {
    const sums = [0, 0, 0];
    let n = 0;
    for (const id of [...f.bouts].reverse()) {
      const b = w.bouts[id];
      const rounds = b?.status === "done" ? roundsOf(b.res) : null;
      if (!b || !rounds || rounds.length < 3) continue;
      const i = b.a === f.id ? 0 : 1;
      for (let k = 0; k < 3; k++) sums[k] += rounds[k][i].sigL;
      if (++n >= 6) break;
    }
    if (n >= 2) byRound = { r: sums.map((v) => Math.round((v / n) * 10) / 10), fights: n };
  }
  const wins: MethodSplit = { ko: f.rec.koW, sub: f.rec.subW, dec: f.rec.decW };
  const lossSplit: MethodSplit = { ko: f.rec.koL, sub: f.rec.subL, dec: f.rec.decL };
  // What a camp takes from it.
  const notes: ScoutReport["notes"] = [];
  const he = f.sex === "F" ? "she" : "he";
  const He = f.sex === "F" ? "She" : "He";
  const fin = finishedIn.reduce((a, v) => a + v, 0);
  if (fin >= 3 && finishedIn[0] / fin >= 0.6) notes.push({ t: `${finishedIn[0]} of ${plural(fin, "finish", "finishes")} came in round one: survive the early storm.`, good: false, weight: 3 });
  if (fin >= 3 && (finishedIn[2] + finishedIn[3] + finishedIn[4]) / fin >= 0.5) notes.push({ t: `${He} finishes late (${finishedIn[2] + finishedIn[3] + finishedIn[4]} of ${fin} from round three on): bank the early rounds.`, good: false, weight: 2 });
  const lost = lossSplit.ko + lossSplit.sub + lossSplit.dec;
  if (lossSplit.ko >= 2 && lossSplit.ko >= lost * 0.4) notes.push({ t: `Stopped by strikes ${plural(lossSplit.ko, "time")}: the chin can be tested.`, good: true, weight: 3 + lossSplit.ko * 0.2 });
  if (lossSplit.sub >= 2 && lossSplit.sub >= lost * 0.4) notes.push({ t: `Tapped ${plural(lossSplit.sub, "time")}: the neck and the arms are there in scrambles.`, good: true, weight: 2.5 + lossSplit.sub * 0.2 });
  if (lost === 0 && wins.ko + wins.sub + wins.dec >= 5) notes.push({ t: `Never beaten in ${plural(wins.ko + wins.sub + wins.dec, "fight")}: nobody has found the way yet.`, good: false, weight: 2 });
  if (numbers) {
    const n = numbers;
    if (n.sapm >= 4.5) notes.push({ t: `Absorbs ${n.sapm.toFixed(1)} significant strikes a minute: volume will land.`, good: true, weight: 2.5 + (n.sapm - 4.5) });
    if (n.def >= 0.6) notes.push({ t: `Avoids ${pct(n.def)} of the strikes thrown: set the shots up, don't head-hunt.`, good: false, weight: 2 + (n.def - 0.6) * 10 });
    if (n.slpm >= 5.5) notes.push({ t: `Lands ${n.slpm.toFixed(1)} strikes a minute: ${he} will out-work a slow starter.`, good: false, weight: 2 + (n.slpm - 5.5) });
    if (n.tdDef >= 0.8 && (me ? me.attrs.takedowns >= 12 : true)) notes.push({ t: `Stops ${pct(n.tdDef)} of takedowns: strike first, shoot when ${he}'s busy defending.`, good: false, weight: 2.2 });
    if (n.tdDef <= 0.55 && (n.td15 > 0 || f.stats.tdAbsA > 0 || f.official)) notes.push({ t: `Takedown defence ${pct(n.tdDef)}: the shot is there.`, good: true, weight: 2.6 });
    if (n.td15 >= 2.5) notes.push({ t: `${n.td15.toFixed(1)} takedowns every 15 minutes: expect wrestling; the sprawl and getting up decide it.`, good: false, weight: 2.4 + (n.td15 - 2.5) * 0.3 });
    if (n.sub15 >= 1) notes.push({ t: `${n.sub15.toFixed(1)} submission attempts every 15 minutes: careful in the scrambles.`, good: false, weight: 2 + n.sub15 * 0.3 });
    if ((n.clinch ?? 0) >= 0.2) notes.push({ t: `${pct(n.clinch!)} of ${f.sex === "F" ? "her" : "his"} strikes land in the clinch: break fast and stay off the fence.`, good: false, weight: 1.8 });
    if ((n.leg ?? 0) >= 0.22) notes.push({ t: `${pct(n.leg!)} of ${f.sex === "F" ? "her" : "his"} strikes go to the legs: check the kicks.`, good: false, weight: 1.6 });
  }
  if (byRound && byRound.r[0] > 4) {
    const drop = 1 - byRound.r[2] / byRound.r[0];
    if (drop >= 0.25) notes.push({ t: `Output drops ${pct(drop)} by round three in recent fights: push the pace late.`, good: true, weight: 2.4 + drop * 2 });
    else if (drop <= -0.2) notes.push({ t: `Gets busier as the fight goes on (+${pct(-drop)} by round three): don't fade with ${f.sex === "F" ? "her" : "him"}.`, good: false, weight: 1.8 });
  }
  notes.sort((a, b) => b.weight - a.weight);
  return {
    wins,
    losses: lossSplit,
    finishedIn,
    stoppedIn,
    known,
    recentLosses: losses.slice(0, 3).map((x) => ({ opp: x.opp, how: x.how, year: x.year })),
    numbers,
    byRound,
    notes: notes.slice(0, 5).map((x) => ({ ...x, t: x.t.replace(/^./, (c) => c.toUpperCase()) })),
  };
}
