// Rehab at the UFC Performance Institute. The PI is free to the UFC's athletes: strength and
// conditioning, physical therapy, nutrition, sports science and recovery, in Las Vegas (2017),
// Shanghai (2019) and Mexico City (2024). It isn't a fight gym: a fighter keeps their own coaches
// for the fighting, and comes to the PI to come back sooner. Away from home that costs travel
// and housing; from a gym in the same city, nothing.

import { fmtDate } from "../core/time";
import { money } from "../core/util";
import { countryOf, latin } from "../data/countries";
import type { Fighter, Gym, World } from "../model/types";
import { ledger } from "./money";
import { cantPay } from "./bank";

/** How much sooner the PI has a fighter back: about 15% of the time left (a game number). */
export const PI_FASTER = 0.15;
/** Travel and housing for a week away at the PI (a game number). */
export const PI_WEEK = 900;

const SITES = [
  { id: "gym-real-19", city: "Las Vegas", country: "US" },
  { id: "gym-real-125", city: "Mexico City", country: "MX" },
  { id: "gym-real-233", city: "Shanghai", country: "CN" },
];

export interface PiOffer {
  gym: Gym;
  city: string;
  /** The fighter's own gym is in the same city: no travel, no housing. */
  local: boolean;
  /** Days sooner back, and the new fight-ready day. */
  sooner: number;
  until: number;
  weeks: number;
  cost: number;
}

/** Under a UFC contract, from the first fight of it (or the first booked) until it ends. */
export function piEligible(w: World, f: Fighter): boolean {
  const c = f.contract;
  if (!c || c.promo !== "ufc" || f.promo !== "ufc" || w.day > c.end) return false;
  const booked = f.booked ? w.bouts[f.booked] : undefined;
  return c.left < c.fights || (!!booked && booked.promo === "ufc");
}

/** The institute a fighter would go to: their own city's if there is one, Shanghai for Asia and Oceania, Mexico City for Latin America, Las Vegas for the rest. */
function siteFor(w: World, f: Fighter): { gym: Gym; city: string; local: boolean } | null {
  const own = w.gyms[f.gym];
  const at = (id: string) => w.gyms[id];
  if (own) {
    const same = SITES.find((s) => s.id === own.id || (s.city === own.city && s.country === own.country));
    if (same && at(same.id)) return { gym: at(same.id), city: same.city, local: true };
  }
  const country = own?.country ?? f.country;
  const c = countryOf(country);
  const site = c.region === "ea" || c.region === "oc" ? SITES[2] : latin(country) ? SITES[1] : SITES[0];
  return at(site.id) ? { gym: at(site.id), city: site.city, local: false } : null;
}

/** What rehab at the PI would do for this injury now: null when it isn't open to the fighter, or already chosen. */
export function piOffer(w: World, f: Fighter): PiOffer | null {
  const inj = f.injury;
  if (!inj || inj.until <= w.day || inj.pi || !f.ctrl || !piEligible(w, f)) return null;
  const site = siteFor(w, f);
  if (!site) return null;
  const left = inj.until - w.day;
  const sooner = Math.max(1, Math.round(left * PI_FASTER));
  const until = inj.until - sooner;
  const weeks = Math.max(1, Math.ceil((until - w.day) / 7));
  return { ...site, sooner, until, weeks, cost: site.local ? 0 : Math.round((weeks * PI_WEEK * (w.career.mode === "fighter" ? 1 : 0.35)) / 50) * 50 };
}

/** Rehab at the PI: back sooner, and the travel and housing paid now. */
export function rehabAtPI(w: World, f: Fighter): string {
  const o = piOffer(w, f);
  if (!o || !f.injury) return "Rehab at the Performance Institute isn't open to this fighter now.";
  const no = cantPay(w, o.cost);
  if (no) return no;
  f.injury.until = o.until;
  f.injury.pi = o.gym.id;
  if (o.cost > 0) ledger(w, { amount: -o.cost, what: `Rehab at the UFC Performance Institute, ${o.city}: travel and housing, ${o.weeks} week${o.weeks === 1 ? "" : "s"}`, cat: "travel", fighter: f.id });
  return `${w.career.mode === "manager" ? `${f.surname} rehabs` : "You rehab"} at the UFC Performance Institute in ${o.city}: fight-ready ${fmtDate(o.until)}, ${o.sooner} day${o.sooner === 1 ? "" : "s"} sooner. ${o.cost > 0 ? `Travel and housing: ${money(o.cost)}.` : "No travel: it's in the same city."}`;
}

/** A line for the doctor's message: the PI is there for a UFC athlete. */
export function piLine(w: World, f: Fighter): string {
  const o = piOffer(w, f);
  if (!o) return "";
  return ` As a UFC athlete, you can rehab at the Performance Institute in ${o.city}: about ${Math.round(PI_FASTER * 100)}% sooner back${o.cost ? `, ${money(o.cost)} in travel and housing` : ", no travel"}. The choice is on the injury card.`;
}
