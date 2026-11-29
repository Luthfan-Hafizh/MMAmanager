// When and where the amateur championships are held (world/championships.ts runs them).
// Each circuit's own over a weekend between March and September (the top four:
// semifinals on the Saturday, the final on the Sunday); GAMMA's world championships in
// the second half of October and IMMAF's in the second half of November, quarterfinals,
// semifinals and finals across five days. Kept apart from the bracket logic so the
// calendar can use it without the rest.

import { dayOf, nextDow } from "../core/time";
import { CIRCUITS, PROMOTIONS, type PromoId } from "../data/promotions";
import type { ChampKind } from "../model/types";

export interface ChampPlan {
  kind: ChampKind;
  circuit?: PromoId;
  year: number;
  /** The day of each round. */
  days: number[];
  city: string;
  country: string;
  promo: "immaf" | "gamma";
  /** "IMMAF World Championships 2027". */
  title: string;
}

/** Each circuit's weekend: month (from 0) and day to start looking for a Saturday. */
const CONTINENTAL: Record<string, [number, number]> = {
  "am-oc": [2, 7],
  "am-ea": [3, 4],
  "am-af": [4, 9],
  "am-wa": [4, 23],
  "am-sa": [5, 13],
  "am-na": [6, 11],
  "am-ee": [7, 8],
  "am-we": [8, 5],
};

/** Days before the first round that the field is named (the rankings it is taken from stand that day). */
export const FIELD_LEAD: Record<ChampKind, number> = { continental: 49, worlds: 70, gamma: 70 };

function place(list: string[], year: number): { city: string; country: string } {
  const s = list[(year * 7) % list.length];
  const [city, country] = s.split(",").map((x) => x.trim());
  return { city, country };
}

/** Every championship of a year, in date order. */
export function champPlans(year: number): ChampPlan[] {
  const out: ChampPlan[] = [];
  for (const c of CIRCUITS) {
    const [m, d] = CONTINENTAL[c] ?? [5, 1];
    const sat = nextDow(dayOf(year, m, d), 5);
    out.push({ kind: "continental", circuit: c, year, days: [sat, sat + 1], ...place(PROMOTIONS[c].cities, year), promo: "immaf", title: `${PROMOTIONS[c].name} Championships ${year}` });
  }
  const thu = nextDow(dayOf(year, 9, 15), 3);
  out.push({ kind: "gamma", year, days: [thu, thu + 1, thu + 3], ...place(PROMOTIONS.gamma.cities, year), promo: "gamma", title: `GAMMA World Championships ${year}` });
  const tue = nextDow(dayOf(year, 10, 15), 1);
  out.push({ kind: "worlds", year, days: [tue, tue + 1, tue + 3], ...place(PROMOTIONS.immaf.cities, year), promo: "immaf", title: `IMMAF World Championships ${year}` });
  return out.sort((a, b) => a.days[0] - b.days[0]);
}

/** "Quarterfinals", "Semifinals", "Finals". */
export function roundName(rounds: number, r: number): string {
  const left = rounds - r;
  return left === 1 ? "Finals" : left === 2 ? "Semifinals" : "Quarterfinals";
}

/** The key a championship is scheduled under. */
export function planKey(p: Pick<ChampPlan, "kind" | "circuit" | "year">): string {
  return `champ:${p.kind}:${p.circuit ?? ""}:${p.year}`;
}
