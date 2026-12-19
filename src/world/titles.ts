// Giving up belts: a champion who leaves, retires or moves on vacates the title,
// and an interim champion is promoted.

import { DIVISIONS, type DivisionId } from "../data/divisions";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import type { Fighter, Reign, World } from "../model/types";
import { addNews, fullName } from "./core";
import { refreshDivision } from "./belts";

const ENDED: Record<string, string> = { lost: "Lost it", vacated: "Vacated", stripped: "Stripped", retired: "Retired", moved: "Left the promotion", unified: "Unified", injury: "Vacated (injury)", weight: "Changed weight" };

/** How a reign ended, in words: "Lost it", "Moved up to featherweight". */
export function reignOver(ended: string | undefined, from?: DivisionId, to?: DivisionId): string {
  if (ended === "weight" && from && to) return `Moved ${DIVISIONS[to].order > DIVISIONS[from].order ? "up" : "down"} to ${DIVISIONS[to].name.toLowerCase()}`;
  return ENDED[ended ?? ""] ?? ended ?? "";
}

/**
 * Reigns from before a change of weight had an ending of its own: they read as a champion who left
 * the promotion. A fighter whose next fight after it was for the same promotion at another weight
 * (or who is there now, waiting for that fight) only changed weight.
 */
export function refitReigns(w: World): void {
  for (const ps of Object.values(w.promos)) {
    for (const r of ps.reigns) {
      if (r.ended !== "moved" || r.lost === undefined) continue;
      const f = w.fighters[r.fighter];
      if (!f) continue;
      const next = f.bouts.map((id) => w.bouts[id]).find((b) => b && b.status === "done" && b.day > r.lost! && b.res);
      const to = next ? (next.promo === r.promo ? next.div : null) : f.promo === r.promo ? f.div : null;
      if (!to || to === r.div) continue;
      r.ended = "weight";
      r.to = to;
    }
  }
}

/** Take the interim belt from its holder and close the reign. */
export function dropInterim(w: World, promo: PromoId, d: DivisionId, ended: NonNullable<Reign["ended"]>, to?: DivisionId): void {
  const ps = w.promos[promo];
  const id = ps.interim[d];
  if (!id) return;
  ps.interim[d] = null;
  const r = [...ps.reigns].reverse().find((x) => x.fighter === id && x.div === d && x.interim && x.lost === undefined);
  if (r) {
    r.lost = w.day;
    r.ended = ended;
    if (to) r.to = to;
  }
}

type Vacated = "vacated" | "retired" | "moved" | "injury" | "weight";

/** Give up every belt held at the promotion; `to`, the new weight when that is why. */
export function vacate(w: World, f: Fighter, why: Vacated, to?: DivisionId): void {
  if (!f.promo) return;
  for (const d of Object.keys(w.promos[f.promo].champs) as DivisionId[]) vacateOne(w, f, f.promo, d, why, to);
}

/** Give up the belts held at one weight (a double champion keeping the other). */
export function vacateOne(w: World, f: Fighter, promo: PromoId, d: DivisionId, why: Vacated, to?: DivisionId): void {
  const ps = w.promos[promo];
  if (!ps) return;
  const held = ps.champs[d] === f.id || ps.interim[d] === f.id;
  if (ps.champs[d] === f.id) {
    ps.champs[d] = null;
    const r = [...ps.reigns].reverse().find((x) => x.fighter === f.id && x.div === d && x.lost === undefined);
    if (r) {
      r.lost = w.day;
      r.ended = why;
      if (to) r.to = to;
    }
    if (ps.interim[d]) {
      const nc = w.fighters[ps.interim[d]!];
      ps.champs[d] = nc.id;
      ps.interim[d] = null;
      const ir = [...ps.reigns].reverse().find((x) => x.fighter === nc.id && x.interim && x.lost === undefined);
      if (ir) {
        ir.lost = w.day;
        ir.ended = "unified";
      }
      ps.reigns.push({ fighter: nc.id, promo, div: d, won: w.day, defenses: 0, how: "promoted" });
      if (promo === "ufc" || promo === "pfl" || promo === "one") addNews(w, { kind: "title", promo, fighters: [nc.id], big: true, text: `${fullName(nc)} is promoted to undisputed ${PROMOTIONS[promo].short} ${DIVISIONS[d].name.toLowerCase()} champion.` });
    }
  }
  if (ps.interim[d] === f.id) dropInterim(w, promo, d, why, to);
  if (ps.contender[d] === f.id) ps.contender[d] = null;
  if (held) refreshDivision(w, promo, d);
}
