// The other agencies. A handful of management companies compete with the player's agency
// for the same fighters: each month they sign a few of the best prospects (the medal
// tables and the prospect watch first), a fighter they manage takes more convincing to
// leave, and an unhappy client of the player's may go to one of them. Only the world's
// own fighters are managed by them: who manages the real fighters isn't the game's to say.

import type { Rng } from "../core/rng";
import { ageAt } from "../core/time";
import { clamp } from "../core/util";
import { countryOf, type RegionId } from "../data/countries";
import { PROMOTIONS, TIER_RANK } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Fighter, RivalAgency, World } from "../model/types";
import { addNews, fullName, nextId, activeFighters } from "./core";
import { bestMedal, prospectWatch } from "./amateur";

const FIRST = ["Summit", "Northstar", "Ironclad", "Keystone", "Vanguard", "Meridian", "Crown", "Atlas", "Harbor", "Redline", "Bluewater", "Granite", "Sterling", "Apex Line"];
const SECOND = ["Sports Management", "Fight Management", "Athlete Group", "Combat Sports", "Talent Group", "Fight Group"];

/** The rival agencies of a new world (or an old save without them). */
export function initAgencies(w: World, rng: Rng): void {
  if (w.agencies?.length) return;
  const regions: RegionId[] = ["na", "we", "ee", "sa", "ea", "wa"];
  const used = new Set<string>([w.career.agency?.name ?? ""]);
  const out: RivalAgency[] = [];
  const firsts = [...FIRST];
  for (const region of regions) {
    // No two share a first word.
    const first = firsts.splice(rng.int(0, firsts.length - 1), 1)[0];
    let name = `${first} ${rng.pick(SECOND)}`;
    if (used.has(name)) name = `${first} ${SECOND[(SECOND.indexOf(name.slice(first.length + 1)) + 1) % SECOND.length]}`;
    used.add(name);
    out.push({ id: nextId(w, "ag"), name, rep: Math.round(clamp(rng.normal(52, 14), 25, 85)), region, founded: w.day });
  }
  w.agencies = out;
}

export function agencyById(w: World, id: string | undefined): RivalAgency | null {
  return id ? w.agencies?.find((a) => a.id === id) ?? null : null;
}

/** How many fighters an agency manages, and how many of them on the biggest stages. */
export interface Stable {
  n: number;
  big: number;
}

const onTheBooks = (s: Stable, f: Fighter) => {
  s.n++;
  if (f.promo === "ufc" || f.promo === "pfl" || f.promo === "one") s.big++;
};

/** Every agency's stable, by its id. */
export function agencyStables(w: World): Map<string, Stable> {
  const by = new Map<string, Stable>((w.agencies ?? []).map((a) => [a.id, { n: 0, big: 0 }]));
  for (const f of activeFighters(w)) {
    const s = f.agent ? by.get(f.agent) : undefined;
    if (s) onTheBooks(s, f);
  }
  return by;
}

/** A fighter worth managing: the world's own, young and good, or with medals. */
function worth(w: World, f: Fighter): number {
  if (f.real || f.ctrl || f.agent || f.status !== "active") return 0;
  const age = ageAt(f.birth, w.day);
  if (age > 30) return 0;
  const m = bestMedal(f);
  const tier = f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 1;
  return ovrOf(f.attrs) + (m ? (m.color === "gold" ? 10 : 5) : 0) + tier * 2 + Math.max(0, 25 - age);
}

/** Monthly: each agency signs a prospect or two, mostly from its own region, and its name follows its stable. */
export function monthlyAgencies(w: World, rng: Rng): void {
  if (!w.agencies?.length) return;
  const watch = prospectWatch(w, 40).map((x) => x.f);
  // Unbeaten young professionals too.
  const pros = activeFighters(w)
    .filter((f) => !f.real && !f.ctrl && !f.agent && f.status === "active" && !f.amateur && f.rec.l === 0 && f.rec.w >= 3 && ageAt(f.birth, w.day) <= 26)
    .sort((a, b) => ovrOf(b.attrs) - ovrOf(a.attrs))
    .slice(0, 40);
  const pool = [...watch, ...pros].filter((f) => !f.agent && !f.real);
  const stables = agencyStables(w);
  for (const a of w.agencies) {
    const st = stables.get(a.id)!;
    const n = rng.chance(0.5) ? 1 : rng.chance(0.4) ? 2 : 0;
    for (let k = 0; k < n; k++) {
      const local = pool.filter((f) => !f.agent && countryOf(f.country).region === a.region);
      const list = local.length && rng.chance(0.75) ? local : pool.filter((f) => !f.agent);
      if (!list.length) break;
      const pick = list.sort((x, y) => worth(w, y) - worth(w, x))[rng.int(0, Math.min(3, list.length - 1))];
      if (!pick || worth(w, pick) <= 0) continue;
      pick.agent = a.id;
      onTheBooks(st, pick);
      const m = bestMedal(pick);
      if (m && m.color === "gold" && m.kind !== "continental" && rng.chance(0.5)) {
        addNews(w, { kind: "other", fighters: [pick.id], text: `${fullName(pick)}, ${m.year} ${m.kind === "gamma" ? "GAMMA" : "IMMAF"} world champion, signs with ${a.name}.` });
      }
    }
    a.rep = Math.round(clamp(a.rep + (clamp(30 + st.big * 6 + st.n * 0.8, 10, 95) - a.rep) * 0.05, 5, 98));
  }
}

/** A rival agency in the way of a signing: the one that manages the fighter, or one pitching too. */
export function rivalFor(w: World, f: Fighter): { a: RivalAgency; managing: boolean } | null {
  const mine = agencyById(w, f.agent);
  if (mine) return { a: mine, managing: true };
  if (f.real || !w.agencies?.length) return null;
  // A hot prospect has more than one agency calling.
  const m = bestMedal(f);
  const hot = (m && m.kind !== "other") || (ageAt(f.birth, w.day) <= 24 && f.rec.l === 0 && f.rec.w >= 3);
  if (!hot) return null;
  const region = countryOf(f.country).region;
  const a = w.agencies.find((x) => x.region === region) ?? w.agencies[0];
  return { a, managing: false };
}

/** A client leaving the player's agency goes to a rival (the region's, most often). */
export function poacher(w: World, rng: Rng, f: Fighter): RivalAgency | null {
  if (!w.agencies?.length) return null;
  const region = countryOf(f.country).region;
  const local = w.agencies.filter((a) => a.region === region);
  return rng.pick(local.length ? local : w.agencies);
}

