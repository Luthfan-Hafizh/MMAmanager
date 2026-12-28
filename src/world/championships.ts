// The amateur championships (dates in world/champdates.ts):
// - each IMMAF circuit's own every year, its ranked top four at every weight over a
//   weekend, the champion crowned on the Sunday;
// - IMMAF's world championships in November, a bracket of eight at every weight for
//   seniors (21 and over) and juniors (18 to 20), the places going to national teams:
//   each country sends its best-ranked amateur at the weight, and the eight best go in;
// - GAMMA's world championships in October, the other world federation's, eight a weight.
//   A fighter commits to one federation a year: GAMMA's team don't go to IMMAF's.
// Rounds are fought on following days, with a weigh-in each morning and yesterday's fight
// still in the legs. Gold, silver and two bronzes (both semifinal losers), as IMMAF awards.
// A national team travels on the federation; a circuit championship is paid by the fighter
// (or the agency). Medals make names: popularity, a sponsor, and the professional
// promotions sign from the medal tables first (world/market.ts).

import type { Rng } from "../core/rng";
import { ageAt, fmtDate, ymd } from "../core/time";
import { clamp, money } from "../core/util";
import { countryOf, landOf } from "../data/countries";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { CIRCUITS, PROMOTIONS, type PromoId } from "../data/promotions";
import type { AmBracket, Bout, ChampKind, Fighter, Medal, Message, MMAEvent, World } from "../model/types";
import { addNews, availableFrom, fullName, rosterOf, touch, withRng } from "./core";
import { amRankOf, amScore, updateAmRanks } from "./amateur";
import { FIELD_LEAD } from "./champdates";
import { makeBout, offerFight, orderCard, withdraw } from "./matchmaking";
import { closeMessages, notify } from "../career/inbox";
import { acceptFight, declineFight } from "../career/offers";
import { ledger } from "../career/money";
import { offerSponsor } from "../career/sponsors";

// ---------- ids and names ----------

function bracketId(year: number, kind: ChampKind, circuit: PromoId | undefined, age: "senior" | "junior", d: DivisionId): string {
  return `am:${year}:${kind}:${circuit ?? "-"}:${age}:${d}`;
}

/** The parts of a bracket id. */
export function parseBracket(id: string): { year: number; kind: ChampKind; circuit?: PromoId; age: "senior" | "junior"; div: DivisionId } | null {
  const [tag, y, kind, circuit, age, div] = id.split(":");
  if (tag !== "am") return null;
  return { year: Number(y), kind: kind as ChampKind, circuit: circuit === "-" ? undefined : (circuit as PromoId), age: age as "senior" | "junior", div: div as DivisionId };
}

/** "IMMAF World Championships 2027", "IMMAF Western Europe Championships 2028". */
export function champTitle(kind: ChampKind, year: number, circuit?: PromoId): string {
  if (kind === "worlds") return `IMMAF World Championships ${year}`;
  if (kind === "gamma") return `GAMMA World Championships ${year}`;
  return `${circuit ? PROMOTIONS[circuit].name : "IMMAF"} Championships ${year}`;
}

/** A short name for the stakes: "IMMAF Worlds semifinal", "GAMMA Worlds final", "IMMAF NA final". */
export function champLabel(tag: { id: string; round: number }): string {
  const p = parseBracket(tag.id);
  if (!p) return "Championship";
  const t = bracketOfId(tag.id);
  const rounds = t ? t.evs.length : p.kind === "continental" ? 2 : 3;
  const left = rounds - tag.round;
  const round = left === 1 ? "final" : left === 2 ? "semifinal" : "quarterfinal";
  const what = p.kind === "worlds" ? `IMMAF ${p.age === "junior" ? "Junior " : ""}Worlds` : p.kind === "gamma" ? "GAMMA Worlds" : `${p.circuit ? PROMOTIONS[p.circuit].short : "IMMAF"} Championships`;
  return `${what} ${round}`;
}

// A world-free lookup for labels (set on every daily pass).
let lastWorld: World | null = null;
function bracketOfId(id: string): AmBracket | undefined {
  return lastWorld?.am?.find((t) => t.id === id);
}

export function bracketOf(w: World, id: string): AmBracket | undefined {
  return w.am?.find((t) => t.id === id);
}

/** This year's brackets (or a given year's), every championship. */
export function bracketsOf(w: World, year?: number): AmBracket[] {
  const y = year ?? ymd(w.day).y;
  return (w.am ?? []).filter((t) => t.year === y);
}

// ---------- who is held ----------

const heldCache = new WeakMap<World, { at: object[]; v: number[]; set: Set<string> }>();

