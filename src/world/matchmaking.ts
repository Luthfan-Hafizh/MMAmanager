// Matchmaking. Cards are built a few weeks ahead (ten weeks for the UFC):
// title fights first, then ranked fighters against ranked fighters, prospects
// against prospects. The player's fighters are offered fights instead of being
// booked. Fighters get hurt in camp; replacements come in on short notice.

import { billing as billed, storyBooked, storyPull } from "./stories";
import { noise, type Rng } from "../core/rng";
import { clamp, countWord, noticeText, plural, lowerStart } from "../core/util";
import { DIVISIONS, neighbourDivisions, type DivisionId } from "../data/divisions";
import { CHAMP_PROMOS, PROMOTIONS, roundsFor, type PromoId, the, The } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Bout, BoutKind, Fact, FightOffer, Fighter, MMAEvent, ReignPlan, World } from "../model/types";
import { addNews, ageOf, availableFrom, daysSinceFight, fullName, lastBout, nextId, otherRanks, rankIn, rankLabel, rankOf, resultFor, rosterOf, stageFights, teammates } from "./core";
import { isFinish } from "../engine/sim";
import { lostToRecently, owedRematch, ratingFor } from "./rankings";
import { stays, tryoutProspect } from "./market";
import { callFactor, clearWant, nextWant, passedOn, rapport, snubbed } from "../career/promoter";
import { setOdds } from "./odds";
import { calloutFor } from "../career/fightweek";
import { grudgeBonus, heatOf, rivalsOf, seriesOf } from "../career/rivals";
import { makeInjury, trainingInjury } from "../data/injuries";
import { beltBooked, beltKindFor, bmfPairing, boutRounds, currentReign, isBeltFight, refreshBelt, stakeFor, stakeOf } from "./belts";
import { superfightOpp } from "../career/superfight";
import { frameRange } from "../career/moves";
import { frameFit, sizeAt, TOO_SHORT, walkRange as bodyWalkRange } from "../data/body";
import { ageAt } from "../core/time";
import { dropFight, notify } from "../career/inbox";
import { fightOfferPay, payShowOnly } from "../career/money";
import { boutLimit, classLimit, CUT_TEXT, cutCheck, findCall, type Call } from "../career/shortnotice";
import { signTo } from "./results";
import { contractFor } from "./create";
import { fmtDate, isMonday, ymd } from "../core/time";
import { money, nth } from "../core/util";
import { debutBand, waitingForTitle, type DebutBand } from "../career/standing";
import { bookTryouts, tryoutHold } from "../career/tryout";
import { rtuReplacement } from "./roadtoufc";
import { beltCard, cardSizeOf, gapOf, leadOf, offeredOn, onSeries } from "./oneseries";
import { ONE_SERIES } from "../data/series";
import { gpReplacement, heldByBracket } from "./grandprix";
import { champReplacement, heldByChamp } from "./championships";
import { bookRealBouts, pairOf, realBilling } from "./realcards";
import { CATCH_LB, favourFrom, setOrderCard, THANKS_PAY } from "../career/snasks";
import { levers } from "../career/difficulty";
import { askMoveUp } from "../career/rescue";

const DEFENCE_GAP: Record<string, number> = { major: 185, league: 165, regional: 130, local: 115, amateur: 80, tryout: 0 };

/** Days between title fights for a champion who asked for 1-4 defences a year. */
export const PACE_GAP: Record<number, number> = { 1: 330, 2: 175, 3: 118, 4: 88 };

/**
 * The plan a champion has chosen for the reign, if any (career/reign.ts). The names older saves
 * carry read as what they meant: "every challenger" was three a year in the big leagues and four
 * below them, and "the promotion's pace" is no plan of their own.
 */
export function reignPlan(w: World, f: Fighter): ReignPlan | undefined {
  const plan = w.career.fc[f.id]?.reign;
  if (!plan || plan === "usual") return undefined;
  if (plan !== "active") return plan;
  const tier = f.promo ? PROMOTIONS[f.promo].tier : "major";
  return tier === "major" || tier === "league" ? "steady" : "max";
}

/** Days between title fights on a champion's plan: two a year, three, as many as the calendar takes (four or more), or the one big fight. */
export function planGap(plan: ReignPlan): number {
  return plan === "big" ? PACE_GAP[1] : plan === "max" ? 70 : plan === "steady" || plan === "active" ? PACE_GAP[3] : PACE_GAP[2];
}

/** The gap the matchmaker leaves before a champion's next title fight: the champion's plan, a pace asked for before the plans, else the promotion's. */
export function defenceGap(w: World, f: Fighter, tier: string): number {
  const plan = reignPlan(w, f);
  if (plan) return planGap(plan);
  const pace = w.career.fc[f.id]?.defPace;
  return pace && PACE_GAP[pace] ? PACE_GAP[pace] : DEFENCE_GAP[tier] ?? 120;
}

/** Rest a fighter wants between fights, a personal figure around the promotion's usual gap. */
function restNeeded(f: Fighter, gap: number): number {
  const h = ((f.id.charCodeAt(f.id.length - 1) * 31 + f.bouts.length * 17) % 100) / 100;
  return Math.round(gap * (0.72 + h * 0.5));
}

/** Days kept clear of other fights before an agreed main event at home. */
const HOME_REST = 70;

/** The main event at home the promotion has agreed to, still to come. */
export function homeNightOf(w: World, f: Fighter): MMAEvent | null {
  const h = w.career.fc[f.id]?.homeNight;
  const ev = h?.outcome === "yes" && h.ev ? w.events[h.ev] : undefined;
  return ev && ev.status !== "done" && ev.day >= w.day ? ev : null;
}

export function readyFor(w: World, f: Fighter, ev: MMAEvent, opts: { shortNotice?: boolean } = {}): boolean {
  if (f.status !== "active" || f.booked) return false;
  // In a Road to UFC bracket, or an amateur championship's: nothing else until they're out.
  if (heldByBracket(w, f) || heldByChamp(w, f)) return false;
  if (f.promo !== ev.promo && ev.promo !== "dwcs") return false;
  if (f.contract && f.contract.left <= 0 && PROMOTIONS[ev.promo].tier !== "amateur") return false;
  const clear = availableFrom(f);
  // The first weeks of a new world: the fighters on these cards were already in camp
  // when it began, so the cards fill like short-notice ones instead of running empty.
  const early = ev.day - w.start < 42;
  if (clear > ev.day - (opts.shortNotice || early ? 3 : 21)) return false;
  const p = PROMOTIONS[ev.promo];
  const since = f.lastFight === null ? 9999 : ev.day - f.lastFight;
  const gap = gapOf(f, p.gap);
  let need = opts.shortNotice ? 35 : early ? Math.min(35, restNeeded(f, gap)) : restNeeded(f, gap);
  // The player's champion who asked for a busy reign rests no longer than the plan leaves.
  if (f.ctrl && f.promo && (w.promos[f.promo].champs[f.div] === f.id || w.promos[f.promo].interim[f.div] === f.id)) {
    const plan = reignPlan(w, f);
    if (plan === "steady" || plan === "max") need = Math.min(need, planGap(plan) - 20);
  }
  if (f.ctrl) {
    // A main event at home is agreed (career/homenight.ts): the body is ready for that one a little
    // sooner than for any other, and nothing else is booked in the weeks before it.
    const night = homeNightOf(w, f);
    if (night?.id === ev.id) need = Math.min(need, HOME_REST - 7);
    else if (night && night.day > ev.day && night.day - ev.day < HOME_REST) return false;
  }
  if (since < need) return false;
  return true;
}

/**
 * The first card day this fighter could be on, for a page to tell: the rest after the last fight, and
 * an injury or a suspension with a camp behind it. The same sums as `readyFor`.
 */
export function cardFrom(w: World, f: Fighter, promo: PromoId): { day: number; why: "rest" | "injury" | "suspension" | "" } {
  const rested = f.lastFight === null ? 0 : f.lastFight + restNeeded(f, gapOf(f, PROMOTIONS[promo].gap));
  const clear = availableFrom(f) > w.day ? availableFrom(f) + 21 : 0;
  const hurt = f.injury && f.injury.until > w.day && f.injury.until >= (f.susp || 0);
  return clear > rested ? { day: clear, why: hurt ? "injury" : "suspension" } : { day: rested, why: rested > w.day ? "rest" : "" };
}

export function metRecently(w: World, a: Fighter, b: Fighter, days: number): boolean {
  for (let k = a.bouts.length - 1; k >= 0; k--) {
    const bt = w.bouts[a.bouts[k]];
    if (!bt) continue;
    if (w.day - bt.day > days) break;
    if ((bt.a === b.id || bt.b === b.id) && bt.status === "done") return true;
  }
  return false;
}

/**
 * A fighter on a run is matched up: the matchmaker looks higher for the next
 * opponent, about twenty rating points a win at the top level. Only wins on
 * this stage count in full, so a regional record buys a newcomer one step.
 */
export function stepUp(f: Fighter, inPromo: number, tier: string): number {
  const run = Math.min(f.streak, inPromo + 2, 6);
  if (run < 2) return 0;
  return run * (tier === "major" || tier === "league" ? 22 : 15);
}

/**
 * The rating a matchmaker books a fighter at. Rising talent gets noticed in the
 * gym and on tape before the results catch up, so a prospect who has outgrown
 * the rating is matched up sooner; a fading veteran is still booked on the
 * name until the losses show it.
 */
/** While the day's cards are made, a fighter's overall is worked out once: nothing changes it until they're made. */
let ovrMemo: Map<Fighter, number> | null = null;

function ovrNow(f: Fighter): number {
  if (!ovrMemo) return ovrOf(f.attrs);
  let v = ovrMemo.get(f);
  if (v === undefined) {
    v = ovrOf(f.attrs);
    ovrMemo.set(f, v);
  }
  return v;
}

function withOvrMemo(run: () => void): void {
  if (ovrMemo) return run();
  ovrMemo = new Map();
  try {
    run();
  } finally {
    ovrMemo = null;
  }
}

export function bookedAt(f: Fighter, tier: string): number {
  return f.elo + Math.max(0, ratingFor(tier, ovrNow(f)) - f.elo) * 0.5;
}

/** A prospect the regional scene is still building: 26 or younger, under a dozen pro fights. */
export function building(w: World, f: Fighter): boolean {
  return f.rec.w + f.rec.l + f.rec.d < 12 && ageOf(w, f) <= 26;
}

/**
 * What a regional matchmaker pays for matching a prospect still being built with someone
 * better: the level is what the gym and the tape show (the overall), not the record yet.
 * Opponents at or below that level cost nothing, and a run earns a step above it (half the
 * step up an established fighter's run earns); past that, more for every point.
 */
function buildCost(w: World, f: Fighter, o: Fighter, inPromo: number, tier: string): number {
  if (!building(w, f)) return 0;
  const room = stepUp(f, inPromo, tier) * 0.5;
  return Math.max(0, ratingFor(tier, ovrNow(o)) - ratingFor(tier, ovrNow(f)) - room) / 3;
}

export function pairCost(w: World, a: Fighter, b: Fighter, promo: PromoId, rng?: Rng): number {
  if (teammates(a, b)) return 999;
  // Not again so soon, storyline or not: a rematch waits out the suspensions and a camp.
  if (metRecently(w, a, b, 120)) return 999;
  const tier = PROMOTIONS[promo].tier;
  const na = stageFights(w, a, promo);
  const nb = stageFights(w, b, promo);
  // The ideal opponent for a fighter on a run is rated a little higher.
  let c = Math.abs(bookedAt(a, tier) - bookedAt(b, tier) + stepUp(a, na, tier) - stepUp(b, nb, tier)) / 28;
  const ra = rankOf(w, a);
  const rb = rankOf(w, b);
  if (ra !== null && rb !== null && ra > 0 && rb > 0) c += Math.max(0, Math.abs(ra - rb) - 4) * 1.6;
  else if ((ra !== null) !== (rb !== null)) {
    const r = (ra ?? rb)!;
    const other = ra === null ? a : b;
    if (r > 0 && r <= 10 && other.streak < 3) c += 7;
    else if (r > 0) c += other.streak >= 3 ? 1.5 : 3;
  }
  const story = storyPull(w, a.id, b.id);
  if (story) c += story;
  else if (metRecently(w, a, b, 900)) c += 30;
  else if (metRecently(w, a, b, 3650)) c += 6;
  const newA = na < 2;
  const newB = nb < 2;
  if (newA !== newB) c += 2;
  // Experience: a debutant meets someone with a handful of fights, not a veteran.
  const ea = a.rec.w + a.rec.l + a.rec.d;
  const eb = b.rec.w + b.rec.l + b.rec.d;
  const expGap = Math.abs(Math.log1p(ea) - Math.log1p(eb));
  // A prospect being built meets journeymen: more fights but less ability, and that gap is the point.
  const local = tier === "local" || tier === "regional";
  // Yours are offered real journeymen: as many lost as won, near enough, and not twenty fights to your first.
  const fights = (x: Fighter) => x.rec.w + x.rec.l + x.rec.d;
  const worn = (old: Fighter, young: Fighter) => !young.ctrl || (old.rec.w <= (old.rec.l + 1) * 1.4 && fights(old) <= 6 + 4 * fights(young));
  const journeyman = local && ((eb > ea && building(w, a) && ovrNow(b) <= ovrNow(a) && worn(b, a)) || (ea > eb && building(w, b) && ovrNow(a) <= ovrNow(b) && worn(a, b)));
  c += expGap * (tier === "local" || tier === "amateur" ? 7 : tier === "regional" ? 4 : 1.5) * (journeyman ? 0.3 : 1);
  if (a.streak >= 3 && b.streak <= -2) c += 3;
  if (b.streak >= 3 && a.streak <= -2) c += 3;
  // Regional and local shows match fighters from nearby, and build their prospects:
  // opponents at or below the level early on, the step up once the wins come.
  if ((tier === "local" || tier === "amateur") && a.country !== b.country) c += 0.6;
  if (tier === "local" || tier === "regional") c += buildCost(w, a, b, na, tier) + buildCost(w, b, a, nb, tier);
  if (rng) c += rng.next() * 2.2;
  return c;
}

