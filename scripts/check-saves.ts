// The saves (src/state/codec.ts, persist.ts): a career kept in parts, the same world read back.
//   - years one, three and five: what's loaded is the world that was saved, to the last field;
//   - an ordinary week writes a small share of it, and nothing nobody needs is left on the disk;
//   - a save stopped half-way leaves the one before it; a part gone or damaged opens the newest
//     backup, and says so; another tab cleaning up in the middle of a save doesn't hurt it;
//   - saves from before (tables of rows, plain JSON) open, and the next save splits them;
//   - copies, backups and deletions; a file made to break things is refused.
//   npm run check:saves
//   npm run check:saves -- --quick   (the first year only, for npm run check)

import { gzipSync } from "node:zlib";
import rosterJson from "../public/data/roster.json";
import { createWorld, repair } from "../src/world/create";
import { ovrOf } from "../src/model/attributes";
import type { RosterFile } from "../src/world/real";
import { advance, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { autoAnswer } from "../src/career/actions";
import { BrokenSave, packNow, packSave, packSliced, unpack } from "../src/state/codec";
import type { Bytes, Change, Disk } from "../src/state/disk";
import { deleteCopy, deleteSave, listBackups, listCopies, listSaves, loadPoint, loadWorld, saveCopy, saveWorld, useDisk, type SaveMeta } from "../src/state/persist";
import { SaveError, parseSave } from "../src/state/savecheck";
import type { World } from "../src/model/types";
import { packRows } from "./old-save";

const short = process.argv.includes("--quick");
const fails: string[] = [];
const ok = (what: string, yes: boolean, more = "") => {
  if (!yes) fails.push(`${what}${more ? ` (${more})` : ""}`);
  return yes;
};
const mb = (n: number) => `${(n / 1e6).toFixed(2)} MB`;
const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`;

/** The browser's storage, in memory: what a save does to it can be watched, and interrupted. */
class Memory implements Disk {
  saves = new Map<string, Bytes>();
  lines = new Map<string, SaveMeta>();
  put = 0;
  bytes = 0;
  /** Happens once, between a save's look at the disk and its writing: another tab, or the tab closing. */
  meanwhile: (() => void) | null = null;
  private under = (career: string) => `${career}#p#`;
  async metas() {
    return structuredClone([...this.lines.values()]);
  }
  async parts(career: string) {
    const at = this.under(career);
    return new Set([...this.saves.keys()].filter((k) => k.startsWith(at)).map((k) => k.slice(at.length)));
  }
  async read(key: string, career: string) {
    return { head: this.saves.get(key), parts: await this.some(career, Object.keys(this.lines.get(key)?.parts ?? {})) };
  }
  async some(career: string, names: string[]) {
    const out = new Map<string, Bytes>();
    for (const n of names) {
      const p = this.saves.get(this.under(career) + n);
      if (p !== undefined) out.set(n, p);
    }
    return out;
  }
  async write(career: string, plan: (metas: SaveMeta[], parts: Set<string>) => Change | null) {
    const then = this.meanwhile;
    this.meanwhile = null;
    then?.();
    const c = plan(await this.metas(), await this.parts(career));
    if (!c) return false;
    this.put = c.put.length;
    this.bytes = c.put.reduce((a, [, d]) => a + d.length, 0);
    for (const [k, d] of c.put) this.saves.set(k, d);
    for (const [k, m] of c.meta) this.lines.set(k, structuredClone(m));
    for (const k of c.drop) this.saves.delete(k);
    for (const k of c.dropMeta) this.lines.delete(k);
    return true;
  }
  /** Everything kept, and whether each part is one some save lists, and every listed part is there. */
  sound(): string {
    const want = new Set([...this.lines.values()].flatMap((m) => Object.keys(m.parts ?? {}).map((n) => this.under(m.id) + n)));
    const have = [...this.saves.keys()].filter((k) => k.includes("#p#"));
    const extra = have.filter((k) => !want.has(k)).length;
    const gone = [...want].filter((k) => !this.saves.has(k)).length;
    return extra || gone ? `${extra} parts nobody needs, ${gone} missing` : "";
  }
  size = () => [...this.saves.values()].reduce((a, d) => a + d.length, 0);
}

const disk = new Memory();
useDisk(disk);