/** In an unfinished bracket (or asked and not yet answered): nothing else is booked meanwhile. */
export function heldByChamp(w: World, f: Fighter): boolean {
  const list = w.am;
  if (!list?.length) return false;
  let h = heldCache.get(w);
  // The same brackets at the same round as last time, or they're read again.
  let k = 0;
  let same = !!h;
  for (const t of list) {
    if (t.done) continue;
    if (same && (h!.at[k] !== t || h!.v[k] !== t.v)) same = false;
    k++;
  }
  if (!k) return false;
  if (!same || h!.at.length !== k) {
    const on = list.filter((t) => !t.done);
    const set = new Set<string>();
    for (const t of on) for (const id of t.slots[t.slots.length - 1]) if (id) set.add(id);
    heldCache.set(w, (h = { at: on, v: on.map((t) => t.v), set }));
  }
  return h!.set.has(f.id);
}

// ---------- the fields ----------

/**
 * An amateur who can go: active, still amateur, 18 on the day, fit, and in no other bracket. A fight
 * booked around the dates keeps the others at home; the player's fighter is picked all the same, and
 * going means pulling out of it (answerChamp).
 */
function eligible(w: World, f: Fighter, day: number): boolean {
  if (f.status !== "active" || !f.amateur) return false;
  if (f.am.w + f.am.l + f.am.d < 1) return false;
  if (ageAt(f.birth, day) < 18) return false;
  if (f.injury && f.injury.until > day - 7) return false;
  if (availableFrom(f) > day - 10) return false;
  if (clashOf(w, f, day) && !f.ctrl) return false;
  return !heldByChamp(w, f);
}

/** A fight booked within four weeks of a championship's first day (not a bracket's own). */
function clashOf(w: World, f: Fighter, day: number): Bout | null {
  const b = f.booked ? w.bouts[f.booked] : undefined;
  return b && b.status === "booked" && !b.am && Math.abs(b.day - day) < 28 ? b : null;
}

/** The player's fighter would have had a place but can't go: say why, rather than leave it unexplained. */
function passedOver(w: World, f: Fighter, title: string, day: number): void {
  const why =
    f.injury && f.injury.until > day - 7
      ? `injured until ${fmtDate(f.injury.until)}`
      : availableFrom(f) > day - 10
        ? `not cleared to fight again until ${fmtDate(availableFrom(f))}`
        : heldByChamp(w, f)
          ? "already in another championship's bracket"
          : ageAt(f.birth, day) < 18
            ? "under 18 on the day"
            : "not available";
  notify(w, {
    kind: "info",
    fighter: f.id,
    from: "IMMAF",
    subject: `Not picked: ${title}`,
    body: `You were ranked to go to the ${title} at ${DIVISIONS[f.div].name.toLowerCase()}, but you're ${why} on the dates: the place goes to the next on the list.`,
  });
}

/** Committed to the other federation this year. */
function committed(w: World, f: Fighter, year: number, fed: "immaf" | "gamma"): boolean {
  const fc = w.career.fc[f.id];
  if (fc?.fed && fc.fed.year === year && fc.fed.fed !== fed) return true;
  return fed === "immaf" && !!f.tags?.includes(`gamma-${year}`);
}

/** Bracket order for seeds 1..n: 1v8, 4v5, 3v6, 2v7 (and 1v4, 2v3). */
function seeded(list: (Fighter | null)[]): (string | null)[] {
  const order = list.length > 4 ? [0, 7, 3, 4, 2, 5, 1, 6] : [0, 3, 1, 2];
  return order.map((i) => list[i]?.id ?? null);
}

function newBracket(year: number, kind: ChampKind, circuit: PromoId | undefined, age: "senior" | "junior", d: DivisionId, field: (Fighter | null)[], alts: Fighter[], rounds: number, start: number): AmBracket {
  const size = field.length > 4 ? 8 : 4;
  while (field.length < size) field.push(null);
  const own = size === 8 ? 3 : 2;
  return {
    id: bracketId(year, kind, circuit, age, d),
    year,
    kind,
    circuit,
    div: d,
    age,
    slots: [seeded(field)],
    alts: alts.map((f) => f.id),
    evs: Array.from({ length: own }, () => null),
    made: Array.from({ length: own }, () => false),
    start: start + (rounds - own),
    adv: {},
    out: {},
    v: 0,
  };
}

