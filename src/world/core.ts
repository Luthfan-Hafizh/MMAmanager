// Shared world helpers: ids, lookups and the indexes that are rebuilt on demand
// (they live outside the save).

import { ageAt } from "../core/time";
import { tidyText } from "../core/util";
import { Rng } from "../core/rng";
import { countryOf, type RegionId } from "../data/countries";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { PROMOTIONS, TIER_RANK, type PromoId, type Tier } from "../data/promotions";
import { PAST_TITLES } from "../data/pasttitles";
import { ovr } from "../model/attributes";
import type { Bout, Fighter, Gym, LegacyWhy, News, World } from "../model/types";

/**
 * Points to a legacy, by reason. The total rounds as it always has (to a tenth as each sum comes
 * in: `total` when the caller summed it), and the reasons share what it actually moved, so they
 * add up to it.
 */
export function addLegacy(f: Fighter, parts: Partial<Record<LegacyWhy, number>>, total?: number): void {
  const keys = Object.keys(parts) as LegacyWhy[];
  const whole = keys.reduce((s, k) => s + (parts[k] ?? 0), 0);
  const sum = total ?? whole;
  if (!sum) return;
  const was = f.legacy ?? 0;
  f.legacy = Math.round((was + sum) * 10) / 10;
  const moved = f.legacy - was;
  if (!moved || !whole) return;
  const by = (f.legacyBy ??= {});
  for (const k of keys) {
    const v = parts[k] ?? 0;
    if (v) by[k] = Math.round(((by[k] ?? 0) + (v / whole) * moved) * 100) / 100;
  }
}

/** Where a gym is: "Coconut Creek, United States", or the country alone where no source gives the city. */
export function gymPlace(g: Gym): string {
  const c = countryOf(g.country).name;
  return g.city ? `${g.city}, ${c}` : c;
}

/**
 * The head coach, as a message's sender or in a sentence: by name at a gym the game made up.
 * A real gym's head coach is a real person, and nothing written here was said by them: "Head
 * coach" (or "the head coach" mid-sentence). Their name stands on the gym's own page.
 */
export function coachOf(g: Gym | undefined, start = true): string {
  return (!g?.real && g?.headCoach) || (start ? "Head coach" : "the head coach");
}

export function nextId(w: World, prefix: string): string {
  const n = (w.ids[prefix] ?? 0) + 1;
  w.ids[prefix] = n;
  return `${prefix}-${n.toString(36)}`;
}

/** Run something with the world's stream and save the stream state afterwards. */
export function withRng<T>(w: World, fn: (rng: Rng) => T): T {
  const r = new Rng(w.rng);
  try {
    return fn(r);
  } finally {
    w.rng = r.s;
  }
}

export function ageOf(w: World, f: Fighter): number {
  return ageAt(f.birth, w.day);
}

/** What people call a fighter: the first name, or the only one there is (Rongzhu, Mizuki). */
export function firstName(f: Fighter): string {
  return f.first || f.surname;
}

export function fullName(f: Fighter): string {
  if (!f.first) return f.surname;
  return f.fam ? `${f.surname} ${f.first}` : `${f.first} ${f.surname}`;
}

/**
 * A name over two lines in a hero: the first name small above the surname, or, for a
 * name written family name first, the whole name on one line in its own order.
 */
/** The line above the surname with the nickname in its place: First "Nick", or "Nick" First. */
export function nickLine(first: string | undefined, nick: string | undefined, at?: "front" | "middle"): string {
  const n = nick?.trim();
  const fst = first?.trim() ?? "";
  if (!n) return fst;
  return at === "front" ? `"${n}" ${fst}`.trim() : `${fst} "${n}"`.trim();
}

/** The whole name with the nickname where the fighter puts it. */
export function nickName(f: Fighter): string {
  if (!f.nick) return fullName(f);
  return f.nickAt === "front" ? `"${f.nick}" ${fullName(f)}` : f.fam || !f.first ? `${fullName(f)} "${f.nick}"` : `${f.first} "${f.nick}" ${f.surname}`;
}

export function nameLines(f: Fighter): { first?: string; last: string } {
  return f.fam ? { last: fullName(f) } : { first: f.first || undefined, last: f.surname };
}

export function tierOf(f: Fighter): Tier | null {
  return f.promo ? PROMOTIONS[f.promo].tier : null;
}

