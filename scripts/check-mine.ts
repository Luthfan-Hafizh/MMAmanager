// Your own fights must end the way everybody else's do. A career's fighter once learned three times
// the techniques anyone else knew and grew only the half of the game a normal week trains, and the
// fights that made ended early: 27% went to a decision where the same fights between others go 50%.
//
// Careers are played (no choices made: the coach's weeks and plans), and every professional fight in
// them is fought again and again: as it was, and with somebody else of the same level, weight and
// background in the player's place. The two must end about the same way: a heavyweight's fights early, a women's
// flyweight's on the cards, and neither earlier for being yours. Careers that take over a real
// fighter are held against that same fighter left alone: no plan, no camp, the same opponents.
//
//   node scripts/run.mjs scripts/check-mine.ts [--quick] [--jobs=N] [--careers=N] [--years=N] [--save=file] [--bank=file] [--learn]
// --bank fights the fights kept by --save again, without the careers. --learn first brings everybody
// but the player up to what they know today: what a career made before that learns to expect.

import { readFileSync, writeFileSync } from "node:fs";
import { createWorld } from "../src/world/create";
import { advance, boutRng, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { autoAnswer } from "../src/career/actions";
import { fightInputFor } from "../src/world/results";
import { PROMOTIONS } from "../src/data/promotions";
import { ATTRS, ovrOf } from "../src/model/attributes";
import { simulate, type FightInput } from "../src/engine/sim";
import type { Fighter, World } from "../src/model/types";
import { fightStyle } from "../src/world/fightstyle";
import { learnMoves } from "../src/world/knowhow";
import { DIVISIONS } from "../src/data/divisions";
import { USUAL_STYLES } from "../src/data/fightstyles";
import { inThreads, jobsFrom, reply, threadPart } from "./pool";

interface Part { take?: string; seed: number; art: string; div: string; sex: "M" | "F"; height: number; reach: number; start: string; talent: string; years: number }
interface Kept { take?: boolean; year: number; me: "a" | "b"; line: number; inp: FightInput; peers: Fighter[]; tier: string }

const levels = (f: Fighter) => Object.values(f.tech).reduce((s, x) => s! + (x ?? 0), 0)!;
/** The careers: a background, a weight and a body each. */
const WHO: [string, string, "M" | "F", number, number][] = [
  ["boxing", "LW", "M", 70, 72], ["wrestling", "HW", "M", 76, 78], ["bjj", "WW", "M", 72, 74], ["kickboxing", "FW", "M", 69, 71], ["muaythai", "MW", "M", 73, 75],
  ["sambo", "BW", "M", 66, 68], ["judo", "LHW", "M", 74, 76], ["karate", "FLY", "M", 65, 67], ["wrestling", "WFLY", "F", 65, 66], ["mma", "LW", "M", 70, 72],
];
/** And the real ones: a submission hunter, a wrestler, a boxer, a counter-striker, a slugger, a grappler. */
const TAKE = ["ufc-brandon-royval", "ufc-khamzat-chimaev", "ufc-max-holloway", "ufc-sean-omalley", "ufc-justin-gaethje", "ufc-mackenzie-dern"];
const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);

