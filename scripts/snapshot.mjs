// The real world a new game begins in, for every data builder: the source snapshot (the
// UFC's official roster of 1 October 2026 and the PFL's of 15 November 2026, with the
// simulated ratings, tendencies and personalities) and, laid over it, the update made since
// (scripts/build-ufc.mjs: UFC.com's rankings and athlete profiles, Wikipedia's results and
// roster). The dates live here so the builders agree on them.
import { existsSync, readFileSync } from "node:fs";

/** The source snapshot. */
export const SOURCE = "data-src/roster-2026-10.json";
/** The source's own date: real records from it end here. */
export const SOURCE_SNAP = "2026-10-01";
/** The update laid over it (absent: the source alone). */
export const UPDATE = "data-src/update-2026-11-30.json";
/** The regional scene's real fighters, champions and rankings (scripts/build-regional.mjs). */
export const REGIONAL = "data-src/regional-2026-11-30.json";
/** The date the real world is taken at: the real records end here. */
export const SNAP = "2026-11-30";
/** The world's first day, a Monday (the game's weeks run Monday to Sunday). */
export const START = "2026-11-30";
/** The last day before the world. */
export const LAST = "2026-11-29";

/** The source with the update laid over it, and the regional scene's real fighters beside it (`regional`). */
export function loadSource() {
  const src = JSON.parse(readFileSync(SOURCE, "utf8"));
  const out = existsSync(UPDATE) ? applyUpdate(src, JSON.parse(readFileSync(UPDATE, "utf8"))) : src;
  if (existsSync(REGIONAL)) out.regional = JSON.parse(readFileSync(REGIONAL, "utf8"));
  return out;
}

/** The regional promotions with real fighters, and every one of those fighters with their promotion. */
export const REGIONAL_PROMOS = ["ksw", "cw", "lfa"];
export const regionalOf = (src) => REGIONAL_PROMOS.flatMap((p) => (src.regional?.[p]?.fighters ?? []).map((f) => ({ ...f, promo: p })));

/**
 * The update over the source: the UFC's rankings and pound-for-pound list replaced, each
 * changed fighter's fields replaced, the signings added, and the fighters who left marked
 * (`left`: "released" or "retired"; they stay in the world, out of the UFC).
 */
export function applyUpdate(src, up) {
  const out = { ...src, meta: { ...src.meta, snapshotDate: up.meta?.snapshotDate ?? src.meta.snapshotDate, update: up.meta } };
  if (up.rankings) out.rankings = up.rankings;
  if (up.pfp) out.pfp = up.pfp;
  const changed = up.fighters ?? {};
  const left = up.left ?? {};
  out.fighters = src.fighters.map((f) => {
    const c = changed[f.id];
    const g = left[f.id];
    if (!c && !g) return f;
    const x = { ...f, ...(c ?? {}) };
    if (g) x.left = g;
    return x;
  });
  const have = new Set(out.fighters.map((f) => f.id));
  for (const f of up.added ?? []) if (!have.has(f.id)) out.fighters.push(f);
  // The roster page's records: id -> { mma, ufc }, each [wins, losses, draws].
  out.listed = up.records ?? {};
  // Names Wikipedia writes another way ("Osman Diaz" for the source's "Ozzy Diaz"): name -> id.
  out.aliases = up.aliases ?? {};
  return out;
}
