// Short notice. When a fighter pulls out late, the matchmaker reaches for the
// phone: calls come from three weeks to a day out, at the weight, at a
// catchweight when the cut can't be made in time, or a division up; and from a
// bigger promotion when a card needs a name (the UFC has signed unbeaten
// regional champions on two days' notice). In the UFC, replacements win about
// four fights in ten: a short camp costs cardio and preparation, and a fast cut
// drains the body. Stepping up is rewarded all the same: the money, the
// exposure, and a loss that is forgiven more easily than most.

import { clamp } from "../core/util";
import { DRAG, frameFit, payFrame, shortFor, sizeAt } from "../data/body";
import { DIVISIONS, neighbourDivisions, type DivisionId } from "../data/divisions";
import { PROMOTIONS, TIER_RANK, type PromoId } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Bout, Fighter, MMAEvent, World } from "../model/types";
import { rankOf, sceneOf, teammates } from "../world/core";
import { lostToRecently } from "../world/rankings";
import { callFactor, passedOn, rapport } from "./promoter";
import { tryoutHold } from "./tryout";
import { heldByBracket } from "../world/grandprix";

/** The weight a bout is contracted at. */
export function boutLimit(b: Pick<Bout, "div" | "limit"> & { promo?: PromoId }): number {
  return b.limit ?? classLimit(b.promo, b.div);
}

/**
 * ONE's weight classes, made near walking weight under its hydration test: each about ten to
 * twenty pounds over the class of the same name elsewhere (ONE's lightweight is 170 lb, its
 * flyweight 135, its women's strawweight 125).
 */
export const ONE_LIMIT: Record<DivisionId, number> = { FLY: 135, BW: 145, FW: 155, LW: 170, WW: 185, MW: 205, LHW: 225, HW: 265, WSW: 125, WFLY: 135, WBW: 145 };

/** The weight a promotion's class of a division is made at: ONE's own, everyone else's the division's. */
export function classLimit(promo: PromoId | null | undefined, div: DivisionId): number {
  return promo === "one" ? ONE_LIMIT[div] : DIVISIONS[div].limit;
}

/** The weight a bout is at, as a card reads it: "Lightweight, 155 lb", "Heavyweight, up to 265 lb", or "160 lb catchweight". */
export function weightText(b: Pick<Bout, "div" | "limit"> & { promo?: PromoId }): string {
  return b.limit ? `${b.limit} lb catchweight` : `${DIVISIONS[b.div].name}, ${limitText(b.div, boutLimit(b))}`;
}

/** A division's limit as it reads: "155 lb", and "up to 265 lb" at heavyweight, where few are near it. */
export function limitText(div: DivisionId, limit = DIVISIONS[div].limit): string {
  return div === "HW" ? `up to ${limit} lb` : `${limit} lb`;
}

/** A fight away from the fighter's own division: "a division up", "a division down", "2 divisions up". Empty at their own. */
export function awayText(f: Pick<Fighter, "div">, div: DivisionId): string {
  const n = DIVISIONS[div].order - DIVISIONS[f.div].order;
  return n ? `${Math.abs(n) === 1 ? "a division" : `${Math.abs(n)} divisions`} ${n > 0 ? "up" : "down"}` : "";
}

/** Nothing to take off: the walking weight is inside the limit already (nearly every heavyweight, and a fight up at heavyweight). */
export function noCut(f: Pick<Fighter, "walk">, limit: number): boolean {
  return f.walk <= limit;
}

/** The scale with nothing to cut: what the fighter walks at, up to about 1% lighter on an empty stomach (roll 0..1). */
export function walkScale(f: Pick<Fighter, "walk">, roll: number): number {
  return Math.round(f.walk * (1 - roll * 0.012) * 10) / 10;
}

/**
 * ONE's hydration test: a urine specific gravity of 1.0250 or below before a fighter may step on
 * the scale, so the bigger the cut the likelier a fail. Rare under 3% of body weight, likely over
 * 6% (game numbers); the nutritionist's job is staying hydrated at the weight.
 */
export function hydrationFail(cut: number, nutrition: number, professionalism = 10): number {
  const eff = cut * 100 - 0.8 * nutrition;
  return clamp(1 / (1 + Math.exp(-(eff - 5) / 0.65)) * (1.15 - professionalism / 80), 0, 0.97);
}

/**
 * Share of body weight a fighter can take off with this many days to go: the
 * water cut of fight week (about 4% in a day, 9% in a week), then the diet that
 * only a camp allows (about 12.5% with three weeks, 14.5% with six).
 */
export function maxCut(days: number): number {
  return 0.04 + 0.05 * clamp(days / 7, 0, 1) + 0.035 * clamp((days - 7) / 14, 0, 1) + 0.02 * clamp((days - 21) / 21, 0, 1);
}

export type CutRisk = "none" | "easy" | "normal" | "hard" | "too much";

export const CUT_TEXT: Record<CutRisk, string> = {
  none: "no cut to speak of",
  easy: "an easy cut",
  normal: "a normal cut",
  hard: "a hard cut",
  "too much": "a cut that can't be made safely",
};

