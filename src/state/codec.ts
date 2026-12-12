// Saves as columns, in parts (format 2). The world's big collections (the bouts, the
// fighters, the events) are cut into blocks of records, and each block is written column by
// column: every fighter's chin, then every fighter's power. Values of a kind sit together, so
// they can be told in short (the same word for a hundred bouts, ids a step apart, whole
// numbers as the difference from the one before) and compress well. An eight-year career comes
// to about half its plain JSON, and nothing is dropped: unpacking gives back the same world,
// down to the order of each record's fields.
//
// Every block is a part of its own, named after its contents, and so is every large
// collection outside the tables. A save writes the parts that aren't on the disk yet
// (state/persist.ts), so the fights of years ago, which never change, are written once. The
// fighters' fields are kept apart by how often they change (the name never, the attributes once
// a month, the record after a fight). And a part that changed a little since it was last
// written whole is told against that one, as the values that moved: a hundred fighters fight in
// a week, and the other ten thousand aren't written again.
//
// The writing goes a block at a time, so a save made in the browser's quiet moments can stop
// between blocks and let the page get on with things (packSliced).
//
// Format 1 (rows of values with the field names written once) and plain JSON still load.

import type { World } from "../model/types";

type Rec = Record<string, unknown>;

/**
 * A column: one field's values, for the records that have it.
 *   [..]      the values as they are
 *   {e}       the same value every time
 *   {d, x}    few different words: the words, and which one each value is
 *   {i, s, v} ids: a prefix and a number in base 36 ("b-45i"), whole or (s) as the step from the
 *             one before; anything else in the column stays a word
 *   {l, v}    whole numbers, each as the step from the one `l` places before
 *   {b}       records, as a block of their own
 *   {t}       lists all of one length, a column for each place
 *   {a, v}    lists: how long each is, then everything in them in one column
 *   {h, z|y}  values with gaps (null): the values, and where the gaps are (z) or, when most are
 *             gaps, where the values are (y), each place as the step from the one before
 *   {m, at, v} the same column in the part this one is told against (`m` values of it; `p` once
 *             the two are put together), and the values that moved, with where they are
 */
type Col =
  | unknown[]
  | { e: unknown }
  | { d: unknown[]; x: number[] }
  | { i: string; s: 0 | 1; v: (number | string)[] }
  | { l: number; v: number[] }
  | { b: Block }
  | { t: Col[] }
  | { a: Col; v: Col }
  | { h: Col; z: number[] }
  | { h: Col; y: number[] }
  | { m: number; at: number[]; v: Col; p?: Col };

/** Records as columns: the fields, the sets of fields a record can have (in its own order), which set each has, and the columns. */
interface Block {
  k: string[];
  s: number[][];
  r: Col;
  c: Record<string, Col>;
}

/** A part of a table's block: the fields and sets of a block go with the part that changes most. */
interface TablePart extends Partial<Block> {
  /** The block's records, and how many values a column has when not every record has the field. */
  n: number;
  x: Record<string, number>;
  c: Record<string, Col>;
}

/** The parts as last written whole, by table, block and place: what the next save is told against. */
export type Bases = Map<string, { name: string; json: string }>;

/** A large collection outside the tables: a list, or a map by key. */
type BasePart = { v: Col; n: number } | { m: string[]; v: Col };

interface TableIndex {
  n: number;
  /** The blocks: how many records, which block it is, and the names of its parts ("whole+changes" for one told against another). */
  g: [number, string, ...string[]][];
  /** Which block each record is in, when they don't simply follow one another. */
  o?: Col;
  /** The map's keys, when they aren't the records' own ids. */
  keys?: string[];
}

/** The head of a save: everything small, and where the rest is. */
export interface PackedHead {
  packed: 2;
  /** The world's fields, in order. */
  w: string[];
  /** The small ones, as they are. */
  b: Rec;
  /** The large ones: the part each is in. */
  p: Record<string, string>;
  t: Record<string, TableIndex>;
  /** An exported file has its parts with it. */
  parts?: Record<string, unknown>;
}

/** A packed save: the head, and each part by name, as JSON; and the parts the next one can be told against. */
export interface PackedSave {
  head: string;
  parts: Map<string, string>;
  bases: Bases;
}