function bestOpponent(w: World, rng: Rng, f: Fighter, pool: Fighter[], promo: PromoId, exclude: Set<string>): Fighter | null {
  let best: Fighter | null = null;
  let bc = 1e9;
  for (const o of pool) {
    if (o.id === f.id || exclude.has(o.id)) continue;
    const c = pairCost(w, f, o, promo, rng);
    if (c < bc) {
      bc = c;
      best = o;
    }
  }
  return bc < 60 ? best : null;
}

/**
 * A newcomer with a name made elsewhere meets a ranked fighter first time out:
 * the best fit in the band of the rankings the record earned, then a little
 * wider, then anyone ranked.
 */
function debutOpponent(w: World, rng: Rng, f: Fighter, pool: Fighter[], promo: PromoId, band: DebutBand): Fighter | null {
  const n = PROMOTIONS[promo].rankSize;
  // The unranked: a first fight at a new weight with nothing to bring along.
  if (band.lo === 0) return bestOpponent(w, rng, f, pool.filter((x) => rankOf(w, x) === null), promo, new Set());
  const bands: [number, number][] = [[band.lo, band.hi], [Math.max(1, band.lo - 2), Math.min(n, band.hi + 3)], [1, n]];
  for (const [lo, hi] of bands) {
    const fits = pool.filter((x) => {
      const r = rankOf(w, x);
      return r !== null && r >= lo && r <= hi;
    });
    const o = bestOpponent(w, rng, f, fits, promo, new Set());
    if (o) return o;
  }
  return null;
}

export function makeBout(w: World, ev: MMAEvent, a: Fighter, b: Fighter, kind: BoutKind, opts: { shortNotice?: boolean; pending?: string; why?: string; div?: DivisionId } = {}): Bout {
  const p = PROMOTIONS[ev.promo];
  const div = opts.div ?? a.div;
  // A champion's fight at the weight is for the belt, however it was made.
  kind = beltKindFor(w, ev.promo, div, a.id, b.id, kind);
  const title = kind === "title" || kind === "interim" || kind === "vacant";
  const bout: Bout = {
    id: nextId(w, "b"),
    ev: ev.id,
    promo: ev.promo,
    day: ev.day,
    a: a.id,
    b: b.id,
    div,
    rounds: roundsFor(p, title, false),
    roundSec: p.roundSec,
    kind: p.tier === "amateur" ? (title ? kind : "amateur") : p.tier === "tryout" ? "tryout" : kind,
    order: 99,
    status: "booked",
    shortNotice: opts.shortNotice,
    pending: opts.pending,
    why: opts.why,
  };
  bout.stake = stakeOf(w, bout);
  w.bouts[bout.id] = bout;
  ev.bouts.push(bout.id);
  a.booked = bout.id;
  b.booked = bout.id;
  setOdds(w, bout);
  storyBooked(w, ev, bout);
  return bout;
}

export function freeBout(w: World, b: Bout): void {
  for (const id of [b.a, b.b]) {
    const f = w.fighters[id];
    if (f && f.booked === b.id) f.booked = null;
  }
}

export function cancelBout(w: World, b: Bout, why: string): void {
  b.status = "cancelled";
  b.why = why;
  freeBout(w, b);
  for (const id of [b.a, b.b]) if (w.fighters[id]?.ctrl) dropFight(w, b.id, id, "The fight is off");
  const ev = w.events[b.ev];
  if (ev) orderCard(w, ev);
}

function importance(w: World, b: Bout): number {
  const fa = w.fighters[b.a];
  const fb = w.fighters[b.b];
  let s = 0;
  if (b.kind === "title" || b.kind === "vacant") s += 2000;
  if (b.kind === "bmf") s += 1800;
  if (b.kind === "interim") s += 1600;
  if (b.kind === "eliminator") s += 300;
  const ra = rankOf(w, fa);
  const rb = rankOf(w, fb);
  const rs = (r: number | null) => (r === null ? 0 : r === 0 ? 200 : (16 - r) * 12);
  s += rs(ra) + rs(rb);
  s += (fa.pop + fb.pop) * 1.4;
  // Bad blood sells: a grudge match moves up the card.
  s += heatOf(w, fa.id, fb.id) * 5;
  // A legend's farewell is a main event or a co-main event (career/farewell.ts).
  if (b.farewell) s += 900;
  // Moved up after the main event fell out: it stays the main event.
  if (b.headline) s += 5000;
  // Road to UFC's finals go on the prelims of the UFC card they're on.
  if (b.rtu && b.promo === "ufc") s -= 400;
  if (b.status === "cancelled") s -= 5000;
  return s;
}

/**
 * A real card keeps its real billing: its real fights in their real order, and the fights
 * the matchmaker added go in among them by importance, above a real fight only when they
 * matter more than it and every real fight below it. Cancelled fights go last as ever.
 * The list comes in ordered by importance.
 */
function realOrder(w: World, list: Bout[], billing: Map<string, number>): Bout[] {
  const live = list.filter((b) => b.status !== "cancelled");
  const placeOf = (b: Bout) => billing.get(pairOf(b.a, b.b));
  const real = live.filter((b) => placeOf(b) !== undefined).sort((x, y) => placeOf(x)! - placeOf(y)!);
  const added = live.filter((b) => placeOf(b) === undefined);
  // What each real fight stands for: the most important real fight from it down.
  const floor: number[] = [];
  for (let i = real.length - 1; i >= 0; i--) floor[i] = Math.max(importance(w, real[i]), floor[i + 1] ?? -Infinity);
  const out: Bout[] = [];
  let i = 0;
  let j = 0;
  while (i < real.length || j < added.length) {
    if (j < added.length && (i >= real.length || importance(w, added[j]) > floor[i])) out.push(added[j++]);
    else out.push(real[i++]);
  }
  return [...out, ...list.filter((b) => b.status === "cancelled")];
}

/** Order a card: title fights head it, cancelled fights go last; five rounds for main events at the top. */
export function orderCard(w: World, ev: MMAEvent): void {
  const done = ev.bouts.some((id) => w.bouts[id]?.status === "done");
  if (done) return;
  let list = ev.bouts.map((id) => w.bouts[id]).filter(Boolean);
  list.sort((x, y) => importance(w, y) - importance(w, x));
  const billing = realBilling(ev);
  if (billing) list = realOrder(w, list, billing);
  // A fight moved up to headline heads even a real card.
  const top = list.findIndex((b) => b.headline && b.status !== "cancelled");
  if (top > 0) list.unshift(...list.splice(top, 1));
  // A main-card spot won in a short-notice deal: no lower than fifth.
  const feat = list.findIndex((b) => b.feature && b.status !== "cancelled");
  if (feat > 4) list.splice(4, 0, ...list.splice(feat, 1));
  ev.bouts = list.map((b) => b.id);
  list.forEach((b, i) => {
    b.order = i;
    // Title fights and the BMF go five rounds wherever they sit on the card.
    b.rounds = boutRounds(b, i === 0);
  });
  const was = ev.name;
  if (ev.promo === "ufc" && ev.kind === "fightnight") {
    const main = list.find((b) => b.status !== "cancelled" && !b.rtu);
    ev.name = main ? `UFC Fight Night: ${billed(w, main)}` : "UFC Fight Night";
  }
  for (const b of list) if (b.pending) followCard(w, ev, b, was);
}

/** An offer still to be answered goes with its card: five rounds once it's the main event, and the name the night has now. */
function followCard(w: World, ev: MMAEvent, b: Bout, was: string): void {
  const o = w.career.fightOffers.find((x) => x.id === b.pending && x.status === "open");
  if (!o || (o.rounds === b.rounds && ev.name === was)) return;
  const m = w.inbox.find((x) => x.kind === "offer" && x.ref === o.id && !x.done);
  if (m) m.body = m.body.replace(`at ${was} on `, `at ${ev.name} on `).replace(/ (?:3|5|Three|Five) rounds\. /, ` ${countWord(b.rounds)} rounds. `);
  o.rounds = b.rounds;
}

/** What every fight on a card is for, as the belts stand now; the card is reordered if anything changed. */
export function refreshCard(w: World, ev: MMAEvent): void {
  let moved = false;
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (b && refreshBelt(w, b)) moved = true;
  }
  if (moved) orderCard(w, ev);
}

/** The furthest ahead any promotion builds a card: past it, nothing in the calendar is due. */
const MAX_LEAD = Math.max(...Object.values(PROMOTIONS).map((p) => p.lead));

export function bookingPass(w: World, rng: Rng): void {
  withOvrMemo(() => {
    for (const id of w.upcoming) {
      const ev = w.events[id];
      if (ev.day - w.day > MAX_LEAD) break;
      if (ev.status !== "planned") continue;
      // Each promotion on its own lead: a small show's card not yet due mustn't hold back a
      // bigger one later in the calendar (it did, and every card was made four or five weeks out).
      if (w.day < ev.day - leadOf(ev)) continue;
      buildCard(w, rng, ev);
    }
    if (isMonday(w.day)) busyChampion(w, rng);
  });
}

/**
 * The player's champion who wants to fight all the time (career/reign.ts) doesn't wait for the next
 * card to be made: on a Monday, once fit and rested, the next title fight goes on a card already made
 * that has room for one, a full camp away.
 */
function busyChampion(w: World, rng: Rng): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f?.promo || reignPlan(w, f) !== "max" || w.promos[f.promo].champs[f.div] !== id) continue;
    const ev = w.upcoming
      .map((x) => w.events[x])
      .find((e) => {
        if (!e || e.promo !== f.promo || e.status !== "booked" || e.day - w.day < MIN_CAMP_DAYS || !beltCard(e) || !wantsOffer(w, f, e)) return false;
        const live = e.bouts.map((x) => w.bouts[x]).filter((b) => b && b.status !== "cancelled");
        return live.length < 15 && live.filter((b) => isBeltFight(b)).length < 3;
      });
    if (ev && offerFight(w, rng, ev, f)) orderCard(w, ev);
  }
}

/**
 * Fighters free for an ordinary fight: champions and interim champions fight only
 * for their belts, and a champion from a bigger stage waits for the title fight promised.
 */
function availableIn(w: World, ev: MMAEvent, d: DivisionId): Fighter[] {
  const ps = w.promos[ev.promo];
  return rosterOf(w, ev.promo, d).filter((f) => !f.ctrl && f.id !== ps.champs[d] && f.id !== ps.interim[d] && readyFor(w, f, ev) && !waitingForTitle(w, f) && !awaitingRematch(w, ev.promo, f));
}

/** The former champion named for the immediate rematch: no other fight meanwhile. */
function awaitingRematch(w: World, promo: MMAEvent["promo"], f: Fighter): boolean {
  const ps = w.promos[promo];
  const champ = ps.champs[f.div];
  return ps.contender[f.div] === f.id && !!champ && owedRematch(w, f, champ);
}

/**
 * Now and then a dominant champion goes up for the belt a weight above, against that champion:
 * champion against champion, the rarest and biggest fight a promotion makes. Both have to be due,
 * fit and free, and the challenger's frame has to carry the weight.
 */
function aiSuperfight(w: World, ev: MMAEvent, champ: Fighter, d: DivisionId): boolean {
  const p = PROMOTIONS[ev.promo];
  if (!p.rankSize || !beltCard(ev) || noise(`superfight:${ev.id}:${d}`) >= 0.03) return false;
  const r = currentReign(w, ev.promo, d, champ.id);
  if ((r?.defenses ?? 0) < 3) return false;
  const up = neighbourDivisions(d).up;
  const ps = w.promos[ev.promo];
  const oid = up && p.divisions.includes(up) ? ps.champs[up] : null;
  const other = oid ? w.fighters[oid] : null;
  if (!up || !other || other.ctrl || other.status !== "active" || teammates(champ, other) || !readyFor(w, other, ev)) return false;
  if (daysSinceFight(w, other) + (ev.day - w.day) < DEFENCE_GAP[p.tier] || beltBooked(w, ev.promo, up, "title")) return false;
  const reach = Math.min(frameRange(champ, ageAt(champ.birth, ev.day)).hi, bodyWalkRange(up)[1]);
  if (sizeAt(champ, up, reach).kind === "small" || frameFit(champ, up) < TOO_SHORT) return false;
  const b = makeBout(w, ev, champ, other, "title", { div: up });
  addNews(w, { kind: "booking", promo: ev.promo, ev: ev.id, fighters: [champ.id, other.id], big: true, text: `Champion against champion: ${fullName(champ)}, the ${p.short} ${DIVISIONS[d].name.toLowerCase()} champion, moves up to challenge ${fullName(other)} for the ${DIVISIONS[up].name.toLowerCase()} title at ${ev.name}.` });
  void b;
  return true;
}