const part = threadPart<Part>();
if (part) reply(run(part));
else {
  const quick = process.argv.includes("--quick");
  const bank = arg("bank");
  const careers = Number(arg("careers") ?? (quick ? 6 : 10));
  const years = Number(arg("years") ?? (quick ? 3 : 4));
  const parts: Part[] = Array.from({ length: careers }, (_, i) => {
    const [art, div, sex, height, reach] = WHO[i % WHO.length];
    return { seed: 700 + i, art, div, sex, height, reach, start: i % 2 ? "debut" : "regional", talent: ["phenom", "prospect", "average"][i % 3], years };
  });
  for (const [i, take] of TAKE.slice(0, Number(arg("taken") ?? (quick ? 3 : 6))).entries()) parts.push({ ...parts[0], seed: 800 + i, take, years: Math.min(years, 3) });
  const all: Kept[] = bank ? JSON.parse(readFileSync(bank, "utf8")) : (await inThreads<Part, Kept[]>(parts, jobsFrom(process.argv))).flat();
  const save = arg("save");
  if (save) writeFileSync(save, JSON.stringify(all));
  const N = Number(arg("n") ?? 24);
  type Tally = [number, number, number, number, number];
  const T: Record<string, Tally> = {};
  const add = (k: string, winner: string | null, method: string, me: string) => {
    const r = (T[k] ??= [0, 0, 0, 0, 0]);
    r[0]++;
    if (winner === me) r[1]++;
    r[method === "SUB" ? 3 : method === "KO" || method === "TKO" ? 2 : 4]++;
  };
  if (process.argv.includes("--learn")) for (const k of all.filter((x) => !x.take)) for (const f of [k.inp[k.me === "a" ? "b" : "a"] as Fighter, ...k.peers]) learnMoves(f);
  for (const [i, k] of all.entries()) {
    const div = (k.inp[k.me] as Fighter).div;
    for (let n = 0; n < N; n++) {
      const seed = 1 + n * 7919 + i * 131;
      const x = simulate({ ...k.inp, seed, log: false });
      const span = k.year < 2 ? "years 1-2" : k.year < 4 ? "years 3-4" : "years 5+";
      const groups = k.take ? ["a real fighter taken over"] : ["all", span, div];
      for (const g of groups) add(`${g}|mine`, x.winner, x.method, k.me);
      const peer = k.peers[n % k.peers.length];
      const y = simulate({ ...k.inp, [k.me]: peer, planA: undefined, planB: undefined, fit: undefined, own: undefined, picks: undefined, fam: undefined, condA: {}, condB: {}, seed, log: false });
      for (const g of groups) add(`${g}|peer`, y.winner, y.method, k.me);
      if (process.argv.includes("--plain") && !k.take) {
        const z = simulate({ ...k.inp, planA: undefined, planB: undefined, fit: undefined, own: undefined, picks: undefined, fam: undefined, condA: {}, condB: {}, seed, log: false });
        add("all|mine, no plan, both fresh", z.winner, z.method, k.me);
      }
    }
  }
  const pc = (t: Tally, i: number) => (100 * t[i]) / t[0];
  const show = (name: string, t: Tally) => console.log(name.padEnd(44), "won", pc(t, 1).toFixed(1).padStart(5), " KO", pc(t, 2).toFixed(1).padStart(5), " SUB", pc(t, 3).toFixed(1).padStart(5), " DEC", pc(t, 4).toFixed(1).padStart(5), ` n=${t[0]}`);
  const line = all.reduce((s, k) => s + k.line, 0) / all.length;
  console.log(`${all.length} fights in ${bank ? "the careers kept" : `${careers} careers`}; the line gave the player ${(100 * line).toFixed(0)}% on average`);
  const divs = Object.keys(DIVISIONS).filter((d) => T[`${d}|mine`]);
  for (const k of Object.keys(T).sort()) if (!divs.includes(k.split("|")[0])) show(k.replace("|", ": ").replace("mine", "the player's").replace("peer", "somebody else in their place"), T[k]);
  console.log("By weight, finishes in a hundred fights (the player's, then somebody else's in the same fights):");
  const fin = (x: Tally) => pc(x, 2) + pc(x, 3);
  for (const d of divs) console.log(`  ${DIVISIONS[d as "LW"].name.padEnd(22)} ${fin(T[`${d}|mine`]).toFixed(0).padStart(3)} and ${fin(T[`${d}|peer`]).toFixed(0).padStart(3)}  (${T[`${d}|mine`][0]} fights)`);
  const made = all.filter((k) => !k.take);
  const M = (k: Kept) => k.inp[k.me] as Fighter, O = (k: Kept) => k.inp[k.me === "a" ? "b" : "a"] as Fighter;
  const mean = (g: (k: Kept) => number, l = made) => l.reduce((s, k) => s + g(k), 0) / l.length;
  for (const [n, l] of [["years 1-2", made.filter((k) => k.year < 2)], ["years 3-4", made.filter((k) => k.year >= 2 && k.year < 4)], ["years 5+", made.filter((k) => k.year >= 4)]] as const) {
    if (!l.length) continue;
    const st = (f: Fighter) => { const s = fightStyle(f); return (s.sm + s.wm + s.gm) / 3; };
    console.log(`${n}: overall ${mean((k) => ovrOf(M(k).attrs), l).toFixed(1)} (opponents ${mean((k) => ovrOf(O(k).attrs), l).toFixed(1)}), technique levels ${mean((k) => levels(M(k)), l).toFixed(1)} (${mean((k) => levels(O(k)), l).toFixed(1)}), mastery ${mean((k) => st(M(k)), l).toFixed(1)} (${mean((k) => st(O(k)), l).toFixed(1)})`);
  }
  const gaps = ATTRS.map((a) => [a, mean((k) => M(k).attrs[a] - k.peers.reduce((s, p) => s + p.attrs[a], 0) / k.peers.length)] as const).sort((a, b) => b[1] - a[1]);
  console.log("against others of the level:", gaps.map(([a, d]) => `${a} ${d >= 0 ? "+" : ""}${d.toFixed(1)}`).join(" "));
  // The check itself: the shares of knockouts, submissions and decisions, next to somebody else's in the same fights.
  let bad = 0;
  const hold = (g: string, what: string, fin: number, dec: number) => {
    const a = T[`${g}|mine`], b = T[`${g}|peer`];
    if (!a || !b) return;
    const off = [2, 3, 4].map((i) => pc(a, i) - pc(b, i));
    const ok = Math.abs(off[0]) <= fin && Math.abs(off[1]) <= fin && Math.abs(off[2]) <= dec;
    if (!ok) bad++;
    const pt = (x: number) => `${x >= 0 ? "+" : ""}${x.toFixed(1)}`;
    console.log(`${ok ? "ok  " : "MISS"} ${what}: KO ${pt(off[0])}, SUB ${pt(off[1])}, DEC ${pt(off[2])} points (at most ${fin}, ${fin} and ${dec})`);
  };
  console.log("");
  // The short version has half the careers, about a hundred fights: more of it is chance.
  const short = process.argv.includes("--quick");
  hold("all", "the player's fights end like everybody else's", short ? 10 : 6, short ? 12 : 8);
  // Fewer fights and one fighter's habits in each: a wider margin.
  hold("a real fighter taken over", "a real fighter's fights end as they would without you", 9, 11);
  if (bad) process.exit(1);
}