/** The field at a weight if it were named today (nothing is): the circuit's top four, or the best of eight countries. */
export function likelyField(w: World, ev: MMAEvent, d: DivisionId): Fighter[] {
  const c = ev.champ;
  if (!c) return [];
  if (c.kind === "continental" && c.circuit)
    return (w.amRanks?.[c.circuit]?.[d] ?? []).map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && eligible(w, f, ev.day)).slice(0, 4);
  const fed = c.kind === "gamma" ? "gamma" : "immaf";
  const best = new Map<string, { f: Fighter; s: number }>();
  for (const circuit of CIRCUITS) for (const f of rosterOf(w, circuit, d)) {
    if (committed(w, f, c.year, fed) || !eligible(w, f, ev.day) || (c.kind === "worlds" && ageAt(f.birth, ev.day) < 21)) continue;
    const s = amScore(w, f);
    const cur = best.get(f.country);
    if (!cur || s > cur.s) best.set(f.country, { f, s });
  }
  return [...best.values()].sort((a, b) => b.s - a.s).slice(0, 8).map((x) => x.f);
}

/** Name the fields about two months before the first round, from the rankings as they stand that day. */
function nameFields(w: World, rng: Rng, ev: MMAEvent): void {
  const c = ev.champ!;
  updateAmRanks(w);
  const made: AmBracket[] = [];
  if (c.kind === "continental" && c.circuit) {
    const circuit = c.circuit;
    for (const d of PROMOTIONS[circuit].divisions) {
      const ranked = (w.amRanks?.[circuit]?.[d] ?? []).map((id) => w.fighters[id]).filter((f): f is Fighter => !!f);
      const list = ranked.filter((f) => eligible(w, f, ev.day));
      // The player's fighter ranked into the top four who can't go is told why.
      for (const f of ranked) if (f.ctrl && !list.includes(f) && f.amateur && ranked.filter((x) => x === f || list.includes(x)).indexOf(f) < 4) passedOver(w, f, champTitle(c.kind, c.year, circuit), ev.day);
      if (list.length < 2) continue;
      const t = newBracket(c.year, "continental", circuit, "senior", d, list.slice(0, 4), list.slice(4, 7), c.rounds, 0);
      made.push(t);
    }
  } else {
    const fed = c.kind === "gamma" ? "gamma" : "immaf";
    const ages: ("senior" | "junior")[] = c.kind === "worlds" ? ["senior", "junior"] : ["senior"];
    for (const d of PROMOTIONS.immaf.divisions) {
      const pool: Fighter[] = [];
      const kept: Fighter[] = [];
      for (const circuit of CIRCUITS) {
        for (const f of rosterOf(w, circuit, d)) {
          if (committed(w, f, c.year, fed)) continue;
          if (eligible(w, f, ev.day)) pool.push(f);
          else if (f.ctrl && f.amateur && f.status === "active" && f.am.w + f.am.l + f.am.d >= 1) kept.push(f);
        }
      }
      for (const age of ages) {
        const group = pool.filter((f) => (c.kind !== "worlds" ? true : age === "junior" ? ageAt(f.birth, ev.day) <= 20 : ageAt(f.birth, ev.day) >= 21));
        // National selection: each country's best at the weight.
        const best = new Map<string, { f: Fighter; s: number }>();
        for (const f of group) {
          const s = amScore(w, f);
          const cur = best.get(f.country);
          if (!cur || s > cur.s) best.set(f.country, { f, s });
        }
        const picks = [...best.values()].sort((a, b) => b.s - a.s).map((x) => x.f);
        if (picks.length < 4) continue;
        const size = picks.length >= 8 ? 8 : 4;
        // The player's fighter who would have been the country's pick, and in, but can't go: told why.
        for (const f of kept) {
          if (c.kind === "worlds" && (age === "junior" ? ageAt(f.birth, ev.day) > 20 : ageAt(f.birth, ev.day) < 21)) continue;
          const s = amScore(w, f);
          if ((best.get(f.country)?.s ?? -Infinity) >= s) continue;
          if ([...best.values()].filter((x) => x.f.country !== f.country && x.s > s).length < size) passedOver(w, f, champTitle(c.kind, c.year), ev.day);
        }
        const t = newBracket(c.year, c.kind, undefined, age, d, picks.slice(0, size), picks.slice(size, size + 3), c.rounds, 0);
        made.push(t);
        // GAMMA's team is GAMMA's for the year.
        if (c.kind === "gamma") for (const f of picks.slice(0, size)) if (!f.ctrl) f.tags = [...new Set([...(f.tags ?? []), `gamma-${c.year}`])];
      }
    }
  }
  if (!made.length) return;
  (w.am ??= []).push(...made);
  lastWorld = w;
  const title = champTitle(c.kind, c.year, c.circuit);
  const first = ev.day;
  for (const t of made) {
    for (const id of t.slots[0]) if (id && w.fighters[id]?.ctrl) invite(w, t, w.fighters[id], first, title);
    for (const id of t.alts) if (w.fighters[id]?.ctrl) reserve(w, t, w.fighters[id], first, title);
  }
  if (c.kind !== "continental") {
    const seeds = made.filter((t) => t.age === "senior").map((t) => t.slots[0][0]).filter((x): x is string => !!x);
    addNews(w, {
      kind: "other",
      promo: c.kind === "gamma" ? "gamma" : "immaf",
      fighters: seeds.slice(0, 4),
      text: `${title}: the teams are named. ${made.length} brackets in ${ev.city} from ${fmtDate(first)}, the best-ranked amateur of each country at every weight${c.kind === "worlds" ? ", seniors and juniors" : ""}.`,
    });
  }
  touch(w);
  void rng;
}