/** Has a belt holder waited well past the usual gap between defences? */
function keptWaiting(w: World, ev: MMAEvent, f: Fighter): boolean {
  return daysSinceFight(w, f) + (ev.day - w.day) >= DEFENCE_GAP[PROMOTIONS[ev.promo].tier] * 1.6;
}

/**
 * The big fights only (career/reign.ts): the biggest name in the top five, on a run, or a draw
 * whatever the run, unless the promotion has named the contender. The draw over the order.
 */
function bigFightFor(w: World, ev: MMAEvent, d: DivisionId, champ: Fighter, pool: Fighter[]): Fighter | null {
  const ps = w.promos[ev.promo];
  if (ps.contender[d]) return null;
  const top = (ps.ranks[d] ?? [])
    .slice(0, 5)
    .map((id) => w.fighters[id])
    .filter((x): x is Fighter => !!x && pool.includes(x) && !teammates(champ, x) && (x.streak >= 1 || x.pop >= 60) && offLoss(w, x) !== "finish" && !(lostToRecently(w, x, champ.id) && x.streak < 3));
  return top.sort((a, b) => b.pop - a.pop)[0] ?? null;
}

function contenderFor(w: World, ev: MMAEvent, d: DivisionId, champ: Fighter, pool: Fighter[]): Fighter | null {
  const ps = w.promos[ev.promo];
  const named = ps.contender[d] ? w.fighters[ps.contender[d]!] : null;
  if (named && pool.includes(named)) return named;
  // The former champion owed the rematch isn't fit yet: the champion waits for it, unless
  // kept waiting far too long or the wait would run past half a year from now.
  if (named && named.status === "active" && owedRematch(w, named, champ.id) && !keptWaiting(w, ev, champ) && availableFrom(named) - ev.day < 180) return null;
  // The player's fighter named next: the shot is theirs, offered when both are free (career
  // offers), unless the champion has been kept waiting far too long, or the fighter is out a long
  // time or has just said no.
  if (named && named.ctrl && !champ.ctrl && named.status === "active" && named.div === d && named.promo === ev.promo && !keptWaiting(w, ev, champ) && availableFrom(named) - ev.day < 120 && !passedOn(w, named, ev.promo).has(champ.id)) return null;
  const ranks = beltRanks(w, ev.promo, d);
  const limit = PROMOTIONS[ev.promo].rankSize ? 5 : 3;
  for (const id of ranks.slice(0, limit)) {
    const f = w.fighters[id];
    if (!f || !pool.includes(f)) continue;
    if (f.streak < 1) continue;
    if (lostToRecently(w, f, champ.id) && f.streak < 3) continue;
    // The player's fighter is the best challenger free: named next, and offered the fight, unless
    // they've just said no or the two train together. An interim champion's defence passes them by.
    if (f.ctrl && !champ.ctrl) {
      if (passedOn(w, f, ev.promo).has(champ.id) || teammates(f, champ) || ps.champs[d] !== champ.id) continue;
      ps.contender[d] = f.id;
      return null;
    }
    return f;
  }
  if (!PROMOTIONS[ev.promo].rankSize) {
    // Shows without rankings: the best of the available on a run.
    const c = pool.filter((f) => f.id !== champ.id && f.streak >= 2).sort((a, b) => b.elo - a.elo)[0];
    if (c) return c;
  }
  // A champion kept waiting gets the best challenger available: champions don't
  // take non-title fights, so the promotion finds them one.
  if (keptWaiting(w, ev, champ)) {
    const fits = (f: Fighter | undefined): f is Fighter => !!f && f.id !== champ.id && pool.includes(f) && !lostToRecently(w, f, champ.id) && offLoss(w, f) !== "finish";
    const ranked = ranks.slice(0, limit * 2).map((id) => w.fighters[id]).find((f) => fits(f) && f.streak >= 0);
    if (ranked) return ranked;
    // A show with rankings never gives the belt's shot to someone outside them: anyone ranked
    // who is free, else no title fight on this card.
    if (PROMOTIONS[ev.promo].rankSize) return ranks.map((id) => w.fighters[id]).find((f) => fits(f)) ?? null;
    return pool.filter((f) => fits(f) && f.streak >= 1).sort((a, b) => b.elo - a.elo)[0] ?? null;
  }
  return null;
}

/**
 * The list a belt's contenders come from: the promotion's rankings, or on an amateur circuit (no
 * professional rankings) the circuit's own amateur top ten (world/amateur.ts).
 */
export function beltRanks(w: World, promo: PromoId, d: DivisionId): string[] {
  // An amateur circuit's list has its champion on top; the ones in line for the belt come after.
  return PROMOTIONS[promo].tier === "amateur" ? (w.amRanks?.[promo]?.[d] ?? []).filter((id) => id !== w.promos[promo].champs[d]) : (w.promos[promo].ranks[d] ?? []);
}

/** Off a loss: "finish" after a stoppage, "dec" after one on the cards, null after a win or a draw. */
export function offLoss(w: World, f: Fighter): "finish" | "dec" | null {
  const b = lastBout(w, f);
  if (!b?.res || resultFor(b, f.id) !== "L") return null;
  return isFinish(b.res.method) ? "finish" : "dec";
}

/**
 * Who can fight for a vacant or interim belt now, in the order given: not a fighter just stopped,
 * whose next fight is the way back, not a belt (and not the man who stopped them, for one). A belt
 * empty for half a year with nobody else takes them as a last resort.
 */
function forBelt(w: World, list: Fighter[], lastResort = false): Fighter[] {
  const ready = list.filter((f) => offLoss(w, f) !== "finish");
  return ready.length >= 2 || !lastResort ? ready : list;
}

function titleFights(w: World, rng: Rng, ev: MMAEvent, maxTitles: number): number {
  const p = PROMOTIONS[ev.promo];
  const ps = w.promos[ev.promo];
  let made = 0;
  // A vacant belt goes first, the longest empty at the front; then the champions, by the days since the last fight.
  const champOf = (d: DivisionId) => {
    const c = ps.champs[d] ? w.fighters[ps.champs[d]!] : null;
    return c?.status === "active" ? c : null;
  };
  const emptyFor = (d: DivisionId) => {
    let last = -1;
    for (const r of ps.reigns) if (r.div === d && !r.interim && r.lost !== undefined && r.lost > last) last = r.lost;
    return last < 0 ? 400 : w.day - last;
  };
  const waited = (d: DivisionId) => {
    const c = champOf(d);
    return c ? daysSinceFight(w, c) : 1000 + emptyFor(d);
  };
  const divs = rng.shuffle([...p.divisions]).sort((x, y) => waited(y) - waited(x));
  // One more title fight than usual on a card with an empty belt to fill, three at most. An amateur
  // circuit fills every empty belt it can, up to three a card: its champions turn pro and leave them.
  const empty = divs.filter((d) => !champOf(d) && !beltBooked(w, ev.promo, d, "vacant")).length;
  if (p.tier === "amateur" && maxTitles > 0) maxTitles = Math.min(3, Math.max(maxTitles, maxTitles + empty));
  else if (maxTitles > 0 && maxTitles < 3 && empty && (!ev.series || ev.series === "numbered")) maxTitles++;
  for (const d of divs) {
    if (made >= maxTitles) break;
    if ((ev.bouts.length ?? 0) >= cardSizeOf(ev)) break;
    const champId = ps.champs[d];
    const champ = champId ? w.fighters[champId] : null;
    const pool = rosterOf(w, ev.promo, d).filter((f) => readyFor(w, f, ev));
    if (!champ || champ.status !== "active") {
      // Vacant belt: the best two available (one fight for it at a time). A champion from a
      // bigger stage promised the title takes one place.
      if (beltBooked(w, ev.promo, d, "vacant")) continue;
      const ranks = beltRanks(w, ev.promo, d);
      const long = emptyFor(d) > 180;
      // The player's fighter in the top two is offered it (career offers), on this card or, booked
      // before it, on the next: the matchmaker doesn't give it to two others meanwhile. Not for long:
      // eight months empty, and it goes to whoever is there; nor once the offer for it was turned down.
      let since = w.start;
      for (const r of ps.reigns) if (r.div === d && !r.interim && r.lost !== undefined && r.lost > since) since = r.lost;
      const saidNo = (f: Fighter) => w.career.fightOffers.some((o) => o.fighter === f.id && o.promo === ev.promo && o.div === d && o.kind === "vacant" && (o.status === "declined" || o.status === "expired") && o.made >= since);
      const mine = ranks
        .slice(0, 2)
        .map((id) => w.fighters[id])
        .find((f) => f?.ctrl && f.status === "active" && f.promo === ev.promo && f.div === d && offLoss(w, f) !== "finish" && availableFrom(f) - ev.day < 60 && !(f.booked && w.bouts[f.booked]?.status === "booked" && w.bouts[f.booked].day >= ev.day) && !saidNo(f));
      if (mine && w.day - since < 240) continue;
      const ranked = forBelt(w, ranks.map((id) => w.fighters[id]).filter((f) => f && pool.includes(f) && !f.ctrl), long);
      const best = ranked.length >= 2 ? ranked : forBelt(w, pool.filter((f) => !f.ctrl).sort((a, b) => b.elo - a.elo), long);
      // A belt just given up waits for two of the top five; from three months on, whoever is the best available.
      const top5 = (f: Fighter | undefined) => !!f && ranks.slice(0, 5).includes(f.id);
      let cands = p.rankSize && emptyFor(d) < 90 && !(top5(best[0]) && top5(best[1])) ? [] : best;
      const named = ps.contender[d] ? w.fighters[ps.contender[d]!] : null;
      if (named && offLoss(w, named) !== "finish" && (waitingForTitle(w, named) || (!p.rankSize && named.status === "active" && named.div === d))) {
        if (named.ctrl) continue; // the player's fighter is offered it instead
        if (pool.includes(named)) cands = [named, ...best.filter((x) => x.id !== named.id && !teammates(x, named))];
      }
      if (cands.length >= 2 && !teammates(cands[0], cands[1])) {
        makeBout(w, ev, cands[0], cands[1], "vacant");
        ps.contender[d] = null;
        made++;
      }
      continue;
    }
    if (champ.ctrl) {
      // The player's defences are offered separately. A player champion out
      // injured who chose to keep the belt gets an interim title made meanwhile.
      const hold = w.career.fc[champ.id]?.hold;
      const out = availableFrom(champ) - ev.day;
      // Fit and sitting out past a year (no defence taken): the division can't wait either.
      const sitting = out <= 0 && daysSinceFight(w, champ) + (ev.day - w.day) > 380 && !(champ.booked && w.bouts[champ.booked]?.status === "booked");
      if (((hold && hold.promo === ev.promo && hold.div === d && out > 60) || sitting) && !ps.interim[d] && p.rankSize && !beltBooked(w, ev.promo, d, "interim")) {
        const ranked = forBelt(w, (ps.ranks[d] ?? []).map((id) => w.fighters[id]).filter((f) => f && pool.includes(f) && !f.ctrl && f.id !== champ.id));
        if (ranked.length >= 2 && !teammates(ranked[0], ranked[1])) {
          makeBout(w, ev, ranked[0], ranked[1], "interim");
          made++;
          if (sitting) notify(w, { kind: "title", fighter: champ.id, from: `${p.short} matchmaker`, subject: "An interim title while you sit out", body: `More than a year without a defence, fit to fight: ${the(p.id)} won't keep the ${DIVISIONS[d].name.toLowerCase()} division waiting. ${fullName(ranked[0])} and ${fullName(ranked[1])} fight for the interim title at ${ev.name}; the winner is next for the real one.` });
        }
      } else if (ps.interim[d] && out > 120 && interimDefence(w, ev, d, champ, pool)) made++;
      continue;
    }
    const gap = DEFENCE_GAP[p.tier];
    const due = daysSinceFight(w, champ) + (ev.day - w.day) >= gap;
    if (pool.includes(champ) && due && aiSuperfight(w, ev, champ, d)) {
      made++;
      continue;
    }
    if (pool.includes(champ) && due) {
      // With an interim champion, the champion's next fight unifies the belts: the
      // champion waits for the interim champion, unless they're out a long time.
      const ic = ps.interim[d] ? w.fighters[ps.interim[d]!] : null;
      const unify = ic && ic.status === "active" && ic.promo === ev.promo && !teammates(ic, champ) ? ic : null;
      let c: Fighter | null = null;
      if (!unify) c = contenderFor(w, ev, d, champ, pool.filter((x) => x.id !== ic?.id));
      else if (pool.includes(unify)) c = unify.ctrl ? null : unify; // the player's interim champion is offered it instead
      else if (availableFrom(unify) - ev.day > 90) c = contenderFor(w, ev, d, champ, pool.filter((x) => x.id !== unify.id));
      if (c && !c.ctrl && !teammates(c, champ)) {
        makeBout(w, ev, champ, c, "title");
        ps.contender[d] = null;
        made++;
      }
      continue;
    }
    // The champion is out for a long time: an interim belt, and the interim champion defends it.
    const out = availableFrom(champ) - ev.day;
    const idle = daysSinceFight(w, champ) + (ev.day - w.day);
    if (!ps.interim[d] && (out > 110 || idle > 330) && p.rankSize && !beltBooked(w, ev.promo, d, "interim")) {
      // The player's fighter named next is offered the interim belt instead (career offers).
      const named = ps.contender[d] ? w.fighters[ps.contender[d]!] : null;
      if (named?.ctrl && named.status === "active" && named.div === d && named.promo === ev.promo && availableFrom(named) - ev.day < 60 && !teammates(named, champ) && !passedOn(w, named, ev.promo).has(champ.id)) continue;
      const ranked = forBelt(w, (ps.ranks[d] ?? []).map((id) => w.fighters[id]).filter((f) => f && pool.includes(f) && !f.ctrl && f.id !== champ.id));
      if (ranked.length >= 2 && !teammates(ranked[0], ranked[1])) {
        makeBout(w, ev, ranked[0], ranked[1], "interim");
        made++;
      }
    } else if (ps.interim[d] && out > 120 && interimDefence(w, ev, d, champ, pool)) made++;
  }
  return made;
}

