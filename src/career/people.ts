// The people on a fighter's own team: named coaches and specialists with three numbers from 1
// to 20, a reputation, a specialty, a temper, and the pay they ask. The market of those looking
// for work changes every month; the best only take fighters at a level. The training reads a
// person's quality (43-99, the scale of the gyms' coaches, whose best reach the high 90s) through `fc.team`, as before.

import { Rng, hashString } from "../core/rng";
import { clamp } from "../core/util";
import { yearOf } from "../core/time";
import { countryOf, countriesIn } from "../data/countries";
import { makeName } from "../data/names";
import { PROMOTIONS, TIER_RANK } from "../data/promotions";
import type { Fighter, StaffMember, TeamRole, World } from "../model/types";
import { assists } from "./difficulty";
import { rankOf } from "../world/core";
import { FIGHT_STYLES, type StyleId } from "../data/fightstyles";

/** The three numbers of each role, in order. The first two make the quality. */
export const STAFF_NUMS: Record<TeamRole, [string, string, string]> = {
  head: ["Teaching", "Tactics", "Motivation"],
  scout: ["Reading", "Depth", "Network"],
  striking: ["Teaching", "Technique", "Motivation"],
  wrestling: ["Teaching", "Technique", "Motivation"],
  grappling: ["Teaching", "Technique", "Motivation"],
  sc: ["Conditioning", "Recovery", "Peaking"],
  nutrition: ["Cutting", "Planning", "Communication"],
  pr: ["Message", "Damage control", "Contacts"],
};

/** What each number does, for the Team page and the market (career/staff.ts staffNum reads them). */
export const STAFF_NUM_HELP: Record<TeamRole, [string, string, string]> = {
  head: ["Builds the week: the sparring, the drilling and the film", "The game plan and the corner's calls", "The mind between rounds, and after a loss"],
  scout: ["How often the report is right", "How much the tape gives up: the habits found", "Footage of fighters nobody films"],
  striking: ["How fast the striking sessions grow the fighter", "The striking sessions' quality, with Teaching", "Up to 6% more from each striking session"],
  wrestling: ["How fast the wrestling sessions grow the fighter", "The wrestling sessions' quality, with Teaching", "Up to 6% more from each wrestling session"],
  grappling: ["How fast the jiu-jitsu sessions grow the fighter", "The jiu-jitsu sessions' quality, with Teaching", "Up to 6% more from each jiu-jitsu session"],
  sc: ["The strength and cardio sessions' quality", "Less fatigue from the week's work, up to 12%", "A sharper taper: more of the camp's edge on fight night"],
  nutrition: ["The cut: the same weight off with less damage", "The walking weight moves where it should, sooner", "A fighter who sticks to the plan: fewer misses"],
  pr: ["Lines that land: more popularity from every press session", "A walkout, a scuffle or a bad night spun into something better: smaller fines and fallout", "The opponent's jabs answered for you, in your voice"],
};

const SPECS: Record<TeamRole, string[]> = {
  head: ["Wrestling base", "Striking base", "Grappling base", "Game planner", "Motivator", "Old school"],
  scout: ["Tape grinder", "Numbers analyst", "Former fighter", "Regional circuit", "Grappling eye", "Striking eye"],
  striking: ["Boxing", "Muay Thai", "Kickboxing", "Counter-striking", "Pressure boxing", "Karate distance"],
  wrestling: ["Freestyle", "Greco-Roman clinch", "Cage wrestling", "Chain wrestling", "Folkstyle", "Sambo"],
  grappling: ["Back takes", "Leg locks", "Top pressure", "Guard and sweeps", "Wrestle-grappling", "No-gi submissions"],
  sc: ["Endurance", "Explosive power", "Injury prevention", "Strength at the weight"],
  nutrition: ["Water-cut science", "Long diets", "Big cuts", "Rehydration"],
  pr: ["Former journalist", "Social media", "Crisis management", "Sponsor deals"],
};