/** What going costs: a national team travels on the federation, a circuit championship on the fighter. */
export function travelCost(w: World, f: Fighter, t: AmBracket, ev: MMAEvent): number {
  if (t.kind !== "continental") return 0;
  if (ev.country === f.country) return 250;
  return countryOf(ev.country).region === countryOf(f.country).region ? 650 : 1400;
}

function invite(w: World, t: AmBracket, f: Fighter, day: number, title: string): void {
  const fc = w.career.fc[f.id];
  if (!fc) return;
  const ev = roundEvent(w, t, 0);
  const cost = ev ? travelCost(w, f, t, ev) : 0;
  fc.champ = { id: t.id, day: w.day, cost };
  const who = w.career.mode === "manager" ? fullName(f) : "you";
  const country = countryOf(f.country).name;
  const rank = amRankOf(w, f);
  const clash = clashOf(w, f, day);
  const vs = clash ? w.fighters[clash.a === f.id ? clash.b : clash.a] : undefined;
  const clashText = clash && vs ? ` Going means pulling out of the fight with ${fullName(vs)} at ${w.events[clash.ev]?.name ?? "the booked card"} (${fmtDate(clash.day)}).` : "";
  const what =
    t.kind === "worlds"
      ? `${country}'s federation has picked ${who} for the national team at the ${title}${t.age === "junior" ? " (juniors, 18 to 20)" : ""}: the best-ranked ${country} amateur at ${DIVISIONS[t.div].name.toLowerCase()}, and one of the eight best in the world.`
      : t.kind === "gamma"
        ? `GAMMA wants ${who} at the ${title}: eight at ${DIVISIONS[t.div].name.toLowerCase()}, one from each country. Saying yes commits ${w.career.mode === "manager" ? "the fighter" : "you"} to GAMMA for the year: no IMMAF World Championships in November.`
        : `${rank ? `${rank.champ ? `Champion of ${PROMOTIONS[rank.promo].name}` : `#${rank.rank} on ${PROMOTIONS[rank.promo].name}`}, ` : ""}${who} ${w.career.mode === "manager" ? "is" : "are"} in the top four going to the ${title} at ${DIVISIONS[t.div].name.toLowerCase()}: the semifinal on the Saturday, the final on the Sunday.`;
  notify(w, {
    kind: "contract",
    fighter: f.id,
    ref: `champ:${t.id}:${f.id}`,
    from: t.kind === "gamma" ? "GAMMA" : t.kind === "worlds" ? `${country} MMA federation` : PROMOTIONS[t.circuit ?? "immaf"].name,
    subject: `${t.kind === "worlds" ? "Selected" : "Invitation"}: ${title}`,
    body: `${what}${clashText} Medals go to the final's two and both semifinal losers. ${cost ? `The trip is on ${w.career.mode === "manager" ? "the agency" : "you"}: ${money(cost)}.` : "The federation pays the travel."}`,
    needs: true,
    actions: [
      { id: "champ:yes", cost, label: t.kind === "gamma" ? "Go, and commit to GAMMA" : "Go", primary: true, hint: `${t.evs.length > 2 ? "Up to three fights in five days" : "Up to two fights in two days"}, for a medal on the record${clash ? "; the booked fight is off" : ""}.` },
      { id: "champ:no", label: "Not this time", danger: true, hint: clash ? "The booked fight stands." : "Another amateur takes the place." },
    ],
    facts: [
      { k: "When", v: `${fmtDate(day)}${t.evs.length > 2 ? ", three rounds in five days" : ", two days"}` },
      { k: "Where", v: ev ? `${ev.venue}, ${ev.city}` : "" },
      { k: "Bracket", v: `${t.slots[0].filter(Boolean).length} at ${DIVISIONS[t.div].name.toLowerCase()}${t.kind === "worlds" ? `, ${t.age}s` : ""}` },
      { k: "Travel", v: cost ? money(cost) : "Paid by the federation", tone: cost ? undefined : "good" },
      ...(clash && vs ? [{ k: "Booked", v: `${vs.surname}, ${fmtDate(clash.day)}: off if you go`, tone: "warn" as const }] : []),
      { k: "Answer by", v: fmtDate(w.day + 14) },
    ],
  });
}

