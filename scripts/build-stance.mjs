// Real stances for the real fighters, from the "stance" field of their English Wikipedia
// infoboxes (CC BY-SA 4.0), as cached by scripts/build-history.mjs; no new requests.
// Writes src/data/stances.json ({ id: "o" | "s" | "w" }) and prints how the stances did
// against each other in the real fights where both stances are known: the number the
// fight engine's open-stance edge is tuned to.
//   node scripts/build-stance.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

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

/** The infobox's stance, as one letter: orthodox, southpaw or switch. */
function stanceOf(text) {
  const m = /\|\s*stance\s*=\s*([^\n|}]*)/i.exec(text);
  if (!m) return null;
  const v = m[1].replace(/\[\[|\]\]|<[^>]+>|\{\{[^}]*\}\}/g, "").toLowerCase();
  if (/switch|both|ambidex/.test(v)) return "w";
  if (/south|left/.test(v)) return "s";
  if (/ortho|right|convent/.test(v)) return "o";
  return null;
}

const out = {};
for (const [id, h] of Object.entries(hist)) {
  const text = pages.get(h.t);
  const s = text ? stanceOf(text) : null;
  if (s) out[id] = s;
}
const ids = Object.keys(out).sort();
const sorted = Object.fromEntries(ids.map((id) => [id, out[id]]));
writeFileSync("src/data/stances.json", JSON.stringify(sorted, null, 0).replace(/,"/g, ',\n"') + "\n");
const count = (s) => ids.filter((id) => out[id] === s).length;
console.log(`${ids.length} real stances of ${Object.keys(hist).length} fighters with a Wikipedia record: ${count("o")} orthodox, ${count("s")} southpaw, ${count("w")} switch`);

// How the stances did against each other, in the real fights where both are known: each
// fight once, counted by stance (whichever fighter's record it was read from).
const seen = new Set();
const pair = {};
for (const [id, h] of Object.entries(hist)) {
  const me = out[id];
  if (!me) continue;
  for (const row of h.h) {
    const [r, , , event, date, , , , oid] = row;
    const them = oid ? out[oid] : null;
    if (!them || them === me || (r !== "W" && r !== "L")) continue;
    const key = [id, oid].sort().join("|") + `|${date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const k = [me, them].sort().join("");
    pair[k] ??= {};
    const winner = r === "W" ? me : them;
    pair[k][winner] = (pair[k][winner] ?? 0) + 1;
    void event;
  }
}
const name = { o: "orthodox", s: "southpaw", w: "switch" };
for (const [k, v] of Object.entries(pair).sort()) {
  const [a, b] = k.split("");
  const n = (v[a] ?? 0) + (v[b] ?? 0);
  console.log(`  ${name[a]} against ${name[b]}: ${n} fights, ${name[a]} won ${v[a] ?? 0} (${(((v[a] ?? 0) / n) * 100).toFixed(1)}%)`);
}
