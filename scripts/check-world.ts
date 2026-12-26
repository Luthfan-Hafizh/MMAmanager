// Play the world headlessly with a player career and check it stays healthy.
//   npm run check:world            (three years)
//   npm run check:world -- --quick (one year)
import { readFileSync } from "node:fs";
import rosterJson from "../public/data/roster.json";
import { addControlled, createWorld, repair } from "../src/world/create";
import cardsJson from "../src/data/real-cards.json";
import { REAL_REGIONAL, type RosterFile } from "../src/world/real";
import { advance, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { autoAnswer } from "../src/career/actions";
import { fullName, recordText } from "../src/world/core";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../src/data/promotions";
import { DIVISIONS } from "../src/data/divisions";
import { ovrOf } from "../src/model/attributes";
import { ageAt, dayOf, fmtDate, nextDow, ymd } from "../src/core/time";
import type { World } from "../src/model/types";
import { isBeltFight } from "../src/world/belts";
import { simulate } from "../src/engine/sim";
import { Rng } from "../src/core/rng";
import { packNow, unpack } from "../src/state/codec";
import { heldByRtu } from "../src/world/roadtoufc";
import { HOF_LEGACY, HOF_WAIT, legacyParts } from "../src/world/legacy";
import { isFinish } from "../src/engine/sim";
import { COUNTRIES } from "../src/data/countries";
import { ONE_SERIES, SERIES_ORDER, type SeriesId } from "../src/data/series";
import { makeName, NAME_POOLS } from "../src/data/names";

const quick = process.argv.includes("--quick");
const years = quick ? 1 : Number(process.argv.find((a: string) => /^\d+$/.test(a)) ?? 3);
const mode = process.argv.includes("--manager") ? "manager" : "fighter";
const roster = rosterJson as unknown as RosterFile;
const t0 = Date.now();
const w: World = createWorld(roster, {
  name: "Check",
  seed: 1234,
  mode,
  difficulty: "normal",
  created: mode === "fighter" ? { first: "Test", surname: "Fighter", sex: "M", country: "US", div: "LW", age: 21, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "phenom", start: "debut" } : undefined,
  agency: "Check Agency",
});
if (mode === "manager") {
  const pool = Object.values(w.fighters).filter((f) => f.promo && PROMOTIONS[f.promo].tier === "regional" && f.hid.pot > 75).slice(0, 3);
  // Signed the way the game signs a client: what a real one has won already is credited with it.
  for (const f of pool) addControlled(w, f);
}
console.log(`World created in ${Date.now() - t0} ms: ${Object.keys(w.fighters).length} fighters, ${Object.keys(w.events).length} events scheduled, ${(JSON.stringify(w).length / 1e6).toFixed(2)} MB`);

const errors: string[] = [];
const ufcStart = Object.values(w.fighters).filter((f) => f.promo === "ufc" && f.status === "active").length;

// Every country names its people from its own list (data/names.ts): no name in it twice, and no
// surname that keeps coming back. Saragih used to be one Indonesian, or Malaysian, in twenty-five.
{
  const twice = (l: string[]) => l.filter((x, i) => l.indexOf(x) !== i);
  for (const [id, mix] of Object.entries(NAME_POOLS))
    for (const [, p] of mix) {
      const d = [...twice(p.m), ...twice(p.f), ...(id === "korean" || id === "vietnamese" ? [] : twice(p.l))];
      if (d.length) errors.push(`names: ${id} has ${d.slice(0, 4).join(", ")} twice`);
    }
  let worst = "";
  let most = 0;
  for (const c of Object.values(COUNTRIES)) {
    for (const id of [c.culture, ...(c.alt ? [c.alt[0]] : [])]) if (!NAME_POOLS[id]) errors.push(`names: ${c.name} has no list "${id}"`);
    const r = new Rng(`names:${c.code}`);
    const n = new Map<string, number>();
    for (let i = 0; i < 1500; i++) {
      const { first, last } = makeName(r, c.alt && r.chance(c.alt[1]) ? c.alt[0] : c.culture, i % 5 ? "M" : "F");
      if (!first || !last) errors.push(`names: ${c.name} made "${first} ${last}"`);
      n.set(last, (n.get(last) ?? 0) + 1);
    }
    const [top, k] = [...n].sort((a, b) => b[1] - a[1])[0];
    const share = k / 1500;
    // Kim and Nguyen really are that common.
    if (share > (c.code === "KR" || c.code === "VN" ? 0.12 : 0.065)) errors.push(`names: ${top} is ${(100 * share).toFixed(1)}% of ${c.name}`);
    if (c.code !== "KR" && c.code !== "VN" && share > most) [most, worst] = [share, `${top}, ${(100 * share).toFixed(1)}% of ${c.name}`];
  }
  const seen = new Map<string, string>();
  let same = 0;
  for (const f of Object.values(w.fighters)) {
    if (f.status !== "active") continue;
    const n = `${f.first} ${f.surname}`;
    if (seen.has(n) && !(f.real && w.fighters[seen.get(n)!]?.real)) same++;
    seen.set(n, f.id);
  }
  if (same) errors.push(`names: ${same} made-up fighters share a full name with another`);
  console.log(`Names: ${Object.keys(NAME_POOLS).length} lists for ${Object.keys(COUNTRIES).length} countries; the most common surname is ${worst}`);
}

// The regional promotions with real names start as they really are: the real champions and
// interim champions hold the belts, the belts nobody holds are empty, the rankings open in the
// real order, the real cards ahead are booked, and nobody is on two promotions' lists.
{
  const who = (id: string | null | undefined) => (id ? (w.fighters[id] ? `${w.fighters[id].first} ${w.fighters[id].surname}` : id) : "nobody");
  const seat = new Map<string, string>();
  let belts = 0;
  let placed = 0;
  for (const p of REAL_REGIONAL) {
    const src = roster.regional?.[p];
    if (!src) continue;
    const ps = w.promos[p];
    const take = (id: string, at: string) => {
      if (seat.has(id)) errors.push(`${who(id)} is ${at} and ${seat.get(id)}`);
      seat.set(id, at);
      if (w.fighters[id]?.promo !== p) errors.push(`${who(id)}, ${at}, starts in ${w.fighters[id]?.promo ?? "no promotion"}`);
    };
    for (const [d, id] of Object.entries(src.champs)) {
      const div = d as keyof typeof ps.champs;
      take(id!, `${p} ${d} champion`);
      belts++;
      if (ps.champs[div] !== id) errors.push(`${p} ${d}: ${who(ps.champs[div])} starts as champion, really ${who(id)}`);
    }
    for (const [d, id] of Object.entries(src.interim)) {
      const div = d as keyof typeof ps.champs;
      take(id!, `${p} ${d} interim champion`);
      belts++;
      if (ps.interim[div] !== id) errors.push(`${p} ${d}: ${who(ps.interim[div])} starts as interim champion, really ${who(id)}`);
    }
    for (const d of src.vacant) if (ps.champs[d]) errors.push(`${p} ${d}: ${who(ps.champs[d])} starts as champion, and nobody really holds the belt`);
    for (const [d, list] of Object.entries(src.ranks)) {
      const div = d as keyof typeof ps.champs;
      const now = ps.ranks[div] ?? [];
      for (const id of list ?? []) take(id, `${p} ${d} ranked`);
      const real = now.filter((id) => w.fighters[id].real);
      const want = list!.filter((id) => now.includes(id));
      placed += want.length;
      if (want.length < Math.min(list!.length, now.length)) errors.push(`${p} ${d}: ${list!.filter((id) => !now.includes(id)).map(who).join(", ")} really ranked, and not here`);
      if (want.join() !== real.filter((id) => list!.includes(id)).join()) errors.push(`${p} ${d} starts ranked ${real.map(who).join(", ")}; really ${list!.map(who).join(", ")}`);
    }
  }
  let fights = 0;
  for (const e of cardsJson.events) {
    if (!(REAL_REGIONAL as readonly string[]).includes(e.promo)) continue;
    const ev = Object.values(w.events).find((x) => x.promo === e.promo && x.name === e.name);
    if (!ev) {
      errors.push(`the real card ${e.name} isn't on the calendar`);
      continue;
    }
    for (const b of e.bouts) {
      const there = ev.bouts.map((id) => w.bouts[id]).find((x) => (x.a === b.a && x.b === b.b) || (x.a === b.b && x.b === b.a));
      if (!there) errors.push(`${e.name}: ${who(b.a)} against ${who(b.b)} isn't booked`);
      else {
        fights++;
        if ((b as { title?: boolean }).title && !isBeltFight(there)) errors.push(`${e.name}: ${who(b.a)} against ${who(b.b)} isn't for the belt`);
      }
    }
  }
  console.log(`Real regional fighters: ${Object.values(w.fighters).filter((f) => f.real && (REAL_REGIONAL as readonly (string | null)[]).includes(f.promo)).length}, ${belts} belts and interim belts, ${placed} ranked, ${fights} real fights booked`);
}

// Every real fighter's record is their own (scripts/records.mjs): where an article lists the
// whole of it, the same wins, losses and draws, and the streak its last fights show. UFC.com,
// where the source's records come from, has a fight more or less than the article for a few.
{
  const past = (JSON.parse(readFileSync("public/data/history.json", "utf8")) as { f: Record<string, { ev?: string; h: string[][] }> }).f;
  let same = 0;
  let n = 0;
  for (const f of Object.values(w.fighters)) {
    if (!f.real) continue;
    const total = f.rec.w + f.rec.l + f.rec.d;
    if (f.promo === "ufc" && total < 3) errors.push(`${fullName(f)} is in the UFC with a record of ${recordText(f)}`);
    if (f.rec.koW + f.rec.subW + f.rec.decW !== f.rec.w || f.rec.koL + f.rec.subL + f.rec.decL !== f.rec.l) errors.push(`${fullName(f)}'s wins or losses by method don't add up to ${recordText(f)}`);
    const h = past[f.id];
    if (!h || h.ev) continue;
    n++;
    const real = h.h.map((r) => r[0]).filter((r) => r !== "NC");
    const count = (r: string) => real.filter((x) => x === r).length;
    if (count("W") !== f.rec.w || count("L") !== f.rec.l || count("D") !== f.rec.d) {
      if (Math.abs(real.length - total) > 2) errors.push(`${fullName(f)} is ${recordText(f)}, and ${real.length} fights are on record`);
      continue;
    }
    same++;
    const until = real.findIndex((r) => r !== real[0]);
    const run = (until < 0 ? real.length : until) * (real[0] === "W" ? 1 : real[0] === "L" ? -1 : 0);
    if (f.streak !== run) errors.push(`${fullName(f)} starts on a streak of ${f.streak}, and the real one is ${run}`);
  }
  console.log(`Real records: ${same} of ${n} with a whole article are the same, fight for fight`);
  if (same < 0.97 * n) errors.push(`${n - same} real fighters' records aren't their articles'`);
}

// The PFL's real fighters, matched as the matchmaker matches them, end fights the way
// real PFL seasons do (26-36% by knockout): built from the source as it stands they
// used to manage about 20%, with the fights going to the mat (leagueBalance).
{
  const rng = new Rng("pfl-balance");
  let ko = 0;
  let sub = 0;
  let n = 0;
  for (const d of PROMOTIONS.pfl.divisions) {
    const list = Object.values(w.fighters).filter((f) => f.promo === "pfl" && f.div === d && f.status === "active" && f.real).sort((a, b) => ovrOf(b.attrs) - ovrOf(a.attrs));
    if (list.length < 6) continue;
    for (let k = 0; k < 80; k++) {
      const i = rng.int(0, list.length - 1);
      let j = Math.max(0, Math.min(list.length - 1, i + rng.pick([-3, -2, -1, 1, 2, 3])));
      if (j === i) j = i === 0 ? 1 : i - 1;
      const out = simulate({ a: list[i], b: list[j], rounds: 3, roundSec: 300, div: d, seed: rng.int(1, 2 ** 31), tier: 4 });
      n++;
      if (out.method === "KO" || out.method === "TKO") ko++;
      else if (out.method === "SUB") sub++;
    }
  }
  console.log(`PFL roster fights, matched: KO/TKO ${((ko / n) * 100).toFixed(1)}%, SUB ${((sub / n) * 100).toFixed(1)}% over ${n}`);
  if (ko / n < 0.24 || ko / n > 0.37) errors.push(`PFL roster fights end by knockout ${((ko / n) * 100).toFixed(1)}% of the time (real seasons 26-36%)`);
  if (sub / n > 0.3) errors.push(`PFL roster fights end by submission ${((sub / n) * 100).toFixed(1)}% of the time`);
}

const t1 = Date.now();
const startDay = w.day;
let guard = 0;
// Where each fighter first fought in the world, for the weight-class check below.
const firstDiv = new Map<string, string>();
const seeDivs = () => {
  for (const f of Object.values(w.fighters)) if (!firstDiv.has(f.id)) firstDiv.set(f.id, f.div);
};
seeDivs();
// Failed drug tests as they happen (world/testing.ts): a suspension that grows, for a failed test.
const suspSeen = new Map<string, number>();
const positives: { day: number; promo: PromoId | null; real: boolean }[] = [];
const caught = () => {
  for (const f of Object.values(w.fighters)) {
    if (f.suspWhy === "a failed drug test" && f.susp > (suspSeen.get(f.id) ?? 0)) positives.push({ day: w.day, promo: f.promo, real: !!f.real });
    suspSeen.set(f.id, f.susp);
  }
};
caught();
while (w.day < startDay + years * 365 && guard++ < 5000) {
  const r = advance(w, 7);
  seeDivs();
  caught();
  if (r.stop?.kind === "decision") autoAnswer(w);
  const ev = fightNight(w);
  if (ev) {
    const waiting = openFightNight(w, ev);
    for (const b of waiting) resolvePlayerBout(w, b, quickSim(w, b));
  }
  if (r.stop?.kind === "retired") break;
}
const ms = Date.now() - t1;

// Invariants.
const booked = new Map<string, string>();
for (const b of Object.values(w.bouts)) {
  if (b.status !== "booked") continue;
  for (const id of [b.a, b.b]) {
    if (booked.has(id)) errors.push(`${id} booked twice (${booked.get(id)} and ${b.id})`);
    booked.set(id, b.id);
    if (w.fighters[id].booked !== b.id) errors.push(`${id} booked field ${w.fighters[id].booked} != ${b.id}`);
  }
}
for (const f of Object.values(w.fighters)) {
  if (f.booked && w.bouts[f.booked]?.status !== "booked") errors.push(`${f.id} stale booking ${f.booked}`);
  // A fighter suspended for a failed test isn't booked to fight before the suspension ends.
  const bk = f.booked ? w.bouts[f.booked] : null;
  if (f.suspWhy && bk && bk.status === "booked" && !bk.pending && bk.day < f.susp) errors.push(`${f.first} ${f.surname} is booked on day ${bk.day} while suspended to day ${f.susp}`);
}
// Storylines name fighters who exist.
for (const st of w.stories ?? []) if (!w.fighters[st.a] || !w.fighters[st.b]) errors.push(`a storyline names a fighter who doesn't exist`);
for (const id of PROMO_IDS) {
  const ps = w.promos[id];
  for (const [d, c] of Object.entries(ps.champs)) {
    if (!c) continue;
    const f = w.fighters[c];
    if (!f || f.status !== "active") errors.push(`${id} ${d} champion ${c} not active`);
    else if (f.promo !== id) errors.push(`${id} ${d} champion ${f.first} ${f.surname} is in ${f.promo}`);
    else if (f.div !== d && ps.champs[f.div] !== f.id) errors.push(`${id} ${d} champion ${f.first} ${f.surname} fights at ${f.div}`);
  }
  for (const [d, ic] of Object.entries(ps.interim)) if (ic && !ps.champs[d as keyof typeof ps.champs]) errors.push(`${id} ${d} has an interim champion and no champion`);
  for (const [d, list] of Object.entries(ps.ranks)) {
    if (new Set(list).size !== list!.length) errors.push(`${id} ${d} ranking has duplicates`);
    if (ps.champs[d as keyof typeof ps.champs] && list!.includes(ps.champs[d as keyof typeof ps.champs]!)) errors.push(`${id} ${d} champion is also ranked`);
    // Off the list the moment they leave (signed elsewhere, released, retired).
    for (const r of list ?? []) {
      const f = w.fighters[r];
      if (!f || f.status !== "active" || f.promo !== id) errors.push(`${id} ${d} still ranks ${f ? `${f.first} ${f.surname} (${f.status === "active" ? f.promo ?? "free agent" : "retired"})` : r}`);
    }
  }
}
// Every event held had fights on it (a new world's first weeks used to run empty cards).
for (const ev of Object.values(w.events)) {
  if (ev.status === "done" && !ev.bouts.some((id) => w.bouts[id]?.status === "done")) errors.push(`${ev.name} (day ${ev.day}) was held with no fights`);
}

// Champions and interim champions fight only for belts at their weight (as in the
// UFC, where a champion doesn't take a non-title fight and an interim champion
// defends the interim belt), and every open reign belongs to the holder.
for (const id of PROMO_IDS) {
  const ps = w.promos[id];
  const held = (f: string, d: string, day: number) => ps.reigns.some((r) => r.fighter === f && r.div === d && r.won < day && (r.lost === undefined || r.lost >= day));
  for (const b of Object.values(w.bouts)) {
    if (b.promo !== id || b.status !== "done" || b.day < startDay || isBeltFight(b)) continue;
    for (const f of [b.a, b.b]) if (held(f, b.div, b.day)) errors.push(`${id} ${b.div}: belt holder ${w.fighters[f].first} ${w.fighters[f].surname} fought with no belt on the line (${b.kind}, day ${b.day})`);
  }
  for (const r of ps.reigns) {
    if (r.lost === undefined && (r.interim ? ps.interim[r.div] : ps.champs[r.div]) !== r.fighter) errors.push(`${id} ${r.div}: an open ${r.interim ? "interim " : ""}reign for ${r.fighter}, who doesn't hold the belt`);
  }
}

// Nobody climbs two weight classes: a second move up for missing weight needs a cut that still
// drains, and a returning legend comes back at most one up from where they started (it was about
// three fighters a world in five years, nearly all lighter men moved up twice at ONE for misses).
{
  const order = (d: string) => DIVISIONS[d as keyof typeof DIVISIONS].order;
  const two = Object.values(w.fighters).filter((f) => firstDiv.has(f.id) && order(f.div) - order(firstDiv.get(f.id)!) >= 2);
  console.log(`Fighters two or more weight classes above where they started: ${two.length}${two.length ? ` (${two.slice(0, 4).map((f) => `${f.first} ${f.surname} ${firstDiv.get(f.id)} to ${f.div}`).join(", ")})` : ""}`);
  if (two.length > 3) errors.push(`${two.length} fighters climbed two or more weight classes: ${two.slice(0, 6).map((f) => `${f.first} ${f.surname} ${firstDiv.get(f.id)} to ${f.div}`).join(", ")}`);
}

// A fighter just stopped doesn't fight for a belt next at the big promotions: the next fight is the
// way back (one fight in six used to be for a belt straight after a stoppage loss). Belt holders
// defending, and a champion owed the rematch after losing the belt, don't count.
{
  let n = 0;
  const odd: string[] = [];
  for (const id of ["ufc", "pfl", "one"] as const) {
    const ps = w.promos[id];
    const holds = (f: string, day: number) => ps.reigns.some((r) => r.fighter === f && r.won < day && (r.lost === undefined || r.lost >= day));
    for (const b of Object.values(w.bouts)) {
      if (b.promo !== id || b.status !== "done" || b.day < startDay + 30 || !isBeltFight(b) || b.kind === "bmf") continue;
      n++;
      for (const fid of [b.a, b.b]) {
        const f = w.fighters[fid];
        if (!f || holds(fid, b.day)) continue;
        let prev: (typeof w.bouts)[string] | undefined;
        for (const x of f.bouts) {
          const y = w.bouts[x];
          if (y && y.status === "done" && y.res && y.day < b.day && (!prev || y.day > prev.day)) prev = y;
        }
        if (!prev?.res?.winner || prev.res.winner === (prev.a === fid ? "a" : "b") || !isFinish(prev.res.method)) continue;
        const opp = fid === b.a ? b.b : b.a;
        if (isBeltFight(prev) && (prev.a === opp || prev.b === opp)) continue; // the rematch for the belt just lost
        odd.push(`${f.first} ${f.surname} (${id} ${b.kind}, day ${b.day})`);
      }
    }
  }
  console.log(`Big-promotion belt fights straight after a stoppage loss: ${odd.length} of ${n}${odd.length ? ` (${odd.slice(0, 3).join(", ")})` : ""}`);
  if (n >= 20 && odd.length > Math.max(2, n * 0.03)) errors.push(`${odd.length} of ${n} big-promotion belt fights went to a fighter just stopped: ${odd.slice(0, 5).join(", ")}`);
}

// Every legacy shows where its points come from, the parts adding up to the total shown.
{
  let off = 0;
  let worst = "";
  for (const f of Object.values(w.fighters)) {
    if ((f.legacy ?? 0) < 0.5) continue;
    const parts = legacyParts(w, f);
    const sum = parts.reduce((a, p) => a + p.pts, 0);
    const kept = Object.values(f.legacyBy ?? {}).reduce((a, x) => a + (x ?? 0), 0);
    if (sum !== Math.round(f.legacy ?? 0) || (f.legacyBy && Math.abs(kept - f.legacy!) > 0.5)) {
      off++;
      worst ||= `${f.first} ${f.surname}: ${f.legacy!.toFixed(1)} points, the parts ${sum} (kept ${kept.toFixed(2)})`;
    }
  }
  if (off) errors.push(`${off} legacies whose parts don't add up, e.g. ${worst}`);
}

// Fight frequency by tier over the run.
const span = (w.day - startDay) / 365;
const byTier: Record<string, { fights: number; fighters: Set<string> }> = {};
const methods: Record<string, Record<string, number>> = {};
for (const b of Object.values(w.bouts)) {
  if (b.status !== "done" || !b.res) continue;
  const t = PROMOTIONS[b.promo].tier;
  (byTier[t] ||= { fights: 0, fighters: new Set() }).fights++;
  byTier[t].fighters.add(b.a);
  byTier[t].fighters.add(b.b);
  const m = b.res.method === "TKO" ? "KO" : b.res.method;
  (methods[t] ||= {})[m] = ((methods[t] ||= {})[m] ?? 0) + 1;
}
console.log(`Simulated ${span.toFixed(1)} years in ${(ms / 1000).toFixed(1)} s (${(ms / span / 1000).toFixed(1)} s a year). Save ${(JSON.stringify(w).length / 1e6).toFixed(2)} MB.`);
for (const [t, v] of Object.entries(byTier)) {
  const m = methods[t];
  const n = v.fights;
  const pct = (k: string) => `${(((m[k] ?? 0) / n) * 100).toFixed(0)}%`;
  console.log(`  ${t.padEnd(9)} ${String(Math.round(n / span)).padStart(5)} fights a year; KO/TKO ${pct("KO")}, SUB ${pct("SUB")}, DEC ${pct("DEC")}`);
  // Drift below the UFC too: the world's own fighters replace the real ones, and they must
  // fight like them (they once took the PFL from 29% knockouts to the high thirties).
  const koShare = (m.KO ?? 0) / Math.max(1, n);
  if (t === "league" && n > 150 && (koShare < 0.22 || koShare > 0.41)) errors.push(`PFL knockouts at ${(koShare * 100).toFixed(1)}% over the run (real seasons 26-36%)`);
  if (t === "regional" && n > 500 && koShare > 0.47) errors.push(`regional knockouts at ${(koShare * 100).toFixed(1)}% over the run`);
}
const ufcRoster = Object.values(w.fighters).filter((f) => f.promo === "ufc" && f.status === "active");
const ufcFights = Object.values(w.bouts).filter((b) => b.promo === "ufc" && b.status === "done").length;
console.log(`  UFC roster ${ufcRoster.length} (start ${ufcStart}); ${(ufcFights * 2 / ufcRoster.length / span).toFixed(2)} fights per fighter a year; mean overall ${(ufcRoster.reduce((a, f) => a + ovrOf(f.attrs), 0) / ufcRoster.length).toFixed(1)}; mean age ${(ufcRoster.reduce((a, f) => a + ageAt(f.birth, w.day), 0) / ufcRoster.length).toFixed(1)}`);
console.log(`  Active fighters ${Object.values(w.fighters).filter((f) => f.status === "active").length}, retired ${Object.values(w.fighters).filter((f) => f.status === "retired").length}`);
const champs = Object.entries(w.promos.ufc.champs).map(([d, id]) => `${DIVISIONS[d as keyof typeof DIVISIONS].short}: ${id ? `${w.fighters[id].first} ${w.fighters[id].surname}` : "vacant"}`);
console.log(`  UFC champions on ${fmtDate(w.day)}: ${champs.join("; ")}`);
const reigns = w.promos.ufc.reigns.filter((r) => r.won >= startDay).length;
console.log(`  New UFC champions crowned: ${reigns}`);
for (const id of w.career.fighters) {
  const f = w.fighters[id];
  console.log(`  Player: ${f.first} ${f.surname}, ${f.rec.w}-${f.rec.l}-${f.rec.d} (am ${f.am.w}-${f.am.l}), ${f.promo ?? "free agent"}, overall ${ovrOf(f.attrs).toFixed(1)}, money $${Math.round(w.career.money).toLocaleString()}`);
}
const news = w.news.slice(0, 6).map((n) => `    ${fmtDate(n.day)}: ${n.text}`);
console.log(news.join("\n"));
// Road to UFC: four brackets of eight a season, each round fought, the finals on a UFC card,
// the winners signed by the UFC, and nobody in a bracket booked for anything else.
{
  const brackets = w.rtu ?? [];
  const seasons = [...new Set(brackets.map((t) => t.year))];
  const inTwo = new Set<string>();
  for (const y of seasons) {
    const seen = new Set<string>();
    const list = brackets.filter((t) => t.year === y);
    if (list.length !== 4) errors.push(`Road to UFC ${y} has ${list.length} brackets`);
    for (const t of list) {
      const field = t.slots[0].filter(Boolean) as string[];
      if (new Set(field).size !== 8) errors.push(`Road to UFC ${t.id} opened with ${new Set(field).size} fighters`);
      for (const id of field) {
        if (seen.has(id)) inTwo.add(id);
        seen.add(id);
      }
      // Signed when the bracket is won; a winner who goes 1-2 and is let go (Ryo Ishii, 2027) is the UFC's call, not a bug.
      if (t.done && t.winner && w.fighters[t.winner]?.promo !== "ufc" && !w.fighters[t.winner]?.tags?.includes("ufc-alum") && w.fighters[t.winner]?.status === "active" && !w.fighters[t.winner]?.ctrl) errors.push(`Road to UFC ${t.id}: the winner ${w.fighters[t.winner].surname} isn't in the UFC`);
      if (t.slots.length >= 3 && t.made[2] && t.evs[2] && w.events[t.evs[2]]?.promo !== "ufc") errors.push(`Road to UFC ${t.id}: the final isn't on a UFC card`);
    }
  }
  if (inTwo.size) errors.push(`${inTwo.size} fighters in two Road to UFC brackets at once`);
  const heldElsewhere = Object.values(w.fighters).filter((f) => f.booked && heldByRtu(w, f) && w.bouts[f.booked]?.status === "booked" && !w.bouts[f.booked].rtu && w.bouts[f.booked].day > w.day + 7);
  if (heldElsewhere.length) errors.push(`${heldElsewhere.length} fighters in a Road to UFC bracket booked for another fight (${heldElsewhere[0].surname})`);
  const done = brackets.filter((t) => t.done).length;
  const rounds = brackets.reduce((a, t) => a + t.slots.length - 1, 0);
  if (span >= 0.95 && !brackets.some((t) => t.slots.length >= 3)) errors.push("a year in and no Road to UFC bracket has reached its final");
  console.log(`Road to UFC: ${seasons.length} season(s), ${brackets.length} brackets, ${rounds} rounds fought, ${done} won${done ? ` (${brackets.filter((t) => t.done && t.winner).map((t) => `${w.fighters[t.winner!].surname} ${t.div}`).join(", ")})` : ""}`);
}

// The Hall of Fame: a class every July while anyone is due, three at most, nobody before ten months
// out of the cage. (It once ran only in the years when the 1st of July was a Saturday.)
{
  const classes: string[] = [];
  for (let y = ymd(startDay).y; y <= ymd(w.day).y; y++) {
    const day = nextDow(dayOf(y, 6, 1), 5);
    if (day <= startDay || day > w.day) continue;
    const into = w.hof.filter((h) => h.year === y).map((h) => w.fighters[h.fighter]);
    classes.push(`${y}: ${into.map((f) => f.surname).join(", ") || "nobody"}`);
    if (into.length > 3) errors.push(`${into.length} inducted into the Hall of Fame in ${y}`);
    for (const f of into) if (f.status !== "retired" || (f.retired ?? day) > day - HOF_WAIT) errors.push(`${fullName(f)} went into the Hall of Fame in ${y}, not ten months out`);
    const due = Object.values(w.fighters).filter((f) => f.status === "retired" && (f.retired ?? day) <= day - HOF_WAIT && (f.legacy ?? 0) >= HOF_LEGACY && !w.hof.some((h) => h.fighter === f.id && h.year <= y));
    if (due.length && into.length < 3) errors.push(`${fullName(due[0])} was due in the Hall of Fame in ${y} and wasn't inducted`);
  }
  console.log(`Hall of Fame: ${classes.join("; ") || "no July in the run"}`);
}

// A belt seldom stands empty for long, and the real champions of the smaller shows mostly stay to
// defend theirs: the share of the run's days a division had no champion. (It was four in ten on the
// regional shows when the bigger promotions signed champions the week after they won.)
{
  const shown: string[] = [];
  for (const [tier, most] of [["major", 0.12], ["league", 0.15], ["regional", 0.28], ["local", 0.24]] as const) {
    let empty = 0;
    let all = 0;
    for (const p of PROMO_IDS) {
      if (PROMOTIONS[p].tier !== tier) continue;
      for (const d of PROMOTIONS[p].divisions) {
        const held = w.promos[p].reigns.filter((r) => r.div === d && !r.interim).reduce((a, r) => a + Math.max(0, (r.lost ?? w.day) - Math.max(r.won, startDay)), 0);
        all += w.day - startDay;
        empty += Math.max(0, w.day - startDay - held);
      }
    }
    const share = empty / Math.max(1, all);
    shown.push(`${tier} ${Math.round(share * 100)}%`);
    if (share > most) errors.push(`${tier} belts stood empty ${Math.round(share * 100)}% of the time (${Math.round(most * 100)}% at most)`);
  }
  console.log(`Belts standing empty: ${shown.join(", ")} of the days`);
}

// Failed drug tests about as often as the UFC's own programme finds them: its news page lists 9
// sanctions in 2024, 7 in 2025 and 8 in 2026 up to November (world/testing.ts). Real fighters test
// positive too, as in the real sport. A single year is noisy: there only none at all, or more than
// twice the usual number, fails.
{
  const ufc = positives.filter((p) => p.promo === "ufc");
  const byYear = Array.from({ length: Math.max(1, Math.round(span)) }, () => 0);
  for (const p of ufc) byYear[Math.min(byYear.length - 1, Math.floor((p.day - startDay) / 365))]++;
  const perYear = ufc.length / Math.max(span, 0.5);
  const [lo, hi] = span >= 2.5 ? [3, 14] : [0.5, 16];
  const others = (["pfl", "one"] as const).map((p) => `${PROMOTIONS[p].short} ${positives.filter((x) => x.promo === p).length}`);
  console.log(`Failed drug tests: UFC ${byYear.join(", ")} a year (${perYear.toFixed(1)} on average), ${others.join(", ")}; ${positives.filter((p) => p.real).length} of them real fighters`);
  if (perYear < lo || perYear > hi) errors.push(`${ufc.length} UFC fighters failed drug tests in ${span.toFixed(1)} years, ${perYear.toFixed(1)} a year (the real programme: 7 to 9)`);
}

// Amateur rules allow no elbows to the head, so no amateur fight may end with them: not in the full
// engine, and not in the quick model that plays the fights far from the player.
{
  const am = Object.values(w.bouts).filter((b) => b.status === "done" && b.res && PROMOTIONS[b.promo].tier === "amateur");
  const elbows = am.filter((b) => /elbow/i.test(b.res!.detail ?? ""));
  if (elbows.length) errors.push(`${elbows.length} of ${am.length} amateur fights ended with elbows`);
}

// ONE's five series (data/series.ts): each as often as ONE runs it, belts everywhere but on Friday
// Fights, Japan's own on SAMURAI, and newcomers winning their way onto the main roster.
{
  const cards = Object.values(w.events).filter((e) => e.promo === "one" && e.status === "done" && e.day > w.day - 365);
  const of = (id: SeriesId) => {
    const ev = cards.filter((e) => e.series === id);
    const bouts = ev.flatMap((e) => e.bouts.map((b) => w.bouts[b])).filter((b) => b?.status === "done");
    return { ev, bouts, belts: bouts.filter((b) => isBeltFight(b)).length };
  };
  const want: Record<SeriesId, [number, number]> = { numbered: [3, 5], fightnight: [10, 13], samurai: [10, 13], inner: [12, 24], friday: [41, 50] };
  const told: string[] = [];
  for (const id of SERIES_ORDER) {
    const x = of(id);
    told.push(`${ONE_SERIES[id].name} ${x.ev.length} (${x.bouts.length} fights, ${x.belts} for belts)`);
    if (x.ev.length < want[id][0] || x.ev.length > want[id][1]) errors.push(`${x.ev.length} ${ONE_SERIES[id].name} cards in a year, not ${want[id].join(" to ")}`);
    const thin = x.ev.filter((e) => e.bouts.filter((b) => w.bouts[b]?.status === "done").length < Math.max(1, ONE_SERIES[id].fights[0] - 2)).length;
    if (thin > Math.max(2, x.ev.length * 0.12)) errors.push(`${thin} of ${x.ev.length} ${ONE_SERIES[id].name} cards were nearly empty`);
  }
  if (of("friday").belts) errors.push("a belt was fought for on ONE Friday Fights");
  const japan = of("samurai").bouts;
  const theirs = japan.filter((b) => w.fighters[b.a]?.country === "JP" || w.fighters[b.b]?.country === "JP").length;
  if (theirs < japan.length * 0.5) errors.push(`only ${theirs} of ${japan.length} SAMURAI fights had somebody from Japan`);
  const roster1 = Object.values(w.fighters).filter((f) => f.promo === "one" && f.status === "active");
  const newcomers = roster1.filter((f) => f.contract?.friday).length;
  const up = w.news.filter((n) => n.day > w.day - 365 && /wins a US\$100,000 main-roster contract/.test(n.text)).length;
  console.log(`ONE: ${told.join(", ")}; ${newcomers} of ${roster1.length} on Friday Fights, ${up} contracts won there, ${theirs} of ${japan.length} SAMURAI fights with somebody from Japan`);
  if (newcomers < roster1.length * 0.22) errors.push(`only ${newcomers} of ONE's ${roster1.length} fighters are on Friday Fights`);
  if (up < 3 || up > 35) errors.push(`${up} main-roster contracts won on Friday Fights in a year (ONE gave 16 in 2025)`);
}

// Heavyweights come in at their own weight, from just over 205 lb: some light and quick, few near the limit.
{
  const lb = Object.values(w.fighters).filter((f) => f.status === "active" && f.div === "HW" && !f.ctrl).map((f) => f.walk).sort((a, b) => a - b);
  const share = (t: (x: number) => boolean) => lb.filter(t).length / Math.max(1, lb.length);
  const light = share((x) => x < 225);
  const top = share((x) => x >= 260);
  console.log(`Heavyweights: ${lb.length}, walking at ${Math.round(lb[0])} to ${Math.round(lb[lb.length - 1])} lb, the middle one ${Math.round(lb[lb.length >> 1])}; ${Math.round(light * 100)}% under 225, ${Math.round(top * 100)}% at 260 or more`);
  if (lb[0] > 215 || light < 0.03 || light > 0.2) errors.push(`${Math.round(light * 100)}% of the heavyweights walk under 225 lb, the lightest at ${Math.round(lb[0])}`);
  if (top < 0.04 || top > 0.25) errors.push(`${Math.round(top * 100)}% of the heavyweights walk at 260 lb or more`);
}

// The world mustn't drift: chins wearing faster than power, styles mastered ever deeper, or
// knockouts creeping up year on year (34% to 40% over ten years before the aging and the
// style learning were rebalanced).
{
  const ufcNow = Object.values(w.fighters).filter((f) => f.status === "active" && f.promo === "ufc");
  const avg = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / Math.max(1, xs.length);
  const pc = avg(ufcNow.map((f) => f.attrs.power - f.attrs.chin));
  const mastery = avg(ufcNow.map((f) => f.style?.sm ?? 0));
  const ufcBouts = Object.values(w.bouts).filter((b) => b.promo === "ufc" && b.status === "done" && b.day >= startDay && b.res);
  const ko = ufcBouts.filter((b) => b.res!.method === "KO" || b.res!.method === "TKO").length / Math.max(1, ufcBouts.length);
  console.log(`Drift: UFC power-chin ${pc.toFixed(2)} (start -0.24), striking mastery ${mastery.toFixed(1)} (start 52), UFC KO/TKO ${(ko * 100).toFixed(1)}% over ${ufcBouts.length} fights`);
  if (pc > 0.35) errors.push(`UFC fighters' power has run ahead of their chins (${pc.toFixed(2)})`);
  if (mastery > 60) errors.push(`style mastery has drifted up to ${mastery.toFixed(1)}`);
  if (ko > 0.39 || ko < 0.27) errors.push(`UFC knockouts at ${(ko * 100).toFixed(1)}% over the run`);
}

// Saves are written as tables (src/state/codec.ts): read back, it is the same world, and what is
// put right in older saves when they're opened (world/create.ts, repair) changes nothing in it.
{
  const plain = JSON.stringify(w);
  const packed = packNow(w);
  const back = unpack(JSON.parse(packed));
  if (JSON.stringify(back) !== plain) errors.push("a save written as tables doesn't read back as the same world");
  const open = JSON.stringify(repair(back));
  if (open !== plain) {
    let i = 0;
    while (open[i] === plain[i]) i++;
    errors.push(`opening a save changes the world in it: ...${plain.slice(Math.max(0, i - 60), i + 40)}... becomes ...${open.slice(Math.max(0, i - 60), i + 40)}...`);
  }
  console.log(`Save as tables: ${(packed.length / 1e6).toFixed(2)} MB against ${(plain.length / 1e6).toFixed(2)} MB plain (${Math.round((1 - packed.length / plain.length) * 100)}% smaller)`);
}

if (errors.length) {
  console.log(`${errors.length} problems:`);
  for (const e of errors.slice(0, 20)) console.log("  " + e);
  process.exit(1);
}
console.log("World check passed.");