function reserve(w: World, t: AmBracket, f: Fighter, day: number, title: string): void {
  notify(w, {
    kind: "info",
    fighter: f.id,
    from: t.kind === "gamma" ? "GAMMA" : t.kind === "worlds" ? `${countryOf(f.country).name} MMA federation` : PROMOTIONS[t.circuit ?? "immaf"].name,
    subject: `Reserve: ${title}`,
    body: `You're on the reserve list at ${DIVISIONS[t.div].name.toLowerCase()} for the ${title} (${fmtDate(day)}): in if someone in the bracket pulls out before the first round.`,
  });
}

/** The answer to a place in a bracket. */
export function answerChamp(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : null;
  const inv = f ? w.career.fc[f.id]?.champ : undefined;
  if (!f || !inv || inv.yes !== undefined) return "";
  const t = bracketOf(w, inv.id);
  if (action === "champ:yes" && t && !t.made[0]) {
    inv.yes = true;
    const first = roundEvent(w, t, 0);
    const clash = first ? clashOf(w, f, first.day) : null;
    let out = "";
    if (clash) {
      const vs = w.fighters[clash.a === f.id ? clash.b : clash.a];
      if (clash.pending) declineFight(w, clash.pending, false, "moved");
      else withRng(w, (rng) => withdraw(w, rng, clash, f.id, `going to the ${champTitle(t.kind, t.year, t.circuit)}`));
      out = ` Out of the fight with ${vs?.surname ?? "the booked opponent"}.`;
    }
    if (inv.cost) ledger(w, { amount: -inv.cost, what: `Travel to the ${champTitle(t.kind, t.year, t.circuit)}`, cat: "travel", fighter: f.id });
    if (t.kind === "gamma") w.career.fc[f.id].fed = { year: t.year, fed: "gamma" };
    if (t.kind === "worlds") w.career.fc[f.id].fed = { year: t.year, fed: "immaf" };
    touch(w);
    return `In: the ${champTitle(t.kind, t.year, t.circuit)} at ${DIVISIONS[t.div].name.toLowerCase()}.${out}`;
  }
  inv.yes = false;
  if (t && !t.made[0]) {
    const i = t.slots[0].indexOf(f.id);
    if (i >= 0) t.slots[0][i] = nextAlt(w, t, w.day + 30);
    t.v++;
  }
  touch(w);
  return "Not this time.";
}

// ---------- the rounds ----------

/** Fit for a round: the first after a proper rest, the later ones only an injury stops. */
function fitFor(w: World, id: string | null, day: number, round: number): boolean {
  const f = id ? w.fighters[id] : null;
  // Turned pro since the team was named: a pro can't go (the next on the reserve list, or a walkover).
  if (!f || f.status !== "active" || !f.amateur) return false;
  if (f.injury && f.injury.until > day) return false;
  if (round === 0 && availableFrom(f) > day - 7) return false;
  const b = f.booked ? w.bouts[f.booked] : undefined;
  return !b || b.status !== "booked" || !!b.am;
}

function nextAlt(w: World, t: AmBracket, day: number): string | null {
  while (t.alts.length) {
    const id = t.alts.shift()!;
    const f = w.fighters[id];
    if (f && fitFor(w, id, day, 0) && !heldByChamp(w, f)) return id;
  }
  return null;
}

/** The championship day a bracket's round is fought on. */
function roundEvent(w: World, t: AmBracket, r: number): MMAEvent | null {
  if (t.evs[r]) return w.events[t.evs[r]!] ?? null;
  const day = (t.start ?? 0) + r;
  for (const id of w.upcoming) {
    const e = w.events[id];
    const c = e?.champ;
    if (c && c.year === t.year && c.kind === t.kind && c.circuit === t.circuit && c.round === day) return e;
  }
  return null;
}