const w: World = createWorld(rosterJson as unknown as RosterFile, {
  name: "Saves",
  seed: 4321,
  mode: "fighter",
  difficulty: "normal",
  created: { first: "Save", surname: "Check", sex: "M", country: "US", div: "LW", age: 21, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "phenom", start: "debut" } as never,
});
const start = w.day;
function playTo(day: number): void {
  let guard = 0;
  while (w.day < day && guard++ < 20000) {
    const r = advance(w, Math.min(7, day - w.day));
    if (r.stop?.kind === "decision") autoAnswer(w);
    const ev = fightNight(w);
    if (ev) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
    if (r.stop?.kind === "retired") break;
  }
}
/** Where two worlds first differ, for the message. */
function firstGap(a: string, b: string): string {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return `at ${i}: ...${a.slice(Math.max(0, i - 60), i + 40)}... against ...${b.slice(Math.max(0, i - 60), i + 40)}...`;
}
const same = (what: string, back: World | null, plain: string) => {
  const b = back ? JSON.stringify(back) : "nothing";
  return ok(what, b === plain, b === plain ? "" : firstGap(plain, b));
};

await saveWorld(w);
same("a new career read back", await loadWorld(w.id), JSON.stringify(w));

for (const year of short ? [1] : [1, 3, 5]) {
  playTo(start + 365 * year);
  const plain = JSON.stringify(w);
  const t0 = performance.now();
  const packed = packSave(w);
  const packMs = performance.now() - t0;
  const raw = packed.head.length + [...packed.parts.values()].reduce((a, j) => a + j.length, 0);
  const parts = new Map([...packed.parts].map(([n, j]) => [n, JSON.parse(j) as unknown]));
  const t1 = performance.now();
  const back = unpack(JSON.parse(packed.head), parts);
  const unpackMs = performance.now() - t1;
  same(`year ${year}: the parts read back`, back, plain);
  same(`year ${year}: one file read back`, unpack(parseSave(packNow(w))), plain);
  await saveWorld(w);
  const full = disk.size();
  same(`year ${year}: the save loaded`, await loadWorld(w.id), plain);
  const rows = packRows(w);
  const was = gzipSync(rows).length;
  console.log(`Year ${year}: ${mb(plain.length)} plain, ${mb(rows.length)} as it was (${mb(was)} compressed), ${mb(raw)} now in ${packed.parts.size} parts (${mb(disk.lines.get(w.id)!.size)} compressed; ${packMs.toFixed(0)} ms to pack, ${unpackMs.toFixed(0)} ms to read)`);
  ok(`year ${year}: smaller than it was`, raw < rows.length * 0.68, `${mb(raw)} against ${mb(rows.length)}`);

  // Eight weeks, a save after each: what each one writes.
  const wrote: number[] = [];
  for (let k = 0; k < 8; k++) {
    playTo(w.day + 7);
    await saveWorld(w);
    wrote.push(disk.bytes);
  }
  const size = disk.lines.get(w.id)!.size;
  const usual = [...wrote].sort((a, b) => a - b)[3];
  const mean = wrote.reduce((a, b) => a + b, 0) / wrote.length;
  console.log(`  eight weekly saves wrote ${wrote.map(kb).join(", ")}: usually ${((100 * usual) / was).toFixed(0)}% of what a save wrote before, ${((100 * mean) / was).toFixed(0)}% on average; with its backups the career takes ${mb(disk.size())} (one save ${mb(size)}; ${mb(full)} eight weeks before)`);
  ok(`year ${year}: an ordinary week's save writes a part of it`, usual < was * 0.25 && mean < was * 0.4, `${kb(usual)}, ${kb(mean)} on average, of ${kb(was)}`);
  same(`year ${year}: after eight weekly saves`, await loadWorld(w.id), JSON.stringify(w));
  ok(`year ${year}: nothing left over on the disk`, !disk.sound(), disk.sound());
}

// Written in quiet moments: the same parts, and how long the longest stretch without a pause is.
{
  const at = packSave(w);
  const sliced = await packSliced(w, () => true);
  ok("a save in quiet moments is the same save", !!sliced && sliced.head === at.head && [...sliced.parts.keys()].join() === [...at.parts.keys()].join());
  ok("a save gives way to a changed world", (await packSliced(w, () => false)) === null);
}

// Stopped half-way: the save before it stays.
{
  const before = JSON.stringify(w);
  await saveWorld(w);
  playTo(w.day + 7);
  disk.meanwhile = () => {
    throw new Error("the tab closed");
  };
  const failed = await saveWorld(w).then(() => false, () => true);
  ok("a save that stops half-way says so", failed);
  same("after a save that stopped half-way, the one before it", await loadWorld(w.id), before);
  ok("nothing half-written is left", !disk.sound(), disk.sound());
}

