// Fans by place: where a fighter is followed, country by country and city by city. Home comes
// first; every fight adds a following where it was fought, more for a win and more again for a
// finish, more on a bigger stage, fading over the years; a star's fame spills over everywhere.
// Worked out from the fights themselves, so every fighter has one and nothing new is saved.
// The walkout reads it (career/broadcast.ts crowdFor): a big following abroad brings flags.

import { countryOf } from "../data/countries";
import { PROMOTIONS } from "../data/promotions";
import type { Fighter, World } from "../model/types";

export interface Following {
  code: string;
  name: string;
  /** 0..100. */
  score: number;
  fights: number;
  wins: number;
}

export interface CityFollowing {
  city: string;
  country: string;
  score: number;
  fights: number;
}

const STAGE: Record<string, number> = { major: 3, league: 2, regional: 1, local: 0.6, tryout: 1.5, amateur: 0.3 };

const cache = new WeakMap<Fighter, { key: string; out: { countries: Following[]; cities: CityFollowing[] } }>();

/** Where this fighter is followed, best first. */
export function fansByPlace(w: World, f: Fighter): { countries: Following[]; cities: CityFollowing[] } {
  const key = `${f.bouts.length}:${Math.floor(w.day / 30)}:${Math.round(f.pop)}`;
  const hit = cache.get(f);
  if (hit && hit.key === key) return hit.out;
  const cs = new Map<string, { sum: number; fights: number; wins: number }>();
  const ts = new Map<string, { country: string; sum: number; fights: number }>();
  for (const id of f.bouts) {
    const b = w.bouts[id];
    const ev = b ? w.events[b.ev] : undefined;
    if (!b || !ev || b.status !== "done" || !b.res) continue;
    const won = b.res.winner === (b.a === f.id ? "a" : "b");
    const fin = won && (b.res.method === "KO" || b.res.method === "TKO" || b.res.method === "SUB");
    const fade = Math.exp(-(w.day - b.day) / 1100);
    const add = (STAGE[PROMOTIONS[b.promo].tier] ?? 1) * (won ? (fin ? 1.6 : 1.1) : 0.45) * (b.order === 0 ? 1.5 : 1) * fade;
    const c = cs.get(ev.country) ?? { sum: 0, fights: 0, wins: 0 };
    c.sum += add;
    c.fights++;
    if (won) c.wins++;
    cs.set(ev.country, c);
    const t = ts.get(ev.city) ?? { country: ev.country, sum: 0, fights: 0 };
    t.sum += add * 1.3;
    t.fights++;
    ts.set(ev.city, t);
  }
  const spill = Math.max(0, f.pop - 40) * 0.35;
  const homeBase = 15 + 0.6 * f.pop;
  const countries: Following[] = [];
  const codes = new Set([f.country, ...cs.keys()]);
  for (const code of codes) {
    const c = cs.get(code) ?? { sum: 0, fights: 0, wins: 0 };
    const base = code === f.country ? homeBase : spill;
    const score = Math.round(Math.min(100, base + 11 * Math.sqrt(c.sum)));
    if (score <= 0) continue;
    countries.push({ code, name: countryOf(code)?.name ?? code, score, fights: c.fights, wins: c.wins });
  }
  countries.sort((a, b) => b.score - a.score || b.fights - a.fights);
  const cities: CityFollowing[] = [];
  if (f.hometown && !ts.has(f.hometown)) ts.set(f.hometown, { country: f.country, sum: 0, fights: 0 });
  for (const [city, t] of ts) {
    const base = city === f.hometown ? homeBase + 8 : 0;
    const score = Math.round(Math.min(100, base + 13 * Math.sqrt(t.sum)));
    if (score > 0) cities.push({ city, country: t.country, score, fights: t.fights });
  }
  cities.sort((a, b) => b.score - a.score || b.fights - a.fights);
  const out = { countries, cities };
  cache.set(f, { key, out });
  return out;
}

/** The fighter's following in one country, 0..100. */
export function fansIn(w: World, f: Fighter, country: string): number {
  return fansByPlace(w, f).countries.find((x) => x.code === country)?.score ?? Math.max(0, f.pop - 40) * 0.35;
}

/** A word for a following. */
export function fansWord(score: number): string {
  return score >= 80 ? "Adored" : score >= 60 ? "Big following" : score >= 40 ? "Known" : score >= 20 ? "Some fans" : "Hardly known";
}