function bookRound(w: World, rng: Rng, t: AmBracket): void {
  const r = t.slots.length - 1;
  if (t.done || r >= t.evs.length || t.made[r]) return;
  const ev = roundEvent(w, t, r);
  if (!ev || ev.status === "done") return;
  if (r === 0) {
    if (ev.day - w.day > 21) return;
    // An answer still to come: wait for it, up to a week out.
    if (t.slots[0].some((id) => id && w.career.fc[id]?.champ?.id === t.id && w.career.fc[id].champ!.yes === undefined) && ev.day - w.day > 7) return;
  } else if (ev.day - w.day > 1) return;
  t.evs[r] = ev.id;
  const list = t.slots[r];
  for (let p = 0; p < list.length / 2; p++) {
    // Out before the first round: the next on the reserve list. Hurt after a win: a
    // walkover, and the medal that round earned (a semifinalist keeps the bronze).
    const hurt: string[] = [];
    for (const i of [2 * p, 2 * p + 1]) {
      if (list[i] && fitFor(w, list[i], ev.day, r)) continue;
      if (list[i] && r === 0) list[i] = nextAlt(w, t, ev.day);
      else if (list[i]) {
        hurt.push(list[i]!);
        list[i] = null;
      }
    }
    const a = list[2 * p];
    const b = list[2 * p + 1];
    if (a && b) book(w, rng, t, ev, r, p, w.fighters[a], w.fighters[b]);
    else {
      t.adv[`${r}:${p}`] = a ?? b ?? null;
      if (hurt.length) t.out[`${r}:${p}`] = hurt[0];
    }
  }
  t.made[r] = true;
  t.v++;
  orderCard(w, ev);
}

function book(w: World, rng: Rng, t: AmBracket, ev: MMAEvent, r: number, p: number, a: Fighter, b: Fighter): void {
  const tag = { id: t.id, round: r, slot: p };
  const mine = a.ctrl ? a : b.ctrl ? b : null;
  if (mine) {
    const o = offerFight(w, rng, ev, mine, mine === a ? b : a, "amateur");
    const bout = o ? Object.values(w.bouts).find((x) => x.pending === o.id) : undefined;
    if (o && bout) {
      bout.am = tag;
      acceptFight(w, o.id);
      return;
    }
  }
  makeBout(w, ev, a, b, "amateur", { div: t.div }).am = tag;
}

/**
 * Who goes through: the winner (a fight level after three rounds goes to an extra round, so
 * there always is one at the end); after a fight stopped early with no winner (a technical
 * draw, a no contest), the one who did more; called off, whoever can fight.
 */
function through(w: World, b: Bout, ev: MMAEvent): string | null {
  if (b.status === "done" && b.res) {
    if (b.res.winner) return b.res.winner === "a" ? b.a : b.b;
    return (b.res.perf?.[0] ?? 0) >= (b.res.perf?.[1] ?? 0) ? b.a : b.b;
  }
  const can = [b.a, b.b].filter((id) => {
    const f = w.fighters[id];
    return !!f && f.status === "active" && (!f.injury || f.injury.until <= ev.day) && b.replaced !== id;
  });
  return can[0] ?? null;
}

/** After a championship day: who went through, who went out, and the rounds that are complete move on. */
export function champResults(w: World, rng: Rng, ev: MMAEvent): void {
  if (!w.am?.length || !ev.champ) return;
  lastWorld = w;
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (!b?.am) continue;
    const t = bracketOf(w, b.am.id);
    const key = `${b.am.round}:${b.am.slot}`;
    if (!t || t.done || key in t.adv) continue;
    const win = through(w, b, ev);
    t.adv[key] = win;
    t.out[key] = win === b.a ? b.b : win === b.b ? b.a : null;
    t.v++;
  }
  for (const t of w.am) if (!t.done && t.year === ev.champ.year && t.kind === ev.champ.kind && t.circuit === ev.champ.circuit) settle(w, rng, t);
  roundup(w, ev);
}

function settle(w: World, rng: Rng, t: AmBracket): void {
  const r = t.slots.length - 1;
  if (t.done || r >= t.evs.length || !t.made[r]) return;
  const pairs = t.slots[r].length / 2;
  for (let p = 0; p < pairs; p++) if (!(`${r}:${p}` in t.adv)) return;
  const next = Array.from({ length: pairs }, (_, p) => t.adv[`${r}:${p}`] ?? null);
  t.slots.push(next);
  t.v++;
  if (r === t.evs.length - 1) crown(w, rng, t);
}

const POP: Record<ChampKind, [number, number, number]> = { worlds: [6, 3, 2], gamma: [4, 2, 1.5], continental: [3, 1.5, 1] };

