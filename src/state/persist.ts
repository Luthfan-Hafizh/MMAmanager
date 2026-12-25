// Saves: each career in parts (state/codec.ts), compressed, in the browser's storage
// (state/disk.ts), plus export and import. A save writes the parts that changed since the last
// one, and the monthly backups and the player's copies list the same parts, so the fights of
// years ago are on the disk once however many saves hold them. A save from before that was one
// record: it still loads, and the next save of the career splits it.

import type { World } from "../model/types";
import { BrokenSave, basesOf, packNow, packSave, packSliced, partsOf, unpack, type Bases, type PackedHead, type PackedSave } from "./codec";
import { browserDisk, partKey, type Bytes, type Change, type Disk } from "./disk";
import { OLDEST_SAVE, SAVE_VERSION } from "../world/saveversion";
import { loadRoster } from "./roster";
import { SaveError, checkSave, parseSave, readSaveText } from "./savecheck";
import { fmtDate, ymd } from "../core/time";
import { amRecordText, fullName, nameLines, rankOf, recordText } from "../world/core";
import { amRankOf } from "../world/amateur";
import { glanceOf } from "./glance";

export interface SaveMeta {
  id: string;
  name: string;
  mode: World["career"]["mode"];
  who: string;
  day: number;
  savedAt: number;
  version: number;
  size: number;
  /** The fighter at a glance, for the title screen (saves from before 4.1 have none of it). */
  rec?: string;
  div?: string;
  promo?: string;
  rank?: number | null;
  clients?: number;
  /** The difficulty (4.3 on). */
  diff?: string;
  /** The name as a stage sets it, and where the career stands in a sentence (5.0 on). */
  first?: string;
  last?: string;
  line?: string;
  /** A backup copy: the career it belongs to, and its slot. */
  backupOf?: string;
  slot?: number;
  /** A copy saved by the player: the career it belongs to, its name and where it's kept. */
  copyOf?: string;
  label?: string;
  key?: string;
  /** The parts the save is made of, with the size of each (saves from before them have none). */
  parts?: Record<string, number>;
}

/** The most copies a career keeps (the monthly backups don't count). */
export const MAX_COPIES = 10;
const copyKey = (id: string, stamp: number) => `${id}#copy#${stamp}`;

// Backups: the first save of every month of game time also goes in one of three
// rotating slots, so the last three months can be restored from the title screen.
const BACKUPS = 3;
const bakKey = (id: string, slot: number) => `${id}#bak#${slot}`;
const monthOf = (day: number) => {
  const t = ymd(day);
  return t.y * 12 + t.m;
};
/** The month of each career's last save since the game was opened. */
const lastMonth = new Map<string, number>();

/** The open career's parts as last written whole: its next save is told against them. */
let told: { id: string; bases: Bases } | null = null;
const basesFor = (id: string) => (told?.id === id ? told.bases : undefined);

/** Where a save's line in the list is kept, and the save itself. */
const keyOf = (m: SaveMeta) => (m.backupOf !== undefined && m.slot !== undefined ? bakKey(m.backupOf, m.slot) : m.key ?? m.id);

let disk: Disk = browserDisk;
/** Keep the saves somewhere else (scripts/check-saves.ts keeps them in memory). */
export function useDisk(d: Disk): void {
  disk = d;
  lastMonth.clear();
  told = null;
}

async function gzip(text: string): Promise<Bytes> {
  if (typeof CompressionStream === "undefined") return text;
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(data: Bytes): Promise<string> {
  if (typeof data === "string") return data;
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}

const sizeOf = (d: Bytes) => (typeof d === "string" ? d.length : d.byteLength);

export function metaOf(w: World, size = 0): SaveMeta {
  const first = w.career.fighters[0] ? w.fighters[w.career.fighters[0]] : undefined;
  const am = first?.amateur ? amRankOf(w, first) : null;
  return {
    id: w.id,
    name: w.name,
    mode: w.career.mode,
    who: w.career.mode === "manager" ? w.career.agency?.name ?? w.career.name : first ? fullName(first) : w.career.name,
    day: w.day,
    savedAt: Date.now(),
    version: w.v,
    size,
    rec: first ? (first.amateur ? amRecordText(first) : recordText(first)) : undefined,
    div: first?.div,
    promo: first?.promo ?? undefined,
    rank: first ? (am ? (am.champ ? 0 : am.rank) : rankOf(w, first)) : undefined,
    clients: w.career.mode === "manager" ? w.career.fighters.length : undefined,
    diff: w.career.difficulty ?? "normal",
    ...(w.career.mode !== "manager" && first ? nameLines(first) : {}),
    line: glanceOf(w),
  };
}

// ---------- writing ----------

/** The parts a career's saves list, and the size of each. */
function listed(metas: SaveMeta[], id: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of metas) if (m.id === id) for (const [name, size] of Object.entries(m.parts ?? {})) out.set(name, size);
  return out;
}