/** A cut by its size alone, in per cent of the body, with a camp to make it in: the word that goes beside the number. */
export function cutWord(pct: number): { text: string; tone: "good" | "warn" | "bad" } {
  return pct <= 0 ? { text: "no", tone: "good" } : pct > 12 ? { text: "hard", tone: "bad" } : pct > 9 ? { text: "normal", tone: "warn" } : { text: "easy", tone: "good" };
}

/** How the cut to this limit looks with this many days to go. */
export function cutCheck(f: Fighter, limit: number, days: number): { lb: number; pct: number; risk: CutRisk } {
  const lb = Math.max(0, f.walk - limit);
  const pct = lb / f.walk;
  const can = maxCut(days);
  const risk: CutRisk = pct <= 0.02 ? "none" : pct <= can * 0.65 ? "easy" : pct <= can * 0.92 ? "normal" : pct <= can ? "hard" : "too much";
  return { lb: Math.round(lb * 10) / 10, pct, risk };
}

/** Fighting above the weight they started at. */
function above(f: Fighter, d: DivisionId): boolean {
  return DIVISIONS[d].order > DIVISIONS[f.home ?? f.div].order;
}

/**
 * The size gap on the night, positive for the bigger fighter: the walking weights, and for anyone
 * fighting above the weight they started at, how short the frame is for it. Undefined when there
 * is none to tell: two fighters at their own weight, the right size for it.
 */
export function sizeGap(me: Fighter, opp: Fighter, d: DivisionId, limit: number): number | undefined {
  const small = (f: Fighter) => sizeAt(f, d).kind === "small" || (above(f, d) && frameFit(f, d) < -0.7);
  if (me.div === d && opp.div === d && !small(me) && !small(opp)) return undefined;
  const frame = (f: Fighter) => (above(f, d) ? Math.min(0, frameFit(f, d)) : 0);
  return clamp((me.walk - opp.walk) / (limit * 0.12) + 0.4 * (frame(me) - frame(opp)), -1, 1);
}

/**
 * The fighter on the night of a fight above their own weight. A short frame pays for carrying it
 * just as it does for moving there (career/moves.ts carry), so one title fight a weight up is no
 * way around it; a catchweight is part of the way. Called in at short notice there was no time to
 * put the weight on: the speed stays, and the size is given away all the same. Anybody else, and
 * a frame that fits, is the fighter they always are.
 */
export function onNight(f: Fighter, b: { div: DivisionId; limit?: number; promo?: PromoId; shortNotice?: boolean; sub?: string }): Fighter {
  if (DIVISIONS[b.div].order <= DIVISIONS[f.div].order) return f;
  const own = classLimit(b.promo, f.div);
  const short = shortFor(f, b.div) * clamp((boutLimit(b) - own) / Math.max(1, classLimit(b.promo, b.div) - own), 0, 1);
  const small = Math.max(0, short - (f.small ?? 0));
  const drag = b.shortNotice && b.sub === f.id ? 0 : Math.max(0, short * DRAG - (f.drag ?? 0));
  if (small < 0.05 && drag < 0.05) return f;
  const up = { ...f, attrs: { ...f.attrs } };
  payFrame(up.attrs, drag, small);
  return up;
}

/** A catchweight on the 5 lb. */
function catchweight(lb: number): number {
  return Math.round(lb / 5) * 5;
}

export interface Call {
  f: Fighter;
  limit?: number;
  debut?: PromoId;
  chance: number;
}

/**
 * Which of the player's fighters the matchmaker would call to fill a spot, at
 * what weight, and how likely the call is. Fighters who said they'd take short
 * notice, healthy, cleared, three weeks clear of their last fight, and not
 * called in the last three weeks; at a level the opponent's camp will accept.
 */
