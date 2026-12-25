// The data editor, Football Manager's in-game editor in small: a fighter's or a gym's
// details changed in this world (names, nationality, body, gym, styles, potential, attributes;
// a gym's name, place, head coach and levels). Every change is also kept as a patch, so a
// set of changes can be saved as a data pack and loaded into another career: patches name
// fighters and gyms by id, and the real ones have the same id in every world. What stood
// there before is kept beside each change, so any of them can be put back.

import { COUNTRIES } from "../data/countries";
import { FIGHT_STYLES, type GrappleStyle, type StrikeStyle, type StyleId, type StyleKind, type WrestleStyle } from "../data/fightstyles";
import { ATTRS, ovrOf, type AttrKey } from "../model/attributes";
import type { Edit, Fighter, Gym, Stance, World } from "../model/types";
import { touch, touchRoster } from "./core";
import { bareEdit, PACK_KIND, type DataPack } from "./datapack";
import { fightStyle } from "./fightstyle";

export { PACK_KIND };
export type { DataPack, Edit };
export type EditValue = string | number;

type Spec = { t: "text"; max: number; need?: boolean } | { t: "num"; min: number; max: number; step?: number } | { t: "country" } | { t: "stance" } | { t: "gym" } | { t: "birth" } | { t: "style"; kind: StyleKind };

const TEXT = (max: number, need = false): Spec => ({ t: "text", max, need });
const NUM = (min: number, max: number, step = 1): Spec => ({ t: "num", min, max, step });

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
  reach: NUM(56, 92, 0.5),
  stance: { t: "stance" },
  gym: { t: "gym" },
  pot: NUM(30, 99),
  pop: NUM(0, 100),
  strike: { t: "style", kind: "strike" },
  strikeM: NUM(1, 100),
  wrestle: { t: "style", kind: "wrestle" },
  wrestleM: NUM(1, 100),
  grapple: { t: "style", kind: "grapple" },
  grappleM: NUM(1, 100),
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
      return Number.isFinite(n) ? Math.min(spec.max, Math.max(spec.min, Math.round(n / (spec.step ?? 1)) * (spec.step ?? 1))) : undefined;
    }
    case "country":
      return typeof v === "string" && COUNTRIES[v] ? v : undefined;
    case "stance":
      return typeof v === "string" && (STANCES as string[]).includes(v) ? v : undefined;
    case "gym":
      return typeof v === "string" && w.gyms[v] ? v : undefined;
    case "style":
      return typeof v === "string" && FIGHT_STYLES[v as StyleId]?.kind === spec.kind ? v : undefined;
    case "birth": {
      const n = typeof v === "number" ? Math.round(v) : NaN;
      return Number.isFinite(n) ? Math.min(w.day - 15 * 365, Math.max(w.day - 60 * 365, n)) : undefined;
    }
  }
}

const isAttr = (key: string): key is AttrKey => (ATTRS as string[]).includes(key);
/** The three styles and how well each is known, by the editor's names for them. */
const STYLE_FIELD: Record<string, "s" | "w" | "g" | "sm" | "wm" | "gm"> = { strike: "s", wrestle: "w", grapple: "g", strikeM: "sm", wrestleM: "wm", grappleM: "gm" };

/** The value a field has now, exactly as the world keeps it. */
function rawFighter(f: Fighter, key: string): EditValue {
  if (key === "pot") return f.hid.pot;
  if (key === "pop") return f.pop;
  if (isAttr(key)) return f.attrs[key];
  if (STYLE_FIELD[key]) return fightStyle(f)[STYLE_FIELD[key]];
  const v = (f as unknown as Record<string, unknown>)[key];
  return typeof v === "number" || typeof v === "string" ? v : "";
}

function rawGym(g: Gym, key: string): EditValue {
  if (key.startsWith("coaches.")) return g.coaches[key.slice(8) as keyof Gym["coaches"]];
  const v = (g as unknown as Record<string, unknown>)[key];
  return typeof v === "number" || typeof v === "string" ? v : "";
}

/** A half inch of reach is a real one; everything else is shown, and compared, as a whole number. */
const shown = (key: string, v: EditValue): EditValue => (typeof v !== "number" ? v : key === "reach" ? Math.round(v * 2) / 2 : Math.round(v));

/** The value a field has now, in the editor's terms. */
export function fighterValue(f: Fighter, key: string): EditValue {
  return shown(key, rawFighter(f, key));
}

export function gymValue(g: Gym, key: string): EditValue {
  return shown(key, rawGym(g, key));
}