function crown(w: World, rng: Rng, t: AmBracket): void {
  t.done = true;
  const last = t.evs.length - 1;
  const gold = t.slots[t.slots.length - 1][0] ?? undefined;
  const silver = t.out[`${last}:0`] ?? undefined;
  const bronze = last >= 1 ? [t.out[`${last - 1}:0`], t.out[`${last - 1}:1`]].filter((x): x is string => !!x) : [];
  t.medals = { gold, silver, bronze };
  t.v++;
  const ev = t.evs[last] ? w.events[t.evs[last]!] : undefined;
  const comp = t.kind === "worlds" ? "IMMAF World Championships" : t.kind === "gamma" ? "GAMMA World Championships" : `${PROMOTIONS[t.circuit ?? "immaf"].name} Championships`;
  const give = (id: string | undefined, color: Medal["color"], i: number) => {
    const f = id ? w.fighters[id] : undefined;
    if (!f) return;
    const m: Medal = { year: t.year, comp, color, kind: t.kind, age: t.age, div: t.div, place: ev?.city };
    f.medals = [...(f.medals ?? []), m];
    f.pop = clamp(f.pop + POP[t.kind][i], 0, 100);
    if (color === "gold") f.elo += t.kind === "continental" ? 10 : 25;
    if (f.ctrl) medalMessage(w, rng, f, t, m);
  };
  give(gold, "gold", 0);
  give(silver, "silver", 1);
  for (const b of bronze) give(b, "bronze", 2);
}

function medalMessage(w: World, rng: Rng, f: Fighter, t: AmBracket, m: Medal): void {
  const title = champTitle(t.kind, t.year, t.circuit);
  const word = m.color === "gold" ? (t.kind === "continental" ? "Champion" : "World champion") : m.color === "silver" ? "Silver" : "Bronze";
  notify(w, {
    kind: "result",
    fighter: f.id,
    from: t.kind === "gamma" ? "GAMMA" : "IMMAF",
    subject: `${word}: ${title}`,
    body: `You take ${m.color} at ${DIVISIONS[t.div].name.toLowerCase()}${t.kind === "worlds" ? ` (${t.age}s)` : ""} at the ${title}. It goes on the record, and the professional promotions read the medal tables before they sign anyone.`,
  });
  // A medal brings a small sponsor (more for a world title).
  const monthly = (t.kind === "continental" ? 150 : t.kind === "gamma" ? 300 : 400) * (m.color === "gold" ? 2 : m.color === "silver" ? 1.3 : 1);
  if (m.color === "gold" || t.kind !== "continental") offerSponsor(w, rng, f, Math.round(monthly / 50) * 50, rng.int(6, 12), `after ${m.color} at the ${title}`);
}

/** Once a championship is over: the medal table in the news. */
function roundup(w: World, ev: MMAEvent): void {
  const c = ev.champ!;
  const all = (w.am ?? []).filter((t) => t.year === c.year && t.kind === c.kind && t.circuit === c.circuit);
  if (!all.length || all.some((t) => !t.done)) return;
  const ps = w.promos.immaf;
  const key = `news:${c.kind}:${c.circuit ?? ""}:${c.year}`;
  if (!ps || ps.cityCount[key]) return;
  ps.cityCount[key] = 1;
  const golds = new Map<string, number>();
  const names: string[] = [];
  for (const t of all) {
    const g = t.medals?.gold ? w.fighters[t.medals.gold] : undefined;
    if (!g) continue;
    golds.set(g.country, (golds.get(g.country) ?? 0) + 1);
    if (g.ctrl || names.length < 3) names.push(g.id);
  }
  const top = [...golds.entries()].sort((a, b) => b[1] - a[1])[0];
  const title = champTitle(c.kind, c.year, c.circuit);
  if (c.kind === "continental") {
    if (!all.some((t) => [t.medals?.gold, t.medals?.silver, ...(t.medals?.bronze ?? [])].some((id) => id && w.fighters[id]?.ctrl))) return;
  }
  addNews(w, {
    kind: "other",
    promo: c.kind === "gamma" ? "gamma" : "immaf",
    fighters: names.slice(0, 4),
    text: `${title}: ${all.length} champions crowned${top ? `, ${landOf(top[0])} top the medal table with ${top[1]} gold${top[1] === 1 ? "" : "s"}` : ""}.`,
  });
}

// ---------- withdrawals ----------

/** Out of a first-round fight: the next on the reserve list who can make it takes the place. */
export function champReplacement(w: World, b: Bout, outId: string): Fighter | null {
  const t = b.am ? bracketOf(w, b.am.id) : undefined;
  if (!t || b.am!.round > 0) return null;
  const id = nextAlt(w, t, b.day);
  if (!id) return null;
  const i = t.slots[0].indexOf(outId);
  if (i >= 0) t.slots[0][i] = id;
  t.v++;
  return w.fighters[id];
}

// ---------- every day ----------

