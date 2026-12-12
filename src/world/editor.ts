// The data editor, Football Manager's in-game editor in small: a fighter's or a gym's
// details changed in this world (names, nationality, body, gym, potential, attributes; a
// gym's name, place, head coach and levels). Every change is also kept as a patch, so a
// set of changes can be saved as a data pack and loaded into another career: patches name
// fighters and gyms by id, and the real ones have the same id in every world.

import { COUNTRIES } from "../data/countries";
import { ATTRS, ovrOf, type AttrKey } from "../model/attributes";
import type { Edit, Fighter, Gym, Stance, World } from "../model/types";
import { touch, touchRoster } from "./core";

export type { Edit };
export type EditValue = string | number;

export const PACK_KIND = "mma-manager-data-pack";

export interface DataPack {
  kind: typeof PACK_KIND;
  v: 1;
  /** The career it was saved from: the world's own made-up fighters and gyms load back only there. */
  world: string;
  /** `r`: a real fighter or gym, the same in every career. */
  edits: (Edit & { r?: 1 })[];
}

type Spec = { t: "text"; max: number; need?: boolean } | { t: "num"; min: number; max: number } | { t: "country" } | { t: "stance" } | { t: "gym" } | { t: "birth" };

const TEXT = (max: number, need = false): Spec => ({ t: "text", max, need });
const NUM = (min: number, max: number): Spec => ({ t: "num", min, max });

/** What can be changed on a fighter, and the bounds. Height and reach in inches, birth as a world day (15 to 60 years before today). */
export const FIGHTER_FIELDS: Record<string, Spec> = {
  first: TEXT(30),
  surname: TEXT(30, true),
  nick: TEXT(30),
  nickAt: TEXT(6),
  country: { t: "country" },
  hometown: TEXT(40),
  birth: { t: "birth" },
  height: NUM(58, 86),
  reach: NUM(56, 92),
  stance: { t: "stance" },
  gym: { t: "gym" },
  pot: NUM(30, 99),
  pop: NUM(0, 100),
  ...Object.fromEntries(ATTRS.map((k) => [k, NUM(1, 20)])),
};

/** What can be changed on a gym (levels on the 1-100 scale the gyms use). */
export const GYM_FIELDS: Record<string, Spec> = {
  name: TEXT(40, true),
  city: TEXT(40, true),
  country: { t: "country" },
  headCoach: TEXT(40),
  rep: NUM(1, 100),
  facilities: NUM(1, 100),
  "coaches.head": NUM(1, 100),
  "coaches.striking": NUM(1, 100),
  "coaches.grappling": NUM(1, 100),
  "coaches.wrestling": NUM(1, 100),
  "coaches.sc": NUM(1, 100),
};

const STANCES: Stance[] = ["orthodox", "southpaw", "switch"];

/** A value checked against its field: the clean value, or undefined when it can't be used. */
function checked(w: World, spec: Spec, v: unknown): EditValue | undefined {
  switch (spec.t) {
    case "text": {
      if (typeof v !== "string") return undefined;
      // eslint-disable-next-line no-control-regex
      const s = v.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, spec.max);
      return spec.need && !s ? undefined : s;
    }
    case "num": {
      const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
      return Number.isFinite(n) ? Math.min(spec.max, Math.max(spec.min, Math.round(n))) : undefined;
    }
    case "country":
      return typeof v === "string" && COUNTRIES[v] ? v : undefined;
    case "stance":
      return typeof v === "string" && (STANCES as string[]).includes(v) ? v : undefined;
    case "gym":
      return typeof v === "string" && w.gyms[v] ? v : undefined;
    case "birth": {
      const n = typeof v === "number" ? Math.round(v) : NaN;
      return Number.isFinite(n) ? Math.min(w.day - 15 * 365, Math.max(w.day - 60 * 365, n)) : undefined;
    }
  }
}

/** The value a field has now, in the editor's terms. */
export function fighterValue(f: Fighter, key: string): EditValue {
  if (key === "pot") return Math.round(f.hid.pot);
  if (key === "pop") return Math.round(f.pop);
  if ((ATTRS as string[]).includes(key)) return Math.round(f.attrs[key as AttrKey]);
  const v = (f as unknown as Record<string, unknown>)[key];
  return typeof v === "number" || typeof v === "string" ? v : "";
}

export function gymValue(g: Gym, key: string): EditValue {
  if (key.startsWith("coaches.")) return Math.round(g.coaches[key.slice(8) as keyof Gym["coaches"]]);
  const v = (g as unknown as Record<string, unknown>)[key];
  return typeof v === "number" ? Math.round(v) : typeof v === "string" ? v : "";
}

