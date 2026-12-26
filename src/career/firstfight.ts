// The first fight at a new weight, by name. Asked about a change of weight, a promotion doesn't
// answer with a ranking, it answers with a fight: move now and this is the opponent, on this card;
// stay, and the next fight comes at the old weight. A champion with a run of defences who gives
// the belt up to move can be handed the champion there at once, or the vacant title, as the UFC
// has done with its stars. The fight named is the fight offered (career/moves.ts asks).

import { noise } from "../core/rng";
import { fmtDate } from "../core/time";
import { heightText, plural } from "../core/util";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import type { Fact, FightOffer, Fighter, MMAEvent, World } from "../model/types";
import { beltBooked } from "../world/belts";
import { fullName, rankOf, recordText, rosterOf, teammates, withRng } from "../world/core";
import { bookedAt, metRecently, offerFight, orderCard, readyFor } from "../world/matchmaking";
import { passedOn } from "./promoter";
import { waitingForTitle } from "./standing";
import { beltCard, onSeries } from "../world/oneseries";

export interface FirstFight {
  opp: Fighter;
  /** The card it would be on: null when none fits yet (hurt, or nobody free at the same time). */
  ev: MMAEvent | null;
  /** The opponent's rank there: 0 the champion, null unranked. */
  rank: number | null;
  /** For the belt there, the vacant one, or an ordinary fight. */
  kind: "title" | "vacant" | "regular";
}

/** How far ahead the first card is looked for: a camp at least, five months at most. */
const SOON = 35;
const FAR = 160;

/**
 * Who the matchmaker has for a fighter moving to a weight now. `band` is the places in the rankings
 * the move has earned (0 to 0: an unranked opponent); `shot`: a name big enough to go straight in
 * for the belt; `not`: names already put on the table. The same question on the same day gets the
 * same answer, so the fighter page, the matchmaker's message and the offer all say one name.
 */
export function firstFight(w: World, f: Fighter, to: DivisionId, band: [number, number], opts: { not?: string[]; shot?: boolean } = {}): FirstFight | null {
  const promo = f.promo;
  if (!promo || !PROMOTIONS[promo].divisions.includes(to)) return null;
  const ps = w.promos[promo];
  const tier = PROMOTIONS[promo].tier;
  const passed = passedOn(w, f, promo);
  const usable = (x: Fighter) => x.id !== f.id && !x.ctrl && x.status === "active" && !teammates(f, x) && !passed.has(x.id) && !opts.not?.includes(x.id) && !metRecently(w, f, x, 300);
  const cards = w.upcoming
    .map((id) => w.events[id])
    .filter((e): e is MMAEvent => !!e && e.promo === promo && e.status !== "done" && e.day - w.day >= SOON && e.day - w.day <= FAR && e.kind !== "tournament" && !e.rtu && !e.champ && e.bouts.length < 15 && onSeries(w, f, e) && readyFor(w, f, e));
  const cardFor = (x: Fighter, belt = false) => cards.find((e) => (!belt || beltCard(e)) && readyFor(w, x, e)) ?? null;
  const holder = ps.champs[to] ? w.fighters[ps.champs[to]!] : null;

  // A star who gives up a belt to move: the champion there, or the empty title, unless somebody is already named for it.
  if (opts.shot && !ps.interim[to] && !ps.contender[to] && !beltBooked(w, promo, to, "title") && !beltBooked(w, promo, to, "vacant")) {
    const t = holder ? (usable(holder) ? holder : null) : (ps.ranks[to] ?? []).slice(0, 3).map((id) => w.fighters[id]).find((x) => x && usable(x) && cardFor(x, true)) ?? null;
    const ev = t ? cardFor(t, true) : null;
    if (t && ev) return { opp: t, ev, rank: holder ? 0 : rankOf(w, t), kind: holder ? "title" : "vacant" };
  }

  const [lo, hi] = band;
  const mine = bookedAt(f, tier);
  const cost = (x: Fighter) => {
    const r = rankOf(w, x);
    const level = Math.abs(bookedAt(x, tier) - mine) / 28 + noise(`first:${f.id}:${x.id}`) * 2.2;
    if (lo === 0) return level + (r === null ? 0 : 40);
    return level + (r === null ? 60 : r < lo ? (lo - r) * 6 : r > hi ? (r - hi) * 6 : 0);
  };
  const list = rosterOf(w, promo, to)
    .filter((x) => usable(x) && x.id !== ps.champs[to] && x.id !== ps.interim[to] && !(holder && x.id === ps.contender[to]) && !waitingForTitle(w, x))
    .map((x) => ({ x, c: cost(x) }))
    .sort((a, b) => a.c - b.c)
    .slice(0, 16)
    .map(({ x, c }) => {
      const ev = cardFor(x);
      return { x, ev, c: c + (ev ? (ev.day - w.day) / 40 : 14) };
    })
    .sort((a, b) => a.c - b.c);
  const best = list[0];
  return best ? { opp: best.x, ev: best.ev, rank: rankOf(w, best.x), kind: "regular" } : null;
}