export function champsDaily(w: World, rng: Rng): void {
  lastWorld = w;
  // A championship's first day near enough: the fields are named.
  for (const id of w.upcoming) {
    const e = w.events[id];
    const c = e?.champ;
    if (!c || c.round !== 0) continue;
    const lead = FIELD_LEAD[c.kind];
    if (e.day - w.day > lead) break;
    if ((w.am ?? []).some((t) => t.year === c.year && t.kind === c.kind && t.circuit === c.circuit)) continue;
    const key = `field:${c.kind}:${c.circuit ?? ""}:${c.year}`;
    const ps = w.promos.immaf;
    if (!ps || ps.cityCount[key]) continue;
    ps.cityCount[key] = 1;
    if (e.day - w.day >= 10) nameFields(w, rng, e);
  }
  if (!w.am?.length) return;
  // A place left two weeks without an answer is a no.
  for (const fid of w.career.fighters) {
    const inv = w.career.fc[fid]?.champ;
    if (!inv || inv.yes !== undefined || w.day <= inv.day + 14) continue;
    const ref = `champ:${inv.id}:${fid}`;
    const m = w.inbox.find((x) => x.ref === ref);
    if (m) answerChamp(w, m, "champ:no");
    else inv.yes = false;
    closeMessages(w, ref, "No answer");
  }
  for (const t of w.am) bookRound(w, rng, t);
  // Brackets from two years back drop off (the medals stay on the fighters).
  const y = ymd(w.day).y;
  if (w.am.some((t) => t.done && t.year < y - 1)) w.am = w.am.filter((t) => !t.done || t.year >= y - 1);
}

// ---------- for the screens ----------

/**
 * Where an amateur stands with the championships: in a bracket, or the next one the
 * ranking leads to, and when its field is named.
 */
export function qualifyLine(w: World, f: Fighter): string | null {
  if (!f.amateur || f.status !== "active") return null;
  const held = (w.am ?? []).find((t) => !t.done && t.slots[t.slots.length - 1].includes(f.id));
  if (held) {
    const r = held.slots.length - 1;
    const ev = roundEvent(w, held, r);
    const left = held.evs.length - r;
    const round = left === 1 ? "the final" : left === 2 ? "the semifinals" : "the quarterfinals";
    return `In the ${champTitle(held.kind, held.year, held.circuit)} at ${DIVISIONS[held.div].name.toLowerCase()}: ${round}${ev ? ` on ${fmtDate(ev.day, { year: false })}` : ""}.`;
  }
  const rank = amRankOf(w, f);
  const next = nextChamp(w, f);
  const standing = rank ? (rank.champ ? `${PROMOTIONS[rank.promo].name} champion` : `#${rank.rank} on ${PROMOTIONS[rank.promo].name}`) : "Unranked";
  if (!next) return rank ? `${standing}.` : null;
  const named = next.day - FIELD_LEAD[next.champ!.kind];
  const pick =
    next.champ!.kind === "continental"
      ? `the top four go to the ${champTitle("continental", next.champ!.year, next.champ!.circuit)} (${fmtDate(next.day, { year: false })})`
      : `each country's best-ranked amateur at the weight goes to the ${champTitle(next.champ!.kind, next.champ!.year)} (${fmtDate(next.day, { year: false })})`;
  return `${standing}: ${pick}, picked from the rankings on ${fmtDate(Math.max(w.day, named), { year: false })}.`;
}

/** The next championship a fighter could go to: their circuit's, or a world championship. */
export function nextChamp(w: World, f: Fighter): MMAEvent | null {
  for (const id of w.upcoming) {
    const e = w.events[id];
    const c = e?.champ;
    if (!c || c.round !== 0) continue;
    if (c.kind === "continental" && c.circuit !== f.promo) continue;
    if ((w.am ?? []).some((t) => t.year === c.year && t.kind === c.kind && t.circuit === c.circuit)) continue;
    return e;
  }
  return null;
}

/** Every medal won in the world (and the real ones before it), by country: gold, silver, bronze. */
export function medalTable(w: World, opts: { real?: boolean; kind?: ChampKind | "all" } = {}): { country: string; g: number; s: number; b: number }[] {
  const by = new Map<string, { country: string; g: number; s: number; b: number }>();
  for (const f of Object.values(w.fighters)) {
    for (const m of f.medals ?? []) {
      if (m.real && !opts.real) continue;
      if (opts.kind && opts.kind !== "all" && m.kind !== opts.kind) continue;
      if (m.kind === "other" && !m.real) continue;
      const row = by.get(f.country) ?? { country: f.country, g: 0, s: 0, b: 0 };
      if (m.color === "gold") row.g++;
      else if (m.color === "silver") row.s++;
      else row.b++;
      by.set(f.country, row);
    }
  }
  return [...by.values()].sort((a, b) => b.g - a.g || b.s - a.s || b.b - a.b);
}