function setFighter(f: Fighter, key: string, v: EditValue): void {
  if (key === "pot") f.hid.pot = v as number;
  else if (key === "pop") f.pop = v as number;
  else if ((ATTRS as string[]).includes(key)) f.attrs[key as AttrKey] = v as number;
  else if (key === "nickAt") {
    if (v === "front") f.nickAt = "front";
    else delete f.nickAt;
  } else if (key === "nick") {
    if (v) f.nick = v as string;
    else delete f.nick;
  } else {
    (f as unknown as Record<string, EditValue>)[key] = v;
    // A reach set by hand is the reach.
    if (key === "reach") delete f.reachGuess;
  }
}

function setGym(g: Gym, key: string, v: EditValue): void {
  if (key.startsWith("coaches.")) g.coaches[key.slice(8) as keyof Gym["coaches"]] = v as number;
  else (g as unknown as Record<string, EditValue>)[key] = v;
}

/**
 * Apply changes to a fighter or a gym. Fields that don't exist or values out of bounds are
 * left out; what was changed is returned (and kept for the data pack when `keep`).
 */
export function applyEdit(w: World, e: Edit, keep = true): Record<string, EditValue> {
  const done: Record<string, EditValue> = {};
  if (e.k === "fighter") {
    const f = w.fighters[e.id];
    if (!f) return done;
    for (const [key, raw] of Object.entries(e.set ?? {})) {
      const spec = FIGHTER_FIELDS[key];
      const v = spec ? checked(w, spec, raw) : undefined;
      if (v === undefined || fighterValue(f, key) === v) continue;
      setFighter(f, key, v);
      done[key] = v;
    }
    if (!Object.keys(done).length) return done;
    f.best = Math.max(f.best, ovrOf(f.attrs));
    if ("gym" in done || "country" in done) touchRoster(w, f);
  } else {
    const g = w.gyms[e.id];
    if (!g) return done;
    for (const [key, raw] of Object.entries(e.set ?? {})) {
      const spec = GYM_FIELDS[key];
      const v = spec ? checked(w, spec, raw) : undefined;
      if (v === undefined || gymValue(g, key) === v) continue;
      setGym(g, key, v);
      done[key] = v;
    }
    if (!Object.keys(done).length) return done;
  }
  touch(w);
  if (keep) keepEdit(w, { k: e.k, id: e.id, set: done });
  return done;
}

/** Remember changes for the data pack, one entry per fighter or gym. */
function keepEdit(w: World, e: Edit): void {
  w.edits ??= [];
  const had = w.edits.find((x) => x.k === e.k && x.id === e.id);
  if (had) Object.assign(had.set, e.set);
  else w.edits.push({ k: e.k, id: e.id, set: { ...e.set } });
}

/** A real fighter or gym: the same id, and the same one, in every career. */
function isReal(w: World, e: Edit): boolean {
  return !!(e.k === "fighter" ? w.fighters[e.id]?.real : w.gyms[e.id]?.real);
}

/** This career's changes as a data pack. */
export function packOf(w: World): DataPack {
  return { kind: PACK_KIND, v: 1, world: w.id, edits: (w.edits ?? []).map((e) => (isReal(w, e) ? { ...e, r: 1 } : { ...e })) };
}

/**
 * Load a data pack into this world: each change is applied where its fighter or gym is
 * here (the real ones always are; the world's own made-up ones only in the career they
 * came from, since another world's "gym-12" is another gym). Throws on a file that isn't
 * a data pack.
 */
export function loadPack(w: World, data: unknown): { applied: number; fields: number; missing: number } {
  const p = data as Partial<DataPack> | null;
  if (!p || p.kind !== PACK_KIND || !Array.isArray(p.edits)) throw new Error("This file isn't an MMA Manager data pack.");
  let applied = 0;
  let fields = 0;
  let missing = 0;
  for (const e of p.edits) {
    if (!e || (e.k !== "fighter" && e.k !== "gym") || typeof e.id !== "string" || typeof e.set !== "object" || !e.set) continue;
    const here = e.k === "fighter" ? w.fighters[e.id] : w.gyms[e.id];
    if (!here || (!(e as { r?: 1 }).r && p.world !== w.id)) {
      missing++;
      continue;
    }
    const done = applyEdit(w, e);
    const n = Object.keys(done).length;
    if (n) {
      applied++;
      fields += n;
    }
  }
  return { applied, fields, missing };
}