/** The parts of a career that none of these saves needs. */
const unlisted = (metas: SaveMeta[], id: string, have: Set<string>) => {
  const needed = listed(metas, id);
  return [...have].filter((name) => !needed.has(name)).map((name) => partKey(id, name));
};

/**
 * Write a save under the keys `under` gives, all in one go. Only the parts the disk doesn't have
 * are compressed and written, and the ones no save of the career needs any more are dropped.
 */
async function write(packed: PackedSave, meta: SaveMeta, under: (metas: SaveMeta[]) => [key: string, more: Partial<SaveMeta>][]): Promise<SaveMeta> {
  const id = meta.id;
  const head = await gzip(packed.head);
  const made = new Map<string, Bytes>();
  // Another tab on the same career may drop a part between the look and the write: then the
  // second time round every part is made ready.
  for (const all of [false, true]) {
    const [metas, have] = await Promise.all([disk.metas(), disk.parts(id)]);
    const known = listed(metas, id);
    await Promise.all(
      [...packed.parts].map(async ([name, json]) => {
        if (!made.has(name) && (all || !have.has(name) || !known.has(name))) made.set(name, await gzip(json));
      }),
    );
    let out: SaveMeta | null = null;
    await disk.write(id, (now, there) => {
      const sizes = listed(now, id);
      const parts: Record<string, number> = {};
      let size = sizeOf(head);
      for (const name of packed.parts.keys()) {
        const data = made.get(name);
        const n = data !== undefined ? sizeOf(data) : there.has(name) ? sizes.get(name) : undefined;
        if (n === undefined) return null;
        parts[name] = n;
        size += n;
      }
      const lines = under(now).map(([key, more]): [string, SaveMeta] => [key, { ...meta, ...more, size, parts }]);
      const after = new Map(now.map((m) => [keyOf(m), m]));
      for (const [key, m] of lines) after.set(key, m);
      out = lines[0][1];
      return {
        put: [...[...made].filter(([name]) => !there.has(name)).map(([name, data]): [string, Bytes] => [partKey(id, name), data]), ...lines.map(([key]): [string, Bytes] => [key, head])],
        meta: lines,
        drop: unlisted([...after.values()], id, there),
        dropMeta: [],
      };
    });
    if (out) {
      told = { id, bases: packed.bases };
      return out;
    }
  }
  throw new Error("The save couldn't be written.");
}

/** What deleting these saves of a career takes with it: the saves, and the parts only they needed. */
function without(metas: SaveMeta[], have: Set<string>, id: string, keys: string[]): Change {
  const gone = new Set(keys);
  return { put: [], meta: [], drop: [...keys, ...unlisted(metas.filter((m) => !gone.has(keyOf(m))), id, have)], dropMeta: keys };
}

/**
 * Write the career. With `still`, the writing is done in the browser's quiet moments and
 * gives way (null, nothing written) when `still` says the world has changed meanwhile.
 */
export async function saveWorld(w: World, still?: () => boolean): Promise<SaveMeta | null> {
  const packed = still ? await packSliced(w, still, basesFor(w.id)) : packSave(w, basesFor(w.id));
  if (!packed) return null;
  const meta = metaOf(w);
  const month = monthOf(w.day);
  const slot = month % BACKUPS;
  const before = lastMonth.get(w.id);
  const saved = await write(packed, meta, (metas) => {
    // The first save of a month. After the game is opened again, the slot itself says whether this month has its backup.
    const there = metas.find((m) => m.backupOf === w.id && m.slot === slot);
    const due = before === undefined ? !there || monthOf(there.day) !== month : before !== month;
    return due ? [[meta.id, {}], [bakKey(meta.id, slot), { backupOf: meta.id, slot }]] : [[meta.id, {}]];
  });
  lastMonth.set(meta.id, month);
  return saved;
}

/** Save a copy of the career as it is now, under a name ("Before the title fight"). */
export async function saveCopy(w: World, label: string): Promise<SaveMeta> {
  const have = await listCopies(w.id);
  if (have.length >= MAX_COPIES) throw new Error(`A career keeps ${MAX_COPIES} copies: delete one first.`);
  const key = copyKey(w.id, Date.now());
  return write(packSave(w, basesFor(w.id)), metaOf(w), () => [[key, { copyOf: w.id, label: label.trim().slice(0, 60) || "A copy", key }]]);
}

export async function deleteCopy(m: SaveMeta): Promise<void> {
  const key = m.key;
  if (key) await disk.write(m.id, (metas, have) => without(metas, have, m.id, [key]));
}

/** A career gone for good, with its backups, its copies and every part of them. */
export async function deleteSave(id: string): Promise<void> {
  (await import("./live")).dropWorldTapes(id);
  await disk.write(id, (metas, have) => without(metas, have, id, [...new Set([id, ...Array.from({ length: BACKUPS }, (_, k) => bakKey(id, k)), ...metas.filter((m) => m.id === id).map(keyOf)])]));
  lastMonth.delete(id);
  if (told?.id === id) told = null;
}