/** The styles each specialty teaches best: a whole group, or these styles by name. */
const SPEC_STYLES: Record<string, { groups?: string[]; ids?: string[] }> = {
  Boxing: { groups: ["Boxing"] },
  "Muay Thai": { groups: ["Muay Thai"] },
  Kickboxing: { groups: ["Kickboxing", "Striking"] },
  "Counter-striking": { ids: ["counter", "powerCounter", "sniper", "shell", "adaptive"] },
  "Pressure boxing": { ids: ["pressure", "volume", "bodySnatcher", "calfPressure", "brawler"] },
  "Karate distance": { groups: ["Karate", "Taekwondo"], ids: ["point", "distance"] },
  Freestyle: { groups: ["Wrestling"] },
  Folkstyle: { groups: ["Wrestling"] },
  "Chain wrestling": { groups: ["Wrestling"], ids: ["chain"] },
  "Cage wrestling": { groups: ["Wrestling"] },
  "Greco-Roman clinch": { ids: ["bodyLock", "clincher", "thrower"] },
  Sambo: { groups: ["Sambo", "Judo"] },
  "Back takes": { ids: ["backTaker", "rider", "crucifix"] },
  "Leg locks": { ids: ["legLocker"] },
  "Top pressure": { ids: ["smother", "passer", "positional", "pounder"] },
  "Guard and sweeps": { ids: ["guard", "sweeper", "guardPuller", "guardStriker"] },
  "Wrestle-grappling": { ids: ["scrambler", "catchWrestler", "frontHead", "getup"] },
  "No-gi submissions": { ids: ["subHunter", "guillotine", "judoFinisher"] },
};

/** Whether a coach's specialty is the style the fighter fights in: it's taught faster (career/training.ts). */
export function specFits(spec: string | undefined, style: StyleId): boolean {
  const m = spec ? SPEC_STYLES[spec] : undefined;
  if (!m) return false;
  return !!(m.ids?.includes(style) || (m.groups && m.groups.includes(FIGHT_STYLES[style]?.group ?? "")));
}

/** How much faster a matching specialist teaches the style. */
export const SPEC_FIT = 1.3;

/** The quality the training reads from a person's first two numbers. */
export function qualityOf(n: [number, number, number]): number {
  // Twenty and twenty is the best there is: as good as the best gyms' coaches.
  return clamp(Math.round(40 + 3 * (n[0] * 0.6 + n[1] * 0.4)), 40, 99);
}

/** The weekly pay a coach of this quality asks: $250 for a good one (60), $600 a very good (72), $1,500 an elite (85). */
export function wageFor(q: number, rep = 50): number {
  const base = 250 * Math.pow(1.075, q - 60) * (0.85 + rep / 330);
  return Math.max(100, Math.round(base / 25) * 25);
}

export function qualityWord(q: number): string {
  return q >= 92 ? "World-class" : q >= 84 ? "Elite" : q >= 72 ? "Very good" : q >= 60 ? "Good" : q >= 50 ? "Decent" : "Learning";
}

export const LEVEL_TEXT: Record<StaffMember["level"], string> = {
  0: "Works with anyone",
  1: "Works with pros at regional level or above",
  2: "Works with ranked or major-stage fighters only",
};