/** An interim champion defends the interim belt while the champion is out. */
function interimDefence(w: World, ev: MMAEvent, d: DivisionId, champ: Fighter, pool: Fighter[]): boolean {
  const ps = w.promos[ev.promo];
  const ic = ps.interim[d] ? w.fighters[ps.interim[d]!] : null;
  if (!ic || ic.ctrl || !pool.includes(ic) || beltBooked(w, ev.promo, d, "interim")) return false;
  if (daysSinceFight(w, ic) + (ev.day - w.day) < DEFENCE_GAP[PROMOTIONS[ev.promo].tier]) return false;
  const c = contenderFor(w, ev, d, ic, pool.filter((x) => x.id !== champ.id && x.id !== ic.id));
  if (!c || c.ctrl || teammates(c, ic)) return false;
  makeBout(w, ev, ic, c, "interim");
  return true;
}

/** The shortest camp an ordinary offer to the player comes with, in days. */
export const MIN_CAMP_DAYS = 28;

export function buildCard(w: World, rng: Rng, ev: MMAEvent): void {
  const p = PROMOTIONS[ev.promo];
  ev.status = "booked";
  if (ev.promo === "dwcs") {
    buildDwcs(w, rng, ev);
    orderCard(w, ev);
    return;
  }
  // Road to UFC's nights and the amateur championships' days hold the bracket fights only
  // (world/roadtoufc.ts, world/championships.ts).
  if (ev.promo === "rtu" || CHAMP_PROMOS.has(ev.promo)) {
    orderCard(w, ev);
    return;
  }
  const size = cardSizeOf(ev);
  // A real card: its real fights still to make come first (world/realcards.ts).
  if (ev.real) bookRealBouts(w, ev);
  // Offers to the player's fighters first (on poor terms with the matchmaker, not on every card).
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f || f.promo !== ev.promo || !wantsOffer(w, f, ev)) continue;
    // An ordinary offer comes with a camp: a card under four weeks away (all of them at once
    // when a world begins) is left to the next one. Late chances come as short-notice calls.
    if (ev.day - w.day < MIN_CAMP_DAYS) continue;
    // A card at home asked for in a pitch: the offer comes, whatever the matchmaker's mood.
    const ask = w.career.fc[id]?.homeAsk;
    const home = !!ask && ask.promo === ev.promo && ask.until >= w.day && ev.country === f.country;
    // Or the main event agreed with the promotion (career/homenight.ts).
    if (home || homeNightOn(w, f, ev) || !snubbed(w, rng, f, ev.promo)) {
      const o = offerFight(w, rng, ev, f);
      if (home && o) w.career.fc[id].homeAsk = undefined;
    }
  }
  const bmf = bmfPairing(w, rng, ev, (f) => readyFor(w, f, ev) && !w.career.fightOffers.some((o) => o.fighter === f.id && o.status === "open"));
  if (bmf) {
    const [x, y] = bmf;
    if (x.ctrl) offerFight(w, rng, ev, x, y, "bmf");
    else if (y.ctrl) offerFight(w, rng, ev, y, x, "bmf");
    else makeBout(w, ev, x, y, "bmf");
  }
  // Champions fight only for their belts, so the shows below the UFC put two title
  // fights on most cards (Cage Warriors and KSW often three). The UFC keeps its title
  // fights for the numbered cards, two as a rule and now and then three (UFC 300,
  // UFC 217); a Fight Night headlined by a title fight is rare (about one a year).
  // ONE's belts are fought for on the numbered cards most of all (data/series.ts), and never on Friday Fights.
  const belts = ev.series ? ONE_SERIES[ev.series].belts : null;
  const maxTitles = belts ? (belts[0] && rng.chance(belts[1]) ? (belts[0] > 1 ? rng.int(2, belts[0]) : belts[0]) : 0) : ev.kind === "numbered" ? (rng.chance(0.2) ? 3 : 2) : ev.kind === "fightnight" ? (rng.chance(0.035) ? 1 : 0) : p.tier === "amateur" ? 1 : rng.chance(0.2) ? 1 : rng.chance(0.75) ? 2 : 3;
  titleFights(w, rng, ev, maxTitles);
  fillCard(w, rng, ev, size);
  orderCard(w, ev);
}

export function fillCard(w: World, rng: Rng, ev: MMAEvent, size: number): void {
  const p = PROMOTIONS[ev.promo];
  let guard = 0;
  const pools = new Map<DivisionId, Fighter[]>();
  for (const d of p.divisions) pools.set(d, availableIn(w, ev, d).filter((f) => onSeries(w, f, ev)));
  // ONE in Japan is built round Japan's own, and its numbered cards round the biggest names.
  const japan = ev.series === "samurai";
  const local = (f: Fighter) => f.country === "JP";
  const name = (f: Fighter) => (rankOf(w, f) !== null ? 100 : 0) + f.pop;
  while (ev.bouts.filter((id) => w.bouts[id].status !== "cancelled").length < size && guard++ < 60) {
    // Pick a division weighted by how many fighters are waiting there.
    const divs = p.divisions.filter((d) => (pools.get(d)?.length ?? 0) >= 2);
    if (!divs.length) break;
    const d = rng.weighted(divs, (x) => Math.pow(pools.get(x)!.length, 1.1) * (japan && pools.get(x)!.some(local) ? 8 : 1));
    const pool = pools.get(d)!;
    // The one who has waited longest goes first.
    pool.sort((x, y) => daysSinceFight(w, y) - daysSinceFight(w, x));
    if (japan) pool.sort((x, y) => Number(local(y)) - Number(local(x)));
    else if (ev.series === "numbered") pool.sort((x, y) => name(y) - name(x));
    const f = pool[japan || rng.chance(0.75) ? 0 : Math.min(pool.length - 1, rng.int(1, 3))];
    // A newcomer with a name made elsewhere meets a ranked fighter first.
    const band = debutBand(w, f, ev.promo);
    const o = (band && debutOpponent(w, rng, f, pool, ev.promo, band)) || bestOpponent(w, rng, f, pool, ev.promo, new Set());
    if (!o) {
      pool.splice(pool.indexOf(f), 1);
      continue;
    }
    const ra = rankOf(w, f);
    const rb = rankOf(w, o);
    const elim = p.rankSize && ra !== null && rb !== null && ra > 0 && rb > 0 && ra <= 5 && rb <= 5 && f.streak >= 2 && o.streak >= 2;
    makeBout(w, ev, f, o, elim ? "eliminator" : "regular");
    pool.splice(pool.indexOf(f), 1);
    pool.splice(pool.indexOf(o), 1);
  }
}

/**
 * The records the Contender Series invites: a prospect's (no more than half as many
 * losses as wins, or two), a fighter on a run with a winning record, or a regional
 * champion. Records built in this world fill up with the losses of an even regional
 * scene, and a stricter rule (a third as many losses) left later seasons half empty.
 */
function tryoutRecord(w: World, f: Fighter): boolean {
  const { w: won, l: lost } = f.rec;
  return lost <= Math.max(2, won / 2) || (f.streak >= 2 && won >= lost * 1.5) || (!!f.promo && w.promos[f.promo]?.champs[f.div] === f.id);
}

/** Who the scouts put first: the talent, the form and a clean record. */
function tryoutScore(f: Fighter): number {
  return ovrNow(f) + Math.max(-1, f.streak) + clamp((f.rec.w - 2 * f.rec.l) * 0.3, -3, 3);
}

/** Ten weeks of tryouts: the best prospects from the regional scene, one fight for a UFC deal. */
function buildDwcs(w: World, rng: Rng, ev: MMAEvent): void {
  const cands = Object.values(w.fighters).filter((f) => {
    if (f.status !== "active" || f.booked || f.ctrl) return false;
    // The PFL's and ONE's fighters are under contract there; a champion goes only where champions do.
    if (!f.promo || !["regional", "local"].includes(PROMOTIONS[f.promo].tier)) return false;
    if (f.tags?.includes("ufc-alum") || stays(w, f, `dwcs-${ymd(ev.day).y}`)) return false;
    const age = (w.day - f.birth) / 365.25;
    if (age > 32 || f.rec.w < 4) return false;
    if (!tryoutRecord(w, f)) return false;
    if (availableFrom(f) > ev.day - 21) return false;
    if (f.lastFight !== null && ev.day - f.lastFight < 49) return false;
    // A young prospect with five wins and a clean record gets a look before the overall catches up.
    return ovrNow(f) >= 64 || (ovrNow(f) >= 60 && age <= 26 && f.rec.w >= 5 && f.rec.l <= Math.max(1, f.rec.w / 4));
  });
  cands.sort((a, b) => tryoutScore(b) - tryoutScore(a));
  const pool = cands.slice(0, 60);
  const byDiv = new Map<DivisionId, Fighter[]>();
  for (const f of pool) {
    let l = byDiv.get(f.div);
    if (!l) byDiv.set(f.div, (l = []));
    l.push(f);
  }
  // The player's fighters who accepted the invitation for this week, and a spot that opened up.
  bookTryouts(w, rng, ev, byDiv);
  let n = 0;
  for (const [, list] of byDiv) {
    while (list.length >= 2 && ev.bouts.length < 5 && n < 8) {
      const a = list.shift()!;
      const j = list.findIndex((x) => !teammates(a, x) && !x.booked && !metRecently(w, a, x, 120));
      if (j < 0) continue; // only teammates (or a recent opponent) left for this one: the others can still meet
      const b = list.splice(j, 1)[0];
      if (a.booked || b.booked) continue;
      makeBout(w, ev, a, b, "tryout");
      n++;
    }
    if (ev.bouts.length >= 5) break;
  }
  // Short of prospects on the shows the game runs, the scouts look further: the rest
  // of the card goes to prospects from elsewhere, at the weights the UFC carries most.
  for (let k = 0; ev.bouts.length < 5 && k < 10; k++) {
    const d = rng.weighted(PROMOTIONS.dwcs.divisions, (x) => DIVISIONS[x].ufc);
    const a = tryoutProspect(w, rng, d);
    let b = tryoutProspect(w, rng, d);
    for (let t = 0; t < 3 && teammates(a, b); t++) b = tryoutProspect(w, rng, d);
    if (!teammates(a, b)) makeBout(w, ev, a, b, "tryout");
  }
}

// ---------- the player's fighters ----------

export function wantsOffer(w: World, f: Fighter, ev: MMAEvent): boolean {
  if (f.booked || heldByBracket(w, f)) return false;
  if (w.career.fightOffers.some((o) => o.fighter === f.id && o.status === "open")) return false;
  if (!readyFor(w, f, ev)) return false;
  const fc = w.career.fc[f.id];
  if (fc?.lastAsk && w.day < fc.lastAsk) return false; // cooling off after a refusal
  // Asked about a move to another weight: nothing new at this one until the answer, a few days away.
  if (fc?.weightAsk && fc.weightAsk.outcome === undefined) return false;
  // A Contender Series week accepted: nothing else around it.
  if (ev.promo !== "dwcs" && tryoutHold(w, f, ev.day)) return false;
  // ONE's five series: Friday Fights for those on its deal, the other four for the main roster.
  if (ev.series && !homeNightOn(w, f, ev) && !offeredOn(w, f, ev)) return false;
  return true;
}

