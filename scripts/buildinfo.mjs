// What the title screen tells about this build, read from the data files when the app is built:
// the version, the date, how many real fighters the roster holds, its champions and the real
// cards ahead (for the ticker). Both Vite and scripts/run.mjs define it as __BUILD__.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function buildInfo(root = ".") {
  const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
  const pkg = read("package.json");
  const roster = read("public/data/roster.json");
  const cards = read("src/data/real-cards.json");
  const name = new Map(roster.fighters.map((f) => [f.id, f.n]));
  const champs = [];
  for (const promo of ["ufc", "pfl"]) {
    const src = promo === "ufc" ? Object.fromEntries(Object.entries(roster.ufc.ranks).map(([d, r]) => [d, r.c])) : roster.pfl.champs;
    for (const [div, id] of Object.entries(src)) if (id && name.has(id)) champs.push([promo, div, name.get(id)]);
  }
  const ahead = cards.events.slice(0, 8).filter((e) => e.bouts.length).map((e) => [e.promo, e.name, e.date, e.city, name.get(e.bouts[0].a) ?? "", name.get(e.bouts[0].b) ?? ""]);
  return { version: pkg.version, date: new Date().toISOString().slice(0, 10), roster: roster.fighters.length, rosterDate: roster.date, champs, ahead };
}

export const buildDefine = (root = ".") => ({ __BUILD__: JSON.stringify(buildInfo(root)) });
