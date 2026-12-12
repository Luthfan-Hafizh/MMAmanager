// The save format before this one (format 1, versions 4.1 to 4.5), as the game wrote it: kept
// so scripts/check-saves.ts can make such a save and see that it still opens.
// Big collections as tables: the field names once, then a row of values for each record.

import type { World } from "../src/model/types";

const NONE = "\u0000";
const COMMON = 0.2;
type Rec = Record<string, unknown>;
interface Shape {
  k: string[];
  n?: Record<string, Shape>;
}
const TABLES: Record<string, string[]> = { bouts: ["res"], fighters: ["attrs", "stats", "rec", "am", "hid", "pers", "dmg"], events: [] };
const isRec = (v: unknown): v is Rec => !!v && typeof v === "object" && !Array.isArray(v);

/** The fields most records share, the most common first. */
function common(rows: Rec[]): string[] {
  const count = new Map<string, number>();
  for (const r of rows) for (const k in r) count.set(k, (count.get(k) ?? 0) + 1);
  return [...count].filter(([, n]) => n >= rows.length * COMMON).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

function row(r: Rec, s: Shape): unknown[] {
  let extra: Rec | null = null;
  const out = s.k.map((key) => {
    const v = r[key];
    if (v === undefined) return NONE;
    if (s.n?.[key] && isRec(v)) return row(v, s.n[key]);
    if (s.n?.[key] && v !== null) {
      (extra ??= {})[key] = v;
      return NONE;
    }
    return v;
  });
  for (const key in r) if (r[key] !== undefined && !s.k.includes(key)) (extra ??= {})[key] = r[key];
  if (extra) out.push(extra);
  else while (out.length && out[out.length - 1] === NONE) out.pop();
  return out;
}

export function packRows(w: World): string {
  const src = w as unknown as Rec;
  const base: Rec = {};
  for (const key in src) if (!(key in TABLES)) base[key] = src[key];
  const t: Rec = {};
  for (const [name, nest] of Object.entries(TABLES)) {
    const rows = Object.values((src[name] ?? {}) as Record<string, Rec>);
    const s: Shape = { k: common(rows) };
    for (const f of nest) if (s.k.includes(f)) (s.n ??= {})[f] = { k: common(rows.map((r) => r[f]).filter(isRec)) };
    t[name] = { s, r: rows.map((r) => row(r, s)) };
  }
  return JSON.stringify({ packed: 1, base, t });
}
