// The real heavyweights' weights: what they last weighed in at, from the "weight" field of their
// English Wikipedia infoboxes (CC BY-SA 4.0), as cached by scripts/build-history.mjs; no new
// requests. Heavyweight has a limit and no weight, so these differ by forty pounds, and the game
// lets them (data/body.ts). Writes src/data/heavyweights.json ({ id: pounds }).
//   node scripts/build-weights.mjs [cache folder]
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const CACHE = process.argv[2] ?? "node_modules/.cache/wiki";
const hist = JSON.parse(readFileSync("public/data/history.json", "utf8")).f;
const roster = JSON.parse(readFileSync("public/data/roster.json", "utf8")).fighters.filter((f) => f.d === "HW");
const byTitle = new Map(roster.filter((f) => hist[f.id]?.t).map((f) => [hist[f.id].t, f.id]));

// An article that says exactly 265 may only be giving the class limit. Checked against a weigh-in
// report: Boser's last was 244.5, and Mahjoub's isn't given anywhere, so the game draws his.
const CHECKED = { "ufc-tanner-boser": 245, "ufc-javad-mahjoub": null };

/** The infobox's weight in pounds: "255 lb", "{{convert|107|kg|lb}}", or a bare number under weight_lb. */
function poundsOf(text) {
  for (const m of text.matchAll(/\|\s*(weight(?:_lbs?)?)\s*=\s*([^\n]*)/gi)) {
    const conv = /convert\|([\d.]+)\|(lb|kg)/i.exec(m[2]);
    if (conv) return Math.round(conv[2].toLowerCase() === "kg" ? Number(conv[1]) * 2.20462 : Number(conv[1]));
    const lb = /([\d.]+)\s*lb/i.exec(m[2]) ?? (/_lb/i.test(m[1]) ? /^\s*([\d.]+)/.exec(m[2]) : null);
    if (lb) return Math.round(Number(lb[1]));
  }
  return null;
}

const out = {};
for (const file of readdirSync(CACHE)) {
  const raw = readFileSync(`${CACHE}/${file}`, "utf8");
  if (!raw.includes("weight")) continue;
  let j;
  try {
    j = JSON.parse(raw);
  } catch {
    continue;
  }
  for (const p of j?.query?.pages ?? []) {
    const id = byTitle.get(p?.title);
    const text = p?.revisions?.[0]?.slots?.main?.content;
    const lb = id && text ? poundsOf(text) : null;
    // Over the light heavyweights' limit and near the class's own: anything else isn't a heavyweight's weigh-in.
    if (lb && lb > 205 && lb <= 266) out[id] = Math.min(lb, 265);
  }
}
for (const [id, lb] of Object.entries(CHECKED)) if (lb === null) delete out[id]; else out[id] = lb;
const ids = Object.keys(out).sort();
writeFileSync("src/data/heavyweights.json", `{\n${ids.map((id) => ` "${id}": ${out[id]}`).join(",\n")}\n}\n`);
const l = ids.map((id) => out[id]).sort((a, b) => a - b);
console.log(`${ids.length} of ${roster.length} real heavyweights with a weigh-in: ${l[0]} to ${l[l.length - 1]} lb, the middle one ${l[l.length >> 1]}; ${l.filter((x) => x >= 260).length} at 260 or more, ${l.filter((x) => x < 240).length} under 240`);
