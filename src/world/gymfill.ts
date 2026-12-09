// The best rooms are full. A real elite gym (AKA, Jackson Wink, Tristar) has a team of its own,
// not just the one or two famous names the roster lists: the world's own prospects in the same
// country, the best of them first, train there. At the start of the world, once for a save made
// before it, and every January, when the elite rooms take in the year's best prospects.

import { countryOf } from "../data/countries";
import { ovrOf } from "../model/attributes";
import type { Fighter, Gym, World } from "../model/types";
import { gymMembers, touchRoster } from "./core";
import { isElite, isUfcPI } from "../career/moves";

/** The size of an elite room: a gym of reputation 75 has about six fighters, one of 85 about eleven. */
export function roomTarget(g: Gym): number {
  if (g.owner || g.rep < 70) return 0;
  return g.rep < 75 ? 4 : Math.round(6 + (g.rep - 75) * 0.5);
}

/** How much a gym would want a fighter: the potential first, then the level now. */
const want = (f: Fighter) => f.hid.pot + ovrOf(f.attrs) * 0.4 - (f.amateur ? 6 : 0);

/**
 * Brings the elite rooms up to size with the world's own fighters (never a real fighter, whose
 * team is on record, nor the player's). The best gyms choose first; a fighter only moves up, to a
 * room better than the one they are in, never out of an elite camp (they don't take each other's
 * fighters, career/moves.ts), and never empties a gym it leaves.
 */
export function fillGyms(w: World): number {
  const gyms = Object.values(w.gyms).filter((g) => roomTarget(g) > 0).sort((a, b) => b.rep - a.rep);
  const size = new Map<string, number>();
  const count = (id: string) => size.get(id) ?? size.set(id, gymMembers(w, id).filter((x) => x.status === "active").length).get(id)!;
  const own = new Set(w.career.fighters);
  const pool = Object.values(w.fighters)
    .filter((f) => f.status === "active" && !f.real && !f.ctrl && !own.has(f.id) && f.hid.pot >= 62)
    .sort((a, b) => want(b) - want(a));
  const taken = new Set<string>();
  let moved = 0;
  for (const g of gyms) {
    let need = roomTarget(g) - count(g.id);
    if (need <= 0) continue;
    const region = countryOf(g.country).region;
    // The country first, then its region: a room in San Jose takes Americans before Canadians.
    for (const near of [(f: Fighter) => f.country === g.country, (f: Fighter) => countryOf(f.country).region === region]) {
      for (const f of pool) {
        if (need <= 0) break;
        if (taken.has(f.id) || !near(f)) continue;
        // The UFC's institutes take only the UFC's own roster.
        if (isUfcPI(g) && f.promo !== "ufc") continue;
        const from = w.gyms[f.gym];
        if (from && (isElite(from) || from.rep >= g.rep - 4 || from.owner || count(from.id) <= 2)) continue;
        // An elite room takes a prospect near its level: no one a long way below it.
        if (want(f) < g.rep - 8) continue;
        if (from) size.set(from.id, count(from.id) - 1);
        size.set(g.id, count(g.id) + 1);
        f.gym = g.id;
        taken.add(f.id);
        need--;
        moved++;
      }
    }
  }
  if (moved) touchRoster(w);
  return moved;
}