/** A card taken to the fighter's home with them at the top of it: asked for (career/homenight.ts), or the promotion's idea (career/life.ts). */
function homeNightOn(w: World, f: Fighter, ev: MMAEvent): boolean {
  return w.career.fc[f.id]?.life?.flags?.homeEv === ev.id;
}

export interface OfferExtra {
  notice?: number;
  limit?: number;
  debut?: PromoId;
  stay?: boolean;
  replaced?: string;
  /** A main event at home, made for the named contender: the belt isn't on it. */
  home?: "contender";
  /** A champion called to save a card whose main event fell out: the fight that was lost. */
  rescue?: string;
  /** The first fight at a new weight, named before the move (career/firstfight.ts): what it was matched by. */
  first?: string;
}

export function offerFight(w: World, rng: Rng, ev: MMAEvent, f: Fighter, opp?: Fighter, kind?: BoutKind, shortNotice = false, replace?: Bout, extra: OfferExtra = {}): FightOffer | null {
  const p = PROMOTIONS[ev.promo];
  const ps = w.promos[ev.promo];
  // A replacement spot is at the bout's weight, which may be a division up.
  const d = replace ? replace.div : f.div;
  let k: BoutKind = kind ?? "regular";
  let o = opp ?? null;
  // The weight the bout is made at, and a first fight here against the ranked (and why).
  let bd: DivisionId = d;
  let rankedDebut: string | undefined = extra.first;
  if (!o) {
    // Whoever the fighter turned down lately is off the table: the offer is somebody else.
    const passed = passedOn(w, f, ev.promo);
    const pool = rosterOf(w, ev.promo, d).filter((x) => x.id !== f.id && !x.ctrl && !passed.has(x.id) && readyFor(w, x, ev, { shortNotice }) && (!ev.series || onSeries(w, x, { series: ev.series === "inner" ? "fightnight" : ev.series })));
    const champ = ps.champs[d];
    // Belt holders aren't ordinary opponents: they fight for their belts. Nor is the contender
    // named for the belt, or a champion promised one on arrival: they're waiting for it.
    const free = pool.filter((x) => x.id !== champ && x.id !== ps.interim[d] && !(champ && x.id === ps.contender[d]) && !waitingForTitle(w, x));
    // The named contender's main event at home, when the belt can't be fought for there: the night
    // goes on against a ranked opponent, if the fighter wants it (a no costs nothing, and the shot waits).
    const belts = beltCard(ev);
    const night = homeNightOn(w, f, ev);
    const holder = champ ? w.fighters[champ] : undefined;
    const apart = night && !!holder && champ !== f.id && ps.interim[d] !== f.id && ps.contender[d] === f.id && !(belts && !holder.ctrl && !passed.has(holder.id) && !teammates(f, holder) && readyFor(w, holder, ev));
    if (apart) extra = { ...extra, home: "contender" };
    // The UFC puts its title fights on the numbered cards: a champion, an interim
    // champion or the named contender waits for one.
    if (!belts && !apart && (champ === f.id || ps.interim[d] === f.id || (!!champ && ps.contender[d] === f.id))) return null;
    if (champ === f.id) {
      // A champion's defence: against the challenger the champion named in the cage, if the
      // matchmaker agrees, else the top contender; or, called for and agreed, the champion
      // at the next weight with that belt on the line. A card taken home is the defence.
      const due = night || daysSinceFight(w, f) + (ev.day - w.day) >= defenceGap(w, f, p.tier) - 20;
      if (!due) return null;
      const sf = superfightOpp(w, rng, f, ev);
      // With an interim champion, the next fight unifies the belts, as for every other champion
      // (titleFights): while he's booked or nearly back, the champion waits for him.
      const ic = ps.interim[d] ? w.fighters[ps.interim[d]!] : null;
      const unify = ic && !ic.ctrl && ic.status === "active" && ic.promo === ev.promo && !teammates(ic, f) && !passed.has(ic.id) ? ic : null;
      if (sf) {
        o = sf.t;
        bd = sf.div;
      } else if (unify && pool.includes(unify)) {
        o = unify;
      } else if (unify && !night && availableFrom(unify) - ev.day <= 90) {
        return null;
      } else {
        const named = calloutFor(w, f);
        const t = named ? w.fighters[named] : null;
        const r = t ? rankOf(w, t) : null;
        // A champion who asked for the big fights gets the biggest name in the top five (career/reign.ts).
        const big = reignPlan(w, f) === "big" ? bigFightFor(w, ev, d, f, pool) : null;
        o = t && pool.includes(t) && !teammates(f, t) && r !== null && r > 0 && r <= 5 && !ps.contender[d] && offLoss(w, t) !== "finish" && rng.chance(0.7) ? t : big ?? contenderFor(w, ev, d, f, pool);
      }
      k = "title";
    } else if (champ && ps.interim[d] === f.id) {
      // The interim champion fights only for the belts: the unification when the
      // champion is back, a defence while the champion is out a long time.
      const c = w.fighters[champ];
      const away = !c || c.status !== "active" || c.ctrl || teammates(c, f);
      if (!away && readyFor(w, c, ev)) {
        o = c;
        k = "title";
      } else if (away || night || availableFrom(c) - ev.day > 120) {
        const due = night || daysSinceFight(w, f) + (ev.day - w.day) >= defenceGap(w, f, p.tier) - 20;
        if (!due) return null;
        o = (reignPlan(w, f) === "big" ? bigFightFor(w, ev, d, f, free) : null) ?? contenderFor(w, ev, d, f, free);
        k = "interim";
      } else return null; // The champion is nearly back: the next fight is the unification.
    } else if (champ && !apart && ps.contender[d] === f.id && f.streak < 0 && !owedRematch(w, f, champ) && lostToRecently(w, f, champ, 180)) {
      // Lost the title shot itself: the name comes off the list, and it's back to winning fights.
      ps.contender[d] = null;
    } else if (champ && !apart && ps.contender[d] === f.id) {
      const c = w.fighters[champ];
      // A title shot turned down: the matchmaker has moved on for now.
      if (c && !c.ctrl && !passed.has(c.id) && !teammates(f, c) && readyFor(w, c, ev)) {
        o = c;
        k = "title";
      } else if (c && teammates(f, c)) ps.contender[d] = null; // gym mates who won't fight: the name comes off the list
      else if (waitingForTitle(w, f) && !(c && passed.has(c.id))) return null; // promised the title on arrival: nothing else meanwhile
      // Owed the immediate rematch: the next fight is the belt, once the champion is fit.
      else if (c && !passed.has(c.id) && owedRematch(w, f, c.id) && availableFrom(c) - ev.day < 180) return null;
      // Named next, the contender waits for the belt while the champion is booked, resting or
      // hurt for a while. Out a long time, an interim belt: against the interim champion, or the
      // best of the top six free.
      else if (c && !c.ctrl && !passed.has(c.id) && c.status === "active") {
        if (availableFrom(c) - ev.day <= 110) return null;
        const ic = ps.interim[d] ? w.fighters[ps.interim[d]!] : null;
        if (ic) {
          if (!ic.ctrl && pool.includes(ic) && !teammates(f, ic)) {
            o = ic;
            k = "interim";
          }
        } else if (p.rankSize && !beltBooked(w, ev.promo, d, "interim")) {
          const other = forBelt(w, (ps.ranks[d] ?? []).slice(0, 6).map((id) => w.fighters[id]).filter((x): x is Fighter => !!x && x.id !== f.id && pool.includes(x) && !teammates(f, x)))[0];
          if (other) {
            o = other;
            k = "interim";
          }
        }
      }
    } else if (!champ && offLoss(w, f) !== "finish" && !beltBooked(w, ev.promo, d, "vacant") && (beltRanks(w, ev.promo, d).slice(0, 2).includes(f.id) || (ps.contender[d] === f.id && (waitingForTitle(w, f) || !p.rankSize)))) {
      // A show without rankings: the best of the rest on a run fights the named contender for it
      // (on an amateur circuit, the best of its top three).
      const other =
        beltRanks(w, ev.promo, d).slice(0, 3).map((id) => w.fighters[id]).find((x) => x && x.id !== f.id && pool.includes(x) && offLoss(w, x) !== "finish") ??
        (!p.rankSize ? pool.filter((x) => x.streak >= 1 && !teammates(f, x)).sort((a, b) => b.elo - a.elo)[0] : undefined);
      if (other) {
        o = other;
        k = "vacant";
      } else if (waitingForTitle(w, f)) return null;
    }
    // The opponent named when a move of weight was agreed (career/firstfight.ts), if still free.
    if (!o && k === "regular" && f.moved?.opp && f.moved.promo === ev.promo) {
      const named = free.find((x) => x.id === f.moved!.opp);
      if (named) {
        o = named;
        rankedDebut = debutBand(w, f, ev.promo)?.why ?? "the fight agreed with the move";
      }
    }
    if (!o) {
      // A call-out the matchmaker likes the sound of.
      const c = calloutFor(w, f);
      const t = c ? w.fighters[c] : null;
      if (t && (t.id === champ || t.id === ps.interim[d]) && pool.includes(t) && !teammates(f, t)) {
        // A top-five contender calling out a belt holder gets the fight, with the belt on it;
        // with another contender already named, only if the champion said yes in public.
        const rf = rankOf(w, f);
        const agreed = !!w.career.fc[f.id]?.callout?.ok;
        const other = ps.contender[d] && ps.contender[d] !== f.id && w.fighters[ps.contender[d]!]?.status === "active";
        if (rf !== null && rf > 0 && rf <= 5 && (f.streak >= 1 || agreed) && (!other || agreed) && offLoss(w, f) !== "finish") {
          o = t;
          k = t.id === champ ? "title" : "interim";
        }
      } else if (t && free.includes(t) && !teammates(f, t)) {
        const rf = rankOf(w, f);
        const rt = rankOf(w, t);
        const gap = (rf ?? 18) - (rt ?? 18);
        // Both said yes in public: the matchmaker nearly always makes it.
        const agreed = !!w.career.fc[f.id]?.callout?.ok;
        if (rng.chance(agreed ? 0.9 : gap > 8 ? 0.2 : gap > 4 ? 0.5 : 0.75)) o = t;
      }
    }
    if (!o) {
      // A rivalry with real heat in the division: the fight sells, so it gets made.
      const hot = rivalsOf(w, f).find((x) => x.r.heat >= 35 && free.includes(x.f) && !teammates(f, x.f));
      if (hot) {
        const gap = Math.abs((rankOf(w, f) ?? 18) - (rankOf(w, hot.f) ?? 18));
        // A series to settle (a loss to avenge, one apiece) the fans want even more.
        const s = seriesOf(w, f.id, hot.f.id);
        const unsettled = s.fights.length > 0 && (s.l >= s.w);
        if (gap <= (unsettled ? 10 : 8) && rng.chance((hot.r.heat / 130) * (unsettled ? 1.5 : 1))) o = hot.f;
      }
    }
    // A newcomer with a name made elsewhere (a long title reign) meets a ranked fighter first time out.
    if (!o && k === "regular") {
      const band = debutBand(w, f, ev.promo);
      if (band) {
        o = debutOpponent(w, rng, f, free, ev.promo, band);
        if (o) rankedDebut = band.why;
      }
    }
    // Ranked at another weight as well (a win there over a ranked fighter): some fights are
    // made there, against someone ranked near that place; more often when the place is better.
    if (!o && k === "regular" && !replace) {
      const alt = otherRanks(w, f)[0];
      const mine = rankOf(w, f);
      if (alt && rng.chance(mine === null || alt.rank < mine ? 0.5 : 0.25)) {
        const there = rosterOf(w, ev.promo, alt.div).filter((x) => !x.ctrl && !passed.has(x.id) && x.id !== ps.champs[alt.div] && x.id !== ps.interim[alt.div] && !(ps.champs[alt.div] && x.id === ps.contender[alt.div]) && readyFor(w, x, ev));
        const near = there.filter((x) => {
          const r = rankOf(w, x);
          return r !== null && r > 0 && Math.abs(r - alt.rank) <= 4;
        });
        const c = bestOpponent(w, rng, f, near.length ? near : there, ev.promo, new Set());
        if (c) {
          o = c;
          bd = alt.div;
        }
      }
    }
    // After a no for the right reasons: a step up, or a more even fight.
    const want = nextWant(w, f, ev.promo);
    if (!o && want) {
      const mine = bookedAt(f, p.tier);
      const rf = rankOf(w, f);
      const fits = free.filter((x) => {
        const rx = rankOf(w, x);
        return want === "up" ? bookedAt(x, p.tier) >= mine + 25 || (rx !== null && rx > 0 && (rf === null || rx < rf)) : Math.abs(bookedAt(x, p.tier) - mine) <= 35;
      });
      o = bestOpponent(w, rng, f, fits, ev.promo, new Set());
      if (o) clearWant(w, f);
    }
    // On the bubble the opponent says where the fighter stands: a fight they should win (the
    // promotion wants to keep them), or a step up (it wants to see if they belong). The higher
    // the job-security score, the likelier the way back.
    const job = w.career.fc[f.id]?.job;
    if (!o && job && job.level !== "safe" && k === "regular") {
      const mine = bookedAt(f, p.tier);
      const way = rng.chance(Math.min(0.8, Math.max(0.2, (job.score - 5) / 40)));
      const fits = free.filter((x) => (way ? bookedAt(x, p.tier) <= mine - 10 && rankOf(w, x) === null : bookedAt(x, p.tier) >= mine + 15));
      o = bestOpponent(w, rng, f, fits, ev.promo, new Set());
      if (o) {
        job.test = way ? "way" : "test";
        notify(w, { kind: "contract", fighter: f.id, from: "Your manager", subject: way ? "A fight to win" : "A step up", body: way ? `Read the offer: ${fullName(o)} is a fight you should win. The promotion wants a reason to keep you.` : `Read the offer: ${fullName(o)} is a step up. The promotion wants to see whether you belong.` });
      }
    }
    // The difficulty (career/difficulty.ts): on Easy the first pro fights come against weaker
    // opponents; on Very hard the promotions test a prospect early.
    const lv = f.ctrl && k === "regular" ? levers(w) : null;
    if (!o && lv && (lv.easyStart || lv.testEarly)) {
      const mine = bookedAt(f, p.tier);
      const pro = f.rec.w + f.rec.l + f.rec.d;
      if (pro < lv.easyStart) o = bestOpponent(w, rng, f, free.filter((x) => bookedAt(x, p.tier) <= mine - 8), ev.promo, new Set());
      else if (lv.testEarly && pro < 8 && rng.chance(0.5)) o = bestOpponent(w, rng, f, free.filter((x) => bookedAt(x, p.tier) >= mine + 10), ev.promo, new Set());
    }
    if (!o) o = bestOpponent(w, rng, f, free, ev.promo, new Set());
  }
  if (!o) return null;
  if (k === "regular" && p.rankSize) {
    const rf = bd === f.div ? rankOf(w, f) : rankIn(w, f, ev.promo, bd);
    const ro = rankOf(w, o);
    if (rf !== null && ro !== null && rf > 0 && ro > 0 && rf <= 5 && ro <= 5) k = "eliminator";
  }
  const bout = replace ?? makeBout(w, ev, f, o, k, { shortNotice, pending: "x", div: bd });
  if (replace) {
    // A replacement spot: the player's fighter steps in.
    if (replace.a === "") replace.a = f.id;
    f.booked = replace.id;
    replace.pending = "x";
  }
  // The main event at home: top of the card whatever else is on it, five rounds.
  const atHome = !replace && !shortNotice && p.tier !== "amateur" && homeNightOn(w, f, ev);
  if (atHome) {
    for (const id of ev.bouts) if (w.bouts[id]?.headline) w.bouts[id].headline = undefined;
    bout.headline = true;
    bout.rounds = boutRounds(bout, true);
  }
  const pay = extra.stay ? fightOfferPay(w, f, ev.promo, false) : fightOfferPay(w, f, ev.promo, shortNotice);
  // A busy champion sells: three title fights in the last year and the next one pays a tenth more.
  const busy = k === "title" && ps.champs[d] === f.id && f.bouts.filter((id) => { const x = w.bouts[id]; return !!x?.res && isBeltFight(x) && ev.day - x.day <= 365; }).length >= 3;
  if (busy) {
    pay.show = Math.round((pay.show * 1.1) / 100) * 100;
    pay.win = Math.round((pay.win * 1.1) / 100) * 100;
  }
  // A main event at home pays like one: as when a fight moves up to headline.
  if (atHome) {
    pay.show = Math.round((pay.show * 1.15) / 100) * 100;
    pay.win = Math.round((pay.win * 1.15) / 100) * 100;
  }
  // A grudge match sells, and the promotion pays for it.
  const grudge = grudgeBonus(w, f, o, pay.show, pay.win);
  if (grudge) pay.show += grudge;
  if (k === "bmf") {
    // A BMF fight sells: it pays like a main event.
    pay.show = Math.round((pay.show * 1.5) / 1000) * 1000;
    pay.win = Math.round((pay.win * 1.5) / 1000) * 1000;
  }
  // A short-notice save earlier: the next purse here says thank you.
  const owed = !shortNotice && !extra.stay && pay.show > 0 ? favourFrom(w, f.id, ev.promo) : null;
  const thanks = !!owed && !owed.paid;
  if (thanks) {
    pay.show = Math.round((pay.show * (1 + THANKS_PAY)) / 100) * 100;
    pay.win = Math.round((pay.win * (1 + THANKS_PAY)) / 100) * 100;
    owed!.paid = true;
  }
  const days = ev.day - w.day;
  // A new opponent on short notice who can't make the weight in time: their camp asks for a catchweight as the price of taking the fight.
  if (extra.stay && !extra.limit && bd === f.div && p.tier !== "amateur" && days >= 1) {
    const lim = classLimit(ev.promo, bd);
    const theirs = cutCheck(o, lim, days);
    if (theirs.risk === "hard" || theirs.risk === "too much") {
      extra = { ...extra, limit: lim + CATCH_LB(lim) };
      bout.limit = extra.limit;
      bout.campCatch = true;
    }
  }
  // Short notice can't wait: two days to answer with a week or more to go, a day inside a week, the same day at the end.
  const expires = shortNotice ? w.day + (days >= 8 ? 2 : days >= 4 ? 1 : 0) : Math.min(ev.day - 10, w.day + 5);
  const offer: FightOffer = {
    id: nextId(w, "fo"),
    fighter: f.id,
    promo: ev.promo,
    opp: o.id,
    ev: ev.id,
    day: ev.day,
    div: bd,
    rounds: bout.rounds,
    kind: bout.kind,
    show: pay.show,
    win: pay.win,
    shortNotice,
    made: w.day,
    expires,
    status: "open",
    notice: shortNotice ? days : undefined,
    limit: extra.limit,
    debut: extra.debut,
    stay: extra.stay,
    replaced: extra.replaced,
    rescue: extra.rescue,
    home: atHome ? extra.home ?? "main" : undefined,
    rankedDebut,
    thanks: thanks || undefined,
  };
  bout.pending = offer.id;
  w.career.fightOffers.push(offer);
  const you = f.ctrl && w.career.mode === "manager" ? fullName(f) : "you";
  const rec = `${o.rec.w}-${o.rec.l}${o.rec.d ? `-${o.rec.d}` : ""}`;
  const purse = pay.show ? `Purse: ${money(pay.show)} to show${pay.win ? ` and ${money(pay.win)} to win` : ""}${thanks ? ", with a thank-you for the short-notice save" : ""}.` : "Amateur bout: no purse.";
  const out = extra.replaced ? w.fighters[extra.replaced] : undefined;
  if (shortNotice) {
    const limit = extra.limit ?? classLimit(ev.promo, d);
    const weight = extra.limit ? `at a ${limit} lb catchweight` : d !== f.div ? `up at ${DIVISIONS[d].name.toLowerCase()} (${limit} lb)` : `at ${DIVISIONS[d].name.toLowerCase()} (${limit} lb)`;
    const cut = cutCheck(f, limit, days);
    const when = days <= 1 ? "tomorrow" : `in ${plural(days, "day")}`;
    const big = p.tier === "major" || p.tier === "league";
    const why = extra.stay
      ? bout.campCatch
        ? `Your opponent is out. ${o.surname}'s camp will take it, but not at ${classLimit(ev.promo, d)} lb in ${plural(days, "day")}: they ask for ${limit} lb. Take it at the catchweight, or the fight is off.`
        : "Your opponent is out; the promotion found a new one."
      : extra.rescue
      ? `${extra.rescue}, and the card needs a main event. ${The(p.id)} asks its champion to save it: a title defence, top of the bill.`
      : extra.debut
      ? `${The(p.id)} needs a name with a record like yours, and your deal lets them call.`
      : d !== f.div
      ? `Up at ${limit} lb there's no weight to cut, which is why they can call this late.`
      : extra.limit
      ? `You couldn't make ${classLimit(ev.promo, d)} lb in ${plural(days, "day")}, so they agreed a catchweight.`
      : "You're in the division, healthy, and you said you'd take calls.";
    const facts: Fact[] = [
      { k: "Notice", v: `${days} day${days === 1 ? "" : "s"} to fight night`, tone: days <= 3 ? "bad" : days <= 7 ? "warn" : undefined },
      { k: "Opponent", v: `${fullName(o)} (${rec}), ${rankLabel(w, o) || "unranked"}` },
      { k: "Weight", v: extra.limit ? `${limit} lb catchweight` : `${DIVISIONS[d].name}, ${limit} lb${d !== f.div ? " (a division up)" : ""}`, tone: d !== f.div && !extra.limit ? "warn" : undefined },
      // Up a division there's no cut, and somebody bigger: how much, before the answer.
      ...(d !== f.div && !extra.limit ? [{ k: "Walking weights", v: `${f.surname} ${Math.round(f.walk)} lb, ${o.surname} ${Math.round(o.walk)} lb`, tone: o.walk - f.walk >= 10 ? ("warn" as const) : undefined }] : []),
      { k: "The cut", v: cut.lb > 0 ? `${cut.lb} lb from ${f.walk}: ${CUT_TEXT[cut.risk]}` : "None", tone: cut.risk === "hard" ? "warn" : cut.risk === "too much" ? "bad" : undefined },
      { k: "Why you", v: why },
      { k: "Purse", v: pay.show ? (pay.win ? `${money(pay.show)} + ${money(pay.win)} to win` : `${money(pay.show)}, win or lose`) : "No purse" },
      ...(extra.debut ? [{ k: "Deal", v: `One fight; the ${p.short} contract is talked over after it`, tone: "warn" as const }] : []),
      ...(extra.rescue ? [{ k: "If you say no", v: "The belt is safe: it's a favour they're asking, not a defence you owe", tone: "good" as const }] : []),
      { k: "Answer by", v: days <= 3 ? "Today" : fmtDate(expires) },
    ];
    notify(w, {
      kind: "offer",
      fighter: f.id,
      ref: offer.id,
      from: `${p.short} matchmaker`,
      subject: extra.stay
        ? `New opponent: ${fullName(o)}, ${days} day${days === 1 ? "" : "s"} out`
        : extra.rescue
          ? `Save ${ev.name}? Defend the belt ${when}`
          : `Short notice: ${fullName(o)} ${when}${bout.kind === "title" || bout.kind === "interim" ? " (title)" : ""}`,
      body: extra.stay
        ? `${out ? `${fullName(out)} is out of the fight. ` : ""}${The(p.id)} has ${fullName(o)} (${rec}) ready to step in on ${noticeText(days)}: same date, same card, ${weight}. Take the new opponent, or the fight is off${days <= 7 && big ? " (in fight week the promotion still pays your show money)" : ""}.`
        : `${out ? `${fullName(out)} has pulled out of ${ev.name}. ` : extra.rescue ? `${extra.rescue}, and ${ev.name} needs a main event. ` : ""}${The(p.id)} wants ${you} ${extra.rescue ? "to defend the belt at the top of the card, " : extra.debut ? (extra.debut === "ufc" && f.tags?.includes("ufc-alum") ? "back on its card, " : "on its card for the first time, ") : ""}against ${fullName(o)} (${rec}) ${when}, ${fmtDate(ev.day)} in ${ev.city}, ${weight}. ${plural(bout.rounds, "round")}. ${purse} ${days <= 3 ? "They need an answer today." : `Answer by ${fmtDate(expires)}.`} The camp is ${days} day${days === 1 ? "" : "s"}; the weight, from ${f.walk} lb, is ${CUT_TEXT[cut.risk]}.${extra.debut ? ` It's a one-fight deal: win, and the full ${p.short} contract is talked over after the fight; lose, and it depends on how it went.` : ""}`,
      needs: true,
      actions: [
        { id: "accept", label: extra.stay ? "Take the new opponent" : "Take the fight", primary: true },
        { id: "decline", label: extra.stay ? "Call it off" : "Turn it down", danger: true },
      ],
      facts,
    });
    return offer;
  }
  const bdName = DIVISIONS[bd].name.toLowerCase();
  const defenceNo = (currentReign(w, ev.promo, bd, f.id)?.defenses ?? 0) + 1;
  const titleText =
    bout.stake === "unify"
      ? "a title unification"
      : bd !== f.div && ps.champs[bd] === o.id && ps.champs[f.div] === f.id
        ? `a champion-versus-champion fight for the ${bdName} title`
        : ps.champs[bd] === f.id
          ? `the ${nth(defenceNo)} defence of the ${bdName} title`
          : `a shot at the ${bdName} title`;
  const kindText = bout.kind === "bmf" ? (bout.stake === "bmf-defence" ? "a BMF title defence" : "a fight for the BMF title, five rounds") : bout.kind === "title" ? titleText : bout.kind === "vacant" ? "a fight for the vacant title" : bout.kind === "interim" ? (bout.stake === "interim-defence" ? "an interim title defence" : "an interim title fight") : bout.kind === "tryout" ? "a Contender Series fight" : "a fight";
  // A first fight against the ranked, or a fight at the other weight where the fighter is ranked too.
  const facts: Fact[] = [];
  let extraText = "";
  if (atHome) {
    const own = ev.country === f.country;
    extraText += ` It's the main event, ${own ? `at home in ${ev.city}` : `as close to home as ${the(p.id)} goes`}, and the purse is up 15% for it.`;
    facts.push({ k: "Main event", v: `${own ? "At home: " : ""}${ev.venue}, ${ev.city}`, tone: "good" });
    if (extra.home === "contender") {
      const who = w.career.mode === "manager" ? f.surname : "You";
      const are = w.career.mode === "manager" ? "is" : "are";
      extraText += ` ${who} ${are} next for the belt, and the belt isn't on this card. Headline at home and the title shot is at risk; turn it down and nothing changes: the shot is still there.`;
      facts.push({ k: "The title shot", v: "Lose here and it's gone. Saying no costs nothing", tone: "warn" });
    }
  }
  if (rankedDebut && f.moved && f.moved.promo === ev.promo) {
    // The first fight at a new weight, matched by the standing brought along.
    const at = DIVISIONS[bd].name.toLowerCase();
    const ro = rankLabel(w, o);
    const place = ro === "C" ? "the champion" : ro === "IC" ? "the interim champion" : ro ? `the ${ro}` : "";
    const named = f.moved.opp && f.moved.opp !== o.id ? w.fighters[f.moved.opp] : undefined;
    if (named) extraText += ` ${named.surname}, the name agreed with the move, isn't free for this card.`;
    const them = f.ctrl && w.career.mode === "fighter" ? "you" : f.surname;
    const mine = bd === f.div ? rankLabel(w, f) : "";
    // A champion's name is ranked on arrival; anybody else goes in with the first win; for the belt, the belt says it all.
    const prize = isBeltFight(bout) ? "Win it and the belt there is yours." : mine ? `The rankings took ${them} in at ${mine} on the name: this is the fight to earn it.` : `Win it and the rankings at ${at} take ${them} in at that level.`;
    extraText += ` The first fight at ${at}, matched on the standing brought along (${rankedDebut}): ${place ? `${place} there` : "an unranked opponent"}. ${prize}`;
    facts.push({ k: "First at the weight", v: place ? `Against ${place} at ${at}` : `Against an unranked opponent at ${at}`, tone: ro ? "good" : undefined }, { k: "Matched by", v: rankedDebut });
  } else if (rankedDebut) {
    extraText += ` A ranked opponent first time out (${rankLabel(w, o) || "ranked"}). What earned it: ${rankedDebut}.`;
    facts.push({ k: "Debut", v: `Against the ${rankLabel(w, o) || "ranked"} at ${DIVISIONS[bd].name.toLowerCase()}`, tone: "good" }, { k: "Earned by", v: rankedDebut });
  }
  if (bd !== f.div) {
    const there = rankIn(w, f, ev.promo, bd);
    const up = DIVISIONS[bd].limit > DIVISIONS[f.div].limit;
    extraText += ` It's at ${DIVISIONS[bd].name.toLowerCase()} (${classLimit(ev.promo, bd)} lb), a division ${up ? "up" : "down"}${there ? `, where you're ranked #${there}` : ""}.`;
    facts.push({ k: "Weight", v: `${DIVISIONS[bd].name}, ${classLimit(ev.promo, bd)} lb (a division ${up ? "up" : "down"})`, tone: up ? undefined : "warn" });
    if (there) facts.push({ k: "Your rank there", v: `#${there}`, tone: "good" });
  }
  notify(w, {
    kind: "offer",
    fighter: f.id,
    ref: offer.id,
    from: `${p.short} matchmaker`,
    subject: `${p.short} offer: ${fullName(o)}${stakeFor(w, bout, f.id) ? ` (${stakeFor(w, bout, f.id)!.toLowerCase()}${atHome ? (ev.country === f.country ? ", at home" : ", near home") : ""})` : atHome ? ` (main event ${ev.country === f.country ? "at" : "near"} home)` : rankedDebut && f.moved ? ` (first at ${DIVISIONS[bd].name.toLowerCase()})` : rankedDebut ? " (ranked debut)" : bd !== f.div ? ` (at ${DIVISIONS[bd].name.toLowerCase()})` : ""}`,
    body: `${The(p.id)} offers ${you} ${kindText} against ${fullName(o)} (${rec}) at ${ev.name} on ${fmtDate(ev.day)} in ${ev.city}. ${plural(bout.rounds, "round")}. ${purse}${grudge ? ` The bad blood sells: ${money(grudge)} of that is for the grudge.` : ""}${extraText}`,
    needs: true,
    actions: [
      { id: "accept", label: "Accept", primary: true },
      { id: "decline", label: "Decline", danger: true },
    ],
    facts: facts.length ? facts : undefined,
  });
  return offer;
}

