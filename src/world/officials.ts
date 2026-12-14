// The officials: made-up referees and judges for each country's commission, the same people card
// after card. A referee has habits (stops it early or lets it go, stands them up quickly or lets
// the ground work breathe); a judge leans (damage, volume, grappling) and keeps leaning that way.
// The engine plays them (FightInput.officials): the three judges' cards in place of three drawn
// at random, and the referee in the stoppages and the stand-ups. Nobody real: the names are drawn
// like a made-up fighter's, from the country's own names, and fixed by the world's seed.

import { Rng } from "../core/rng";
import { clamp } from "../core/util";
import { countryOf } from "../data/countries";
import { makeName } from "../data/names";
import { PROMOTIONS } from "../data/promotions";
import type { Bout, World } from "../model/types";
import { judgingLean } from "./history";

export interface Referee {
  id: string;
  name: string;
  /** Stops it early (above zero) or lets it go (below), -1..1. */
  stop: number;
  /** Stands a quiet ground fight up quickly (above zero) or lets it breathe (below), -1..1. */
  stand: number;
}

export interface Judge {
  id: string;
  name: string;
  /** Where this judge leans, around the year's lean: above zero control counts more, below damage. */
  lean: number;
  noise: number;
  /** How much the count of strikes landed sways this judge. */
  vol: number;
  home: number;
}

interface Pool {
  refs: Referee[];
  judges: Judge[];
}

const cache = new WeakMap<World, Map<string, Pool>>();

/** A country's commission: four referees and nine judges, the same for the whole world. */
function poolFor(w: World, country: string): Pool {
  let m = cache.get(w);
  if (!m) cache.set(w, (m = new Map()));
  const hit = m.get(country);
  if (hit) return hit;
  const rng = new Rng(`${w.seed}:officials:${country}`);
  const culture = countryOf(country)?.culture ?? "en";
  const taken = new Set<string>();
  const name = () => {
    for (let k = 0; k < 12; k++) {
      const n = makeName(rng, culture, rng.chance(0.2) ? "F" : "M");
      const full = `${n.first} ${n.last}`;
      if (!taken.has(full) && !taken.has(n.last)) {
        taken.add(full);
        taken.add(n.last);
        return full;
      }
    }
    return `${makeName(rng, culture, "M").first} ${makeName(rng, culture, "M").last}`;
  };
  const refs: Referee[] = [0, 1, 2, 3].map((k) => ({ id: `${country}-r${k}`, name: name(), stop: clamp(rng.normal(0, 0.45), -1, 1), stand: clamp(rng.normal(0, 0.45), -1, 1) }));
  // The same spread the engine draws judges from when it has none named (engine/sim.ts).
  const judges: Judge[] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({
    id: `${country}-j${k}`,
    name: name(),
    lean: rng.normal(0, 0.14),
    noise: 0.85 + rng.next() * 0.5,
    vol: rng.next() < 0.35 ? 0.3 + rng.next() * 0.3 : rng.next() * 0.15,
    home: 0.4 + rng.next() * 1.2,
  }));
  // Centred, so a country's officials together call fights as the engine's random ones do: no commission finishes more fights or favours wrestlers.
  const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
  const ms = mean(refs.map((r) => r.stop));
  const mg = mean(refs.map((r) => r.stand));
  for (const r of refs) {
    r.stop = clamp(r.stop - ms, -1, 1);
    r.stand = clamp(r.stand - mg, -1, 1);
  }
  const ml = mean(judges.map((j) => j.lean));
  for (const j of judges) j.lean -= ml;
  const pool = { refs, judges };
  m.set(country, pool);
  return pool;
}

/** The referee and the three judges for a professional fight, fixed per fight. Amateur nights: none named. */
export function officialsFor(w: World, b: Bout): { ref: Referee; judges: Judge[] } | null {
  const ev = w.events[b.ev];
  if (!ev || PROMOTIONS[b.promo].tier === "amateur") return null;
  const pool = poolFor(w, ev.country);
  const rng = new Rng(`${w.seed}:${b.id}:officials`);
  // The main event and the belts get the commission's most trusted referee more often.
  const top = b.order === 0 || b.kind === "title" || b.kind === "interim" || b.kind === "vacant";
  const ref = top && rng.chance(0.6) ? pool.refs[0] : rng.pick(pool.refs);
  const left = [...pool.judges];
  const judges: Judge[] = [];
  for (let k = 0; k < 3; k++) judges.push(left.splice(rng.int(0, left.length - 1), 1)[0]);
  return { ref, judges };
}

/** Each morning before the cards: the day named officials began in this world, once. */
export function officialsDaily(w: World): void {
  if (w.offSince === undefined) w.offSince = w.day;
}

/** The officials who worked a fight, by name: none for a fight from before they were named. */
export function namedOfficials(w: World, b: Bout): { ref: Referee; judges: Judge[] } | null {
  if (b.status === "done" && (w.offSince === undefined || b.day < w.offSince)) return null;
  return officialsFor(w, b);
}

/** A judge's leaning this year, as the scorecards mark it: d damage, v volume, g grappling. */
export function judgeLetter(w: World, j: Judge): "d" | "v" | "g" {
  return judgingLean(w) + j.lean > 0.12 ? "g" : j.vol >= 0.3 ? "v" : "d";
}

/** What a referee is known for, in a few words. */
export function refHabit(r: Referee): string {
  const s = r.stop > 0.35 ? "quick to stop a fight" : r.stop < -0.35 ? "lets them fight" : "";
  const g = r.stand > 0.35 ? "stands them up fast" : r.stand < -0.35 ? "lets the ground work breathe" : "";
  return [s, g].filter(Boolean).join("; ") || "by the book";
}

export const surnameOf = (name: string): string => name.split(" ").slice(1).join(" ") || name;