/** The opponent in a few words: "the #6 there", "the champion", "unranked". */
export function placeThere(ff: FirstFight): string {
  return ff.kind === "title" ? "the champion" : ff.rank ? `#${ff.rank} there` : "unranked there";
}

/** One line: "Ian Machado Garry, #6 there, at UFC 345 on 12 Jun 2027". */
export function firstLine(ff: FirstFight): string {
  const belt = ff.kind === "title" ? ", for the belt" : ff.kind === "vacant" ? ", for the vacant belt" : "";
  return `${fullName(ff.opp)}, ${placeThere(ff)}${belt}${ff.ev ? `, at ${ff.ev.name} on ${fmtDate(ff.ev.day)}` : ", on the first card that fits you both"}`;
}

/** The panel above the matchmaker's message: the opponent, the card, and the two bodies side by side. */
export function firstFacts(w: World, f: Fighter, to: DivisionId, ff: FirstFight): Fact[] {
  const o = ff.opp;
  const facts: Fact[] = [
    { k: "If you move now", v: `${fullName(o)} (${recordText(o)}), ${ff.kind === "title" ? `the ${DIVISIONS[to].name.toLowerCase()} champion` : ff.rank ? `#${ff.rank} at ${DIVISIONS[to].name.toLowerCase()}` : `unranked at ${DIVISIONS[to].name.toLowerCase()}`}` },
    { k: "The card", v: ff.ev ? `${ff.ev.name}, ${ff.ev.city}, ${fmtDate(ff.ev.day)}: ${plural(Math.round((ff.ev.day - w.day) / 7), "week")} to get ready` : "The first one that fits you both" },
  ];
  if (ff.kind !== "regular") facts.push({ k: "At stake", v: ff.kind === "title" ? `The ${DIVISIONS[to].name.toLowerCase()} title` : `The vacant ${DIVISIONS[to].name.toLowerCase()} title`, tone: "good" });
  const tall = Math.round(o.height - f.height);
  const long = Math.round(o.reach - f.reach);
  if (Math.abs(tall) >= 2 || Math.abs(long) >= 2) {
    facts.push({ k: "Height and reach", v: `${heightText(o.height)}, ${o.reach}" against your ${heightText(f.height)}, ${f.reach}"`, tone: tall + long >= 6 ? "bad" : tall + long >= 3 ? "warn" : undefined });
  }
  return facts;
}

/** The fight that was named, offered the day the move is agreed: the bout agreement, with the purse. Null if it can't be made now. */
export function offerFirst(w: World, f: Fighter, opp: Fighter | undefined, ev: MMAEvent | undefined, kind: FirstFight["kind"], why: string): FightOffer | null {
  if (!opp || !ev || opp.div !== f.div || opp.promo !== f.promo || !readyFor(w, f, ev) || !readyFor(w, opp, ev)) return null;
  const o = withRng(w, (rng) => offerFight(w, rng, ev, f, opp, kind === "regular" ? undefined : kind, false, undefined, { first: why }));
  if (o) orderCard(w, ev);
  return o;
}