/** A person made for a role at about the quality asked. */
export function makePerson(w: World, rng: Rng, role: TeamRole, q: number, home: string): StaffMember {
  const region = countryOf(home).region;
  const pool = countriesIn(region);
  const country = rng.chance(0.75) || !pool.length ? home : rng.pick(pool).code;
  const c = countryOf(country);
  const sex = rng.chance(role === "nutrition" || role === "pr" ? 0.4 : role === "sc" ? 0.2 : 0.08) ? "F" : "M";
  const culture = c.alt && rng.chance(c.alt[1]) ? c.alt[0] : c.culture;
  const name = makeName(rng, culture, sex);
  // Two numbers that make the quality asked, the third its own.
  const avg = clamp((q - 40) / 3, 1, 20);
  const n0 = Math.round(clamp(avg + rng.range(-1.5, 1.5), 1, 20));
  const n1 = Math.round(clamp((avg - 0.6 * n0) / 0.4, 1, 20));
  const n2 = Math.round(clamp(avg + rng.range(-4, 3), 1, 20));
  const n: [number, number, number] = [n0, n1, n2];
  const real = qualityOf(n);
  const rep = Math.round(clamp((real - 40) * 1.4 + rng.range(-12, 12), 5, 99));
  const age = Math.round(clamp(28 + (real - 50) * 0.35 + rng.range(-6, 10), 24, 68));
  return {
    id: `st-${w.day}-${rng.int(0, 1e9).toString(36)}`,
    role,
    first: name.first,
    last: name.last,
    sex,
    country,
    born: yearOf(w.day) - age,
    rep,
    q: real,
    n,
    spec: rng.pick(SPECS[role]),
    temper: rng.chance(0.3) ? "fiery" : "calm",
    ego: Math.round(clamp(6 + (rep - 40) / 8 + rng.range(-4, 5), 1, 20)),
    loyalty: Math.round(clamp(rng.range(4, 18), 1, 20)),
    // A head coach takes a share of each purse, not a wage: 8% for a good one, 12% for the best.
    wage: role === "head" || role === "scout" ? 0 : wageFor(real, rep),
    ...(role === "head" ? { cut: Math.round(clamp(8 + (real - 60) / 9, 8, 12)) } : {}),
    // A scout is paid by the camp: $300 for a regional freelancer, $5,000 for an elite analyst.
    ...(role === "scout" ? { fee: Math.max(300, Math.round((300 * Math.exp(0.0852 * (real - 55))) / 50) * 50) } : {}),
    // A head coach of your own is for a pro on a regional stage or a fighter with a following.
    level: real >= 80 && rep >= 65 ? 2 : real >= 68 || role === "head" ? 1 : 0,
  };
}

export function staffName(p: StaffMember): string {
  return `${p.first} ${p.last}`;
}

/** Whether a person will work with this fighter, and if not, why. */
export function hireBlock(w: World, f: Fighter, p: StaffMember): string | null {
  // The world-class pick their fighters: a contender, the big stage or a star, or nothing.
  if (p.q >= 92) {
    const t = f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 0;
    const rk = rankOf(w, f);
    return (t >= 4 && rk !== null && rk <= 15) || f.pop >= 55 ? null : "World-class: only works with ranked fighters on the biggest stage, or a star. Win your way there first";
  }
  if (p.level === 0) return null;
  const tier = f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 0;
  if (p.level === 1) return tier >= 2 || f.pop >= 15 ? null : "Only takes pros at regional level or above, or a fighter with a following";
  const r = rankOf(w, f);
  return tier >= 4 || (r !== null && tier >= 2) || f.pop >= 35 ? null : "Only takes ranked fighters, the major stages or a big following";
}

/**
 * The numbers as the player sees them. Hard and Very hard: a range until the person has worked
 * four weeks with the fighter; on Easy and Normal the numbers plainly.
 */
export function plainNums(w: World): boolean {
  return !assists(w).fog && w.career.difficulty !== "hard";
}

export function shownNums(w: World, p: StaffMember): ([number, number] | number)[] {
  if (plainNums(w) || (p.weeks ?? 0) >= 4) return p.n;
  return p.n.map((v, i) => {
    const width = 2 + (hashString(`${p.id}:${i}`) % 3);
    const lo = clamp(v - (hashString(`${p.id}:lo:${i}`) % (width + 1)), 1, 20);
    return [lo, clamp(lo + width, 1, 20)] as [number, number];
  });
}

const PER_ROLE = 4;
/** Three head coaches at most: the good ones are few. */
const PER_HEAD = 3;
const MARKET_SCALE = 3;