/** How a collection is cut: records to a block, and the fields that go in parts of their own because they change less often. */
interface Cut {
  size: number;
  apart: string[][];
}

const TABLES: Record<string, Cut> = {
  fighters: {
    size: 512,
    apart: [
      // Once a month (world/development.ts), and now and then after a knockout.
      ["attrs", "hx", "sharp"],
      // Hardly ever: who they are.
      ["id", "first", "surname", "nick", "sex", "country", "hometown", "birth", "height", "reach", "reachGuess", "stance", "walk", "frame", "fam", "hid", "pers", "base", "tech", "am", "amateur", "official", "real", "prior", "pedigree", "medals", "xrec", "gym", "fatigue", "morale"],
    ],
  },
  bouts: { size: 512, apart: [] },
  events: { size: 512, apart: [] },
};

/** A collection outside the tables this long in JSON is a part of its own. */
const LARGE = 12_000;

const isRec = (v: unknown): v is Rec => !!v && typeof v === "object" && !Array.isArray(v);
/** Names JavaScript treats specially: never a field of ours, so never made into one. */
const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);

// ---------- writing ----------

/** A value as JSON would keep it: nothing for a number that isn't one. */
const norm = (v: unknown) => (v === undefined || typeof v === "function" || typeof v === "symbol" || (typeof v === "number" && !Number.isFinite(v)) ? null : v);

const digits = (n: number): number => {
  let d = n < 0 ? 2 : 1;
  for (let a = Math.abs(n); a >= 10; a /= 10) d++;
  return d;
};

const ID = /^([a-z]+-)([0-9a-z]{1,8})$/;
/** The number in an id with this prefix, or -1 when it isn't one (or doesn't write back the same). */
function idNumber(v: string, prefix: string): number {
  if (!v.startsWith(prefix)) return -1;
  const rest = v.slice(prefix.length);
  if (!rest || rest.length > 8) return -1;
  const n = parseInt(rest, 36);
  return Number.isSafeInteger(n) && n >= 0 && n.toString(36) === rest ? n : -1;
}

/** Values as a column, the shortest way that reads back the same. */
function column(raw: unknown[]): Col {
  const vals = raw.map(norm);
  const n = vals.length;
  if (n < 2) return vals;
  let nulls = 0;
  let words = 0;
  let flags = 0;
  let whole = 0;
  let lists = 0;
  let recs = 0;
  let same = true;
  const first = vals[0];
  for (const v of vals) {
    if (v === null) nulls++;
    else if (typeof v === "string") words++;
    else if (typeof v === "boolean") flags++;
    else if (typeof v === "number") {
      if (Number.isSafeInteger(v)) whole++;
    } else if (Array.isArray(v)) lists++;
    else recs++;
    if (same && v !== first) same = false;
  }
  if (same && !lists && !recs) return { e: first };
  const full = n - nulls;
  if (nulls && (nulls >= n / 8 || (full >= 4 && (recs === full || lists === full)))) {
    const h = column(vals.filter((v) => v !== null));
    return nulls <= full ? { h, z: places(vals, true) } : { h, y: places(vals, false) };
  }
  if (recs === n && n >= 4) return { b: block(vals as Rec[]) };
  if (lists === n && n >= 4) {
    const all = vals as unknown[][];
    const len = all[0].length;
    if (len > 0 && len <= 64 && all.every((v) => v.length === len)) return { t: Array.from({ length: len }, (_, j) => column(all.map((v) => v[j]))) };
    return { a: column(all.map((v) => v.length)), v: column(all.flat(1)) };
  }
  if (words + nulls + flags === n) {
    const id = words === n && n >= 4 ? ids(vals as string[]) : null;
    if (id) return id;
    if (n >= 8) {
      const at = new Map<unknown, number>();
      const x: number[] = new Array(n);
      for (let i = 0; i < n && at.size <= n / 3; i++) {
        let k = at.get(vals[i]);
        if (k === undefined) at.set(vals[i], (k = at.size));
        x[i] = k;
      }
      if (at.size <= n / 3) return { d: [...at.keys()], x };
    }
    return vals;
  }
  if (whole === n && n >= 4) return steps(vals as number[]);
  return vals;
}

