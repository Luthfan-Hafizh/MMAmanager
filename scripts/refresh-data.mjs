// Every real-data builder in order, then what changed. One command for a data update:
//   npm run data:refresh                  (all of it; Wikipedia answers come from the cache when they're there)
//   npm run data:refresh -- --offline     (only the steps that read caches: no requests at all)
//   npm run data:refresh -- --only=teams,roster
//
// The steps, and what each writes (the dates come from scripts/snapshot.mjs):
//   ufc      scripts/build-ufc.mjs      -> data-src/update-<date>.json (UFC.com rankings and profiles, one page
//                                          every 15 seconds; Wikipedia's results and roster; requests)
//   history  scripts/build-history.mjs --search -> public/data/history.json (Wikipedia record tables; requests)
//   regional scripts/build-regional.mjs -> data-src/regional-<date>.json (KSW, Cage Warriors and LFA: their lists
//                                          and each fighter's own article; requests)
//   events   scripts/build-events.mjs   -> public/data/history.json   (adds records from event pages, and the
//                                          regional scene's; requests)
//   cards    scripts/build-cards.mjs    -> src/data/real-cards.json   (the real cards from the world's first day; requests)
//   teams    scripts/build-teams.mjs    -> src/data/teams.json        (from the cache)
//   amateur  scripts/build-amateur.mjs  -> src/data/amateur-real.json (from the cache)
//   stances  scripts/build-stance.mjs   -> src/data/stances.json      (from the cache)
//   roster   scripts/build-data.mjs     -> public/data/roster.json    (from data-src/ and the files above)
//   lineage  scripts/build-lineage.mjs --refresh -> public/data/lineage.json (Wikipedia champions lists, cut
//                                          at the roster's champions; requests)
//   titles   scripts/build-data.mjs     -> public/data/roster.json    (again, with the reigns' real dates)
// The report compares each file before and after and is also written to
// node_modules/.cache/refresh-report.txt.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { REGIONAL, UPDATE } from "./snapshot.mjs";

const STEPS = [
  { id: "ufc", script: "scripts/build-ufc.mjs", out: UPDATE, net: true },
  { id: "history", script: "scripts/build-history.mjs", args: ["--search"], out: "public/data/history.json", net: true },
  { id: "regional", script: "scripts/build-regional.mjs", out: REGIONAL, net: true },
  { id: "events", script: "scripts/build-events.mjs", out: "public/data/history.json", net: true },
  { id: "cards", script: "scripts/build-cards.mjs", out: "src/data/real-cards.json", net: true },
  { id: "teams", script: "scripts/build-teams.mjs", out: "src/data/teams.json" },
  { id: "amateur", script: "scripts/build-amateur.mjs", out: "src/data/amateur-real.json" },
  { id: "stances", script: "scripts/build-stance.mjs", out: "src/data/stances.json" },
  { id: "roster", script: "scripts/build-data.mjs", out: "public/data/roster.json" },
  { id: "lineage", script: "scripts/build-lineage.mjs", args: ["--refresh"], out: "public/data/lineage.json", net: true },
  { id: "titles", script: "scripts/build-data.mjs", out: "public/data/roster.json" },
];

const offline = process.argv.includes("--offline");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
const read = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null);
const lines = [];
const say = (s) => {
  console.log(s);
  lines.push(s);
};