export function tierLevel(p: PromoId | null): number {
  return p ? TIER_RANK[PROMOTIONS[p].tier] : -1;
}

export function fOvr(f: Fighter): number {
  return ovr(f.attrs);
}

// ---------- indexes ----------

interface Index {
  stamp: number;
  /** Everyone still active, in the order of w.fighters; never changed in place, as callers walk it while it changes. */
  active?: Fighter[];
  roster: Map<string, Fighter[]>; // `${promo}:${div}`
  free: Fighter[];
  byGym: Map<string, Fighter[]>;
  /** Where each active fighter sits in the lists above, so one move patches the index in place. */
  at: Map<string, { k: string | null; g: string | null }>;
}

const cache = new WeakMap<World, Index>();

export function touch(w: World): void {
  w.stamp = (w.stamp ?? 0) + 1;
}

function place(ix: Index, f: Fighter): void {
  if (f.status !== "active") return;
  const k = f.promo ? `${f.promo}:${f.div}` : null;
  if (k) {
    let l = ix.roster.get(k);
    if (!l) ix.roster.set(k, (l = []));
    l.push(f);
  } else ix.free.push(f);
  const g = f.gym || null;
  if (g) {
    let l = ix.byGym.get(g);
    if (!l) ix.byGym.set(g, (l = []));
    l.push(f);
  }
  ix.at.set(f.id, { k, g });
}

function unplace(ix: Index, f: Fighter): void {
  const at = ix.at.get(f.id);
  if (!at) return;
  const drop = (l: Fighter[] | undefined) => {
    if (!l) return;
    const i = l.indexOf(f);
    if (i >= 0) l.splice(i, 1);
  };
  drop(at.k ? ix.roster.get(at.k) : ix.free);
  if (at.g) drop(ix.byGym.get(at.g));
  ix.at.delete(f.id);
}

function build(w: World): Index {
  const ix: Index = { stamp: w.rstamp ?? 0, roster: new Map(), free: [], byGym: new Map(), at: new Map() };
  for (const f of Object.values(w.fighters)) place(ix, f);
  return ix;
}

/**
 * Who is on which roster changed: a fighter signed, released, retired, added, or moved
 * to another weight or gym. With the fighter, the index is patched in place; without,
 * it's rebuilt when next read. (It used to be rebuilt after every change to the world,
 * a quarter of the simulation's time.)
 */
export function touchRoster(w: World, f?: Fighter): void {
  const ix = cache.get(w);
  const current = !!ix && ix.stamp === (w.rstamp ?? 0);
  w.rstamp = (w.rstamp ?? 0) + 1;
  if (ix && current && f) {
    const was = ix.at.has(f.id);
    unplace(ix, f);
    place(ix, f);
    if (was !== ix.at.has(f.id)) ix.active = undefined;
    ix.stamp = w.rstamp;
  }
  touch(w);
}

function index(w: World): Index {
  let ix = cache.get(w);
  if (!ix || ix.stamp !== (w.rstamp ?? 0)) {
    ix = build(w);
    cache.set(w, ix);
  }
  return ix;
}

/** A list of the original's index as a copy of the world sees it: its own stand-ins, made when they're asked for. */
class Seen extends Map<string, Fighter[]> {
  constructor(private from: Map<string, Fighter[]>, private own: (f: Fighter) => Fighter) {
    super();
  }
  override get(k: string): Fighter[] | undefined {
    const had = super.get(k);
    if (had || super.has(k)) return had;
    const l = this.from.get(k)?.map(this.own);
    if (l) this.set(k, l);
    return l;
  }
}

/** A copy of the world (core/overlay.ts) knows who is where from the original's index, instead of counting everybody again. */
export function shareIndex(w: World, copy: World): void {
  const ix = index(w);
  const own = (f: Fighter) => copy.fighters[f.id] ?? f;
  let free: Fighter[] | undefined;
  cache.set(copy, { stamp: copy.rstamp ?? 0, roster: new Seen(ix.roster, own), get free() { return (free ??= ix.free.map(own)); }, byGym: new Seen(ix.byGym, own), at: new Map(ix.at) });
}

/**
 * Everyone still active, in the order they came into the world. After ten years half the world has
 * retired: what only looks at the active ones walks this.
 */
export function activeFighters(w: World): readonly Fighter[] {
  const ix = index(w);
  return (ix.active ??= Object.values(w.fighters).filter((f) => f.status === "active"));
}