/** The matchmaker calls one of the player's fighters to fill a spot. True if the call was made. */
function callPlayer(w: World, rng: Rng, ev: MMAEvent, b: Bout, outId: string, stay: Fighter, days: number): boolean {
  const c: Call | null = findCall(w, ev, b, stay, days);
  if (!c || !rng.chance(c.chance)) return false;
  if (b.a === outId) b.a = c.f.id;
  else b.b = c.f.id;
  b.replaced = outId;
  b.sub = c.f.id;
  b.notice = days;
  b.shortNotice = true;
  b.limit = c.limit;
  c.f.booked = b.id;
  refreshBelt(w, b);
  setOdds(w, b);
  const fc = w.career.fc[c.f.id];
  if (fc) fc.lastCall = w.day;
  offerFight(w, rng, ev, c.f, stay, b.kind, true, b, { notice: days, limit: c.limit, debut: c.debut, replaced: outId });
  return true;
}

/**
 * A fighter is out of a booked fight. The matchmaker rings round (the player's
 * fighters who said they'd take short notice first, if they fit), then looks
 * for someone on the roster; with no one, the fight is off. When the player's
 * own opponent drops out, the new name is the player's call.
 */
export function withdraw(w: World, rng: Rng, b: Bout, outId: string, why: string, opts: { quiet?: boolean } = {}): void {
  const ev = w.events[b.ev];
  const out = w.fighters[outId];
  const stayId = b.a === outId ? b.b : b.a;
  const stay = w.fighters[stayId];
  if (out.booked === b.id) out.booked = null;
  if (out.ctrl) dropFight(w, b.id, outId, "Out of the fight");
  if (!ev || ev.status === "done") return;
  const days = ev.day - w.day;
  const p = PROMOTIONS[ev.promo];
  const big = p.tier === "major" || p.tier === "league";
  const titleFight = b.kind === "title" || b.kind === "interim" || b.kind === "vacant";
  const champOut = titleFight && w.promos[ev.promo].champs[b.div] === outId;
  // The main event: if it can't be saved, the card needs a new one.
  const wasMain = b.order === 0 && !b.rtu && !b.am && !b.gp && !ev.bouts.some((id) => w.bouts[id]?.status === "done");
  // A Road to UFC fight, or an amateur championship's: the bracket's next alternate steps in;
  // with none, the other fighter goes through.
  if (b.rtu || b.am || b.gp) {
    const alt = days >= 3 || (b.am && days >= 1) ? (b.rtu ? rtuReplacement(w, b, outId) : b.gp ? gpReplacement(w, b, outId) : champReplacement(w, b, outId)) : null;
    if (alt) {
      if (b.a === outId) b.a = alt.id;
      else b.b = alt.id;
      b.replaced = outId;
      b.sub = alt.id;
      b.notice = days;
      b.shortNotice = true;
      alt.booked = b.id;
      setOdds(w, b);
      if (stay.ctrl) {
        offerFight(w, rng, ev, stay, alt, b.kind, true, b, { notice: days, stay: true, replaced: outId });
        return;
      }
      if (!opts.quiet) addNews(w, { kind: "booking", promo: ev.promo, fighters: [outId, alt.id, stayId], text: `${fullName(out)} is out of ${ev.name} (${why}). The alternate, ${fullName(alt)}, steps in against ${fullName(stay)}.` });
      orderCard(w, ev);
      return;
    }
    b.replaced = outId;
    cancelBout(w, b, `${fullName(out)} withdrew (${why})`);
    if (stay.ctrl) callOff(w, b, stay, `${fullName(out)} has withdrawn (${why}) and no alternate could step in: you go through to the next round.`, days);
    return;
  }
  // The phone rings for one of the player's fighters.
  if (!stay.ctrl && !champOut && callPlayer(w, rng, ev, b, outId, stay, days)) {
    if (!opts.quiet && (big || p.tier === "regional")) addNews(w, { kind: "booking", promo: ev.promo, fighters: [outId], text: `${fullName(out)} is out of ${ev.name} (${why}).` });
    return;
  }
  // Champions don't step in on short notice (and can't fight for an interim belt).
  const ps = w.promos[ev.promo];
  // Nor, for a belt, does someone just stopped.
  const free = (x: Fighter) => x.id !== stayId && x.id !== outId && !x.ctrl && x.id !== ps.champs[x.div] && x.id !== ps.interim[x.div] && readyFor(w, x, ev, { shortNotice: true }) && !(titleFight && offLoss(w, x) === "finish");
  // From the division (if the cut can be made in the days left), and inside two
  // weeks from the division below: a lighter man stepping up has no cut to make.
  const limit = boutLimit(b);
  const below = neighbourDivisions(b.div).down;
  const pool = [
    ...rosterOf(w, ev.promo, b.div).filter((x) => free(x) && cutCheck(x, limit, Math.max(1, days)).risk !== "too much"),
    ...(below && days <= 14 && !titleFight ? rosterOf(w, ev.promo, below).filter((x) => free(x) && x.walk <= limit + 2) : []),
  ];
  // Who says yes on short notice: the fighters with more to gain than to lose.
  // Those rated well above the opponent mostly pass, so replacements are usually underdogs.
  const level = bookedAt(stay, p.tier);
  const willing = pool.filter((x) => bookedAt(x, p.tier) <= level - 35 || rng.chance(0.1));
  // Nobody on the roster: the UFC rings a Contender Series alumnus from the regional scene,
  // the way many real short-notice debuts come about.
  const sub = (days >= 2 ? bestOpponent(w, rng, stay, willing, ev.promo, new Set()) : null) ?? (ev.promo === "ufc" && !titleFight && days >= 2 ? dwcsAlum(w, rng, stay, b, ev, days) : null);
  // A main event needs a name to sell it: inside three weeks, a ranked replacement or none, and the
  // later the call, the likelier nobody worth headlining will take five rounds on it.
  const headliner = wasMain && !!p.rankSize && (titleFight || days < 21);
  const takes = !headliner || rng.chance(clamp(0.2 + days / 30, 0.3, 0.9));
  if (sub && takes && ((!titleFight && !headliner) || rankOf(w, sub) !== null)) {
    if (b.a === outId) b.a = sub.id;
    else b.b = sub.id;
    b.replaced = outId;
    b.sub = sub.id;
    b.notice = days;
    b.shortNotice = true;
    b.limit = undefined;
    sub.booked = b.id;
    setOdds(w, b);
    if (champOut) b.kind = "interim";
    // With a belt holder out, it's for something else: no unification, or no interim title.
    refreshBelt(w, b);
    if (stay.ctrl) {
      // The player's opponent changed: take the new name, or the fight is off.
      offerFight(w, rng, ev, stay, sub, b.kind, true, b, { notice: days, stay: true, replaced: outId });
      return;
    }
    if (!opts.quiet) addNews(w, { kind: "booking", promo: ev.promo, fighters: [outId, sub.id, stayId], text: `${fullName(out)} is out of ${ev.name} (${why}). ${fullName(sub)} steps in on ${noticeText(days)}${sub.div !== b.div ? `, up from ${DIVISIONS[sub.div].name.toLowerCase()},` : ""} against ${fullName(stay)}.` });
    // A main event that lost a name, on a card with no belt at the top now: the champion's phone may ring all the same.
    if (wasMain && big && b.kind !== "title") askChampion(w, rng, ev, b, days, `${fullName(out)} is out of the main event`, !!opts.quiet);
    orderCard(w, ev);
    return;
  }
  cancelBout(w, b, `${fullName(out)} withdrew (${why})`);
  if (!opts.quiet && p.tier !== "amateur") {
    addNews(w, { kind: "booking", promo: ev.promo, fighters: [outId, stayId], text: `${fullName(out)} vs. ${fullName(stay)} is off ${ev.name}: ${fullName(out)} withdrew (${why}).` });
  }
  if (stay.ctrl) callOff(w, b, stay, `${fullName(out)} has withdrawn (${why}) and there was no replacement in time.`, days);
  if (wasMain && big && days >= 1) mainFell(w, rng, ev, b, titleFight, days, !!opts.quiet);
}