/** What each file holds, in a few numbers and a set of keys to compare. */
const views = {
  ufc: (j) => ({ n: Object.keys(j?.fighters ?? {}).length + (j?.added?.length ?? 0), keys: new Set([...Object.keys(j?.fighters ?? {}).map((k) => `changed ${k}`), ...(j?.added ?? []).map((f) => `added ${f.id}`), ...Object.entries(j?.left ?? {}).map(([k, v]) => `left ${k}:${v}`)]) }),
  events: (j) => ({ n: Object.values(j?.f ?? {}).filter((x) => x.ev).length, rows: Object.values(j?.f ?? {}).filter((x) => x.ev).reduce((a, x) => a + (x.h?.length ?? 0), 0), keys: new Set(Object.entries(j?.f ?? {}).filter(([, x]) => x.ev).map(([k, x]) => `${k}:${x.h.length}`)) }),
  regional: (j) => {
    const all = ["ksw", "cw", "lfa"].flatMap((p) => j?.[p]?.fighters ?? []);
    return { n: all.length, rows: all.reduce((a, f) => a + f.h.length, 0), keys: new Set(all.map((f) => `${f.id}:${f.record.w}-${f.record.l}`)) };
  },
  cards: (j) => ({ n: j?.events?.length ?? 0, rows: (j?.events ?? []).reduce((a, e) => a + e.bouts.length, 0), keys: new Set((j?.events ?? []).map((e) => `${e.promo} ${e.date} ${e.name}:${e.bouts.map((b) => `${b.a}/${b.b}`).join(",")}`)) }),
  history: (j) => ({ n: Object.keys(j?.f ?? {}).length, rows: Object.values(j?.f ?? {}).reduce((a, x) => a + (x.h?.length ?? 0), 0), keys: new Set(Object.keys(j?.f ?? {})) }),
  lineage: (j) => {
    const keys = new Set();
    for (const [promo, divs] of Object.entries(j ?? {})) if (divs && typeof divs === "object") for (const [d, v] of Object.entries(divs)) keys.add(`${promo}/${d}:${JSON.stringify(v?.cur ?? v?.[0] ?? null).slice(0, 80)}`);
    return { n: keys.size, keys };
  },
  // { gym: fighter -> gym, add: new gyms, city: gym -> city }
  teams: (j) => {
    const keys = new Set();
    for (const part of ["gym", "add", "city"]) for (const [k, v] of Object.entries(j?.[part] ?? {})) keys.add(`${part} ${k}:${JSON.stringify(v).slice(0, 60)}`);
    return { n: keys.size, keys };
  },
  // { f: fighter -> amateur record and medals }
  amateur: (j) => ({ n: Object.keys(j?.f ?? {}).length, keys: new Set(Object.entries(j?.f ?? {}).map(([k, v]) => `${k}:${JSON.stringify(v).slice(0, 60)}`)) }),
  stances: (j) => ({ n: Object.keys(j ?? {}).length, keys: new Set(Object.entries(j ?? {}).map(([k, v]) => `${k}:${v}`)) }),
  roster: (j) => ({ n: j?.fighters?.length ?? 0, gyms: (j?.gyms ?? []).length, keys: new Set((j?.fighters ?? []).map((f) => f.id)), date: j?.date }),
  titles: (j) => ({ n: Object.keys(j?.titles ?? {}).length, keys: new Set(Object.entries(j?.titles ?? {}).map(([k, v]) => `${k}:${JSON.stringify(v)}`)) }),
};

const t0 = Date.now();
say(`Data refresh ${new Date().toISOString().slice(0, 10)}${offline ? " (offline)" : ""}`);
for (const s of STEPS) {
  if (only.length && !only.includes(s.id)) continue;
  if (offline && s.net) {
    say(`- ${s.id}: skipped (it makes requests)`);
    continue;
  }
  const before = views[s.id](read(s.out));
  const t = Date.now();
  const r = spawnSync(process.execPath, [s.script, ...(s.args ?? [])], { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
  const last = `${r.stdout ?? ""}`.trim().split("\n").filter(Boolean).pop() ?? "";
  if (r.status !== 0) {
    say(`- ${s.id}: FAILED (${(r.stderr || last).trim().split("\n").pop()})`);
    process.exitCode = 1;
    break;
  }
  const after = views[s.id](read(s.out));
  const added = [...after.keys].filter((k) => !before.keys.has(k));
  const gone = [...before.keys].filter((k) => !after.keys.has(k));
  const extra = s.id === "roster" ? `; ${before.gyms} -> ${after.gyms} gyms; snapshot ${after.date}` : s.id === "history" || s.id === "regional" || s.id === "events" || s.id === "cards" ? `; ${before.rows} -> ${after.rows} fights` : "";
  say(`- ${s.id}: ${before.n} -> ${after.n}${extra}; ${added.length} new or changed, ${gone.length} gone or changed (${((Date.now() - t) / 1000).toFixed(1)} s)${last ? `\n    ${last.slice(0, 200)}` : ""}`);
  if (added.length && added.length <= 12) say(`    new: ${added.map((k) => k.split(":")[0]).join(", ")}`);
  if (gone.length && gone.length <= 12) say(`    gone: ${gone.map((k) => k.split(":")[0]).join(", ")}`);
}
say(`Done in ${((Date.now() - t0) / 1000).toFixed(1)} s. Next: npm run check, then look at the report above before committing.`);
mkdirSync("node_modules/.cache", { recursive: true });
writeFileSync("node_modules/.cache/refresh-report.txt", lines.join("\n") + "\n");
