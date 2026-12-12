// Lays the regional scene's real records (scripts/build-regional.mjs) into
// public/data/history.json beside the UFC's and the PFL's: an English article's under its title
// (`t`), a Polish one's under `pl`. Opponents are linked both ways by name, and only when the
// other's own record (where an article gives it whole) has the same fight, so a namesake isn't
// taken for them. A name the article writes its own way ("Dowledżchan Jagszimuradow") is linked
// back from the other's record, and takes the roster's spelling.
//   node scripts/lay-regional.mjs   -> public/data/history.json (adds; scripts/build-events.mjs
//                                      does it too, last, so a data refresh needs no step of its own)
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { flat } from "./build-history.mjs";
import { loadSource, regionalOf } from "./snapshot.mjs";

const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
const trim = (row) => {
  while (row.length && (row[row.length - 1] === null || row[row.length - 1] === undefined || row[row.length - 1] === "")) row.pop();
  return row;
};

export function layRegional(hist, src) {
  const reg = regionalOf(src);
  const ids = new Set(reg.map((f) => f.id));
  // Someone who was here at the last build and isn't now.
  for (const id of Object.keys(hist.f)) if (/^(ksw|cw|lfa)-/.test(id) && !ids.has(id)) delete hist.f[id];
  for (const f of reg) hist.f[f.id] = { t: f.lang === "pl" ? "" : f.title, ...(f.lang === "pl" ? { pl: f.title } : {}), h: f.h.map((r) => [...r]) };
  const byName = new Map();
  const add = (n, id) => {
    const k = flat(n);
    byName.set(k, byName.has(k) && byName.get(k) !== id ? null : id);
  };
  for (const f of [...src.fighters, ...src.pfl.fighters]) add(f.name, f.id);
  for (const f of reg) for (const n of new Set([f.name, f.title])) add(n, f.id);
  /** The other's record has this fight, or can't say (no record of theirs, or only the cards of some promotions). */
  const agrees = (id, date) => {
    const h = hist.f[id];
    return !h || h.ev || !date || h.h.some((r) => r[4] && days(r[4], date) <= 2);
  };
  let linked = 0;
  for (const [id, h] of Object.entries(hist.f)) {
    const mine = ids.has(id);
    for (const row of h.h ?? []) {
      const was = row[8];
      if (was && ids.has(was) && byName.get(flat(String(row[1]))) !== was && !mine) row[8] = null; // a link to someone who has gone
      if (row[8]) continue;
      const to = byName.get(flat(String(row[1])));
      // The UFC's and the PFL's records are linked among themselves already: only the links to and from here are new.
      if (!to || to === id || (!mine && !ids.has(to)) || !agrees(to, String(row[4] ?? ""))) {
        trim(row);
        continue;
      }
      while (row.length < 8) row.push("");
      row[8] = to;
      linked++;
    }
  }
  // A fight its article gives no date takes the one every other record gives that event ("KSW 50").
  const dates = new Map();
  for (const h of Object.values(hist.f)) for (const r of h.h ?? []) if (r[3] && r[4]) dates.set(r[3], (dates.get(r[3]) ?? new Set()).add(r[4]));
  for (const h of Object.values(hist.f)) for (const r of h.h ?? []) if (r[3] && !r[4] && dates.get(r[3])?.size === 1) r[4] = [...dates.get(r[3])][0];
  // The other way round: a fight the other's record links to this fighter, under a name this
  // article spells its own way. One fight that day with the opposite result, or nothing.
  const nameOf = new Map([...src.fighters, ...src.pfl.fighters, ...reg].map((f) => [f.id, f.name]));
  const against = { W: "L", L: "W", D: "D", NC: "NC" };
  for (const [id, h] of Object.entries(hist.f)) {
    for (const row of h.h ?? []) {
      const me = row[8];
      if (!me || !hist.f[me] || !row[4] || !nameOf.has(id)) continue;
      const same = hist.f[me].h.filter((r) => r[4] && days(r[4], row[4]) <= 2 && r[0] === against[row[0]]);
      if (same.length !== 1 || same[0][8]) continue;
      while (same[0].length < 8) same[0].push("");
      same[0][1] = nameOf.get(id);
      same[0][8] = id;
      linked++;
    }
  }
  return { fighters: reg.length, fights: reg.reduce((a, f) => a + f.h.length, 0), linked };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const hist = JSON.parse(readFileSync("public/data/history.json", "utf8"));
  const r = layRegional(hist, loadSource());
  writeFileSync("public/data/history.json", JSON.stringify(hist));
  console.log(`${r.fighters} regional records laid in (${r.fights} fights), ${r.linked} opponents linked -> public/data/history.json`);
}
