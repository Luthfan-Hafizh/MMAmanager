// What the promotions are looking for, month to month: a division short of fighters, a
// card in a city that wants a local name, a division whose fights keep going the
// distance, a roster getting old. A pitch that fits a need lands far more often
// (career/pitching.ts). Needs go public a couple of weeks after the matchmakers start
// asking around; an agency with a matchmaking liaison hears them first.

import type { Rng } from "../core/rng";
import { ageAt, fmtDate } from "../core/time";
import { countryOf } from "../data/countries";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { PROMOTIONS, PROMO_IDS, rosterTarget, type PromoId } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Fighter, PromoNeed, World } from "../model/types";
import { nextId, rosterOf } from "./core";

/** Days a need stays quiet before it is public. */
export const NEED_QUIET = 14;

const PITCHABLE = new Set(["major", "league", "regional", "local"]);

/** Monthly: the needs that have run their course go, and new ones come. */
export function monthlyNeeds(w: World, rng: Rng): void {
  const keep = (w.needs ?? []).filter((n) => n.until > w.day);
  const has = (promo: PromoId, d: DivisionId, kind: PromoNeed["kind"], country?: string) => keep.some((n) => n.promo === promo && n.div === d && n.kind === kind && n.country === country);
  const add = (n: Omit<PromoNeed, "id" | "made" | "early">) => keep.push({ ...n, id: nextId(w, "need"), made: w.day, early: w.day + NEED_QUIET });
  for (const id of PROMO_IDS) {
    const p = PROMOTIONS[id];
    if (!PITCHABLE.has(p.tier)) continue;
    for (const d of p.divisions) {
      const roster = rosterOf(w, id, d);
      const short = rosterTarget(id, d) - roster.length;
      const name = DIVISIONS[d].name.toLowerCase();
      if (short >= 2 && !has(id, d, "depth")) {
        const n = Math.min(3, short);
        add({ promo: id, div: d, kind: "depth", n, why: `${p.short} needs ${n === 1 ? "a" : n === 2 ? "two" : "three"} ${name}${n === 1 ? "" : "s"}: the roster is ${short} short`, until: w.day + 75 });
      }
      // An old division wants young blood (the big shows).
      if ((id === "ufc" || id === "pfl" || id === "one") && roster.length >= 8 && !has(id, d, "prospect")) {
        const age = roster.reduce((s, f) => s + ageAt(f.birth, w.day), 0) / roster.length;
        if (age >= 31.5 && rng.chance(0.5)) add({ promo: id, div: d, kind: "prospect", n: 1, why: `${p.short} wants young ${name}s: the division's average age is ${age.toFixed(1)}`, until: w.day + 90 });
      }
    }
  }
  // Finishers: a big show's division whose last few months went the distance.
  for (const id of ["ufc", "pfl"] as PromoId[]) {
    const since = w.day - 120;
    const dec = new Map<DivisionId, [number, number]>();
    for (const b of recentBouts(w, id, since)) {
      const x = dec.get(b.div) ?? [0, 0];
      x[0]++;
      if (b.res?.method === "DEC") x[1]++;
      dec.set(b.div, x);
    }
    for (const [d, [n, k]] of dec) {
      if (n >= 8 && k / n >= 0.62 && !has(id, d, "finisher")) add({ promo: id, div: d, kind: "finisher", n: 1, why: `${PROMOTIONS[id].short} wants finishers at ${DIVISIONS[d].name.toLowerCase()}: ${Math.round((k / n) * 100)}% of its fights there lately went the distance`, until: w.day + 75 });
    }
  }
  // A local name for a card coming to a city: the promotion has few fighters from there.
  let locals = 0;
  for (const evId of w.upcoming) {
    const ev = w.events[evId];
    if (!ev || locals >= 4) break;
    const days = ev.day - w.day;
    if (days < 45) continue;
    if (days > 160) break;
    const p = PROMOTIONS[ev.promo];
    if (!PITCHABLE.has(p.tier) || ev.country === "US") continue;
    const d = rng.pick(p.divisions);
    const home = rosterOf(w, ev.promo, d).filter((f) => f.country === ev.country).length;
    if (home >= 2 || has(ev.promo, d, "local", ev.country)) continue;
    add({ promo: ev.promo, div: d, kind: "local", n: 1, ev: ev.id, country: ev.country, why: `${p.short} wants a ${DIVISIONS[d].name.toLowerCase()} from ${countryOf(ev.country).name} for ${ev.name}${ev.name.includes(ev.city) ? "" : ` in ${ev.city}`} (${fmtDate(ev.day, { year: false })})`, until: Math.min(ev.day - 21, w.day + 120) });
    locals++;
  }
  w.needs = keep.slice(-80);
}

/** Done bouts at a promotion since a day (the latest events first). */
function recentBouts(w: World, promo: PromoId, since: number) {
  const out = [];
  for (const ev of Object.values(w.events)) {
    if (ev.promo !== promo || ev.status !== "done" || ev.day < since) continue;
    for (const id of ev.bouts) {
      const b = w.bouts[id];
      if (b && b.status === "done") out.push(b);
    }
  }
  return out;
}

/** The needs anyone can see today; an agency with a matchmaking liaison sees the quiet ones too. */
export function visibleNeeds(w: World): PromoNeed[] {
  const liaison = (w.career.agency?.roles?.liaison ?? 0) > 0;
  return (w.needs ?? []).filter((n) => n.until > w.day && (liaison || (n.early ?? n.made) <= w.day));
}

/** The needs a fighter fits at a promotion (at a division, for a pitch at another weight). */
export function needsFor(w: World, f: Fighter, promo: PromoId, div: DivisionId = f.div): PromoNeed[] {
  const o = ovrOf(f.attrs);
  const fin = f.rec.w ? (f.rec.koW + f.rec.subW) / f.rec.w : 0;
  return visibleNeeds(w).filter((n) => {
    if (n.promo !== promo || n.div !== div) return false;
    if (n.kind === "depth") return true;
    if (n.kind === "local") return f.country === n.country;
    if (n.kind === "finisher") return f.rec.w >= 4 && fin >= 0.6;
    if (n.kind === "prospect") return ageAt(f.birth, w.day) <= 26 && f.rec.l <= 1 && f.rec.w >= 4 && o >= 60;
    return false;
  });
}