// Another tab saves the same career between this save's look at the disk and its writing, and
// drops the parts only the save before needed: the ones this one counted on.
{
  await saveWorld(w);
  playTo(w.day + 7);
  disk.meanwhile = () => {
    const line = disk.lines.get(w.id)!;
    const kept = new Set([...disk.lines.values()].filter((m) => m !== line).flatMap((m) => Object.keys(m.parts ?? {})));
    for (const name of Object.keys(line.parts!)) if (!kept.has(name)) disk.saves.delete(`${w.id}#p#${name}`);
    line.parts = {};
  };
  await saveWorld(w);
  ok("parts another tab dropped are written again", !disk.sound(), disk.sound());
  same("after another tab cleaned up in the middle", await loadWorld(w.id), JSON.stringify(w));
}

// Copies and backups share the parts; deleting one takes only its own.
{
  const then = JSON.stringify(w);
  const size = disk.size();
  const copy = await saveCopy(w, "Before the title fight");
  ok("a copy of a career just saved is nearly free", disk.size() - size < copy.size * 0.1, kb(disk.size() - size));
  playTo(w.day + 35);
  await saveWorld(w);
  same("a copy read back five weeks on", await loadPoint(copy), then);
  const baks = await listBackups(w.id);
  ok("a backup for each month", baks.length >= 2, String(baks.length));
  for (const b of baks) {
    const back = await loadPoint(b);
    ok(`the backup of day ${b.day} opens`, back?.day === b.day && Object.keys(back.fighters).length > 1000);
  }
  await deleteCopy(copy);
  ok("a deleted copy is gone", (await listCopies(w.id)).length === 0 && !disk.sound(), disk.sound());
  same("the career after its copy is deleted", await loadWorld(w.id), JSON.stringify(w));
}

// A part gone, then one damaged: the newest backup opens, and the player is told.
{
  await saveWorld(w);
  const baks = (await listBackups(w.id)).slice();
  const shared = new Set(baks.flatMap((b) => Object.keys(b.parts ?? {})));
  // Its backup has just been made of the same parts, unless a week has passed since.
  playTo(w.day + 7);
  await saveWorld(w);
  const own = Object.keys(disk.lines.get(w.id)!.parts!).filter((n) => !shared.has(n));
  ok("a save has parts of its own", own.length > 0);
  const key = `${w.id}#p#${own[0]}`;
  const part = disk.saves.get(key) as Uint8Array;
  const quietly = console.error;
  console.error = () => undefined;
  for (const [what, to] of [["gone", undefined], ["damaged", part.map((x, i) => (i === part.length >> 1 ? x ^ 255 : x))]] as const) {
    if (to) disk.saves.set(key, to);
    else disk.saves.delete(key);
    let said = "";
    const back = await loadWorld(w.id, (s) => (said = s));
    ok(`a part ${what}: the newest backup opens`, back?.day === baks[0].day, `day ${back?.day} against ${baks[0].day}`);
    ok(`a part ${what}: the player is told`, /damaged/.test(said), said);
  }
  // Nothing left to open: said plainly.
  const all = new Map(disk.saves);
  for (const k of [...disk.saves.keys()]) if (k.includes("#p#")) disk.saves.delete(k);
  const why = await loadWorld(w.id).then(() => "", (e: Error) => e.message);
  ok("a career with nothing to open says so", /damaged/.test(why), why);
  for (const [k, d] of all) disk.saves.set(k, d);
  disk.saves.set(key, part);
  console.error = quietly;
  same("the career, its part back", await loadWorld(w.id), JSON.stringify(w));
}

// Saves from before: tables of rows, and plain JSON, each one record. The next save splits them.
for (const [what, text] of [["format 1", packRows(w)], ["plain JSON", JSON.stringify(w)]] as const) {
  const old = new Memory();
  useDisk(old);
  const { parts: _, ...line } = disk.lines.get(w.id)!;
  old.saves.set(w.id, text);
  old.lines.set(w.id, line);
  old.saves.set(`${w.id}#bak#0`, text);
  old.lines.set(`${w.id}#bak#0`, { ...line, backupOf: w.id, slot: 0, day: w.day - 40 });
  const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)])) : v);
  const back = await loadWorld(w.id);
  ok(`${what}: an old save opens`, JSON.stringify(canon(back)) === JSON.stringify(canon(JSON.parse(JSON.stringify(w)))));
  await saveWorld(back!);
  ok(`${what}: the next save splits it`, (old.lines.get(w.id)?.parts ? Object.keys(old.lines.get(w.id)!.parts!).length : 0) > 20 && !old.sound(), old.sound());
  same(`${what}: split, and the same world`, await loadWorld(w.id), JSON.stringify(back));
  const bak = (await listBackups(w.id)).find((b) => b.slot === 0)!;
  ok(`${what}: its old backup still opens`, (await loadPoint(bak))?.id === w.id);
}
useDisk(disk);