function run(o: Part): Kept[] {
  const roster = JSON.parse(readFileSync("public/data/roster.json", "utf8"));
  const w: World = createWorld(roster, { name: "Mine", seed: o.seed, mode: "fighter", difficulty: "normal", ...(o.take ? { takeover: o.take } : {}), created: { first: "Test", surname: "Mine", sex: o.sex, country: "US", div: o.div, age: 21, height: o.height, reach: o.reach, stance: "orthodox", art: o.art, ...USUAL_STYLES[o.art as "boxing"], talent: o.talent, start: o.start } } as never);
  const out: Kept[] = [];
  const from = w.day;
  const end = w.day + o.years * 365;
  for (let g = 0; w.day < end && g < 5000; g++) {
    const r = advance(w, 7);
    if (r.stop?.kind === "decision") autoAnswer(w);
    const ev = fightNight(w);
    if (ev) for (const b of openFightNight(w, ev)) {
      const tier = PROMOTIONS[b.promo].tier;
      if (tier !== "amateur") {
        const inp = fightInputFor(w, b, boutRng(w, b), 1, false);
        const me = w.fighters[b.a].ctrl ? "a" : "b";
        const M = inp[me];
        const at = ovrOf(M.attrs);
        // Four others of the level, the weight and the background: who could have been in there instead.
        // A grappler's fights end like a grappler's: a boxer in their place would say nothing about it.
        const others = Object.values(w.fighters)
          .filter((f) => f.status === "active" && !f.ctrl && !f.amateur && f.sex === M.sex && f.div === M.div && f.id !== b.a && f.id !== b.b)
          .sort((x, y) => Math.abs(ovrOf(x.attrs) - at) - Math.abs(ovrOf(y.attrs) - at));
        const kin = others.filter((f) => f.base === M.base && Math.abs(ovrOf(f.attrs) - at) <= 4).slice(0, 4);
        const peers = o.take ? [M] : kin.length >= 2 ? kin : others.slice(0, 4);
        if (peers.length) out.push(JSON.parse(JSON.stringify({ ...(o.take ? { take: true } : {}), year: (w.day - from) / 365, me, line: b.odds === undefined ? 0.5 : me === "a" ? b.odds : 1 - b.odds, inp, peers, tier })));
      }
      resolvePlayerBout(w, b, quickSim(w, b));
    }
    if (r.stop?.kind === "retired") break;
  }
  return out;
}
