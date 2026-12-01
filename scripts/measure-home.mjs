// How much is fighting at home worth? Read from the real fighters' Wikipedia record tables
// (CC BY-SA 4.0) as cached by scripts/build-history.mjs, no new requests: the fights where
// exactly one of the two fought in their own country, both countries known, before the
// snapshot. Prints the home fighters' record overall, on the cards and by finish: the
// numbers the fight engine's home advantage is tuned to.
//   node scripts/measure-home.mjs
import { readdirSync, readFileSync } from "node:fs";
import { parseTable } from "./build-history.mjs";

const CACHE = "node_modules/.cache/wiki";
const pages = new Map();
for (const f of readdirSync(CACHE)) {
  let j;
  try {
    j = JSON.parse(readFileSync(`${CACHE}/${f}`, "utf8"));
  } catch {
    continue;
  }
  for (const p of j?.query?.pages ?? []) {
    const t = p?.revisions?.[0]?.slots?.main?.content;
    if (t) pages.set(p.title, t);
  }
}
const hist = JSON.parse(readFileSync("public/data/history.json", "utf8")).f;
const roster = JSON.parse(readFileSync("public/data/roster.json", "utf8")).fighters;
const country = new Map(roster.map((f) => [f.id, f.c]));
const names = new Map();
{
  const text = readFileSync("src/data/countries.ts", "utf8");
  for (const m of text.matchAll(/\bC\("([A-Z-]+)",\s*"([^"]+)"/g)) names.set(m[2].toLowerCase(), m[1]);
  for (const [k, v] of [["usa", "US"], ["u.s.", "US"], ["united states of america", "US"], ["uk", "GB"], ["england", "GB"], ["scotland", "GB"], ["wales", "GB"], ["northern ireland", "GB"], ["russian federation", "RU"], ["south korea", "KR"], ["korea", "KR"], ["czechia", "CZ"], ["uae", "AE"], ["the netherlands", "NL"], ["holland", "NL"]]) if (!names.has(k)) names.set(k, v);
}
const norm = (c) => (c ? c.slice(0, 2) : null);
/** The country a location string ends with ("Las Vegas, Nevada, United States"). */
function placeOf(loc) {
  const parts = loc.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const c = names.get(parts[i]);
    if (c) return norm(c);
  }
  return null;
}
const SNAP = "2026-10-01";
const seen = new Set();
const t = { all: { n: 0, w: 0 }, dec: { n: 0, w: 0 }, fin: { n: 0, w: 0 }, us: { n: 0, w: 0 }, abroad: { n: 0, w: 0 }, abroadDec: { n: 0, w: 0 } };
let read = 0;
for (const [id, h] of Object.entries(hist)) {
  const text = pages.get(h.t);
  const mine = norm(country.get(id));
  if (!text || !mine) continue;
  const fights = parseTable(text) ?? [];
  read++;
  // The record table's rows and the shipped rows are in the same order: the shipped one has the opponent's id.
  h.h.forEach((row, i) => {
    const f = fights[i];
    if (!f || f.date !== row[4] || !f.loc || f.date > SNAP) return;
    const oid = row[8];
    const theirs = oid ? norm(country.get(oid)) : null;
    const place = placeOf(f.loc);
    if (!theirs || !place || (row[0] !== "W" && row[0] !== "L")) return;
    const homeMe = place === mine;
    const homeThem = place === theirs;
    if (homeMe === homeThem) return;
    const key = [id, oid].sort().join("|") + `|${f.date}`;
    if (seen.has(key)) return;
    seen.add(key);
    const homeWon = (row[0] === "W") === homeMe;
    const kind = /^dec/i.test(f.method) ? "dec" : /^(ko|tko|sub)/i.test(f.method) ? "fin" : null;
    t.all.n++;
    if (homeWon) t.all.w++;
    // Most events are in the United States, where the visitors who made it are often the better
    // fighters: the rest of the world is the cleaner measure.
    const where = place === "US" ? t.us : t.abroad;
    where.n++;
    if (homeWon) where.w++;
    if (place !== "US" && kind === "dec") {
      t.abroadDec.n++;
      if (homeWon) t.abroadDec.w++;
    }
    if (kind) {
      t[kind].n++;
      if (homeWon) t[kind].w++;
    }
  });
}
const pct = (x) => `${x.w} of ${x.n} (${((x.w / Math.max(1, x.n)) * 100).toFixed(1)}%)`;
console.log(`${read} record tables read; fights with exactly one fighter at home, both countries known:`);
console.log(`  the home fighter won ${pct(t.all)}`);
console.log(`  on the judges' cards ${pct(t.dec)}; by finish ${pct(t.fin)}`);
console.log(`  in the United States ${pct(t.us)}; elsewhere ${pct(t.abroad)}, on the cards elsewhere ${pct(t.abroadDec)}`);