/**
 * The main event is off and nobody could replace a fighter. The player's champion, fit and with
 * nothing booked, may be asked to save the card with the belt on the line, the likelier the busier
 * the plan for the reign. Now and then, for a title fight, another champion does the same; it has
 * happened only a handful of times. Otherwise the co-main event moves up to headline, five rounds,
 * and once in a while, with the champion at that weight out a long time and two top-five fighters
 * in it, it is made for an interim title to give the card a belt.
 */
function mainFell(w: World, rng: Rng, ev: MMAEvent, gone: Bout, title: boolean, days: number, quiet: boolean): void {
  const p = PROMOTIONS[ev.promo];
  const ps = w.promos[ev.promo];
  const was = `${fullName(w.fighters[gone.a])} vs. ${fullName(w.fighters[gone.b])}`;
  if (askChampion(w, rng, ev, gone, days, `${was} is off`, quiet)) return;
  if (title && p.rankSize && days >= 5 && rng.chance(0.08) && champRescue(w, rng, ev, gone, days, `${was} is off`, quiet, false)) return;
  const next = ev.bouts.map((id) => w.bouts[id]).find((x) => x && x.status === "booked" && !x.pending && !x.rtu && x.id !== gone.id);
  if (!next) return;
  next.headline = true;
  const fa = w.fighters[next.a];
  const fb = w.fighters[next.b];
  const d = next.div;
  const champ = ps.champs[d] ? w.fighters[ps.champs[d]!] : null;
  const ra = rankOf(w, fa);
  const rb = rankOf(w, fb);
  const top5 = (r: number | null) => r !== null && r > 0 && r <= 6;
  // The champion out injured or unbooked well into the new year: the belt can't wait on them.
  const cb = champ?.booked ? w.bouts[champ.booked] : null;
  const away = !!champ && (champ.status !== "active" || availableFrom(champ) - ev.day > 60 || (!cb && daysSinceFight(w, champ) + (ev.day - w.day) > 210));
  let interim = false;
  if (
    p.rankSize && (next.kind === "regular" || next.kind === "eliminator") && champ && away && top5(ra) && top5(rb) && offLoss(w, fa) !== "finish" && offLoss(w, fb) !== "finish" &&
    !ps.interim[d] && !beltBooked(w, ev.promo, d, "interim") && !beltBooked(w, ev.promo, d, "title") && rng.chance(0.6)
  ) {
    next.kind = "interim";
    next.stake = stakeOf(w, next);
    interim = true;
  }
  orderCard(w, ev);
  setOdds(w, next);
  const div = DIVISIONS[d].name.toLowerCase();
  if (!quiet) addNews(w, { kind: "booking", promo: ev.promo, ev: ev.id, fighters: [fa.id, fb.id], big: true, text: `With ${was} off, ${fullName(fa)} vs. ${fullName(fb)} moves up to headline ${ev.name}${interim ? `, now for the interim ${div} title` : ""}: five rounds.` });
  for (const [f, o, side] of [[fa, fb, "a"], [fb, fa, "b"]] as const) {
    if (!f.ctrl) continue;
    const pu = next.purses?.[side];
    if (pu) {
      pu.show = Math.round((pu.show * 1.15) / 100) * 100;
      pu.win = Math.round((pu.win * 1.15) / 100) * 100;
    }
    notify(w, {
      kind: "camp",
      fighter: f.id,
      from: `${p.short} matchmaker`,
      subject: interim ? "The main event, for an interim belt" : "You're the main event now",
      body: `${was} is off ${ev.name}. Your fight with ${fullName(o)} moves to the top of the card: five rounds${interim ? `, and with the champion out, ${the(p.id)} puts the interim ${div} title on it` : ""}. The purse goes up 15%.`,
      facts: [
        { k: "Event", v: `${ev.name}, ${fmtDate(ev.day)}` },
        { k: "Rounds", v: "Five" },
        ...(interim ? [{ k: "At stake", v: `Interim ${DIVISIONS[d].name} title`, tone: "good" as const }] : []),
        { k: "Days to go", v: `${days}` },
      ],
    });
  }
}