export function findCall(w: World, ev: MMAEvent, b: Bout, stay: Fighter, days: number): Call | null {
  if (days < 1 || days > 21) return null;
  const p = PROMOTIONS[ev.promo];
  if (p.tier === "amateur" || p.tier === "tryout") return null;
  const title = b.kind === "title" || b.kind === "interim" || b.kind === "vacant";
  const divLimit = classLimit(ev.promo, b.div);
  let best: Call | null = null;
  for (const id of w.career.fighters) {
    // Nobody is rung for the place they've just given up themselves.
    if (id === b.a || id === b.b || id === b.replaced) continue;
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    // On the promotion's list after a pitch: willing for its calls even with short notice off.
    const listed = !!fc?.lateList && fc.lateList.promo === ev.promo && fc.lateList.until >= w.day;
    if (!f || !fc || f.status !== "active" || (!fc.shortNotice && !listed) || f.booked || id === stay.id) continue;
    if (w.career.fightOffers.some((o) => o.fighter === id && o.status === "open")) continue;
    if (fc.lastCall !== undefined && w.day - fc.lastCall < 21) continue;
    // A Contender Series week accepted, or a Road to UFC bracket: no calls around it.
    if (tryoutHold(w, f, ev.day) || heldByBracket(w, f)) continue;
    if ((f.injury && f.injury.until > ev.day - 2) || f.susp > ev.day) continue;
    // An amateur turns pro by choice, never on a phone call.
    if (f.amateur || (f.promo && PROMOTIONS[f.promo].tier === "amateur")) continue;
    if (f.lastFight !== null && ev.day - f.lastFight < 21) continue;
    if (DIVISIONS[f.div].sex !== DIVISIONS[b.div].sex) continue;
    // Never against a gym mate: the matchmaker knows who trains where.
    if (teammates(f, stay)) continue;
    // Named for the belt, or next after the contender off an eliminator: no fight that could cost the shot.
    const home = f.promo ? w.promos[f.promo] : undefined;
    if (!title && home && (home.contender[f.div] === f.id || home.next?.[f.div] === f.id)) continue;
    // A belt on short notice goes to someone who has earned a look: not off a loss, and not
    // against the fighter who just beat them.
    if (title && (f.streak < 1 || lostToRecently(w, f, stay.id, 365))) continue;
    // Champions don't step in on short notice.
    const ps = w.promos[ev.promo];
    if (ps.champs[b.div] === id || ps.interim[b.div] === id || ps.champs[f.div] === id) continue;
    // The weight.
    let limit: number | undefined;
    if (f.div !== b.div) {
      const nb = neighbourDivisions(f.div);
      if (nb.up === b.div) limit = undefined; // up a division, at that limit
      else if (nb.down === b.div && !title) limit = catchweight((classLimit(ev.promo, f.div) + divLimit) / 2); // down, at a catchweight
      else continue;
    }
    let cut = cutCheck(f, limit ?? divLimit, days);
    if (cut.risk === "too much" && !title && f.div === b.div) {
      // Can't make the weight in time: the other camp may take a catchweight.
      limit = catchweight(divLimit + Math.max(5, divLimit * 0.04));
      cut = cutCheck(f, limit, days);
    }
    if (cut.risk === "too much") continue;
    // The level, and whose roster.
    let debut: PromoId | undefined;
    const o = ovrOf(f.attrs);
    // The main roster doesn't step down to Friday Fights; somebody from Friday Fights can step up.
    if (ev.series === "friday" && f.promo === "one" && !f.contract?.friday) continue;
    if (f.promo !== ev.promo) {
      const mine = f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 1;
      const theirs = TIER_RANK[p.tier];
      // Big-promotion deals are exclusive; regional and local ones let the bigger shows call.
      if (f.promo && (PROMOTIONS[f.promo].tier === "major" || PROMOTIONS[f.promo].tier === "league") && f.contract && f.contract.left > 0) continue;
      if (theirs <= mine || theirs - mine > (listed ? 4 : 3) || title) continue;
      if (ev.promo === "ufc" && (o < 64 || f.rec.w < 5 || f.rec.w < f.rec.l * 2)) continue;
      if ((ev.promo === "pfl" || ev.promo === "one") && (o < (ev.series === "friday" ? 55 : 60) || f.rec.w < 4 || f.rec.w < f.rec.l * 1.5)) continue;
      if (p.tier === "regional" && (o < 52 || f.rec.w < 2)) continue;
      // Regional and local shows call fighters from their own region (a free agent's is where they train).
      if ((p.tier === "regional" || p.tier === "local") && p.region !== "global" && p.region !== (f.promo ? PROMOTIONS[f.promo].region : sceneOf(w, f))) continue;
      debut = ev.promo;
    }
    // Credible against this opponent?
    const gap = ovrOf(stay.attrs) - o;
    if (gap > 10) continue;
    if (title) {
      const r = f.promo === ev.promo ? rankOf(w, f) : null;
      if (r === null || r > 6) continue;
    }
    let chance = 0.4 + (f.promo === ev.promo ? 0.15 : 0) + (f.div === b.div ? 0.1 : 0) + (title ? 0.25 : 0) - (debut ? 0.1 : 0);
    chance *= clamp(1 - (gap - 3) / 12, 0.3, 1);
    // Late in the week the weight decides it: a fighter with no cut to make (a
    // division up, a catchweight, or walking near the limit) can be called days
    // out; one facing a hard cut rarely gets the call.
    if (days <= 7) chance *= cut.risk === "none" || cut.risk === "easy" ? 1.35 : cut.risk === "hard" ? 0.45 : 0.85;
    // The matchmaker rings the fighters it trusts first, and not about an opponent you just turned down.
    if (passedOn(w, f, ev.promo).has(stay.id)) continue;
    chance *= callFactor(rapport(w, f.id, ev.promo));
    // The list a pitch put them on, and the UFC's habit of ringing its Contender Series alumni first.
    if (listed) chance *= 1.6;
    if (ev.promo === "ufc" && f.tags?.includes("dwcs-alum")) chance *= 1.4;
    if (!best || chance > best.chance) best = { f, limit, debut, chance };
  }
  return best;
}

/** How a short camp tells on fight night: 1 with a day's notice, 0 with three weeks. */
export function noticeHurt(days: number | undefined): number {
  return 1 - clamp(days ?? 21, 0, 21) / 21;
}