/** Where the gaps are (or the values), each as the step from the one before. */
function places(vals: unknown[], gaps: boolean): number[] {
  const out: number[] = [];
  let last = 0;
  for (let i = 0; i < vals.length; i++) {
    if ((vals[i] === null) !== gaps) continue;
    out.push(i - last);
    last = i;
  }
  return out;
}

/** Whole numbers as they are, or as steps from the one before, or from three before (a career's arc is written in threes): whichever is shorter. */
function steps(v: number[]): Col {
  let best = 0;
  let cost = 0;
  for (const x of v) cost += digits(x);
  for (const l of [1, 3]) {
    let c = 4;
    for (let i = 0; i < v.length && c < cost; i++) c += digits(i < l ? v[i] : v[i] - v[i - l]);
    if (c < cost) {
      best = l;
      cost = c;
    }
  }
  if (!best) return v;
  const l = best;
  // A step between two safe whole numbers can fall outside them only for numbers the game never has: kept whole then.
  const out = v.map((x, i) => (i < l ? x : x - v[i - l]));
  return out.every(Number.isSafeInteger) ? { l, v: out } : v;
}

/** Ids as numbers, when most of the words are ids of one kind. */
function ids(vals: string[]): Col | null {
  let prefix = "";
  let tried = 0;
  for (const v of vals) {
    const m = ID.exec(v);
    if (m && idNumber(v, m[1]) >= 0) {
      prefix = m[1];
      break;
    }
    if (++tried >= 8) return null;
  }
  if (!prefix) return null;
  const nums = vals.map((v) => idNumber(v, prefix));
  let hit = 0;
  let flat = 0;
  let step = 0;
  let last = 0;
  for (const x of nums) {
    if (x < 0) continue;
    hit++;
    flat += digits(x);
    step += digits(x - last);
    last = x;
  }
  if (hit < vals.length * 0.6) return null;
  const s = step < flat ? 1 : 0;
  last = 0;
  const v = nums.map((x, i) => {
    if (x < 0) return vals[i];
    const y = s ? x - last : x;
    last = x;
    return y;
  });
  return { i: prefix, s, v };
}

/** Records as a block: every record's fields, in the order it has them. */
function block(rows: Rec[]): Block {
  const { head, cols } = gather(rows);
  const c: Record<string, Col> = {};
  for (const [k, v] of cols) c[k] = column(v);
  return { ...head, c };
}

/** The records' fields, the sets of them and the values, field by field. */
function gather(rows: Rec[]): { head: Omit<Block, "c">; cols: Map<string, unknown[]> } {
  const cols = new Map<string, unknown[]>();
  const index = new Map<string, number>();
  const k: string[] = [];
  const s: number[][] = [];
  const sets = new Map<string, number>();
  const r: number[] = new Array(rows.length);
  let prevKeys: string[] = [];
  let prevSet = -1;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const keys: string[] = [];
    for (const key of Object.keys(row)) {
      const v = row[key];
      if (v === undefined || typeof v === "function" || typeof v === "symbol") continue;
      keys.push(key);
      let col = cols.get(key);
      if (!col) {
        cols.set(key, (col = []));
        index.set(key, k.push(key) - 1);
      }
      col.push(v);
    }
    // Most records have the same fields as the one before.
    if (prevSet >= 0 && keys.length === prevKeys.length && keys.every((key, j) => key === prevKeys[j])) {
      r[i] = prevSet;
      continue;
    }
    const set = keys.map((key) => index.get(key)!);
    const name = set.join();
    let at = sets.get(name);
    if (at === undefined) sets.set(name, (at = s.push(set) - 1));
    r[i] = at;
    prevKeys = keys;
    prevSet = at;
  }
  return { head: { k, s, r: column(r) }, cols };
}

/** The same once written: the same values, and the same fields in the same order. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i] || !same((a as Rec)[ka[i]], (b as Rec)[kb[i]])) return false;
  return true;
}

/** More than this share moved: the column, or the part, is written whole. */
const MOVED = 0.4;

/** A column as the values that moved since an earlier one of `m` values, or null when too many did. */
function moved(vals: unknown[], was: Col, m: number): Col | null {
  if (m < 16 || vals.length < m) return null;
  const old = new Reader().column(was, m);
  const at: number[] = [];
  const v: unknown[] = [];
  let last = 0;
  for (let i = 0; i < vals.length; i++) {
    if (i < m && same(vals[i], old[i])) continue;
    at.push(i - last);
    last = i;
    v.push(vals[i]);
    if (at.length > vals.length * MOVED) return null;
  }
  return { m, at, v: column(v) };
}

