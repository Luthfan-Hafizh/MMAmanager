// The quick model's world check (roadmap item 50): five years of the same world with the quick
// model for far-off fights and with the full engine everywhere, on two seeds, so the gap between
// the two models can be read against the gap between two seeds (the noise). Champions' ages,
// records, finish rates by level, the UFC's roster and its newcomers, and the time it took.
//   npm run check:quick -- --world   (several minutes)

import rosterJson from "../public/data/roster.json";
import { createWorld } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import { advance, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { autoAnswer } from "../src/career/actions";
import { setQuick } from "../src/world/faroff";
import { PROMOTIONS } from "../src/data/promotions";
import { ageAt } from "../src/core/time";
import type { World } from "../src/model/types";

const roster = rosterJson as unknown as RosterFile;
const YEARS = 5;

interface Numbers {
  secs: number;
  champAge: number;
  ufcRoster: number;
  ufcNew: number;
  ufcWins: number;
  ufcLosses: number;
  ufcUnbeaten: number;
  regWins: number;
  regLosses: number;
  /** Knockouts, submissions, decisions, % by level. */
  levels: Record<string, [number, number, number, number]>;
}

function run(seed: number, quick: boolean): Numbers {
  setQuick(quick);
  const w: World = createWorld(roster, {
    name: "Quick world",
    seed,
    mode: "fighter",
    difficulty: "normal",
    created: { first: "Quick", surname: "World", sex: "M", country: "US", div: "LW", age: 21, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "phenom", start: "debut" } as never,
  } as never);
  const start = w.day;
  const inUfc = new Set(Object.values(w.fighters).filter((f) => f.promo === "ufc").map((f) => f.id));
  const t0 = Date.now();
  const ages: number[] = [];
  let guard = 0;
  let nextYear = start + 365;
  while (w.day < start + 365 * YEARS && guard++ < 20000) {
    const r = advance(w, 7);
    if (r.stop?.kind === "decision") autoAnswer(w);
    const ev = fightNight(w);
    if (ev) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
    if (r.stop?.kind === "retired") break;
    if (w.day >= nextYear) {
      nextYear += 365;
      for (const id of Object.values(w.promos.ufc.champs)) if (id && w.fighters[id]) ages.push(ageAt(w.fighters[id].birth, w.day));
    }
  }
  const secs = (Date.now() - t0) / 1000;
  const levels: Numbers["levels"] = {};
  for (const b of Object.values(w.bouts)) {
    if (b.status !== "done" || !b.res || b.day < start) continue;
    const tier = PROMOTIONS[b.promo].tier;
    const lv = tier === "amateur" ? "amateur" : tier === "local" || tier === "regional" ? "regional" : tier === "major" ? "UFC" : "league";
    const c = (levels[lv] ??= [0, 0, 0, 0]);
    const m = b.res.method;
    c[3]++;
    if (m === "KO" || m === "TKO") c[0]++;
    else if (m === "SUB") c[1]++;
    else if (m === "DEC") c[2]++;
  }
  const ufc = Object.values(w.fighters).filter((f) => f.promo === "ufc" && f.status === "active");
  const reg = Object.values(w.fighters).filter((f) => f.promo && (PROMOTIONS[f.promo].tier === "regional" || PROMOTIONS[f.promo].tier === "local") && f.status === "active");
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  setQuick(true);
  return {
    secs,
    champAge: mean(ages),
    ufcRoster: ufc.length,
    ufcNew: ufc.filter((f) => !inUfc.has(f.id)).length,
    ufcWins: mean(ufc.map((f) => f.rec.w)),
    ufcLosses: mean(ufc.map((f) => f.rec.l)),
    ufcUnbeaten: mean(ufc.map((f) => (f.rec.l === 0 ? 100 : 0))),
    regWins: mean(reg.map((f) => f.rec.w)),
    regLosses: mean(reg.map((f) => f.rec.l)),
    levels,
  };
}

export function worldCheck(): void {
  const seeds = [1234, 5678];
  const out: Record<string, Numbers> = {};
  for (const seed of seeds)
    for (const quick of [true, false]) {
      const k = `${seed} ${quick ? "quick" : "full "}`;
      out[k] = run(seed, quick);
      console.log(`  ${k}: ${out[k].secs.toFixed(0)} s`);
    }
  const keys = Object.keys(out);
  const row = (name: string, f: (n: Numbers) => number, dp = 1) => console.log(`${name.padEnd(34)} ${keys.map((k) => f(out[k]).toFixed(dp).padStart(10)).join("")}`);
  console.log(`${"".padEnd(34)} ${keys.map((k) => k.padStart(10)).join("")}`);
  row(`Seconds for ${YEARS} years`, (n) => n.secs, 0);
  row("UFC champions' age (year ends)", (n) => n.champAge);
  row("UFC roster", (n) => n.ufcRoster, 0);
  row("UFC fighters new since the start", (n) => n.ufcNew, 0);
  row("UFC record: wins", (n) => n.ufcWins);
  row("UFC record: losses", (n) => n.ufcLosses);
  row("UFC unbeaten %", (n) => n.ufcUnbeaten);
  row("Regional record: wins", (n) => n.regWins);
  row("Regional record: losses", (n) => n.regLosses);
  for (const lv of ["amateur", "regional", "league", "UFC"]) {
    row(`${lv}: fights`, (n) => n.levels[lv]?.[3] ?? 0, 0);
    row(`${lv}: KO/TKO %`, (n) => (100 * (n.levels[lv]?.[0] ?? 0)) / (n.levels[lv]?.[3] || 1));
    row(`${lv}: SUB %`, (n) => (100 * (n.levels[lv]?.[1] ?? 0)) / (n.levels[lv]?.[3] || 1));
    row(`${lv}: DEC %`, (n) => (100 * (n.levels[lv]?.[2] ?? 0)) / (n.levels[lv]?.[3] || 1));
  }
}
