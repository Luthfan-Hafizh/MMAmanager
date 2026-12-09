// Build the compact real-world roster the game loads, from the snapshot in
// data-src/ (the UFC's official roster, rankings and statistics of 1 October
// 2026 and the PFL's roster of 15 November 2026) with the update laid over it
// (scripts/build-ufc.mjs: the UFC as it stands at scripts/snapshot.mjs's date).
//   npm run data
import { readFileSync, writeFileSync } from "node:fs";
import { loadSource, SNAP } from "./snapshot.mjs";

const src = loadSource();
// The fight histories (scripts/build-history.mjs and build-events.mjs): each real fighter's
// last fight before the world, where they have one, and the champions' reigns below.
let hist = {};
try {
  hist = JSON.parse(readFileSync("public/data/history.json", "utf8")).f ?? {};
} catch {
  console.log("No history.json yet: last fights are guessed and champions keep an estimated reign start.");
}
/** The day of a fighter's last real fight up to the snapshot (YYYY-MM-DD), or undefined. */
function lastFightOf(f) {
  let last = f.lastFight && f.lastFight <= SNAP ? f.lastFight : "";
  for (const row of hist[f.id]?.h ?? []) {
    const d = String(row[4] ?? "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d <= SNAP && d > last) last = d;
  }
  return last || undefined;
}
// Gyms the source lists twice (City Kickboxing, and "The Fight Centre & City Kickboxing"
// for one fighter who names both) are merged, and names and places cleaned: src/data/gym-fixes.json.
const GYM_FIX = JSON.parse(readFileSync("src/data/gym-fixes.json", "utf8"));
const gymOf = (id) => (id && GYM_FIX.merge[id]) || id;
// Real fighters the snapshot gets wrong (Shaqueme Rock at 833): src/data/fighter-fixes.json.
const FIGHTER_FIX = JSON.parse(readFileSync("src/data/fighter-fixes.json", "utf8"));
// The teams of the real fighters the source gives no gym, the gyms their articles add, and
// the cities of source gyms that have none (scripts/build-teams.mjs): src/data/teams.json.
const TEAMS = JSON.parse(readFileSync("src/data/teams.json", "utf8"));
/** Age in whole years on a day, from a YYYY-MM-DD birth date. */
function ageOn(born, on) {
  const [by, bm, bd] = born.split("-").map(Number);
  const t = new Date(on);
  let a = t.getUTCFullYear() - by;
  if (t.getUTCMonth() + 1 < bm || (t.getUTCMonth() + 1 === bm && t.getUTCDate() < bd)) a--;
  return a;
}
const DIV = {
  flyweight: "FLY", bantamweight: "BW", featherweight: "FW", lightweight: "LW", welterweight: "WW", middleweight: "MW",
  "light-heavyweight": "LHW", heavyweight: "HW", "womens-strawweight": "WSW", "womens-flyweight": "WFLY",
  "womens-bantamweight": "WBW", "womens-featherweight": "WBW",
};
const round = (v, d = 2) => (typeof v === "number" ? Math.round(v * 10 ** d) / 10 ** d : null);
const T_KEYS = ["pressure", "counter", "range", "pocket", "kicking", "clinch", "takedownEntry", "topControl", "submissionHunt", "scramble", "pace", "starterSpeed", "riskTolerance", "finishSeeking", "chinTucking", "legKickDefense"];
const P_KEYS = ["discipline", "temper", "ego", "charisma", "legacy", "money", "loyalty"];

const replaced = new Set(Object.keys(src.pfl.replaces ?? {}));

/** A gym of the source's by the name UFC.com gives a signing ("Teixeira MMA & Fitness-Bethel, CT"). */
const gymKey = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const GYM_BY_NAME = new Map();
for (const g of src.gyms) {
  const id = gymOf(g.id);
  for (const n of [g.name, GYM_FIX.fix[id]?.n]) if (n && !GYM_BY_NAME.has(gymKey(n))) GYM_BY_NAME.set(gymKey(n), id);
}
function gymNamed(trainsAt) {
  if (!trainsAt) return undefined;
  const name = /,\s*[A-Za-z .]+$/.test(trainsAt) ? trainsAt.replace(/\s*-\s*[^-]*$/, "") : trainsAt;
  return GYM_BY_NAME.get(gymKey(name)) ?? GYM_BY_NAME.get(gymKey(trainsAt));
}

/** The background the snapshot names ("Muay Thai", "Wrestler", "Striker"...), as the game's arts. */
const BASES = {
  "muay thai": "muaythai", "jiu-jitsu": "bjj", "brazilian jiu-jitsu": "bjj", wrestling: "wrestling", wrestler: "wrestling",
  boxing: "boxing", boxer: "boxing", kickboxer: "kickboxing", kickboxing: "kickboxing", karate: "karate", "kung fu": "karate",
  judo: "judo", sambo: "sambo", taekwondo: "taekwondo", brawler: "brawler", striker: "striker", grappler: "grappler",
};
function baseOf(f) {
  for (const v of [f.base, f.stats?.style]) {
    const k = String(v ?? "").toLowerCase();
    if (BASES[k] && BASES[k] !== "striker" && BASES[k] !== "grappler") return BASES[k];
  }
  for (const v of [f.base, f.stats?.style]) {
    const k = String(v ?? "").toLowerCase();
    if (BASES[k]) return BASES[k];
  }
  return undefined;
}

function compact(f, promo) {
  const st = f.stats;
  const m = f.methods ?? {};
  return {
    id: f.id,
    n: f.name,
    k: f.nickname || undefined,
    c: f.countryCode || "US",
    cn: f.country,
    h: f.hometown || undefined,
    a: FIGHTER_FIX[f.id]?.born ? ageOn(FIGHTER_FIX[f.id].born, src.meta.snapshotDate) : f.age,
    bd: FIGHTER_FIX[f.id]?.born,
    ht: f.heightIn,
    rc: f.reachIn || f.heightIn,
    b: f.build,
    ba: baseOf(f),
    d: DIV[f.divisionId],
    p: promo,
    lg: f.league,
    r: [f.record.w, f.record.l, f.record.d ?? 0],
    m: [m.koWins ?? 0, m.subWins ?? 0, m.decWins ?? 0, m.koLosses ?? 0, m.subLosses ?? 0, m.decLosses ?? 0],
    ws: f.winStreak ?? 0,
    ls: f.lossStreak ?? 0,
    bs: f.bestStreak ?? 0,
    // The record on this stage: the UFC's for UFC fighters, the league's for the PFL's.
    pr: (() => {
      const r = promo === "ufc" ? f.majorRecord : f.leagueRecord;
      return r ? [r.w ?? 0, r.l ?? 0, r.d ?? 0] : undefined;
    })(),
    rt: [f.ratings.striking, f.ratings.grappling, f.ratings.wrestling, f.ratings.submissions, f.ratings.cardio, f.ratings.durability],
    t: T_KEYS.map((k) => round(f.tendencies?.[k] ?? 0.5)),
    ps: P_KEYS.map((k) => f.personality?.[k] ?? 50),
    dv: [f.development?.peakAge ?? 29, round(f.development?.growth ?? 1), round(f.development?.decline ?? 1)],
    pot: f.potential ?? null,
    pop: f.popularity ?? 20,
    g: gymOf(FIGHTER_FIX[f.id]?.gym ?? f.gymId) || TEAMS.gym[f.id] || gymNamed(f.trainsAt) || undefined,
    td: f.titleDefenses ?? 0,
    tr: f.titleReigns ?? 0,
    lf: lastFightOf(f),
    // Left the promotion since the source: released (a free agent) or retired.
    ...(f.left === "retired" ? { ret: 1 } : f.left ? { rel: 1 } : {}),
    s: st
      ? [round(st.slpm), round(st.sapm), round(st.acc, 0), round(st.def, 0), round(st.td), round(st.tdDef, 0), round(st.sub), round(st.kd),
         st.target?.head ?? 64, st.target?.body ?? 21, st.target?.leg ?? 15, st.position?.standing ?? 76, st.position?.clinch ?? 11, st.position?.ground ?? 13]
      : undefined,
  };
}

const fighters = [];
for (const f of src.fighters) if (!replaced.has(f.id) && DIV[f.divisionId]) fighters.push(compact(f, "ufc"));
for (const f of src.pfl.fighters) if (DIV[f.divisionId]) fighters.push(compact(f, "pfl"));

const ROLE = { "head-coach": 0, "striking-coach": 1, "grappling-coach": 2, "wrestling-coach": 3, "strength-conditioning": 4 };
// The source simulates its gyms' staff, names and all: the coaching levels are kept, but a
// head coach is named only where gym-fixes.json has the real one (the gym, Wikipedia or the
// MMA press). The rest have no name in the game rather than a made-up person at a real gym.
const gyms = src.gyms.filter((g) => !GYM_FIX.merge[g.id]).map((g) => {
  const q = [50, 50, 50, 50, 50];
  for (const s of g.staff ?? []) {
    const k = ROLE[s.role];
    if (k === undefined) continue;
    q[k] = s.quality;
  }
  // A merged gym keeps the best reputation and facilities any of its listings had.
  const group = src.gyms.filter((x) => x.id === g.id || GYM_FIX.merge[x.id] === g.id);
  const fx = GYM_FIX.fix[g.id] ?? {};
  return {
    id: g.id,
    n: fx.n ?? g.name,
    c: fx.c ?? (g.countryCode || "US"),
    city: fx.city ?? (g.city || TEAMS.city[g.id] || undefined),
    rep: fx.rep ?? Math.max(...group.map((x) => x.reputation)),
    fac: fx.fac ?? Math.max(...group.map((x) => x.facilities)),
    q: fx.q ?? q,
    ...(fx.hc ? { hc: fx.hc } : {}),
  };
})
  // The teams added from the press take gym-fixes.json's levels too (FedorTeam, Eagles MMA Moscow).
  .concat(TEAMS.add.map((g) => {
    const fx = GYM_FIX.fix[g.id] ?? {};
    return { ...g, rep: fx.rep ?? g.rep, fac: fx.fac ?? g.fac, q: fx.q ?? g.q };
  }))
  .filter((g) => fighters.some((f) => f.g === g.id)); // a placeholder nobody trains at any more drops out

const ranks = {};
// A fighter who now fights at another weight is left out of this one's list (the official
// rankings keep a fighter where they were until they fight at the new weight).
const divOfId = new Map(src.fighters.map((f) => [f.id, DIV[f.divisionId]]));
for (const r of src.rankings) {
  const d = DIV[r.divisionId];
  ranks[d] = { c: r.championId, e: r.entries.filter((id) => !divOfId.has(id) || divOfId.get(id) === d) };
}
const pflRanks = {};
for (const [d, list] of Object.entries(src.pfl.rankings ?? {})) pflRanks[DIV[d]] = list;
const pflChamps = {};
for (const [d, id] of Object.entries(src.pfl.champions ?? {})) pflChamps[DIV[d]] = id;
const pflInterim = {};
for (const [d, id] of Object.entries(src.pfl.interim ?? {})) pflInterim[DIV[d]] = id;

// The gyms' levels. The source simulates its gyms' staff, and its levels say little about the
// rooms: American Kickboxing Academy came out below a Zagreb affiliate, and the gym two of the
// roster's best fighters train at near 50. The famous camps take the levels gym-fixes.json
// gives them; every other gym is held to what its fighters have done on the big stages (a
// champion most, then the ranked and the stars, then a little for every fighter on a UFC or
// PFL roster): at least 54 and that, up to 84, where the famous camps begin, and no more than
// 70 and that, as a room nobody ranked has come out of doesn't rate with the elite on paper
// alone. A room with a champion and a few fighters comes out near 80; one with a single top-five
// contender, the middle 60s. The level is the room's as career/moves.ts gymQuality weighs it,
// and every coach and the facilities move together, so a gym keeps what it is best at.
const ufcAt = new Map();
for (const r of Object.values(ranks)) {
  r.e.forEach((id, i) => ufcAt.set(id, i + 1));
  if (r.c) ufcAt.set(r.c, 0);
}
const pflAt = new Map();
for (const list of Object.values(pflRanks)) (list ?? []).forEach((id, i) => pflAt.set(id, i + 1));
for (const id of Object.values(pflChamps)) if (id) pflAt.set(id, 0);
const madeOf = (f) => {
  const at = (f.p === "ufc" ? ufcAt : pflAt).get(f.id);
  // A star nobody has ranked at a new weight yet (Alex Pereira at heavyweight) counts as a contender.
  if (at === undefined) return f.pop >= 65 ? 8 : 0;
  return f.p === "ufc" ? (at === 0 ? 14 : at <= 5 ? 9 : 5.5) : at === 0 ? 8 : at <= 5 ? 4.5 : 2.5;
};
const roomOf = (g) => (g.q[0] * 1.3 + g.q[1] + g.q[2] + g.q[3] + g.q[4] * 0.8 + g.fac * 0.9) / 6;
// A scene that has made champions for thirty years: South America's rooms, deep in jiu-jitsu and
// Muay Thai, rate a little higher than what their fighters have done on the big stages alone says.
const REGION = {};
for (const m of readFileSync("src/data/countries.ts", "utf8").matchAll(/C\("([A-Z-]+)", "[^"]+", "([a-z]+)"/g)) REGION[m[1]] = m[2];
const SCENE = { sa: 5 };
const moveBy = (v, d) => Math.max(30, Math.min(97, Math.round(v + d)));
const rerated = [];
for (const g of gyms) {
  if (GYM_FIX.fix[g.id]?.q) continue;
  const own = fighters.filter((f) => f.g === g.id && !f.rel && !f.ret);
  const made = own.reduce((t, f) => t + madeOf(f), 0) + Math.min(8, own.length);
  const was = roomOf(g);
  const lift = SCENE[REGION[g.c]] ?? 0;
  const to = Math.min(Math.max(was, Math.min(84, 54 + lift + made)), 70 + lift + made);
  const d = to - was;
  if (Math.abs(d) < 0.5) continue;
  g.q = g.q.map((v) => moveBy(v, d));
  g.fac = moveBy(g.fac, d);
  g.rep = d > 0 ? Math.max(g.rep, Math.round(to)) : Math.min(g.rep, Math.round(to));
  rerated.push(`${g.n} ${Math.round(was)}→${Math.round(roomOf(g))}`);
}
console.log(`gyms rated by their fighters: ${rerated.length} (${rerated.slice(0, 12).join(", ")}${rerated.length > 12 ? ", …" : ""})`);

// The real date each champion won the belt, and the defences since: from the
// fight histories (scripts/build-history.mjs), when they have been built.
const titles = {};
function titleWin(rows, promo) {
  let won = null;
  for (const h of [...rows].reverse()) {
    const [r, , , , date, , , notes] = h;
    const n = String(notes ?? "").toLowerCase();
    if (!n.includes(promo)) continue;
    if (/\bwon the\b.*championship/.test(n) && r === "W") won = { date, defenses: 0, interim: n.includes("interim") ? 1 : 0 };
    else if (/\b(defended|retained)\b.*championship/.test(n) && r === "W" && won) won.defenses++;
    else if (/\blost the\b.*championship/.test(n)) won = null;
    else if (/\bpromoted to undisputed\b/.test(n) && won) won.interim = 0;
  }
  return won;
}
// The champions lists (scripts/build-lineage.mjs) know better than the record notes: the
// date the reign began, the defences before the world, and how it began ("promoted" for an
// interim champion made undisputed, "vacant" for a title fight for an empty belt).
let lineageCur = {};
try {
  lineageCur = JSON.parse(readFileSync("public/data/lineage.json", "utf8")).cur ?? {};
} catch {
  console.log("No lineage.json yet: champions' reigns come from the fight histories.");
}
for (const [promo, ids] of [["ufc", Object.values(ranks).map((r) => r.c)], ["pfl", [...Object.values(pflChamps), ...Object.values(pflInterim)]]]) {
  for (const id of ids) {
    if (!id) continue;
    if (lineageCur[id]) {
      titles[id] = lineageCur[id];
      continue;
    }
    if (!hist[id]) continue;
    const t = titleWin(hist[id].h, promo);
    if (t?.date) titles[id] = [t.date, t.defenses, t.interim];
  }
}

const out = {
  date: src.meta.snapshotDate,
  sources: [
    "UFC official rankings and athlete profiles (ufc.com), 1 October 2026",
    ...(src.meta.update ? [`UFC official rankings and the profiles of everyone who fought or joined since (ufc.com), and Wikipedia's results and roster (CC BY-SA 4.0), ${src.meta.update.snapshotDate}`] : []),
    "Wikipedia: List of current PFL fighters (CC BY-SA 4.0), 15 November 2026",
  ],
  fighters,
  gyms,
  ufc: { ranks, p4p: src.pfp },
  pfl: { champs: pflChamps, interim: pflInterim, ranks: pflRanks },
  titles,
};
writeFileSync("public/data/roster.json", JSON.stringify(out));
console.log(`champions with a real reign start: ${Object.keys(titles).length}`);
console.log(`roster.json: ${fighters.length} fighters (${fighters.filter((f) => f.p === "ufc" && !f.rel && !f.ret).length} UFC, ${fighters.filter((f) => f.p === "pfl").length} PFL, ${fighters.filter((f) => f.rel).length} released, ${fighters.filter((f) => f.ret).length} retired), ${gyms.length} gyms, last fights known for ${fighters.filter((f) => f.lf).length}, snapshot ${out.date}, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