/** A part as what changed since it was last written whole: the columns that differ, told the shorter way. */
function changes(now: TablePart, fields: Map<string, unknown[]>, was: TablePart): TablePart {
  const out: TablePart = { n: now.n, x: now.x, c: {} };
  if (now.k && JSON.stringify([now.k, now.s, now.r]) !== JSON.stringify([was.k, was.s, was.r])) Object.assign(out, { k: now.k, s: now.s, r: now.r });
  for (const [f, vals] of fields) {
    const before = was.c[f];
    if (before === undefined) out.c[f] = now.c[f];
    else if (JSON.stringify(before) !== JSON.stringify(now.c[f])) out.c[f] = moved(vals, before, was.x[f] ?? was.n) ?? now.c[f];
  }
  return out;
}

/** A part's name: its contents, hashed (two lanes of 32 bits, and the length). */
function nameOf(json: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < json.length; i++) {
    const c = json.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36).padStart(7, "0")}${json.length.toString(36)}`;
}

/**
 * Which block a record goes in: by when it came. Retired fighters go by the half-year they
 * stopped, once it's over: nothing in those blocks changes again, and the blocks they leave are
 * written anew twice a year, not with every retirement.
 */
function blockOf(table: string, r: Rec, i: number, size: number, half: number): string {
  if (table === "fighters" && r.status === "retired" && typeof r.retired === "number") {
    const h = Math.floor(r.retired / HALF_YEAR);
    if (h < half) return `r${h}`;
  }
  return `a${Math.floor(i / size)}`;
}
const HALF_YEAR = 182;

/** Whether the next save may be told against a block: the fighters still around, and the newest bouts and events. The rest don't change. */
const near = (table: string, block: string, at: number, blocks: number) => block[0] === "a" && (table === "fighters" || at >= blocks - 4);

/** The save in parts, a block at a time: each yield is a place to stop for a moment. */
function* packSteps(w: World, last?: Bases): Generator<void, PackedSave, void> {
  const src = w as unknown as Rec;
  const parts = new Map<string, string>();
  const bases: Bases = new Map();
  const keep = (part: unknown): string => {
    const json = JSON.stringify(part);
    const name = nameOf(json);
    parts.set(name, json);
    return name;
  };
  const head: PackedHead = { packed: 2, w: [], b: {}, p: {}, t: {} };
  const half = typeof src.day === "number" ? Math.floor(src.day / HALF_YEAR) : 0;
  for (const key of Object.keys(src)) {
    const v = src[key];
    if (v === undefined || typeof v === "function") continue;
    head.w.push(key);
    if (key in TABLES && isRec(v)) continue;
    const json = JSON.stringify(v);
    if (json.length < LARGE || !v || typeof v !== "object") {
      head.b[key] = v;
      continue;
    }
    if (Array.isArray(v)) head.p[key] = keep({ v: column(v), n: v.length } satisfies BasePart);
    else {
      const m = Object.keys(v).filter((x) => (v as Rec)[x] !== undefined);
      head.p[key] = keep({ m, v: column(m.map((x) => (v as Rec)[x])) } satisfies BasePart);
    }
    yield;
  }
  for (const [name, cut] of Object.entries(TABLES)) {
    if (!isRec(src[name])) continue;
    const map = src[name] as Record<string, Rec>;
    const keys = Object.keys(map);
    const t: TableIndex = { n: keys.length, g: [] };
    head.t[name] = t;
    if (!keys.every((key) => isRec(map[key]) && map[key].id === key)) t.keys = keys;
    // The blocks, in the order their first record comes.
    const groups = new Map<string, { at: number; rows: Rec[] }>();
    const o: number[] = new Array(keys.length);
    let follow = true;
    for (let i = 0; i < keys.length; i++) {
      const row = map[keys[i]];
      const g = blockOf(name, row, i, cut.size, half);
      let into = groups.get(g);
      if (!into) groups.set(g, (into = { at: groups.size, rows: [] }));
      into.rows.push(row);
      o[i] = into.at;
      if (i && o[i] < o[i - 1]) follow = false;
    }
    if (!follow) t.o = column(o);
    yield;
    for (const [g, { at, rows }] of groups) {
      const { head: h, cols } = gather(rows);
      yield;
      const names: string[] = [];
      for (let i = cut.apart.length; i >= 0; i--) {
        // The fields that go apart, then what's left, with the fields' names and sets.
        const fields = i ? new Map<string, unknown[]>() : cols;
        for (const f of i ? cut.apart[i - 1] : []) {
          const v = cols.get(f);
          if (v) fields.set(f, v);
          cols.delete(f);
        }
        const part: TablePart = { n: rows.length, x: {}, ...(i ? {} : h), c: {} };
        for (const [f, v] of fields) {
          part.c[f] = column(v);
          if (v.length !== rows.length) part.x[f] = v.length;
        }
        yield;
        const json = JSON.stringify(part);
        const key = `${name}:${g}:${i}`;
        let base = { name: nameOf(json), json };
        names[i] = base.name;
        const was = last?.get(key);
        if (was && was.name !== base.name) {
          yield;
          const diff = JSON.stringify(changes(part, fields, JSON.parse(was.json) as TablePart));
          if (diff.length < json.length * MOVED) {
            const told = nameOf(diff);
            parts.set(told, diff);
            names[i] = `${was.name}+${told}`;
            base = was;
          }
        }
        parts.set(base.name, base.json);
        if (near(name, g, at, groups.size)) bases.set(key, base);
        yield;
      }
      t.g.push([rows.length, g, ...names]);
    }
  }
  return { head: JSON.stringify(head), parts, bases };
}

/** The whole save at once, in parts; with `last`, what changed a little is told against the parts of the save before. */
export function packSave(w: World, last?: Bases): PackedSave {
  const it = packSteps(w, last);
  for (;;) {
    const step = it.next();
    if (step.done) return step.value;
  }
}

/** The whole save as one piece of JSON, for an exported file. */
export function packNow(w: World): string {
  const { head, parts } = packSave(w);
  const list = [...parts].map(([name, json]) => `${JSON.stringify(name)}:${json}`);
  return `${head.slice(0, -1)},"parts":{${list.join(",")}}}`;
}

type IdleDeadline = { timeRemaining: () => number };
const ric = () => (globalThis as { requestIdleCallback?: (cb: (d: IdleDeadline) => void, o?: { timeout: number }) => number }).requestIdleCallback;

/** A quiet moment: resolves with the time to stop working by. */
export function quiet(): Promise<number> {
  const idle = ric();
  return new Promise((resolve) => {
    if (idle) idle((d) => resolve(performance.now() + Math.max(4, Math.min(24, d.timeRemaining()))), { timeout: 1000 });
    else setTimeout(() => resolve(performance.now() + 10), 0);
  });
}

/**
 * The save written in the browser's quiet moments, a few milliseconds at a time.
 * Null when `still` says the world has moved on in the meantime: the caller saves later.
 */
export async function packSliced(w: World, still: () => boolean, last?: Bases): Promise<PackedSave | null> {
  const it = packSteps(w, last);
  let until = await quiet();
  if (!still()) return null;
  for (;;) {
    const step = it.next();
    if (step.done) return step.value;
    if (performance.now() > until) {
      until = await quiet();
      if (!still()) return null;
    }
  }
}

// ---------- reading ----------

/** A save that can't be put back together: a part is missing or isn't what it should be. */
export class BrokenSave extends Error {}

/** The most values a save may unpack to (a twenty-year career has about ten million): a file that claims more isn't one. */
const MOST = 120_000_000;

class Reader {
  left = MOST;

  private take(n: number): void {
    this.left -= n;
    if (!Number.isInteger(n) || n < 0 || this.left < 0) throw new BrokenSave("This save claims more than any career holds.");
  }

  /** A column's `n` values. */
  column(c: Col, n: number): unknown[] {
    this.take(n);
    if (Array.isArray(c)) {
      if (c.length !== n) throw new BrokenSave("A column of the save is the wrong length.");
      return c;
    }
    if (!isRec(c)) throw new BrokenSave("A column of the save isn't one.");
    if ("e" in c) {
      if (c.e && typeof c.e === "object") throw new BrokenSave("A column of the save isn't one.");
      return new Array(n).fill(c.e);
    }
    if ("d" in c) return this.count(c.x, n).map((x) => c.d[x]);
    if ("i" in c) {
      let last = 0;
      return this.count(c.v, n).map((x) => {
        if (typeof x !== "number") return x;
        last = c.s ? last + x : x;
        return c.i + last.toString(36);
      });
    }
    if ("l" in c) {
      const out = this.count(c.v, n).slice();
      for (let i = c.l; i < n; i++) out[i] += out[i - c.l];
      return out;
    }
    if ("b" in c) return this.block(c.b, n);
    if ("t" in c) {
      const cols = c.t.map((x) => this.column(x, n));
      const out: unknown[] = new Array(n);
      for (let i = 0; i < n; i++) out[i] = cols.map((x) => x[i]);
      return out;
    }
    if ("a" in c) {
      const lens = this.column(c.a, n) as number[];
      let total = 0;
      for (const len of lens) total += len;
      const all = this.column(c.v, total);
      let at = 0;
      return lens.map((len) => all.slice(at, (at += len)));
    }
    if ("h" in c) {
      const gaps = "z" in c;
      const at = gaps ? c.z : c.y;
      const full = this.column(c.h, gaps ? n - at.length : at.length);
      const out: unknown[] = new Array(n).fill(null);
      let next = 0;
      if (gaps) {
        let j = 0;
        let gap = at[0];
        for (let i = 0; i < n; i++) {
          if (i === gap) gap += at[++j];
          else out[i] = full[next++];
        }
      } else {
        let i = 0;
        for (const step of at) out[(i += step)] = full[next++];
      }
      return out;
    }
    if ("at" in c) {
      const out = this.column(c.p ?? [], c.m).slice();
      const v = this.column(c.v, c.at.length);
      let i = 0;
      for (let j = 0; j < v.length; j++) {
        i += c.at[j];
        if (!(i >= 0 && i < n)) break;
        out[i] = v[j];
      }
      if (out.length !== n) throw new BrokenSave("A column of the save is the wrong length.");
      return out;
    }
    throw new BrokenSave("A column of the save isn't one.");
  }

  private count<T>(v: T[], n: number): T[] {
    if (!Array.isArray(v) || v.length !== n) throw new BrokenSave("A column of the save is the wrong length.");
    return v;
  }

  /** A block's `n` records, each with its fields in its own order. */
  block(b: Block, n: number): Rec[] {
    const r = this.column(b.r, n) as number[];
    const times = new Array<number>(b.s.length).fill(0);
    for (const x of r) times[x]++;
    const size = new Array<number>(b.k.length).fill(0);
    b.s.forEach((set, i) => {
      for (const f of set) size[f] += times[i];
    });
    const cols = b.k.map((name, f) => this.column(b.c[name] ?? [], size[f]));
    const at = new Array<number>(b.k.length).fill(0);
    const bad = b.k.map((name) => UNSAFE.has(name));
    const out: Rec[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const row: Rec = {};
      for (const f of b.s[r[i]]) {
        const v = cols[f][at[f]++];
        if (!bad[f]) row[b.k[f]] = v;
      }
      out[i] = row;
    }
    return out;
  }
}

/** The parts a save's head lists. */
export function partsOf(head: PackedHead): string[] {
  const out = new Set<string>(Object.values(head.p));
  for (const t of Object.values(head.t)) for (const [, , ...names] of t.g) for (const name of names) for (const one of name.split("+")) out.add(one);
  return [...out];
}

/** What the next save of a career just read can be told against. */
export function basesOf(head: PackedHead, json: (name: string) => string | undefined): Bases {
  const out: Bases = new Map();
  for (const [table, t] of Object.entries(head.t))
    t.g.forEach(([, g, ...names], at) => {
      if (!near(table, g, at, t.g.length)) return;
      names.forEach((name, i) => {
        const whole = name.split("+")[0];
        const text = json(whole);
        if (text !== undefined) out.set(`${table}:${g}:${i}`, { name: whole, json: text });
      });
    });
  return out;
}

function join(head: PackedHead, part: (name: string) => unknown): World {
  const read = new Reader();
  const get = <T>(name: string): T => {
    const p = part(name);
    if (!isRec(p)) throw new BrokenSave("A part of the save is missing.");
    return p as T;
  };
  /** A part of a block; one told against another, with the values that moved put in. */
  const open = (name: string): TablePart => {
    const [whole, told] = name.split("+");
    const was = get<TablePart>(whole);
    if (!told) return was;
    const now = get<TablePart>(told);
    const c = { ...was.c };
    for (const [f, col] of Object.entries(now.c)) c[f] = !Array.isArray(col) && "at" in col ? { ...col, p: was.c[f] } : col;
    return { ...now, k: now.k ?? was.k, s: now.s ?? was.s, r: now.r ?? was.r, c };
  };
  const w: Rec = {};
  for (const key of head.w) {
    if (UNSAFE.has(key)) continue;
    const t = head.t[key];
    if (t) {
      const groups = t.g.map(([n, , ...names]) => {
        const all = names.map(open);
        const h = all.find((p) => p.k);
        if (!h) throw new BrokenSave("A part of the save isn't what it should be.");
        return { rows: read.block({ k: h.k!, s: h.s!, r: h.r!, c: Object.assign({}, ...all.map((p) => p.c)) }, n), at: 0 };
      });
      const map: Record<string, Rec> = {};
      const put = (r: Rec, i: number) => {
        const id = t.keys ? t.keys[i] : (r.id as string);
        if (!UNSAFE.has(id)) map[id] = r;
      };
      if (t.o) {
        (read.column(t.o, t.n) as number[]).forEach((g, i) => put(groups[g].rows[groups[g].at++], i));
      } else {
        let i = 0;
        for (const g of groups) for (const r of g.rows) put(r, i++);
      }
      w[key] = map;
    } else if (key in head.p) {
      const p = get<BasePart>(head.p[key]);
      if ("m" in p) {
        const vals = read.column(p.v, p.m.length);
        const map: Rec = {};
        p.m.forEach((x, i) => {
          if (!UNSAFE.has(x)) map[x] = vals[i];
        });
        w[key] = map;
      } else w[key] = read.column(p.v, p.n);
    } else w[key] = head.b[key];
  }
  return w as unknown as World;
}

/**
 * A save read back, whatever it was written as: in parts (`parts`, by name, or inside an
 * exported file), as rows (format 1), or plain (the oldest saves), which pass through.
 */
export function unpack(data: unknown, parts?: Map<string, unknown>): World {
  if (!isRec(data)) return data as World;
  if (data.packed === 2) {
    const head = data as unknown as PackedHead;
    return join(head, (name) => parts?.get(name) ?? head.parts?.[name]);
  }
  return data.packed === 1 ? unpackRows(data) : (data as unknown as World);
}

// ---------- format 1: rows of values, the field names written once ----------

/** A field this record doesn't have. */
const NONE = "\u0000";

interface Shape {
  /** The fields, in row order. */
  k: string[];
  /** Fields whose values are records too, with their own shapes. */
  n?: Record<string, Shape>;
}

interface RowTable {
  s: Shape;
  keys?: string[];
  r: unknown[][];
}

function unpackRow(row: unknown[], s: Shape): Rec {
  const r: Rec = {};
  // A row that stops early (fewer values than fields) is missing the rest.
  const n = Math.min(row.length, s.k.length);
  for (let i = 0; i < n; i++) {
    const v = row[i];
    if (v === NONE || UNSAFE.has(s.k[i])) continue;
    const inner = s.n?.[s.k[i]];
    r[s.k[i]] = inner && Array.isArray(v) ? unpackRow(v, inner) : v;
  }
  if (row.length > s.k.length && isRec(row[s.k.length])) Object.assign(r, row[s.k.length]);
  return r;
}

function unpackRows(data: Rec): World {
  const p = data as unknown as { base: Rec; t: Record<string, RowTable> };
  const w: Rec = { ...p.base };
  for (const [name, t] of Object.entries(p.t)) {
    const map: Record<string, Rec> = {};
    for (let i = 0; i < t.r.length; i++) {
      const r = unpackRow(t.r[i], t.s);
      map[t.keys ? t.keys[i] : (r.id as string)] = r;
    }
    w[name] = map;
  }
  return w as unknown as World;
}