export function rosterOf(w: World, promo: PromoId, div: DivisionId): Fighter[] {
  return index(w).roster.get(`${promo}:${div}`) ?? [];
}

export function promoRoster(w: World, promo: PromoId): Fighter[] {
  const out: Fighter[] = [];
  for (const d of PROMOTIONS[promo].divisions) out.push(...rosterOf(w, promo, d));
  return out;
}

export function freeAgents(w: World): Fighter[] {
  return index(w).free;
}

export function gymMembers(w: World, gym: string): Fighter[] {
  return index(w).byGym.get(gym) ?? [];
}

/**
 * The region whose shows a fighter fights on below the world stage: where they train. A fighter
 * who moved abroad to a camp is on that region's scene (a Brazilian at a Florida camp fights on
 * American cards); the amateur medals and the national team stay with the passport.
 */
export function sceneOf(w: World, f: Fighter): RegionId {
  return countryOf(w.gyms[f.gym]?.country ?? f.country).region;
}

export function isControlled(w: World, id: string): boolean {
  return w.career.fighters.includes(id);
}

export function boutsOf(w: World, f: Fighter): Bout[] {
  return f.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b);
}

/**
 * A pro's run from the pro fights only: wins (or losses) in a row back to the last result that
 * broke it, amateur fights left out (saves from before format 16 carried an amateur streak into
 * the pro career, and an amateur championship fought after signing ran it on).
 */
export function proRun(w: World, f: Fighter): number {
  let s = 0;
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done" || !b.res || PROMOTIONS[b.promo]?.tier === "amateur") continue;
    const r = resultFor(b, f.id);
    if (r === "NC") continue;
    if (r === "D" || (r === "W" && s < 0) || (r === "L" && s > 0)) return s;
    s += r === "W" ? 1 : -1;
  }
  return s;
}

/** Gym mates don't fight each other, unless one has agreed to (career/circle.ts). */
export function teammates(a: Fighter, b: Fighter): boolean {
  return !!a.gym && a.gym === b.gym && a.mateOk !== b.id && b.mateOk !== a.id;
}

export function lastBout(w: World, f: Fighter): Bout | undefined {
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (b && b.status === "done") return b;
  }
  return undefined;
}

export function resultFor(b: Bout, id: string): "W" | "L" | "D" | "NC" | null {
  if (!b.res) return null;
  if (b.res.method === "NC") return "NC";
  if (b.res.winner === null) return "D";
  const mine = b.a === id ? "a" : "b";
  return b.res.winner === mine ? "W" : "L";
}

export function formOf(w: World, f: Fighter, n = 5): ("W" | "L" | "D" | "NC")[] {
  const out: ("W" | "L" | "D" | "NC")[] = [];
  for (let k = f.bouts.length - 1; k >= 0 && out.length < n; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done") continue;
    const r = resultFor(b, f.id);
    if (r) out.push(r);
  }
  return out;
}

/** Rank in the promotion's division: 0 champion, 1-15 ranked, null unranked (an interim champion counts as 1). */
export function rankOf(w: World, f: Fighter): number | null {
  if (!f.promo) return null;
  const ps = w.promos[f.promo];
  if (!ps) return null;
  if (ps.champs[f.div] === f.id) return 0;
  const list = ps.ranks[f.div];
  if (!list) return null;
  const i = list.indexOf(f.id);
  return i >= 0 ? rankNumber(list, ps.interim[f.div] ?? null, i) : null;
}

/**
 * Rank in one of a promotion's divisions, the fighter's own or another weight
 * where a ranked win put them on the list too: 0 champion, 1-15, or null.
 */
export function rankIn(w: World, f: Fighter, promo: PromoId, div: DivisionId): number | null {
  const ps = w.promos[promo];
  if (!ps || f.promo !== promo) return null;
  if (ps.champs[div] === f.id) return 0;
  const list = ps.ranks[div];
  if (!list) return null;
  const i = list.indexOf(f.id);
  return i >= 0 ? rankNumber(list, ps.interim[div] ?? null, i) : null;
}