/** The month's market: a few people per role, from a learner to an elite name. Half move on each month. */
export function refreshMarket(w: World, rng: Rng): void {
  const c = w.career;
  if (c.mode !== "fighter") return;
  const f = w.fighters[c.fighters[0]];
  const home = (f && w.gyms[f.gym]?.country) || f?.country || "US";
  const old = c.staffMarket;
  // A market from before the scale reached the high 90s starts over.
  const fresh = !old || w.day - old.day > 90 || old.scale !== MARKET_SCALE;
  const pool: StaffMember[] = [];
  // One from each band, the ones kept counted where they fall: a fair choice of price and quality.
  // The top band reaches the best gyms' coaches (the high 90s): a name worth paying for.
  const bands: [number, number][] = [[56, 66], [66, 76], [76, 86], [86, 98]];
  const band = (q: number) => {
    const i = bands.findIndex(([, hi]) => q < hi);
    return i < 0 ? bands.length - 1 : i;
  };
  for (const role of Object.keys(STAFF_NUMS) as TeamRole[]) {
    // Half stay on, one a band at most: two kept in one band would crowd out a price and quality.
    const kept: StaffMember[] = [];
    if (!fresh) for (const p of old!.pool) if (p.role === role && rng.chance(0.5) && !kept.some((k) => band(k.q) === band(p.q))) kept.push(p);
    pool.push(...kept);
    const filled = new Set(kept.map((p) => band(p.q)));
    const most = role === "head" ? PER_HEAD : PER_ROLE;
    for (let i = 0; i < bands.length && pool.filter((p) => p.role === role).length < most; i++) {
      // No learner runs a pro's camp.
      if (filled.has(i) || (role === "head" && i === 0)) continue;
      const [a, b] = bands[i];
      // The numbers are whole, so the quality lands near the one asked: drawn again if it lands in the next band.
      let p = makePerson(w, rng, role, rng.range(a, b), home);
      for (let k = 0; k < 6 && band(p.q) !== i; k++) p = makePerson(w, rng, role, rng.range(a, b), home);
      // Poaching the other way: a good one working with another camp, a quarter dearer to lure away.
      if (p.q >= 66 && rng.chance(0.3)) {
        p.lure = true;
        if (p.wage) p.wage = Math.round((p.wage * 1.25) / 10) * 10;
        if (p.cut) p.cut = Math.min(13, p.cut + 1);
        if (p.fee) p.fee = Math.round((p.fee * 1.25) / 50) * 50;
      }
      pool.push(p);
    }
  }
  pool.sort((x, y) => x.role.localeCompare(y.role) || y.q - x.q);
  c.staffMarket = { day: w.day, pool, scale: MARKET_SCALE };
}

/** A market made before its people changed (a new role, a new scale): made again on the next look. */
export function marketStale(w: World): boolean {
  return !w.career.staffMarket || w.career.staffMarket.scale !== MARKET_SCALE;
}

/** The market now, made on first look if the career has none yet. */
export function marketOf(w: World): StaffMember[] {
  if (!w.career.staffMarket || w.career.staffMarket.scale !== MARKET_SCALE) refreshMarket(w, new Rng(`market-${w.seed ?? 0}-${w.day}`));
  return w.career.staffMarket?.pool ?? [];
}

/**
 * Saves from before the team had names, and coaches hired by a story: a person for every
 * role with a quality and nobody behind it, of that quality.
 */
export function ensureStaff(w: World): void {
  for (const id of w.career?.fighters ?? []) {
    const fc = w.career.fc[id];
    const f = w.fighters[id];
    if (!fc?.team || !f) continue;
    for (const role of Object.keys(fc.team) as TeamRole[]) {
      const q = fc.team[role];
      if (!q) continue;
      const have = fc.staff?.[role];
      if (have) {
        if (have.q !== q) fc.team[role] = have.q;
        continue;
      }
      const rng = new Rng(`staff-${id}-${role}-${hashString(String(q))}`);
      const p = makePerson(w, rng, role, q, w.gyms[f.gym]?.country ?? f.country);
      // The quality the save had, kept exactly: the training doesn't change under the player.
      p.q = q;
      p.level = 0;
      p.since = w.day;
      p.weeks = 4;
      p.wage = wageOfTier(q) ?? p.wage;
      (fc.staff ??= {})[role] = p;
    }
  }
}

/** The old private coaches' pay by tier, so a save's coach costs what it did. */
function wageOfTier(q: number): number | null {
  return q === 60 ? 250 : q === 72 ? 600 : q === 85 ? 1500 : null;
}