// Deleted: nothing of it stays, and another career isn't touched.
{
  const other = { ...w, id: `${w.id}~2` };
  await saveWorld(other);
  await deleteSave(w.id);
  ok("a deleted career leaves nothing", ![...disk.saves.keys(), ...disk.lines.keys()].some((k) => k === w.id || k.startsWith(`${w.id}#`)));
  ok("another career stays", (await listSaves()).length === 1 && (await loadWorld(other.id))?.day === w.day);
}

// Files made to break things.
{
  const file = JSON.parse(packNow(w)) as Record<string, any>;
  const tryIt = (what: string, change: (f: Record<string, any>) => void, want: "refused" | "harmless") => {
    const f = structuredClone(file);
    change(f);
    const t = performance.now();
    let got = "harmless";
    try {
      unpack(parseSave(JSON.stringify(f)));
    } catch (e) {
      got = e instanceof BrokenSave || e instanceof SaveError || e instanceof TypeError ? "refused" : String(e);
    }
    ok(`a file with ${what} is ${want}`, got === want && performance.now() - t < 5000, got);
  };
  const firstPart = (f: Record<string, any>) => f.parts[f.t.fighters.g[0][2]];
  tryIt("a part missing", (f) => delete f.parts[f.t.bouts.g[0][2]], "refused");
  tryIt("a column cut short", (f) => firstPart(f).c.rec && f.parts[f.t.bouts.g[0][2]].c.day.v?.pop?.(), "refused");
  tryIt("a billion records in a block", (f) => (f.t.fighters.g[0][0] = 1e9), "refused");
  tryIt("a billion things in a list", (f) => (f.p.news = Object.assign("x", {})) && (f.parts.x = { v: { e: 1 }, n: 1e9 }), "refused");
  tryIt("a field named __proto__", (f) => (firstPart(f).k[0] = "__proto__"), "refused");
  ok("no field of a file reaches every object", ({} as Record<string, unknown>).polluted === undefined && Object.keys(Object.prototype).length === 0);
}

// A career from before 5.1: every heavyweight near 248 lb, and ONE with one kind of card. Opened, the
// heavyweights get weights of their own at the level they had; the next week ONE's calendar is its five
// series, and the cards already made stay.
{
  const old = unpack(JSON.parse(packNow(w)));
  const heavies = () => Object.values(old.fighters).filter((f) => f.div === "HW" && f.status === "active" && !f.ctrl);
  delete old.hwv;
  heavies().forEach((f, i) => { f.walk = 240 + (i % 17); });
  const level = new Map(heavies().map((f) => [f.id, ovrOf(f.attrs)]));
  delete old.promos.one.cityCount["one:to"];
  for (const f of Object.values(old.fighters)) if (f.promo === "one" && f.contract) delete f.contract.friday;
  const ones = old.upcoming.map((id) => old.events[id]).filter((e) => e.promo === "one");
  ones.forEach((e, i) => { delete e.series; e.name = `ONE ${190 + i}`; });
  const made = ones.filter((e) => e.bouts.length).map((e) => e.id);
  repair(old);
  const lb = heavies().map((f) => f.walk);
  const moved = Math.max(...heavies().map((f) => Math.abs(ovrOf(f.attrs) - level.get(f.id)!)));
  ok("an older career's heavyweights get their own weights", Math.min(...lb) < 216 && Math.max(...lb) > 262, `${Math.min(...lb)} to ${Math.max(...lb)}`);
  ok("at the level they had", moved < 0.6, `the furthest moved ${moved.toFixed(2)}`);
  const once = JSON.stringify(old);
  repair(old);
  ok("once", JSON.stringify(old) === once);
  for (let k = 0; k < 9; k++) advance(old, 1);
  const after = old.upcoming.map((id) => old.events[id]).filter((e) => e.promo === "one");
  ok("ONE's five series come into an older career", new Set(after.map((e) => e.series).filter(Boolean)).size === 5, [...new Set(after.map((e) => e.series ?? "old"))].join(", "));
  const atOne = Object.values(old.fighters).filter((f) => f.promo === "one" && f.status === "active");
  const newcomers = atOne.filter((f) => f.contract?.friday).length;
  ok("with newcomers for Friday Fights", newcomers >= atOne.length * 0.2 && newcomers <= atOne.length * 0.7, `${newcomers} of ${atOne.length}`);
  ok("its cards already made stay, the empty ones make way", after.filter((e) => !e.series).every((e) => made.includes(e.id) || e.bouts.length > 0), `${after.filter((e) => !e.series).length} of the old kind left`);
}

if (fails.length) {
  console.log(`${fails.length} problems:`);
  for (const f of fails) console.log(`  FAIL ${f.slice(0, 400)}`);
  process.exit(1);
}
console.log("The saves: ok.");