/** The other weights where a fighter is ranked as well, best first. */
export function otherRanks(w: World, f: Fighter): { div: DivisionId; rank: number }[] {
  if (!f.promo || !f.xw?.length) return [];
  const out: { div: DivisionId; rank: number }[] = [];
  for (const x of f.xw) {
    if (x.promo !== f.promo || x.div === f.div) continue;
    const r = rankIn(w, f, f.promo, x.div);
    if (r) out.push({ div: x.div, rank: r });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

/**
 * The number at a place in a ranking list. An interim champion heads the list
 * without a number, as on the UFC's rankings, so the first contender under
 * them is still number one.
 */
export function rankNumber(list: string[], interim: string | null, i: number): number {
  return interim && list[0] === interim ? Math.max(1, i) : i + 1;
}

/** Place on the pound-for-pound list of the fighter's promotion (the UFC's or the PFL's), or null. */
export function p4pRank(w: World, f: Fighter): number | null {
  if (f.status !== "active") return null;
  const list = f.promo === "ufc" ? w.p4p : f.promo === "pfl" || f.promo === "one" ? w.promos[f.promo]?.p4p : undefined;
  const i = list ? list.indexOf(f.id) : -1;
  return i >= 0 ? i + 1 : null;
}

export function isChampion(w: World, f: Fighter): boolean {
  return !!f.promo && w.promos[f.promo]?.champs[f.div] === f.id;
}

/** The undisputed belts a fighter holds at their promotion, lightest first: two or more is a double champion. */
export function beltsOf(w: World, f: Fighter): DivisionId[] {
  const ps = f.promo ? w.promos[f.promo] : undefined;
  if (!ps) return [];
  return (Object.keys(ps.champs) as DivisionId[]).filter((d) => ps.champs[d] === f.id).sort((a, b) => DIVISIONS[a].limit - DIVISIONS[b].limit);
}

/**
 * The weights a fighter has been a promotion's undisputed champion at, lightest first. Two is a
 * double champion: holding both at once is nearly impossible now, so the belts won at two weights
 * over a career count (Conor McGregor held both; Alex Pereira and Ilia Topuria won them one after the other).
 */
export function titleWeights(w: World, f: Fighter, promo = f.promo): DivisionId[] {
  const ps = promo ? w.promos[promo] : undefined;
  if (!ps || !promo) return [];
  const before = f.real ? PAST_TITLES[promo]?.[f.id] ?? [] : [];
  return [...new Set([...before, ...ps.reigns.filter((r) => r.fighter === f.id && !r.interim).map((r) => r.div)])].sort((a, b) => DIVISIONS[a].limit - DIVISIONS[b].limit);
}

/** A champion at two weights or more at the promotion they fight for. */
export function isDoubleChamp(w: World, f: Fighter): boolean {
  return titleWeights(w, f).length >= 2;
}

/** "featherweight and lightweight" */
export function weightsText(ds: DivisionId[]): string {
  const n = ds.map((d) => DIVISIONS[d].name.toLowerCase());
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : n[0] ?? "";
}

/** "the lightweight and welterweight titles" */
export function beltsText(w: World, f: Fighter): string {
  const ds = beltsOf(w, f).map((d) => DIVISIONS[d].name.toLowerCase());
  return ds.length > 1 ? `${ds.slice(0, -1).join(", ")} and ${ds[ds.length - 1]} titles` : `${ds[0] ?? ""} title`;
}

export function isInterim(w: World, f: Fighter): boolean {
  return !!f.promo && w.promos[f.promo]?.interim[f.div] === f.id;
}

export function rankLabel(w: World, f: Fighter): string {
  const r = rankOf(w, f);
  if (r === 0) return "C";
  if (isInterim(w, f)) return "IC";
  return r ? `#${r}` : "";
}

export function addNews(w: World, n: Omit<News, "id" | "day"> & { day?: number }): void {
  w.news.unshift({ id: nextId(w, "n"), day: n.day ?? w.day, ...n, text: tidyText(n.text) });
  // A belt changing hands at the top goes in the sport's history (world/history.ts).
  if (n.big && n.kind === "title" && (n.promo === "ufc" || n.promo === "pfl" || n.promo === "one") && /^NEW |promoted to undisputed/.test(n.text)) {
    const h = (w.hist ??= {});
    (h.timeline ??= []).unshift({ day: n.day ?? w.day, text: tidyText(n.text), kind: "title" });
    if (h.timeline.length > 800) h.timeline.length = 800;
  }
  if (w.news.length > NEWS_RECENT + (w.newsOld ?? 0) + 150) trimNews(w);
}

/** Every story is kept for the latest 600; older ones only if they last (see `lasting`). */
const NEWS_RECENT = 600;
/** A ceiling for very long careers: about 15 years of lasting stories. */
const NEWS_MAX = 2400;

/**
 * The stories a career looks back on: anything about the player's own fighters, and
 * a title changing hands or defended in the UFC or the PFL. The rest of the world's
 * results go after a few months, as they did before.
 */
function lasting(w: World, n: News, mine: Set<string>): boolean {
  if (n.fighters?.some((id) => mine.has(id))) return true;
  if (n.kind !== "title" || !n.promo) return false;
  const tier = PROMOTIONS[n.promo]?.tier;
  return tier === "major" || tier === "league";
}

function trimNews(w: World): void {
  let kept = 0;
  const out: News[] = [];
  const mine = new Set(w.career.fighters);
  for (let i = 0; i < w.news.length; i++) {
    const n = w.news[i];
    if (i < NEWS_RECENT || (kept < NEWS_MAX - NEWS_RECENT && lasting(w, n, mine))) {
      if (i >= NEWS_RECENT) kept++;
      out.push(n);
    }
  }
  w.news = out;
  w.newsOld = kept;
}

export function recordText(f: Fighter): string {
  const r = f.rec;
  return `${r.w}-${r.l}${r.d ? `-${r.d}` : ""}${r.nc ? ` (${r.nc} NC)` : ""}`;
}

export function amRecordText(f: Fighter): string {
  const r = f.am;
  return `${r.w}-${r.l}${r.d ? `-${r.d}` : ""}`;
}

/** Days until a fighter could fight again (injury, suspension). */
export function availableFrom(f: Fighter): number {
  return Math.max(f.injury ? f.injury.until : 0, f.susp || 0);
}

/** The fight signed for, if there is one. `booked` is set while an offer waits for its answer too: that's no fight yet. */
export function signedFight(w: World, f: Fighter): Bout | undefined {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  return b && b.status === "booked" && !b.pending ? b : undefined;
}

/** A fight on offer, waiting for a yes or a no. */
export function offeredFight(w: World, f: Fighter): Bout | undefined {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  return b && b.status === "booked" && b.pending ? b : undefined;
}

/** Fights per promotion, kept per fighter until the next result (a new bout or a new last fight changes the key). */
const promoFights = new WeakMap<Fighter, { key: string; n: Map<PromoId, number> }>();

export function fightsInPromo(w: World, f: Fighter, promo: PromoId): number {
  const key = `${f.bouts.length}:${f.lastFight}`;
  let c = promoFights.get(f);
  if (!c || c.key !== key) promoFights.set(f, (c = { key, n: new Map() }));
  let n = c.n.get(promo);
  if (n === undefined) {
    n = 0;
    for (const id of f.bouts) {
      const b = w.bouts[id];
      if (b && b.status === "done" && b.promo === promo) n++;
    }
    c.n.set(promo, n);
  }
  return n;
}

/** Fights on a promotion's stage: in this world, plus a real fighter's before it began. */
export function stageFights(w: World, f: Fighter, promo: PromoId): number {
  return fightsInPromo(w, f, promo) + (f.prior?.promo === promo ? f.prior.n : 0);
}

/** Ring rust: nothing for nine months, then it builds and is complete at about two years. */
export function ringRust(days: number): number {
  if (days < 270) return 0;
  return Math.min(1, Math.sqrt((days - 270) / 530));
}

export function daysSinceFight(w: World, f: Fighter): number {
  return f.lastFight === null ? 9999 : w.day - f.lastFight;
}

/**
 * The full names of the world's active fighters, and of every real one whatever they do now, for
 * a new fighter to steer clear of: two "David Martinez" on one card, or a second "Merab
 * Dvalishvili" once the first has retired, confuse everyone. Built once a day and added to as
 * fighters are made.
 */
const nameSets = new WeakMap<World, { day: number; set: Set<string> }>();
export function namesInUse(w: World): Set<string> {
  const had = nameSets.get(w);
  if (had && had.day === w.day) return had.set;
  const set = new Set<string>();
  for (const f of Object.values(w.fighters)) if (f.status === "active" || f.real) set.add(`${f.first} ${f.surname}`);
  nameSets.set(w, { day: w.day, set });
  return set;
}
