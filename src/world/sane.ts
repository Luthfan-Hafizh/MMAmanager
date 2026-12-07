// A fighter's numbers made whole before a fight and on loading a save. A single number that
// isn't one (NaN, missing, text) reaches every chance in the fight engine: one fighter's
// broken attribute, technique or mastery left both fighters missing every strike and every
// takedown, the cards scored nothing and every round went to the blue corner. Whatever
// broke the number, it's put back to a sound value here, and the console says which.

import { ATTRS } from "../model/attributes";
import { DIVISIONS } from "../data/divisions";
import { clamp } from "../core/util";
import type { Fighter } from "../model/types";

const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** Mends the numbers the fight engine reads; returns the fields it had to mend. */
export function saneFighter(f: Fighter | undefined): string[] {
  if (!f) return [];
  const fixed: string[] = [];
  const fix = (o: Record<string, unknown>, k: string, fallback: number, lo: number, hi: number, path: string) => {
    const n = num(o[k]);
    if (n === null) {
      o[k] = fallback;
      fixed.push(path);
    } else if (n !== o[k] || n < lo || n > hi) {
      o[k] = clamp(n, lo, hi);
      fixed.push(path);
    }
  };
  const self = f as unknown as Record<string, unknown>;
  if (!f.attrs || typeof f.attrs !== "object") {
    self.attrs = {};
    fixed.push("attrs");
  }
  const attrs = f.attrs as unknown as Record<string, unknown>;
  const known = ATTRS.map((k) => num(attrs[k])).filter((n): n is number => n !== null);
  const mean = known.length ? Math.round((known.reduce((a, b) => a + b, 0) / known.length) * 10) / 10 : 10;
  for (const k of ATTRS) fix(attrs, k, mean, 1, 20, `attrs.${k}`);
  if (f.hid) {
    const h = f.hid as unknown as Record<string, unknown>;
    fix(h, "consistency", 10, 1, 20, "hid.consistency");
    fix(h, "injuryProne", 10, 1, 20, "hid.injuryProne");
    fix(h, "bigFight", 10, 1, 20, "hid.bigFight");
  }
  if (f.tech && typeof f.tech === "object") {
    const t = f.tech as unknown as Record<string, unknown>;
    for (const k of Object.keys(t)) {
      if (t[k] === undefined) continue;
      fix(t, k, 0, 0, 3, `tech.${k}`);
    }
  } else {
    self.tech = {};
    fixed.push("tech");
  }
  if (f.style) {
    const st = f.style as unknown as Record<string, unknown>;
    for (const k of ["sm", "wm", "gm"]) fix(st, k, 20, 0, 99, `style.${k}`);
  }
  const d = DIVISIONS[f.div];
  fix(self, "height", Math.round(d?.height ?? 70), 48, 90, "height");
  fix(self, "reach", Math.round(num(self.height) ?? d?.reach ?? 72), 48, 96, "reach");
  fix(self, "dmg", 0, 0, 1e6, "dmg");
  if (fixed.length && typeof console !== "undefined") console.warn(`Mended ${f.first ?? ""} ${f.surname}'s numbers: ${fixed.join(", ")}`);
  return fixed;
}