/**
 * The player's champion is asked to save the card: with a defence on it at short notice, if nothing
 * is booked, or by bringing a booked one forward (career/rescue.ts). True if a title fight is now
 * on the card, waiting for the answer; a fight that may be brought forward leaves the card as it is
 * until the champion says yes.
 */
function askChampion(w: World, rng: Rng, ev: MMAEvent, gone: Bout, days: number, why: string, quiet: boolean): boolean {
  if (!PROMOTIONS[ev.promo].rankSize || days < 5) return false;
  if (champRescue(w, rng, ev, gone, days, why, quiet, true)) return true;
  askMoveUp(w, rng, ev, gone, days, why, (c) => saveOdds(w, c, ev), (c) => restFor(w, c));
  return false;
}

/** The chance the player's champion is asked, by the plan, the size of the card and how they get on with the matchmaker. */
function saveOdds(w: World, c: Fighter, ev: MMAEvent): number {
  const plan = reignPlan(w, c);
  return ((plan && SAVE_CALL[plan]) ?? 0.5) * (ev.kind === "numbered" ? 1 : 0.6) * callFactor(rapport(w, c.id, ev.promo));
}

/** The days since the last fight a champion needs before one at short notice. */
function restFor(w: World, c: Fighter): number {
  const plan = c.ctrl ? reignPlan(w, c) : undefined;
  return (plan && SAVE_REST[plan]) ?? 70;
}

/**
 * How likely the matchmaker is to ask the player's champion to save a card, by the plan for the
 * reign (career/reign.ts): the one who wants to fight all the time gets the first call, the one who
 * keeps to two a year rarely hears about it.
 */
const SAVE_CALL: Partial<Record<ReignPlan, number>> = { safe: 0.4, steady: 0.75, max: 1, big: 0.35 };
/** Days a champion asked to save a card has had since the last fight, by the same plan. */
const SAVE_REST: Partial<Record<ReignPlan, number>> = { steady: 56, max: 42 };

/**
 * A champion, fit, rested and able to make the weight, against a ranked contender at that weight.
 * `mine`: the player's champions, at any weight but a title fight's that just fell; else the world's.
 */
function champRescue(w: World, rng: Rng, ev: MMAEvent, gone: Bout, days: number, why: string, quiet: boolean, mine: boolean): boolean {
  const ps = w.promos[ev.promo];
  const p = PROMOTIONS[ev.promo];
  const belt = gone.kind === "title" || gone.kind === "vacant" || gone.kind === "interim";
  const picks: { c: Fighter; o: Fighter; d: DivisionId }[] = [];
  for (const d of Object.keys(ps.champs) as DivisionId[]) {
    const id = ps.champs[d];
    if (!id || (d === gone.div && (belt || !mine))) continue;
    const c = w.fighters[id];
    if (!c || !!c.ctrl !== mine || c.promo !== ev.promo || c.div !== d || !readyFor(w, c, ev, { shortNotice: true })) continue;
    if (c.injury && c.injury.until > w.day) continue;
    const since = daysSinceFight(w, c) + (ev.day - w.day);
    if (since < restFor(w, c)) continue;
    if (mine) {
      // A defence due on the next title card anyway, an offer to answer, a Grand Prix: no call on top.
      if (w.career.fightOffers.some((x) => x.fighter === c.id && x.status === "open")) continue;
      if (!rng.chance(clamp(saveOdds(w, c, ev), 0.02, 0.95))) continue;
    }
    const lim = classLimit(ev.promo, d);
    if (cutCheck(c, lim, days).risk === "too much") continue;
    const pool = rosterOf(w, ev.promo, d)
      .filter((x) => x.id !== c.id && x.id !== ps.interim[d] && !x.ctrl && !teammates(x, c) && readyFor(w, x, ev, { shortNotice: true }))
      .filter((x) => {
        const r = rankOf(w, x);
        return r !== null && r > 0 && r <= 8 && cutCheck(x, lim, days).risk !== "too much";
      })
      .sort((x, y) => (rankOf(w, x) ?? 99) - (rankOf(w, y) ?? 99));
    if (pool.length) picks.push({ c, o: pool[0], d });
  }
  if (!picks.length) return false;
  const { c, o, d } = picks[rng.int(0, picks.length - 1)];
  const div = DIVISIONS[d].name.toLowerCase();
  if (c.ctrl) {
    const off = offerFight(w, rng, ev, c, o, "title", true, undefined, { notice: days, rescue: why });
    if (!off) return false;
    const fc = w.career.fc[c.id];
    if (fc) fc.lastCall = w.day;
    const nb = Object.values(w.bouts).find((x) => x.pending === off.id);
    if (nb) nb.headline = true;
    orderCard(w, ev);
    return true;
  }
  const nb = makeBout(w, ev, c, o, "title", { shortNotice: true, div: d, why: "A champion saves the card" });
  nb.headline = true;
  nb.notice = days;
  if (ps.contender[d] === o.id) ps.contender[d] = null;
  orderCard(w, ev);
  if (!quiet) addNews(w, { kind: "booking", promo: ev.promo, ev: ev.id, fighters: [c.id, o.id], big: true, text: `${fullName(c)} saves ${ev.name}. ${why}, so the ${p.short} ${div} champion steps in on ${noticeText(days)} to defend the belt against ${fullName(o)} in the main event.` });
  return true;
}

/** A Contender Series alumnus at the weight, fit, free and credible against the opponent: signed on the spot. */
function dwcsAlum(w: World, rng: Rng, stay: Fighter, b: Bout, ev: MMAEvent, days: number): Fighter | null {
  const o = ovrNow(stay);
  let best: Fighter | null = null;
  for (const x of Object.values(w.fighters)) {
    if (!x.tags?.includes("dwcs-alum") || x.ctrl || x.status !== "active" || x.booked || x.div !== b.div) continue;
    if (!x.promo || (PROMOTIONS[x.promo].tier !== "regional" && PROMOTIONS[x.promo].tier !== "local")) continue;
    if (availableFrom(x) > ev.day - 3 || Math.abs(ovrNow(x) - o) > 8) continue;
    if (cutCheck(x, boutLimit(b), Math.max(1, days)).risk === "too much") continue;
    if (!best || ovrNow(x) > ovrNow(best)) best = x;
  }
  if (!best) return null;
  signTo(w, best, "ufc", rng);
  best.contract = contractFor("ufc", best, w.day, rng, { rank: null, fights: 4 });
  return best;
}

/** The player's fight is off: the camp ends, and in fight week the big promotions still pay the show money. */
export function callOff(w: World, b: Bout, f: Fighter, why: string, days: number): void {
  const ev = w.events[b.ev];
  const p = PROMOTIONS[b.promo];
  const paid = days <= 7 && (p.tier === "major" || p.tier === "league") ? payShowOnly(w, f, b, `${ev?.name ?? "the event"}, the fight fell through`) : 0;
  notify(w, {
    kind: "camp",
    fighter: f.id,
    from: `${p.short} matchmaker`,
    subject: "The fight is off",
    body: `${why} The camp is over; the matchmaker will be in touch about the next date.${paid ? ` ${The(p.id)} pays the show money all the same: ${money(paid)}.` : ""}`,
    facts: [
      { k: "Event", v: `${ev?.name ?? "The card"}, ${fmtDate(b.day)}` },
      { k: "Days out", v: `${days}` },
      { k: "Show money", v: paid ? `${money(paid)} paid` : days <= 7 ? "Not paid at this level" : "Not paid outside fight week", tone: paid ? "good" : undefined },
    ],
  });
  const fc = w.career.fc[f.id];
  if (fc) fc.camp = null;
  if (f.booked === b.id) f.booked = null;
}

/** Camp injuries for the AI: about one booked fight in ten falls through. */
export function campInjuries(w: World, rng: Rng): void {
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (ev.day - w.day > 70) break;
    if (ev.status !== "booked" || ev.day <= w.day) continue;
    for (const bid of [...ev.bouts]) {
      const b = w.bouts[bid];
      if (!b || b.status !== "booked" || b.pending) continue;
      for (const fid of [b.a, b.b]) {
        const f = w.fighters[fid];
        if (!f || f.ctrl) continue;
        const p = 0.0023 * (f.hid.injuryProne / 9);
        if (rng.chance(p)) {
          // The same injuries the player's fighters get, as long as they really take.
          f.injury = makeInjury(rng, trainingInjury(rng, new Set()), w.day, "training");
          if (f.injury.until > b.day - 3) {
            withdraw(w, rng, b, fid, lowerStart(f.injury.name));
            break;
          }
        }
      }
    }
  }
}

/** Gaps on a card (after cancellations) are filled up to a week before. */
export function fillGaps(w: World, rng: Rng): void {
  withOvrMemo(() => fillGapsNow(w, rng));
}

function fillGapsNow(w: World, rng: Rng): void {
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (ev.status !== "booked") continue;
    const days = ev.day - w.day;
    if (days < 7) continue;
    if (days > MAX_LEAD) break;
    if (days > leadOf(ev)) continue;
    if (ev.promo === "dwcs" || ev.promo === "rtu" || CHAMP_PROMOS.has(ev.promo)) continue;
    const size = cardSizeOf(ev);
    const live = ev.bouts.filter((b) => w.bouts[b].status !== "cancelled").length;
    if (live < size - (ev.series ? 0 : 1) && rng.chance(0.35)) {
      fillCard(w, rng, ev, size);
      orderCard(w, ev);
    }
  }
}

export { DEFENCE_GAP, DIVISIONS };

// A main-card spot won on a short-notice call puts the card in order again (career/snasks.ts).
setOrderCard(orderCard);