function setFighter(f: Fighter, key: string, v: EditValue): void {
  if (key === "pot") f.hid.pot = v as number;
  else if (key === "pop") f.pop = v as number;
  else if (isAttr(key)) f.attrs[key] = v as number;
  else if (STYLE_FIELD[key]) {
    const st = fightStyle(f);
    if (key === "strike") st.s = v as StrikeStyle;
    else if (key === "wrestle") st.w = v as WrestleStyle;
    else if (key === "grapple") st.g = v as GrappleStyle;
    else st[STYLE_FIELD[key] as "sm" | "wm" | "gm"] = v as number;
    // One they'd trained before is their style now, not a memory of one.
    if (st.known && typeof v === "string") delete st.known[v as StyleId];
  } else if (key === "nickAt") {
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
  const was: Record<string, EditValue> = {};
  let best: number | undefined;
  if (e.k === "fighter") {
    const f = w.fighters[e.id];
    if (!f) return done;
    best = f.best;
    for (const [key, raw] of Object.entries(e.set ?? {})) {
      const spec = FIGHTER_FIELDS[key];
      const v = spec ? checked(w, spec, raw) : undefined;
      if (v === undefined || fighterValue(f, key) === v) continue;
      was[key] = rawFighter(f, key);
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
      was[key] = rawGym(g, key);
      setGym(g, key, v);
      done[key] = v;
    }
    if (!Object.keys(done).length) return done;
  }
  touch(w);
  if (keep) keepEdit(w, { k: e.k, id: e.id, set: done, was, best });
  return done;
}

/** Remember changes for the data pack, one entry per fighter or gym; one that's back where it was is no change. */
function keepEdit(w: World, e: Edit): void {
  w.edits ??= [];
  let had = w.edits.find((x) => x.k === e.k && x.id === e.id);
  if (!had) w.edits.push((had = { k: e.k, id: e.id, set: {} }));
  for (const [key, v] of Object.entries(e.set)) {
    // A change from before the editor kept what stood there: what it was isn't known.
    if (!(key in had.set) && e.was && key in e.was) (had.was ??= {})[key] = e.was[key];
    had.set[key] = v;
    if (isAttr(key) && e.best !== undefined) had.best ??= e.best;
  }
  for (const key of Object.keys(e.set)) if (had.was && key in had.was && shown(key, had.was[key]) === had.set[key]) putBack(w, had, key);
  tidy(w, had);
}

/** One field as it stood before, to the decimal, and the change forgotten. */
function putBack(w: World, e: Edit, key: string): void {
  if (!e.was || !(key in e.was)) return;
  const f = e.k === "fighter" ? w.fighters[e.id] : undefined;
  const g = e.k === "gym" ? w.gyms[e.id] : undefined;
  // A gym that has closed since: the fighter stays where they are.
  if (f && !(key === "gym" && !w.gyms[e.was[key] as string])) setFighter(f, key, e.was[key]);
  else if (g) setGym(g, key, e.was[key]);
  delete e.was[key];
  delete e.set[key];
  if (f && e.best !== undefined && !Object.keys(e.set).some(isAttr)) {
    f.best = Math.max(e.best, Math.round(ovrOf(f.attrs)));
    delete e.best;
  }
  if (f && (key === "gym" || key === "country")) touchRoster(w, f);
}

function tidy(w: World, e: Edit): void {
  if (e.was && !Object.keys(e.was).length) delete e.was;
  if (!Object.keys(e.set).length) w.edits = (w.edits ?? []).filter((x) => x !== e);
}

export const editOf = (w: World, k: Edit["k"], id: string): Edit | undefined => (w.edits ?? []).find((e) => e.k === k && e.id === id);

/** Put a change back as it stood: one field, or everything changed on that fighter or gym. Returns how many. */
export function undoEdit(w: World, k: Edit["k"], id: string, key?: string): number {
  const e = editOf(w, k, id);
  if (!e?.was) return 0;
  const keys = Object.keys(e.was).filter((x) => !key || x === key);
  for (const x of keys) putBack(w, e, x);
  tidy(w, e);
  if (keys.length) touch(w);
  return keys.length;
}

/** A real fighter or gym: the same id, and the same one, in every career. */
function isReal(w: World, e: Edit): boolean {
  return !!(e.k === "fighter" ? w.fighters[e.id]?.real : w.gyms[e.id]?.real);
}

/** This career's changes as a data pack. */
export function packOf(w: World): DataPack {
  return { kind: PACK_KIND, v: 1, world: w.id, edits: (w.edits ?? []).map((e) => (isReal(w, e) ? { ...bareEdit(e), r: 1 } : bareEdit(e))) };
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