// ---------- the lists ----------

const metas = () => disk.metas().catch((): SaveMeta[] => []);

export async function listSaves(): Promise<SaveMeta[]> {
  return (await metas()).filter((m) => !m.backupOf && !m.copyOf).sort((a, b) => b.savedAt - a.savedAt);
}

/** A career's backups, newest game date first. */
export async function listBackups(id: string): Promise<SaveMeta[]> {
  return (await metas()).filter((m) => m.backupOf === id).sort((a, b) => b.day - a.day);
}

/** The copies the player saved of a career, newest first. */
export async function listCopies(id: string): Promise<SaveMeta[]> {
  return (await metas()).filter((m) => m.copyOf === id).sort((a, b) => b.savedAt - a.savedAt);
}

// ---------- reading ----------

/** A save as it was written, whatever wrote it. Null when there is none; throws when it's damaged. */
async function read(key: string, id: string): Promise<World | null> {
  const { head, parts } = await disk.read(key, id);
  if (head === undefined) return null;
  const data = JSON.parse(await gunzip(head)) as PackedHead;
  if (data?.packed !== 2) return unpack(data);
  const names = partsOf(data);
  const missing = names.filter((name) => !parts.has(name));
  if (missing.length) for (const [name, part] of await disk.some(id, missing)) parts.set(name, part);
  const texts = new Map(
    await Promise.all(
      names.map(async (name): Promise<[string, string]> => {
        const part = parts.get(name);
        if (part === undefined) throw new BrokenSave("A part of the save is missing.");
        return [name, await gunzip(part)];
      }),
    ),
  );
  const w = unpack(data, new Map([...texts].map(([name, text]) => [name, JSON.parse(text) as unknown])));
  told = { id, bases: basesOf(data, (name) => texts.get(name)) };
  return w;
}

/**
 * The career, as last saved. When that save is damaged, the newest backup that can be read
 * opens instead, and `say` is told so.
 */
export async function loadWorld(id: string, say?: (what: string) => void): Promise<World | null> {
  const w = await read(id, id).catch((e: unknown) => {
    console.error(e);
    return undefined;
  });
  if (w) return upToDate(w);
  const baks = await listBackups(id);
  for (const b of baks) {
    const back = await read(keyOf(b), id).catch(() => null);
    if (!back) continue;
    say?.(`The last save was damaged, so this is the backup from ${fmtDate(back.day)}.`);
    return upToDate(back);
  }
  if (w === null && !baks.length) return null;
  throw new Error("This career's save is damaged, and it has no backup that can be read. A copy you saved, or a file you exported, still opens.");
}

/** A copy or a backup, read back like a save. */
export async function loadPoint(m: SaveMeta): Promise<World | null> {
  const w = await read(keyOf(m), m.id).catch((e: unknown) => {
    console.error(e);
    throw new Error("That save is damaged: it can't be opened.");
  });
  return w && upToDate(w);
}

/** Bring an older save up to date; the roster file fills in what old saves did not keep. */
async function upToDate(w: World): Promise<World> {
  // The world's code loads with the first save opened, not with the title screen.
  const { migrate, repair } = await import("../world/create");
  repair(w);
  if (w.v >= SAVE_VERSION) return w;
  return migrate(w, await loadRoster().catch(() => null));
}

export function compatible(m: SaveMeta | World): boolean {
  const v = "version" in m ? m.version : m.v;
  return v >= OLDEST_SAVE && v <= SAVE_VERSION;
}

export function exportWorld(w: World): void {
  w.career.lastExport = w.day;
  const blob = new Blob([packNow(w)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  const who = metaOf(w).who.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  a.download = `mma-manager-${who}-${w.day}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/**
 * A save from a file, checked before it's trusted (state/savecheck.ts): too big, a bomb of a .gz,
 * tricky names, values out of range, broken links. Returns the career and what was repaired.
 */
export async function importFile(file: File): Promise<{ world: World; fixes: string[] }> {
  const text = await readSaveText(file);
  let w: World;
  try {
    w = unpack(parseSave(text));
  } catch (e) {
    if (e instanceof SaveError) throw e;
    throw new SaveError(e instanceof BrokenSave ? "This save file is damaged: part of it is missing." : "That file is not an MMA Manager save.");
  }
  if (!w || typeof w !== "object" || !w.fighters || !w.career) throw new SaveError("That file is not an MMA Manager save.");
  if (!compatible(w)) throw new SaveError(`This save is from another version of the game (format ${w.v}).`);
  const fixes = checkSave(w);
  try {
    return { world: await upToDate(w), fixes };
  } catch {
    throw new SaveError("That save is damaged in a way the game can't repair: it wasn't opened, and your careers are as they were.");
  }
}
