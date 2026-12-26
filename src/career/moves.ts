// Moving camps and moving weight. Elite rooms pick who they take, moving
// costs money and a few weeks of settling in; a new weight class changes the
// cut, the strength of the opposition and the rankings.

import { clamp, heightText, lowerStart, money, plural, withA } from "../core/util";
import type { Rng } from "../core/rng";
import { ageAt, fmtDate, ymd } from "../core/time";
import { akin, countryOf, REGIONS } from "../data/countries";
import { DIVISIONS, ladderOf, neighbourDivisions, typicalWalk, type DivisionId } from "../data/divisions";
import { PROMOTIONS, type PromoId, the, The } from "../data/promotions";
import { ovrOf, type AttrKey } from "../model/attributes";
import type { Fighter, Gym, MMAEvent, World } from "../model/types";
import { boutLimit } from "./shortnotice";
import { DRAG, frameFit, heavyEffects, payFrame, shortFor, sizeAt, TOO_SHORT, walkRange as bodyWalkRange } from "../data/body";
import { addNews, beltsOf, coachOf, fullName, gymMembers, gymPlace, isChampion, isControlled, isInterim, offeredFight, rankIn, rankOf, rosterOf, touch, withRng, touchRoster } from "../world/core";
import { currentReign } from "../world/belts";
import { vacate, vacateOne } from "../world/titles";
import { keepBelt } from "./superfight";
import { activityScore, updateRankings } from "../world/rankings";
import { firstFacts, firstFight, firstLine, offerFirst, placeThere, type FirstFight } from "./firstfight";
import { notify } from "./inbox";
import { ledger } from "./money";
import { declineFight } from "./offers";
import { adjustRapport, rapport } from "./promoter";
import { moveStep, standingText, stepBand, stepText } from "./standing";
import { staffNum } from "./staff";
import { moraleShift } from "./trust";
import { cantPay } from "./bank";
import { youOr } from "./clientwords";

export function gymQuality(g: Gym): number {
  const c = g.coaches;
  return Math.round((c.head * 1.3 + c.striking + c.grappling + c.wrestling + c.sc * 0.8 + g.facilities * 0.9) / 6);
}

export function gymFee(g: Gym): number {
  if (g.owner) return 0;
  return g.rep >= 80 ? 15 : g.rep >= 70 ? 12 : 10;
}

/**
 * The elite camps: the real rooms at the top (American Top Team, American Kickboxing Academy,
 * City Kickboxing, Kill Cliff and the rest). A fighter there rarely leaves: the manager doesn't
 * talk about other gyms, and the other elite camps don't take each other's fighters.
 */
export const ELITE_REP = 88;
export function isElite(g: Gym | undefined): boolean {
  return !!g && !!g.real && !g.owner && g.rep >= ELITE_REP && !isUfcPI(g);
}

/**
 * The UFC's Performance Institutes, in Las Vegas, Shanghai and Mexico City: one level the world
 * over, the best strength and conditioning there is, and a facility for the UFC's roster rather
 * than a team: open to every fighter under UFC contract, closed to everyone else, and no camp's rival.
 */
const UFC_PI = new Set(["gym-real-19", "gym-real-125", "gym-real-233"]);
export function isUfcPI(g: Gym | undefined): boolean {
  return !!g && UFC_PI.has(g.id);
}

/** How long a gym's no stands before it hears the fighter again. */
export const NO_STANDS = 180;
/** How long a gym the fighter walked out of holds it against them. */
const LEFT_STANDS = 730;

export interface GymOption {
  g: Gym;
  quality: number;
  members: number;
  best: Fighter | null;
  /** Belt holders training there, and fighters ranked in the UFC or the PFL. */
  champs: number;
  ranked: number;
  /** What the coaching is best at, and how good. */
  known: { what: string; v: number };
  chance: number;
  cost: number;
  why: string;
  /** What counts against the fighter there: said with a no. */
  doubts: string[];
  /** A no not long ago: the day the gym hears the fighter again. */
  wait?: number;
  /** A door that isn't open to the fighter at all (the UFC's institutes, for anyone not on its roster). */
  closed?: boolean;
  /** Fighters from the fighter's own country in the room. */
  home: number;
  /** Weeks of settling in after a move there. */
  settle: number;
}

/** The gym's best coaching, for picking a room: "Striking 83". */
export function gymStrength(g: Gym): { what: string; v: number } {
  const c = g.coaches;
  const list: [string, number][] = [["Striking", c.striking], ["Wrestling", c.wrestling], ["Grappling", c.grappling], ["Strength", c.sc]];
  const [what, v] = list.sort((a, b) => b[1] - a[1])[0];
  return { what, v };
}

/** Who a fighter trains with: the best of the room, the belt holders and the ranked first. */
export function trainingPartners(w: World, f: Fighter, n = 5): Fighter[] {
  return gymMembers(w, f.gym)
    .filter((x) => x.id !== f.id && x.status === "active")
    .sort((a, b) => Number(isChampion(w, b)) - Number(isChampion(w, a)) || ovrOf(b.attrs) - ovrOf(a.attrs))
    .slice(0, n);
}

/** A move's cost from where the fighter lives now: across the country, within the region, or across the world. */
export function moveCost(f: Fighter, g: Gym, from: string = f.country): number {
  if (g.country === from) return 1500;
  if (countryOf(g.country).region === countryOf(from).region) return 4000;
  return 9000;
}

/** The country a fighter lives in: the gym's (home, until a move abroad). */
export function livesIn(w: World, f: Fighter): string {
  return w.gyms[f.gym]?.country ?? f.country;
}

/** Fighters from the fighter's own country training at a gym. */
export function countrymen(w: World, f: Fighter, gymId: string): number {
  return gymMembers(w, gymId).filter((x) => x.id !== f.id && x.status === "active" && x.country === f.country).length;
}

/**
 * Weeks of settling in at a new gym, training at three quarters: four at home. Abroad it's a new
 * language, new food, a flat to find and the calls home at odd hours, and longer again on another
 * continent; fighters from home in the room, a shared language and youth make it quicker. A move
 * within the country the fighter already lives in is only a new room.
 */
export function settleWeeks(w: World, f: Fighter, g: Gym): number {
  if (g.country === f.country || g.country === livesIn(w, f)) return 4;
  const home = countryOf(f.country);
  const there = countryOf(g.country);
  let n = there.region === home.region ? 6 : 9;
  const from = countrymen(w, f, g.id);
  n -= from >= 3 ? 3 : from >= 1 ? 2 : 0;
  if (akin(there.code, home.code)) n -= 1;
  const age = ageAt(f.birth, w.day);
  if (age <= 23) n -= 1;
  else if (age >= 32) n += 1;
  return clamp(n, 4, 10);
}

/** Days until a gym feels like home (career/gymfit.ts): a year in the fighter's own country, longer abroad without people from home in the room. */
export function settleDays(w: World, f: Fighter, g: Gym | undefined): number {
  if (!g || g.country === f.country) return 365;
  if (countrymen(w, f, g.id) >= 2) return 400;
  return countryOf(g.country).region === countryOf(f.country).region ? 455 : 545;
}

/** The career's own gym, for this fighter: the fighter's own, or the agency's for a client. */
function ownFor(w: World, f: Fighter, g: Gym): boolean {
  return g.owner === f.id || (g.owner === "agency" && w.career.mode === "manager" && w.career.fighters.includes(f.id));
}

/**
 * Whether a gym takes the fighter. Most gyms take paying members; a good room chooses, and the
 * better the room the harder it is: the level, the stage, the rank, the name and the form against
 * the room's standard, and the youth and talent the coaches see in a session. Against it: a fighter
 * who has left gym after gym, a bad name in the room, a room already full at the weight, a champion
 * there the fighter would have to fight, or a gym the fighter walked out of. The elite camps don't
 * take each other's fighters at all, near enough, and no elite room is ever a sure thing.
 */
function gymAnswer(w: World, f: Fighter, g: Gym): { chance: number; why: string; doubts: string[]; wait?: number; closed?: boolean } {
  const fc = w.career.fc[f.id];
  const no = fc?.gymNo?.[g.id];
  if (no !== undefined && w.day - no < NO_STANDS) return { chance: 0, why: `Said no on ${fmtDate(no)}: they'll hear you again from ${fmtDate(no + NO_STANDS)}`, doubts: [], wait: no + NO_STANDS };
  if (isUfcPI(g)) return f.promo === "ufc" ? { chance: 0.95, why: "The UFC's own institute: open to its roster", doubts: [] } : { chance: 0, why: "The UFC's own institute: only for fighters under UFC contract", doubts: [], closed: true };
  if (g.rep < 66) return { chance: 0.95, why: "Open to new members", doubts: [] };
  const doubts: string[] = [];
  const o = ovrOf(f.attrs);
  const tier = f.promo ? PROMOTIONS[f.promo].tier : null;
  const big = f.promo === "ufc" || f.promo === "pfl" || f.promo === "one";
  const rank = big ? rankOf(w, f) : null;
  let pull = (o - 55) * 1.1 + (tier === "major" ? 10 : tier === "league" ? 7 : tier === "tryout" ? 4 : tier === "regional" ? 3 : 0);
  if (isChampion(w, f)) pull += big ? 14 : 6;
  else if (rank) pull += rank <= 5 ? 9 : 5;
  pull += Math.min(12, f.pop * 0.15);
  if (f.streak >= 3) pull += 4;
  else if (f.streak <= -2) {
    pull -= 6;
    doubts.push(`${-f.streak} losses in a row`);
  }
  // The young and gifted: the coaches see it in a session.
  if (ageAt(f.birth, w.day) <= 23) pull += clamp((f.hid.pot - 70) * 0.6, 0, 12);
  const hops = Object.values(fc?.gymLeft ?? {}).filter((d) => w.day - d < 1095).length;
  if (hops >= 2) {
    pull -= (hops - 1) * 8;
    doubts.push(`${hops} gyms left in three years`);
  }
  if (f.pers.professionalism <= 6) {
    pull -= 5;
    doubts.push("a name for missing sessions");
  }
  if (f.pers.temperament <= 5 || f.pers.controversy >= 16) {
    pull -= 4;
    doubts.push("a name for trouble in the room");
  }
  const bar = (g.rep - 64) * 1.25;
  if (pull < bar) doubts.unshift(isElite(g) ? "an elite room wants proven fighters" : "they want more of a record first");
  // A good room below the elite still takes the odd paying member with no record to speak of.
  const floor = isElite(g) ? 0.02 : clamp(0.5 - (g.rep - 66) * 0.025, 0.08, 0.5);
  let chance = clamp(0.5 + (pull - bar) / 18, floor, 0.97);
  // The room at the weight.
  const mates = gymMembers(w, g.id).filter((x) => x.id !== f.id && x.status === "active" && x.sex === f.sex && x.div === f.div);
  const champ = big ? mates.find((x) => x.promo === f.promo && isChampion(w, x)) : undefined;
  if (champ && rank !== null && rank <= 10) {
    chance *= 0.4;
    doubts.push(`${champ.surname} holds the belt at the weight, and they won't build a challenger in the champion's own room`);
  } else if (mates.length >= 4) {
    chance *= 0.75;
    doubts.push(`the room is full at ${DIVISIONS[f.div].name.toLowerCase()}`);
  }
  const left = fc?.gymLeft?.[g.id];
  if (left !== undefined && w.day - left < LEFT_STANDS) {
    chance *= isElite(g) ? 0.1 : 0.4;
    doubts.push(`${w.career.mode === "manager" ? f.surname : "you"} walked out on them in ${ymd(left).y}`);
  }
  const from = w.gyms[f.gym];
  if (isElite(from) && isElite(g) && from!.id !== g.id) {
    chance = Math.min(chance * 0.1, 0.04);
    doubts.unshift(`the elite camps don't take each other's fighters`);
  }
  chance = clamp(chance, 0.02, isElite(g) ? 0.9 : 0.95);
  const why = doubts.length ? doubts[0][0].toUpperCase() + doubts[0].slice(1) : chance >= 0.7 ? "Interested: your level fits the room" : "Interested, but they want to see more";
  return { chance, why, doubts };
}

export function gymOptions(w: World, f: Fighter): GymOption[] {
  return Object.values(w.gyms)
    .filter((g) => g.id !== f.gym && (!g.owner || ownFor(w, f, g)))
    .map((g) => {
      const own = ownFor(w, f, g);
      const members = gymMembers(w, g.id).filter((x) => x.status === "active");
      const best = members.slice().sort((a, b) => ovrOf(b.attrs) - ovrOf(a.attrs))[0] ?? null;
      const champs = members.filter((x) => isChampion(w, x)).length;
      const ranked = members.filter((x) => (x.promo === "ufc" || x.promo === "pfl" || x.promo === "one") && (rankOf(w, x) ?? 0) > 0).length;
      const a = own ? { chance: 1, why: g.owner === "agency" ? "Your agency's gym" : "Your own gym", doubts: [] as string[], wait: undefined, closed: undefined } : gymAnswer(w, f, g);
      return { g, quality: gymQuality(g), members: members.length, best, champs, ranked, known: gymStrength(g), chance: a.chance, cost: moveCost(f, g, livesIn(w, f)), why: a.why, doubts: a.doubts, wait: a.wait, closed: a.closed, home: countrymen(w, f, g.id), settle: settleWeeks(w, f, g) };
    })
    .sort((a, b) => b.quality - a.quality);
}

export function joinGym(w: World, f: Fighter, gymId: string): string {
  const g = w.gyms[gymId];
  const fc = w.career.fc[f.id];
  if (!g || !fc) return "";
  const b = f.booked ? w.bouts[f.booked] : null;
  if (b && b.status === "booked" && !b.pending && b.day - w.day < 28) return "Not in the middle of a camp: wait until after the fight.";
  const opt = gymOptions(w, f).find((x) => x.g.id === gymId);
  if (!opt) return "";
  if (opt.closed) return `${g.name} is only for fighters under UFC contract.`;
  if (opt.wait !== undefined) return `${g.name} said no not long ago: they'll hear ${w.career.mode === "manager" ? f.surname : "you"} again from ${fmtDate(opt.wait)}.`;
  const no = cantPay(w, w.career.mode === "fighter" ? opt.cost : Math.round(opt.cost * 0.3));
  if (no) return no;
  const ok = withRng(w, (rng) => rng.chance(opt.chance));
  if (!ok) {
    // A no stands: the same door can't be knocked on every week.
    (fc.gymNo = fc.gymNo ?? {})[g.id] = w.day;
    touch(w);
    const doubts = opt.doubts.slice(0, 2).join(", and ");
    return `${g.name} passed${doubts ? `: ${doubts}` : ""}. They'll hear ${w.career.mode === "manager" ? f.surname : "you"} again from ${fmtDate(w.day + NO_STANDS)}.`;
  }
  const old = w.gyms[f.gym];
  // Leaving a gym of two years or more is leaving people, and an elite camp a family: the morale
  // takes it. A gym from before the career is one the fighter has been at for years.
  const years = fc.gymSince === undefined ? null : (w.day - fc.gymSince) / 365;
  const elite = isElite(old);
  const loyal = !!old && (years === null || years >= 2);
  if (elite || loyal) moraleShift(w, f, elite ? -10 : -6, elite ? "Left an elite camp" : "Left a gym of years");
  if (old && !old.owner) (fc.gymLeft = fc.gymLeft ?? {})[old.id] = w.day;
  if (fc.gymNo) delete fc.gymNo[g.id];
  const weeks = opt.settle;
  f.gym = g.id;
  touchRoster(w, f);
  g.fee = gymFee(g);
  fc.adapt = weeks;
  fc.gymSince = w.day;
  if (w.career.mode === "fighter") ledger(w, { amount: -opt.cost, what: `Moving to ${g.name}`, cat: "travel", fighter: f.id });
  else ledger(w, { amount: -Math.round(opt.cost * 0.3), what: `Share of ${fullName(f)}'s move to ${g.name}`, cat: "travel", fighter: f.id });
  const home = countryOf(f.country);
  const there = countryOf(g.country);
  const far = g.country !== f.country && there.region !== home.region;
  const you = w.career.mode === "manager" ? f.surname : "you";
  const settle = g.country === f.country
    ? `Expect ${plural(weeks, "week")} of settling in before training runs at full speed, and about a year before the room feels like home.`
    : `A long way from ${home.name}: ${plural(weeks, "week")} of settling in before training runs at full speed, ${opt.home ? `with ${opt.home} fighter${opt.home === 1 ? "" : "s"} from home in the room to help` : "with nobody from home in the room"}, and ${opt.home >= 2 ? "about a year" : far ? "about a year and a half" : "well over a year"} before it feels like home.`;
  // The scene changes with the region: a move within it keeps the same shows calling.
  const scene = far && (!old || countryOf(old.country).region !== there.region) ? ` Training in ${REGIONS[there.region].name} puts ${you} on its scene: when a deal runs out, the regional shows there call, not the ones at home.` : "";
  const goodbye = elite ? ` Leaving ${old!.name} is leaving a family: the door there is closed for two years.` : loyal ? ` Saying goodbye at ${old!.name}${years !== null ? ` after ${plural(Math.floor(years), "year")}` : ""} is hard on everyone.` : "";
  notify(w, {
    kind: "training",
    fighter: f.id,
    from: coachOf(g),
    subject: `Welcome to ${g.name}`,
    body: `You join ${g.name} in ${gymPlace(g)}${old ? `, leaving ${old.name}` : ""}. ${settle}${scene} The gym takes ${g.fee}% of purses.${goodbye}`,
    facts: [
      { k: "Settling in", v: `${plural(weeks, "week")} at three-quarter speed` },
      ...(g.country !== f.country ? [{ k: "From home in the room", v: String(opt.home), tone: opt.home ? ("good" as const) : ("warn" as const) }] : []),
    ],
  });
  if (f.pop > 30 || (elite && f.pop > 15)) addNews(w, { kind: "signing", fighters: [f.id], text: `${fullName(f)} moves camps to ${g.name}${elite ? `, leaving ${old!.name}` : ""}.` });
  touch(w);
  return `Joined ${g.name}.`;
}

// ---------- weight classes ----------

/**
 * The walking weight a fighter's frame naturally carries: where the body sat when first measured,
 * with room for being tall for that weight, but only as much as the body fills the height. A tall
 * fighter who walks light for it (narrow shoulders, a slight build) has little room to grow; a
 * thick one does. A few fighters have frames that carry two divisions, most carry one: the frame
 * decides how far a move can go before the size gap starts to tell.
 */
export function frameOf(f: Fighter): number {
  if (f.frame === undefined || !Number.isFinite(f.frame)) f.frame = frameFor(f.height, f.walk, f.div, f.build);
  return f.frame;
}

/** The frame from the body alone: the walking weight, and the room height gives as far as the body fills it. */
export function frameFor(height: number, walk: number, div: DivisionId, build?: Fighter["build"]): number {
  const d = DIVISIONS[div];
  // How full the body is for the division: walking heavy for it is a wide frame, light a narrow one.
  const fill = clamp(0.5 + (walk - typicalWalk(div)) / (d.limit * 0.06), 0, 1);
  const bk = build === "lean" ? 0.4 : build === "muscular" || build === "stocky" ? 1.2 : 1;
  const tall = d.id === "HW" ? 0 : (height - d.height) * 2;
  const room = tall > 0 ? tall * fill * bk : tall;
  return Math.round((walk + clamp(room, -6, 8)) * 10) / 10;
}

/** How far over the frame the body can be built at an age: still filling out in the early twenties, harder to hold muscle in the thirties. */
function growRoom(age?: number): number {
  if (age === undefined) return 0.1;
  return age < 24 ? 0.12 : age < 33 ? 0.1 : age < 36 ? 0.08 : 0.06;
}

/** The walking weights the frame can hold without paying for it: about 10% either way, less room up with age. */
export function frameRange(f: Fighter, age?: number): { lo: number; hi: number } {
  const fr = frameOf(f);
  return { lo: Math.round(fr * 0.9), hi: Math.round(fr * (1 + growRoom(age))) };
}

/** For the creation screen: where a body like this naturally sits, and how far up it could go. */
export function frameText(height: number, walk: number, div: DivisionId, build?: Fighter["build"], age?: number, reach?: number): string {
  const fr = frameFor(height, walk, div, build);
  const hi = Math.round(fr * (1 + growRoom(age)));
  const ups: string[] = [];
  let d: DivisionId | undefined = neighbourDivisions(div).up;
  for (let k = 0; k < 2 && d; k++) {
    const [lo, top] = bodyWalkRange(d);
    const best = Math.min(hi, top);
    const small = best < lo || (fr < lo && best < lo + (top - lo) * 0.3);
    const short = reach !== undefined && frameFit({ height, reach }, d) < TOO_SHORT;
    ups.push(`${DIVISIONS[d].name.toLowerCase()} ${small ? "would be too big for it" : short ? "would be too long for it" : k === 0 ? "is in reach" : "is in reach too: a rare frame"}`);
    if (small || short) break;
    d = neighbourDivisions(d).up;
  }
  return `Frame: built to walk around ${Math.round(fr)} lb, and to carry up to about ${hi} lb. ${ups.length ? ups.join("; ").replace(/^./, (c) => c.toUpperCase()) + "." : ""}`;
}

/**
 * How the fighter's size reads at a division: walking under the weight its fighters usually carry
 * (undersized), within it, or over. The pounds given away are against the division's middle.
 */
export { sizeAt };

/**
 * Points of speed it costs to carry a division's weight on a frame short for it: nothing where the
 * height and the reach fit, two and more where almost nobody that size fights.
 */
export function dragAt(f: Fighter, d: DivisionId): number {
  return Math.round(shortFor(f, d) * DRAG * 100) / 100;
}

/** A short frame at a weight, in words: the height and the reach against the usual there, and what carrying the weight costs. Empty when it fits. */
export function shortText(f: Fighter, d: DivisionId): string {
  const s = shortFor(f, d);
  if (s < 0.2) return "";
  const def = DIVISIONS[d];
  const at = def.name.toLowerCase();
  const more = Math.max(0, dragAt(f, d) - (f.drag ?? 0));
  return `${heightText(f.height)} with ${withA(`${f.reach}"`)} reach against the usual ${heightText(def.height)} and ${Math.round(def.reach)}": ${s >= 0.8 ? `almost nobody that size fights at ${at}` : `short for ${at}`}.${more >= 0.3 ? ` Carrying the weight costs about ${more.toFixed(1)} of speed, with some footwork and gas, and the strength and the wrestling count for less against bigger opponents.` : ""}`;
}

/** What a move would do to the body: where the frame lets the walking weight go, how big that is at the new weight, and how the height and the reach sit there. */
export function sizeOutlook(f: Fighter, to: DivisionId, age?: number): string {
  const up = DIVISIONS[to].order > DIVISIONS[f.div].order;
  const short = up ? shortText(f, to) : "";
  return `${weightOutlook(f, to, age)}${short ? ` ${short}` : ""}`;
}

function weightOutlook(f: Fighter, to: DivisionId, age?: number): string {
  const up = DIVISIONS[to].order > DIVISIONS[f.div].order;
  const fr = frameRange(f, age);
  const at = DIVISIONS[to].name.toLowerCase();
  const [lo, hi] = bodyWalkRange(to);
  if (up && (f.walk - DIVISIONS[f.div].limit) / DIVISIONS[f.div].limit >= 0.14) return `Size: the ${(((f.walk - DIVISIONS[f.div].limit) / f.walk) * 100).toFixed(1)}% cut to make ${DIVISIONS[f.div].limit} lb is draining the fighter. At ${at} the cut is easy: fresher on the night, the chin and the gas tank back.${shortFor(f, to) < 0.3 ? " Some fighters are a different fighter for it." : ""}`;
  if (up) {
    const best = Math.min(fr.hi, hi);
    const s = sizeAt(f, to, best);
    if (s.kind === "small") return `Size: the frame carries about ${fr.hi} lb, ${best < lo ? `under the ${lo} lb` : "at the bottom of the"} ${lo}-${hi} lb most ${at}s walk at. Every fight there is against bigger, stronger opponents, and bulking past ${fr.hi} lb costs speed and cardio.`.replace(`under the ${lo} lb ${lo}-${hi} lb`, `under the ${lo}-${hi} lb`);
    if (f.walk < lo) return `Size: walking at ${f.walk} lb now, small for ${at} (${lo}-${hi} lb). The frame can carry about ${fr.hi} lb: bulk up before the first fight there.`;
    return `Size: fine at ${at}. The frame carries up to about ${fr.hi} lb.`;
  }
  const need = Math.floor(DIVISIONS[to].limit * 1.16);
  if (fr.lo > need) return `Size: the frame sits around ${frameOf(f)} lb; getting under ${need} lb means drying out below what the body holds (${fr.lo} lb), and the strength and the chin pay for it.`;
  return `Size: the frame can come down to about ${fr.lo} lb; the cut to ${DIVISIONS[to].limit} lb gets harder, the opponents smaller.`;
}

export interface MoveCheck {
  ok: boolean;
  why: string;
  vacates?: boolean;
}

export function canMove(w: World, f: Fighter, to: DivisionId): MoveCheck {
  if (to === f.div) return { ok: false, why: "That is the current division." };
  const ladder = ladderOf(f.div);
  const i = ladder.indexOf(f.div);
  const j = ladder.indexOf(to);
  if (j < 0) return { ok: false, why: "Not a division for this fighter." };
  if (Math.abs(i - j) !== 1) return { ok: false, why: "One division at a time." };
  if (offeredFight(w, f)) return { ok: false, why: "Answer the fight offer on the table first." };
  if (f.booked && w.bouts[f.booked]?.status === "booked") return { ok: false, why: "Finish the booked fight first." };
  if (f.promo && !PROMOTIONS[f.promo].divisions.includes(to)) return { ok: false, why: `${The(f.promo)} doesn't run that division.` };
  const limit = DIVISIONS[to].limit;
  if (j < i && f.walk > limit * 1.16) return { ok: false, why: `Too heavy: walking at ${f.walk} lb, the cut to ${limit} would be dangerous. Get under ${Math.floor(limit * 1.16)} lb first.` };
  return { ok: true, why: j > i ? "Bigger opponents, an easier cut." : "Smaller opponents, a harder cut.", vacates: isChampion(w, f) };
}

/** Whether only the fight on the table or on the books puts a move off: what it would bring can still be told. */
export function moveAfterFight(w: World, f: Fighter, to: DivisionId): boolean {
  const limit = DIVISIONS[to].limit;
  return (!!f.booked || !!offeredFight(w, f)) && (!f.promo || PROMOTIONS[f.promo].divisions.includes(to)) && (limit > DIVISIONS[f.div].limit || f.walk <= limit * 1.16);
}

/** Eighteen months: how long the standing left at a weight is kept for a move back. */
const KEEP_STANDING = 548;

/** The standing the fighter would bring to a weight: one held there in the last eighteen months, else the rank left behind. */
function standingFor(w: World, f: Fighter, to: DivisionId): { rank: number | null; champ: boolean; back: boolean } {
  const old = f.promo ? f.standing?.find((s) => s.promo === f.promo && s.div === to && w.day - s.day <= KEEP_STANDING) : undefined;
  if (old) return { rank: old.rank, champ: !!old.champ, back: true };
  const r = rankOf(w, f);
  return { rank: r !== null && r > 0 ? r : null, champ: isChampion(w, f) || r === 0, back: false };
}

/** A champion now or before, at this promotion: ranked at the new weight straight away. */
function starOf(w: World, f: Fighter): boolean {
  if (!f.promo) return false;
  // The world's own reigns, or a real fighter's from before it began, at the promotion they started at.
  return isChampion(w, f) || w.promos[f.promo].reigns.some((r) => r.fighter === f.id) || (f.reigns > 0 && f.joined <= w.start);
}

/** A promotion with rankings, where a move needs its say: the UFC and the PFL. */
export function askFirst(f: Fighter): boolean {
  if (!f.promo) return false;
  const p = PROMOTIONS[f.promo];
  return p.rankSize > 0 && (p.tier === "major" || p.tier === "league");
}

export interface MoveOutlook {
  /** What is given up. */
  gives: string[];
  /** The rankings at the new weight. */
  ranks: string;
  /** Who the first fight is likely against. */
  first: string;
  /** What the move does to the body and the size gap. */
  size?: string;
}

/** What a move would mean, for the weight panel. */
export function moveOutlook(w: World, f: Fighter, to: DivisionId, opts: { prove?: boolean; forced?: boolean } = {}): MoveOutlook {
  const from = DIVISIONS[f.div].name.toLowerCase();
  const at = DIVISIONS[to].name.toLowerCase();
  const gives: string[] = [];
  const r = rankOf(w, f);
  if (isChampion(w, f)) gives.push(`The ${from} title: it is vacated`);
  else if (r !== null && r > 0) gives.push(`The #${r} ranking at ${from} (kept as a former standing for eighteen months, for a move back)`);
  const size = sizeOutlook(f, to, ageAt(f.birth, w.day));
  if (beltsOf(w, f).includes(to)) return { gives, size, ranks: `The ${at} champion already: that belt is kept`, first: "A defence of the belt there" };
  if (!f.promo || !PROMOTIONS[f.promo].rankSize) return { gives, ranks: "No rankings here", first: "The matchmaker's usual pick", size };
  const n = PROMOTIONS[f.promo].rankSize;
  const st = standingFor(w, f, to);
  const xw = f.xw?.find((x) => x.promo === f.promo && x.div === to);
  const earned = !!xw && xw.score !== undefined && xw.beat.length > xw.lost;
  const ranks = starOf(w, f) ? `Ranked at ${at} straight away: a champion's name counts` : earned ? `Ranked at ${at} straight away: the win there already counts` : `Unranked at ${at} until the first fight there. Win it and you come in at the level of the one you beat`;
  // A place already won there: the matchmaker books by that number (career/standing.ts moveBand).
  const there = earned && !opts.prove && !opts.forced ? rankIn(w, f, f.promo, to) : null;
  const named = firstThere(w, f, to, opts);
  const who = named ? firstLine(named) : "";
  if (there) return { gives, size, ranks, first: who ? `${who} (booked as the #${there} there)` : `Booked as the #${there} at ${at}, like anyone ranked there` };
  const step = moveStep(st.rank, st.champ, { wins: xw?.beat.length, ...opts });
  const by = matchedBy(w, f, to, opts);
  return { gives, size, ranks, first: who ? `${who}. Matched by ${by}` : `${stepText(step, n)}, matched by ${by}` };
}

/** What picks the first opponent at a weight: the standing brought along. */
function matchedBy(w: World, f: Fighter, to: DivisionId, opts: { prove?: boolean; forced?: boolean } = {}): string {
  if (opts.forced) return "a move the promotion didn't back";
  const st = standingFor(w, f, to);
  return `${st.back ? `${standingText(st.rank, st.champ, to)} from before` : standingText(st.rank, st.champ, f.div)}${opts.prove ? " and a test first" : ""}`;
}

/**
 * The fight the matchmaker has for a move made now (career/firstfight.ts), from the standing the
 * fighter brings: a place already won there is booked by that number; a champion who has cleared
 * the old division, or a star with a belt, can go straight in for the title.
 */
function firstThere(w: World, f: Fighter, to: DivisionId, opts: { prove?: boolean; forced?: boolean; not?: string[] } = {}): FirstFight | null {
  if (!f.promo || !PROMOTIONS[f.promo].rankSize) return null;
  const n = PROMOTIONS[f.promo].rankSize;
  const st = standingFor(w, f, to);
  const xw = f.xw?.find((x) => x.promo === f.promo && x.div === to);
  const earned = !!xw && xw.score !== undefined && xw.beat.length > xw.lost;
  const there = earned && !opts.prove && !opts.forced ? rankIn(w, f, f.promo, to) : null;
  const band: [number, number] = there ? [Math.max(1, there - 4), Math.min(n, there + 3)] : stepBand(moveStep(st.rank, st.champ, { wins: xw?.beat.length, ...opts }), n);
  const defs = isChampion(w, f) ? (currentReign(w, f.promo, f.div, f.id)?.defenses ?? 0) : 0;
  const shot = !opts.prove && !opts.forced && isChampion(w, f) && (defs >= 3 || (defs >= 1 && f.pop >= 75));
  return firstFight(w, f, to, band, { not: opts.not, shot });
}

/** What a question about a move remembers: the fight that goes with it. */
function fightData(ff: FirstFight | null): Record<string, string | number> {
  return ff ? { first: ff.opp.id, card: ff.ev?.id ?? "", stake: ff.kind } : {};
}

/** Move, and have the fight that was named with it offered the same day. */
function moveFor(w: World, f: Fighter, to: DivisionId, m: { data?: Record<string, unknown> }, opts: { prove?: boolean; forced?: boolean } = {}): string {
  const why = matchedBy(w, f, to, opts);
  const opp = m.data?.first ? w.fighters[String(m.data.first)] : undefined;
  const ev = m.data?.card ? w.events[String(m.data.card)] : undefined;
  const kind = (m.data?.stake as FirstFight["kind"] | undefined) ?? "regular";
  const ff: FirstFight | null = opp ? { opp, ev: ev ?? null, rank: rankOf(w, opp), kind } : null;
  const text = moveDivision(w, f, to, { ...opts, first: ff ?? undefined });
  if (f.div !== to) return text;
  if (!opp) return text;
  if (f.moved) f.moved.opp = opp.id;
  if (offerFirst(w, f, opp, ev, kind, why)) return `${text} The bout agreement for ${fullName(opp)} is in Messages.`;
  return `${text} ${fullName(opp)} comes first, as soon as a card fits you both.`;
}

export function moveDivision(w: World, f: Fighter, to: DivisionId, opts: { prove?: boolean; forced?: boolean; first?: FirstFight } = {}): string {
  const chk = canMove(w, f, to);
  if (!chk.ok) return chk.why;
  // A champion at both weights already: the belt there is kept, the one here given up, and the next fight is a defence.
  if (beltsOf(w, f).includes(to)) return keepBelt(w, f, to);
  const from = f.div;
  const up = DIVISIONS[to].order > DIVISIONS[from].order;
  const promo = f.promo;
  const ranked = !!promo && PROMOTIONS[promo].rankSize > 0;
  // What the fighter brings along, before the move takes it away.
  const st = standingFor(w, f, to);
  const left = { rank: rankOf(w, f), champ: isChampion(w, f) };
  const star = starOf(w, f);
  const xw = f.xw?.find((x) => x.promo === promo && x.div === to);
  const earned = !!xw && xw.score !== undefined && xw.beat.length > xw.lost;
  // What the first fight will be, read before the move takes the standing away.
  const out = ranked ? (opts.first ? firstLine(opts.first) : moveOutlook(w, f, to, opts).first) : "";
  const speed = f.attrs.speed;
  if (chk.vacates) vacate(w, f, "weight", to);
  for (const o of w.career.fightOffers) if (o.fighter === f.id && o.status === "open") declineFight(w, o.id, true, "moved");
  if (ranked && promo) {
    // The place left behind is kept eighteen months, for a move back.
    const keep = (f.standing ?? []).filter((s) => s.div !== from && s.div !== to && w.day - s.day <= KEEP_STANDING);
    if (left.rank !== null || left.champ) keep.push({ promo, div: from, rank: left.rank !== null && left.rank > 0 ? left.rank : null, champ: left.champ || left.rank === 0, day: w.day });
    f.standing = keep.length ? keep : undefined;
    f.moved = { promo, from, day: w.day, rank: st.rank, champ: st.champ || undefined, star: star || undefined, wins: xw?.beat.length || undefined, earned: earned || undefined, prove: opts.prove || undefined, forced: opts.forced || undefined, back: st.back || undefined };
  } else f.moved = undefined;
  const lastMove = DIVISIONS[to].order > DIVISIONS[from].order ? moveUpKind(f, from, to) : null;
  shiftWeight(w, f, to);
  const r = rankOf(w, f);
  const at = DIVISIONS[to].name.toLowerCase();
  const rankLine = !ranked ? "" : r ? ` Ranked #${r} at ${at} straight away${star ? ": a champion's name counts" : ": the win here already counts"}.` : ` Unranked at ${at} until the first fight there: win it and the rankings take ${youOr(w, f, false)} in at the level of the one beaten.`;
  // Named with the place the opponent has now, with the newcomer in the rankings.
  const next = f.moved && out ? ` The first fight: ${opts.first ? firstLine({ ...opts.first, rank: rankOf(w, opts.first.opp) }) : out}.` : "";
  const slower = speed - f.attrs.speed;
  const body = slower >= 0.3 ? ` Carrying ${DIVISIONS[to].limit} lb on a ${heightText(f.height)} frame costs ${slower.toFixed(1)} of speed, with some footwork and gas, and the strength, the wrestling and the chin count for less against bigger opponents.` : "";
  notify(w, { kind: "info", fighter: f.id, from: "Head coach", subject: `${up ? "Up" : "Down"} to ${at}`, body: `You fight at ${at} now (${DIVISIONS[to].limit} lb).${chk.vacates ? " The belt at the old weight is vacated." : ""}${rankLine}${body}${next}` });
  // The news, with the standing that comes along.
  const was = left.champ ? `${DIVISIONS[from].name.toLowerCase()} champion ` : left.rank ? `#${left.rank} ${DIVISIONS[from].name.toLowerCase()} ` : "";
  if (was || f.pop > 25 || chk.vacates) addNews(w, { kind: "other", promo: promo ?? undefined, fighters: [f.id], big: !!left.champ, text: `${was ? `${left.champ ? "The" : "Former"} ${was}` : ""}${fullName(f)} moves ${up ? "up" : "down"} to ${at}.` });
  const done = DIVISIONS[to].order > DIVISIONS[from].order ? lastMove : null;
  return `Moved to ${DIVISIONS[to].name}.${done === "freed" ? " No more brutal cuts: fresher on fight night, the chin and the gas tank back." : done === "small" ? " Small for the division: the size gap will tell against bigger opponents." : ""}${slower >= 0.3 ? ` On a short frame it costs ${slower.toFixed(1)} of speed, and strength and wrestling with it.` : ""}`;
}

// ---------- asking the promotion ----------

/** A promotion's answer to a move: yes, a test first, or not now. */
export type MoveVerdict = "yes" | "prove" | "no";

export interface MoveCase {
  score: number;
  verdict: MoveVerdict;
  reasons: { text: string; d: number }[];
}

const COOL_OFF = 90;
/** Days before the matchmaker looks for another first fight, after the fighter stayed. */
export const STAY_OFF = 30;

/** Why the promotion would say yes or no to a move: the case, scored. */
export function moveCase(w: World, f: Fighter, to: DivisionId): MoveCase {
  const R: { text: string; d: number }[] = [];
  const add = (d: number, text: string) => {
    const v = Math.round(d);
    if (v) R.push({ text, d: v });
  };
  const promo = f.promo!;
  const p = PROMOTIONS[promo];
  const r = rankOf(w, f);
  if (isChampion(w, f)) add(-22, "The promotion would rather keep its champion where the belt is");
  else if (r !== null && r > 0) add(r <= 5 ? 18 : 10, `Ranked #${r}: a name for the new division`);
  if (starOf(w, f) && !isChampion(w, f)) add(10, "A former champion");
  if (f.streak > 0) add(Math.min(f.streak, 3) * 5, `${f.streak} win${f.streak === 1 ? "" : "s"} in a row`);
  else if (f.streak < 0) add(f.streak * 12, `${-f.streak} loss${f.streak === -1 ? "" : "es"} in a row: it looks like running away`);
  add((f.pop - 30) * 0.4, f.pop >= 30 ? "A name that sells" : "Not much of a draw yet");
  // How the new division stands: thin, it wants fighters; crowded, it doesn't.
  const sizes = p.divisions.map((d) => rosterOf(w, promo, d).length).filter((n) => n > 0);
  const avg = sizes.reduce((a, n) => a + n, 0) / Math.max(1, sizes.length);
  const ratio = rosterOf(w, promo, to).length / Math.max(1, avg);
  if (ratio < 0.85) add(10, `${DIVISIONS[to].name} needs fighters`);
  else if (ratio > 1.15) add(-10, `${DIVISIONS[to].name} is crowded`);
  const rp = rapport(w, f.id, promo);
  if (Math.abs(rp - 50) >= 5) add((rp - 50) * 0.4, rp > 50 ? "A good relationship with the matchmaker" : "A poor relationship with the matchmaker");
  const last = f.standing?.filter((s) => s.promo === promo).sort((a, b) => b.day - a.day)[0];
  if (last && w.day - last.day < 365) add(-20, "Moved weight less than a year ago");
  if (standingFor(w, f, to).back) add(6, "Fought there before");
  const short = DIVISIONS[to].order > DIVISIONS[f.div].order ? shortFor(f, to) : 0;
  if (short >= 0.3) add(-14 * short, `${short >= 0.8 ? "Too short" : "Short"} for ${DIVISIONS[to].name.toLowerCase()}: ${heightText(f.height)} with ${withA(`${f.reach}"`)} reach`);
  const score = Math.round(clamp(45 + R.reduce((a, x) => a + x.d, 0), 0, 100));
  R.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  return { score, verdict: score >= 60 ? "yes" : score >= 40 ? "prove" : "no", reasons: R };
}

/** Whether the fighter can ask now, or why not. */
export function canAsk(w: World, f: Fighter, to: DivisionId): MoveCheck {
  const chk = canMove(w, f, to);
  if (!chk.ok) return chk;
  const a = w.career.fc[f.id]?.weightAsk;
  if (a && a.outcome === undefined) return { ok: false, why: `Waiting for ${the(f.promo!)}'s answer about ${DIVISIONS[a.to].name.toLowerCase()} (by ${fmtDate(a.due)}).` };
  if (a && a.outcome === "stay" && a.to === to && w.day < a.day + STAY_OFF) return { ok: false, why: `You turned the first fight at ${DIVISIONS[to].name.toLowerCase()} down on ${fmtDate(a.day)}: the matchmaker will talk about it again from ${fmtDate(a.day + STAY_OFF)}.` };
  if (a && a.outcome === "no" && w.day < a.day + COOL_OFF) return { ok: false, why: `${The(f.promo!)} said no on ${fmtDate(a.day)}: ask again from ${fmtDate(a.day + COOL_OFF)}.` };
  return chk;
}

/** Put a move to the promotion: the matchmaker answers in a few days. */
export function askMove(w: World, f: Fighter, to: DivisionId): string {
  const chk = canAsk(w, f, to);
  if (!chk.ok) return chk.why;
  const fc = w.career.fc[f.id];
  if (!fc) return "";
  const due = w.day + withRng(w, (rng) => rng.int(2, 4));
  fc.weightAsk = { to, day: w.day, due };
  touch(w);
  return `Asked ${the(f.promo!)} about ${DIVISIONS[to].name.toLowerCase()}: the answer comes by ${fmtDate(due)}.`;
}

/** Daily: the answers that are due. */
export function weightAskDaily(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const a = w.career.fc[id]?.weightAsk;
    if (!f || !a || a.outcome !== undefined || w.day < a.due) continue;
    // A call came in the meantime: the answer waits until that one has had its own.
    if (offeredFight(w, f)) {
      a.due = w.day + 1;
      continue;
    }
    const short = f.promo ? PROMOTIONS[f.promo].short : "";
    const chk = f.promo && askFirst(f) ? canMove(w, f, a.to) : null;
    if (!chk?.ok) {
      a.outcome = "no";
      a.day = w.day - COOL_OFF;
      notify(w, { kind: "contract", fighter: f.id, from: `${short || "The"} matchmaker`, subject: "About the move", body: `The move to ${DIVISIONS[a.to].name.toLowerCase()} can't happen now${chk ? `: ${chk.why.toLowerCase()}` : ""}.` });
      continue;
    }
    const c = moveCase(w, f, a.to);
    a.outcome = c.verdict;
    a.day = w.day;
    const at = DIVISIONS[a.to].name.toLowerCase();
    const facts = [{ k: "The case", v: `${c.score} of 100`, tone: c.verdict === "yes" ? ("good" as const) : c.verdict === "prove" ? ("warn" as const) : ("bad" as const) }, ...c.reasons.slice(0, 4).map((r) => ({ k: r.text, v: `${r.d > 0 ? "+" : ""}${r.d}`, tone: r.d > 0 ? ("good" as const) : ("bad" as const) }))];
    if (c.verdict === "no") {
      const anyway = firstThere(w, f, a.to, { forced: true });
      notify(w, {
        kind: "contract",
        fighter: f.id,
        from: `${short} matchmaker`,
        subject: `No to ${at}, for now`,
        body: `${The(f.promo!)} doesn't want you at ${at} yet. Moving anyway is possible, but the matchmaker won't forget it: the relationship takes a hit, and the first fight there is against an unranked opponent${anyway ? ` (${firstLine(anyway).replace(", unranked there", "")})` : ""}, with nothing brought along. Ask again from ${fmtDate(w.day + COOL_OFF)}.`,
        needs: true,
        actions: [
          { id: "weight:stay", label: `Stay at ${DIVISIONS[f.div].name.toLowerCase()}`, primary: true, hint: "Nothing changes. Ask again when there's a better case." },
          { id: "weight:force", label: `Move to ${at} anyway`, danger: true, hint: "Terms with the matchmaker suffer, and the ladder starts from the bottom, unranked." },
        ],
        data: { to: a.to, ...fightData(anyway) },
        facts,
      });
      continue;
    }
    askFirstFight(w, f, a.to, c, []);
  }
}

/**
 * The yes comes with a fight: move now and this is the opponent, on this card. The fighter takes
 * it, asks once for another name, or stays where they are.
 */
function askFirstFight(w: World, f: Fighter, to: DivisionId, c: MoveCase, not: string[]): boolean {
  const prove = c.verdict === "prove";
  const ff = firstThere(w, f, to, { prove, not });
  if (not.length && !ff) return false;
  const short = PROMOTIONS[f.promo!].short;
  const at = DIVISIONS[to].name.toLowerCase();
  const home = DIVISIONS[f.div].name.toLowerCase();
  const up = DIVISIONS[to].order > DIVISIONS[f.div].order;
  const you = w.career.mode === "manager" ? f.surname : "you";
  const out = moveOutlook(w, f, to, { prove });
  const belt = isChampion(w, f);
  const another = !!ff && !not.length && !!firstThere(w, f, to, { prove, not: [ff.opp.id] });
  const card = ff?.ev ? `${ff.ev.name} on ${fmtDate(ff.ev.day)} in ${ff.ev.city}` : "the first card that fits you both";
  const body = !ff
    ? `${The(f.promo!)} ${prove ? "agrees to the move, with a test first" : "likes the move"}. Nobody is free to be named today: the first fight at ${at} will be ${stepText(moveStep(standingFor(w, f, to).rank, standingFor(w, f, to).champ, { prove }), PROMOTIONS[f.promo!].rankSize)}.`
    : `${not.length ? "One more name, and it's the last one" : prove ? `${The(f.promo!)} agrees to the move on one condition, a test first` : `${The(f.promo!)} likes the move, and the matchmaker has the fight`}: ${fullName(ff.opp)} (${placeThere(ff)}), at ${card}${ff.kind === "title" ? ", for the belt" : ff.kind === "vacant" ? ", for the vacant belt" : ""}. Move now and that's ${you === "you" ? "your" : `${you}'s`} first opponent at ${at}. Stay, and nothing changes: the next fight comes at ${home}.`;
  notify(w, {
    kind: "contract",
    fighter: f.id,
    from: `${short} matchmaker`,
    subject: !ff ? `${DIVISIONS[to].name}: yes` : prove ? `${DIVISIONS[to].name}: yes, if it's ${fullName(ff.opp)} first` : `${DIVISIONS[to].name}? Move now and it's ${fullName(ff.opp)}`,
    body,
    needs: true,
    actions: [
      { id: "weight:take", label: ff ? `Move and fight ${ff.opp.surname}` : `Move to ${at}`, primary: true, hint: `${DIVISIONS[to].name} from now on.${belt ? ` The ${home} title is vacated.` : ""}${ff?.ev ? " The bout agreement comes the same day, with the purse." : ""}` },
      ...(another ? [{ id: "weight:other", label: "Ask for another name", hint: "The matchmaker finds one more opponent. It can be asked once." }] : []),
      { id: "weight:stay", label: `Stay at ${home}`, hint: `Nothing changes. The matchmaker will talk about ${at} again in a month.` },
    ],
    data: { to, prove: prove ? 1 : 0, not: not.join(","), ask: 1, ...fightData(ff) },
    facts: [
      ...(ff ? firstFacts(w, f, to, ff) : []),
      ...(out.size ? [{ k: "The body", v: out.size.replace(/^Size: /, "").replace(/^./, (x) => x.toUpperCase()), tone: up && (shortFor(f, to) >= 0.6 || sizeAt(f, to, Math.min(frameRange(f, ageAt(f.birth, w.day)).hi, bodyWalkRange(to)[1])).kind === "small") ? ("bad" as const) : undefined }] : []),
      ...out.gives.map((g) => ({ k: "A move gives up", v: g, tone: "warn" as const })),
      { k: "The promotion's case", v: `${c.score} of 100${c.reasons[0] ? `: ${c.reasons.slice(0, 2).map((r) => r.text.replace(/^./, (x) => x.toLowerCase())).join("; ")}` : ""}`, tone: prove ? ("warn" as const) : ("good" as const) },
    ],
  });
  return true;
}

/** Over by more than this many pounds, or a second miss inside two years: the promotion wants the fighter a weight up. */
const MISS_BIG = 3;
const MISS_AGAIN = 730;
/** A cut this far over the limit still drains (and the world's cutters move up at 16%). */
const CUT_DRAINS = 0.14;

/** The division of the fight a weigh-in was missed for, by its day. */
function missedAt(w: World, f: Fighter, day: number): DivisionId | null {
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (b && b.day === day) return b.div;
  }
  return null;
}

/**
 * Where the fighter started out: the weight before the first move up, or, for a save from before
 * that was kept, the lightest weight of a pro fight in the last four years.
 */
function startWeight(w: World, f: Fighter): DivisionId {
  let low: DivisionId = f.home ?? f.div;
  for (const id of f.bouts) {
    const b = w.bouts[id];
    if (!b || b.status !== "done" || w.day - b.day > 4 * 365 || PROMOTIONS[b.promo].tier === "amateur") continue;
    if (DIVISIONS[b.div].order < DIVISIONS[low].order) low = b.div;
  }
  return low;
}

/** Missed weight, and too short for the next division: kept at this one on a condition, a lighter walking weight. */
function stayLighter(w: World, f: Fighter, promo: PromoId, up: DivisionId, why: string): void {
  trimDown(f);
  f.misses = undefined;
  addNews(w, { kind: "other", promo, fighters: [f.id], text: `After ${why}, ${fullName(f)} stays at ${DIVISIONS[f.div].name.toLowerCase()} on a condition. At ${heightText(f.height)}, ${DIVISIONS[up].name.toLowerCase()} is no answer, so ${the(promo)} wants a lighter walking weight and a nutritionist's plan.` });
}

/**
 * After a card: the fighters who missed weight on it. One bad miss (more than three pounds), or a
 * second inside two years, and a promotion with rankings tells them to move up, the way the UFC
 * has with its repeat missers. The world's fighters go; the player is asked, and a fighter who
 * stays and misses again is moved all the same.
 */
export function weightMisses(w: World, ev: MMAEvent): void {
  const p = PROMOTIONS[ev.promo];
  if (p.tier === "amateur") return;
  // Told to move up with a fight already booked: that fight was on this card, the move comes now.
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (b?.status !== "done") continue;
    for (const fid of [b.a, b.b]) {
      const f = w.fighters[fid];
      const u = f?.upNext;
      if (!f || !u || f.ctrl) continue;
      f.upNext = undefined;
      if (f.status !== "active" || f.div === u.to || (f.promo && isChampion(w, f))) continue;
      if (frameFit(f, u.to) < TOO_SHORT) {
        stayLighter(w, f, ev.promo, u.to, u.why);
        continue;
      }
      shiftWeight(w, f, u.to);
      addNews(w, { kind: "other", promo: ev.promo, fighters: [f.id], text: `After ${u.why}, ${the(p.id)} moves ${fullName(f)} up to ${DIVISIONS[u.to].name.toLowerCase()}.` });
    }
  }
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (!b?.weighIn || b.status !== "done") continue;
    for (const side of ["a", "b"] as const) {
      if (!(side === "a" ? b.weighIn.missA : b.weighIn.missB)) continue;
      const f = w.fighters[b[side]];
      if (!f || f.status !== "active") continue;
      const over = (side === "a" ? b.weighIn.a : b.weighIn.b) - boutLimit(b);
      const kept = (f.misses ?? []).filter((d) => w.day - d <= MISS_AGAIN && d !== b.day);
      f.misses = [...kept, b.day];
      if (!p.rankSize || (p.tier !== "major" && p.tier !== "league") || f.promo !== ev.promo) continue;
      // A miss at an old weight doesn't follow the fighter up: the misses at this weight count.
      const prior = kept.filter((d) => missedAt(w, f, d) === f.div);
      if (over <= MISS_BIG && prior.length === 0) continue;
      const up = neighbourDivisions(f.div).up;
      if (!up || !p.divisions.includes(up)) continue;
      // Moved up once already: a second move needs a cut that still drains, not an easy one
      // missed (two misses don't make a lightweight a middleweight).
      const cut = (f.walk - DIVISIONS[f.div].limit) / DIVISIONS[f.div].limit;
      if (DIVISIONS[up].order - DIVISIONS[startWeight(w, f)].order >= 2 && cut < CUT_DRAINS) continue;
      if (!f.ctrl && (isChampion(w, f) || f.walk > DIVISIONS[up].limit * 1.25)) continue;
      if (f.ctrl && !canMove(w, f, up).ok) continue;
      const at = DIVISIONS[up].name.toLowerCase();
      const why = over > MISS_BIG ? `${over.toFixed(1)} lb over the limit` : "a second miss in two years";
      const fc = w.career.fc[f.id];
      if (f.ctrl && fc) {
        // Told once already and stayed: this time the promotion makes the move.
        if (fc.missWarn !== undefined && w.day - fc.missWarn <= MISS_AGAIN) {
          fc.missWarn = undefined;
          moveDivision(w, f, up, { forced: true });
          notify(w, { kind: "contract", fighter: f.id, from: `${p.short} matchmaker`, subject: `Moved up to ${at}`, body: `${why.replace(/^./, (c) => c.toUpperCase())}, after the promotion asked for a move up and you stayed. That was the last chance: ${the(p.id)} books you at ${at} from now on.` });
          continue;
        }
        const ff = firstThere(w, f, up);
        const size = sizeOutlook(f, up, ageAt(f.birth, w.day)).replace(/^Size: /, "").replace(/^./, (x) => x.toUpperCase());
        notify(w, {
          kind: "contract",
          fighter: f.id,
          from: `${p.short} matchmaker`,
          subject: `${The(p.id)} wants you at ${at}`,
          body: `${why.replace(/^./, (c) => c.toUpperCase())}. ${The(p.id)} has seen enough at ${DIVISIONS[f.div].name.toLowerCase()} (${DIVISIONS[f.div].limit} lb): it wants you at ${at} (${DIVISIONS[up].limit} lb) from the next fight. Staying is possible, but the matchmaker won't like it, and another miss means the move is made for you.`,
          needs: true,
          actions: [
            { id: "weight:up", label: `Move up to ${at}`, primary: true, hint: `Fights at ${DIVISIONS[up].limit} lb from now on: no more misses, and bigger opponents.` },
            { id: "weight:keep", label: "Stay and make weight", danger: true, hint: "The matchmaker won't like it, and another miss makes the move for you." },
          ],
          data: { to: up, ...fightData(ff) },
          facts: [
            { k: "The miss", v: `${over.toFixed(1)} lb over`, tone: "bad" },
            { k: "Misses in two years", v: String(prior.length + 1), tone: prior.length ? "bad" : "warn" },
            { k: "Walking weight", v: `${Math.round(f.walk)} lb` },
            ...(ff ? [{ k: "If you move up", v: firstLine(ff) }] : []),
            { k: "The body there", v: size, tone: shortFor(f, up) >= 0.6 ? ("bad" as const) : undefined },
          ],
        });
        continue;
      }
      if (f.ctrl) continue;
      // A fight already booked at the old weight goes ahead; the move comes after it.
      if (f.booked && w.bouts[f.booked]?.status === "booked") {
        f.upNext = { to: up, why };
        continue;
      }
      if (frameFit(f, up) < TOO_SHORT) {
        stayLighter(w, f, ev.promo, up, why);
        continue;
      }
      shiftWeight(w, f, up);
      addNews(w, { kind: "other", promo: ev.promo, fighters: [f.id], text: `After ${why}, ${the(p.id)} moves ${fullName(f)} up to ${at}.` });
    }
  }
}

/**
 * After a card's rankings: a player's fighter who won at another weight and is top ten there now is
 * asked where the next fight should be, as a promotion asks after a short-notice win a division up.
 * Stay and keep the new number, or go back home. One fight up can be worth years of climbing at home.
 */
export function weightChoice(w: World, ev: MMAEvent): void {
  const p = PROMOTIONS[ev.promo];
  if (!p.rankSize) return;
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (b?.status !== "done" || !b.res?.winner) continue;
    const f = w.fighters[b.res.winner === "a" ? b.a : b.b];
    if (!f || !isControlled(w, f.id) || f.status !== "active" || f.promo !== ev.promo || b.div === f.div) continue;
    // A belt at home is asked about elsewhere (a second belt, career/superfight.ts); a farewell has no next fight.
    if (isChampion(w, f) || isInterim(w, f) || b.farewell === f.id) continue;
    const there = rankIn(w, f, ev.promo, b.div);
    if (there === null || there === 0 || there > 10 || !canMove(w, f, b.div).ok) continue;
    const here = rankOf(w, f);
    const x = f.xw?.find((e) => e.promo === ev.promo && e.div === b.div);
    const n = x ? x.beat.length + x.lost : 1;
    const fights = n === 1 ? "one fight" : `${n} fights`;
    const opp = w.fighters[b.res.winner === "a" ? b.b : b.a];
    const up = DIVISIONS[b.div].order > DIVISIONS[f.div].order;
    const atNew = DIVISIONS[b.div].name.toLowerCase();
    const atHome = DIVISIONS[f.div].name.toLowerCase();
    const out = moveOutlook(w, f, b.div);
    const ff = firstThere(w, f, b.div);
    // An older question left open is answered by this one.
    for (const m of w.inbox) if (m.fighter === f.id && !m.done && m.data?.choice) {
      m.done = "Asked again after the next fight.";
      m.needs = false;
    }
    // The matchmaker leans to the better number, and home when they are level.
    const lean = here === null || there < here;
    const move = { id: "weight:go", label: `${up ? "Move up" : "Move down"} to ${atNew}`, hint: `${atNew.charAt(0).toUpperCase()}${atNew.slice(1)} is home from here, at #${there}.${out.gives.length ? ` Gives up: ${out.gives.map((g) => lowerStart(g)).join("; ")}.` : ""}` };
    const back = { id: "weight:back", label: `Back to ${atHome}`, hint: `${here === null ? "Unranked there" : `#${here} there`}. The #${there} at ${atNew} is kept for up to eighteen months.` };
    // No ref: a contract message with one is read as a contract to sign (career/actions.ts).
    notify(w, {
      kind: "contract",
      fighter: f.id,
      from: `${p.short} matchmaker`,
      subject: `${DIVISIONS[b.div].name} or ${atHome}?`,
      body: `The win over ${opp ? fullName(opp) : "the opponent"} puts you at #${there} at ${atNew} after ${fights} there, ${here === null ? `and unranked at ${atHome}` : `against #${here} at ${atHome}`}. ${The(p.id)} wants to know where to book the next fight. ${up ? "Moving up" : "Moving down"} makes ${atNew} home and keeps the #${there}. Going back means the next fights come at ${atHome}, and the ${atNew} place stays on that list as a second ranking for up to eighteen months without a fight there.`,
      needs: true,
      actions: lean ? [{ ...move, primary: true }, back] : [{ ...back, primary: true }, move],
      data: { to: b.div, choice: 1, ...fightData(ff) },
      facts: [
        { k: DIVISIONS[b.div].name, v: `#${there} after ${fights}`, tone: lean ? "good" : undefined },
        { k: DIVISIONS[f.div].name, v: here === null ? "Unranked" : `#${here}`, tone: lean ? undefined : "good" },
        { k: `The next fight at ${atNew}`, v: ff ? firstLine(ff) : out.first },
        ...out.gives.map((g) => ({ k: "A move gives up", v: g, tone: "warn" as const })),
        ...(out.size ? [{ k: "The body", v: out.size }] : []),
      ],
    });
  }
}

/** The answer to a no: stay, or move anyway. */
export function answerWeight(w: World, m: { fighter?: string; data?: Record<string, unknown> }, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : null;
  const to = m.data?.to as DivisionId | undefined;
  if (!f || !to) return "";
  if (action === "weight:stay") {
    // Turned down with a fight on the table: the matchmaker comes back to it in a month.
    const a = w.career.fc[f.id]?.weightAsk;
    if (m.data?.ask && a) {
      a.outcome = "stay";
      a.day = w.day;
    }
    return `Staying at ${DIVISIONS[f.div].name.toLowerCase()}.`;
  }
  if (action === "weight:other") {
    const not = [...String(m.data?.not ?? "").split(","), String(m.data?.first ?? "")].filter(Boolean);
    if (f.promo) adjustRapport(w, f, f.promo, -1, `Asked for another first opponent at ${DIVISIONS[to].name.toLowerCase()}`);
    const was = w.fighters[String(m.data?.first ?? "")];
    const c = moveCase(w, f, to);
    askFirstFight(w, f, to, { ...c, verdict: m.data?.prove ? "prove" : "yes" }, not);
    return `Asked for somebody other than ${was ? fullName(was) : "that"}: the matchmaker is back with one more name.`;
  }
  // The matchmaker asked after a win at another weight.
  if (action === "weight:back") return `Back to ${DIVISIONS[f.div].name.toLowerCase()}: the next fights come there. The place at ${DIVISIONS[to].name.toLowerCase()} stays on that list as a second ranking for up to eighteen months without a fight there.`;
  // The promotion asked for a move up after a miss.
  if (action === "weight:keep") {
    const fc = w.career.fc[f.id];
    if (fc) fc.missWarn = w.day;
    if (f.promo) adjustRapport(w, f, f.promo, -5, `Stayed at ${DIVISIONS[f.div].name.toLowerCase()} after the promotion asked for a move up`);
    return `Staying at ${DIVISIONS[f.div].name.toLowerCase()}: the next miss and the promotion makes the move.`;
  }
  if (action === "weight:up" || action === "weight:go" || action === "weight:take") {
    const chk = canMove(w, f, to);
    if (!chk.ok) return chk.why;
    return moveFor(w, f, to, m, { prove: !!m.data?.prove });
  }
  const chk = canMove(w, f, to);
  if (!chk.ok) return chk.why;
  if (f.promo) adjustRapport(w, f, f.promo, -8, `Moved to ${DIVISIONS[to].name.toLowerCase()} after the matchmaker said no`);
  return moveFor(w, f, to, m, { forced: true });
}

/**
 * The fighter fights at another weight from now on: the body adjusts, the rankings
 * follow, and a place earned there with a win is kept. Belts are the caller's
 * business (a move vacates them; a double champion keeps the one at the new weight).
 */
/**
 * How a move up changes a fighter, by how hard the old cut was: someone drying out to make the
 * old limit is a different fighter without it (fresher, a better chin, the gas tank back), while
 * someone who was already the right size gives away strength to bigger men.
 */
export function moveUpKind(f: Fighter, from: DivisionId, to: DivisionId): "freed" | "even" | "small" {
  const cut = (f.walk - DIVISIONS[from].limit) / DIVISIONS[from].limit;
  if (cut >= 0.14) return "freed";
  return sizeAt(f, to).kind === "small" ? "small" : "even";
}

/** What the weight they fight at asks of a fighter's frame: nothing at or below the one they started at. */
function burden(f: Fighter): { want: number; small: number } {
  const above = !!f.home && DIVISIONS[f.div].order > DIVISIONS[f.home].order;
  return { want: above ? dragAt(f, f.div) : 0, small: above ? Math.round(shortFor(f, f.div) * 100) / 100 : 0 };
}

/**
 * The weight carried on a frame short for it, the same for everybody. Above the division they
 * started at, a short fighter puts on muscle the height doesn't hold for free: the speed pays
 * first, then the footwork and the gas tank; and against bigger opponents the strength, the
 * wrestling, the power and the chin count for less. A frame that fits pays nothing. Nobody simply
 * trains it away: what they can still become comes down by as much. Coming back down gives it all back.
 */
function carry(f: Fighter): void {
  const { want, small } = burden(f);
  const d = Math.round((want - (f.drag ?? 0)) * 100) / 100;
  const s = Math.round((small - (f.small ?? 0)) * 100) / 100;
  f.drag = want || undefined;
  f.small = small || undefined;
  if (!d && !s) return;
  const before = ovrOf(f.attrs);
  payFrame(f.attrs, d, s);
  f.hid.pot = Math.round((f.hid.pot - (before - ovrOf(f.attrs))) * 100) / 100;
}

/**
 * Old saves: the world's fighters who went up on a frame too short for it did it for free (a 5'7"
 * lightweight held the welterweight belt for years). They carry the weight from now on. The
 * player's own fighters keep what they have: the next move is the first that counts.
 */
export function settleClimbs(w: World): void {
  for (const f of Object.values(w.fighters)) {
    if (f.small !== undefined || !f.home || f.status !== "active") continue;
    if (!f.ctrl) {
      carry(f);
      continue;
    }
    // Marked only where there is something to forgive: a career opened is the career that was saved.
    const { want, small } = burden(f);
    if (small || (want && f.drag === undefined)) {
      f.drag ??= 0;
      f.small = 0;
    }
  }
}

/** Too short for the next weight up: the walking weight comes down instead, as far as the cut stays a normal one. */
function trimDown(f: Fighter): void {
  const limit = DIVISIONS[f.div].limit;
  f.walk = Math.round(Math.min(f.walk, Math.max(limit * 1.12, f.walk * 0.95)) * 10) / 10;
  f.attrs.strength = clamp(f.attrs.strength - 0.1, 1, 20);
}

/**
 * A promotion that doesn't run the fighter's weight: whoever signs there fights at one it does, the
 * fight's own (`want`) or the nearest (a strawweight at MVP is a flyweight). A player is told.
 */
export function fitWeight(w: World, f: Fighter, want?: DivisionId): void {
  const runs = f.promo ? PROMOTIONS[f.promo].divisions : [];
  if (!f.promo || runs.includes(f.div)) return;
  const from = f.div;
  const off = (d: DivisionId) => Math.abs(DIVISIONS[d].limit - DIVISIONS[from].limit);
  const near = runs.filter((d) => DIVISIONS[d].sex === DIVISIONS[from].sex).sort((a, b) => off(a) - off(b))[0];
  const to = want && runs.includes(want) ? want : near;
  if (!to) return;
  shiftWeight(w, f, to);
  const at = DIVISIONS[to].name.toLowerCase();
  if (f.ctrl) notify(w, { kind: "info", fighter: f.id, from: "Head coach", subject: `${DIVISIONS[to].order > DIVISIONS[from].order ? "Up" : "Down"} to ${at}`, body: `${The(f.promo)} runs no ${DIVISIONS[from].name.toLowerCase()} division, so you fight at ${at} there (${DIVISIONS[to].limit} lb).` });
}

export function shiftWeight(w: World, f: Fighter, to: DivisionId): void {
  const from = f.div;
  // A belt stays at its weight: given up with it, unless there's one at the new weight too (a champion of both).
  const ps = f.promo ? w.promos[f.promo] : undefined;
  if (ps && f.promo && ps.champs[to] !== f.id && ps.interim[to] !== f.id && (ps.champs[from] === f.id || ps.interim[from] === f.id)) vacateOne(w, f, f.promo, from, "weight", to);
  const up = DIVISIONS[to].order > DIVISIONS[from].order;
  const kind = up ? moveUpKind(f, from, to) : null;
  if (up) f.home ??= from;
  f.div = to;
  touchRoster(w, f);
  // The world's fighters fill out a little at a heavier weight, as far as the frame goes (the player sets their own).
  if (up && !f.ctrl) f.walk = Math.round(Math.max(f.walk, Math.min(f.walk + (DIVISIONS[to].limit - DIVISIONS[from].limit) * 0.25, frameRange(f, ageAt(f.birth, w.day)).hi, bodyWalkRange(to)[1])) * 10) / 10;
  // Results at the new weight were kept as a second place there; now it is the fighter's own,
  // and the place earned there is kept.
  const earned = f.xw?.find((x) => x.promo === f.promo && x.div === to && x.score !== undefined && x.beat.length > x.lost);
  if (f.xw) f.xw = f.xw.filter((x) => x.div !== to);
  const a = f.attrs;
  if (kind === "freed") {
    // The cut was taking more than it gave: no more drained nights.
    a.cardio = clamp(a.cardio + 0.6, 1, 20);
    a.chin = clamp(a.chin + 0.3, 1, 20);
    a.recovery = clamp(a.recovery + 0.4, 1, 20);
    a.strength = clamp(a.strength - 0.2, 1, 20);
  } else if (kind === "small") {
    a.strength = clamp(a.strength - 0.9, 1, 20);
    a.power = clamp(a.power - 0.4, 1, 20);
    a.speed = clamp(a.speed + 0.3, 1, 20);
    a.cardio = clamp(a.cardio + 0.3, 1, 20);
  } else if (up) {
    a.strength = clamp(a.strength - 0.5, 1, 20);
    a.power = clamp(a.power - 0.2, 1, 20);
    a.speed = clamp(a.speed + 0.2, 1, 20);
    a.cardio = clamp(a.cardio + 0.4, 1, 20);
  } else {
    a.strength = clamp(a.strength + 0.7, 1, 20);
    a.power = clamp(a.power + 0.3, 1, 20);
    a.speed = clamp(a.speed - 0.2, 1, 20);
    a.cardio = clamp(a.cardio - 0.5, 1, 20);
    a.chin = clamp(a.chin - 0.2, 1, 20);
  }
  carry(f);
  f.elo = Math.round(f.elo - 30);
  if (earned?.score !== undefined) f.elo = Math.max(f.elo, Math.round(earned.score - activityScore(w, f)));
  touch(w);
  if (f.promo && PROMOTIONS[f.promo].rankSize) updateRankings(w, f.promo, [from, to].filter((d) => PROMOTIONS[f.promo!].divisions.includes(d)));
}

/**
 * The world's fighters change weight too, the way the sport does: a big cutter drained by the
 * cut goes up if the height and the reach fit there (often the better for it), and a fighter on a losing run who can make the weight
 * tries the division below. Never a belt holder, never with a fight booked; a few a year.
 */
export function aiWeightMonthly(w: World, rng: Rng): void {
  for (const f of Object.values(w.fighters)) {
    if (f.ctrl || f.status !== "active" || !f.promo || f.amateur) continue;
    const p = PROMOTIONS[f.promo];
    if (p.tier === "amateur" || p.tier === "tryout") continue;
    if (f.booked && w.bouts[f.booked]?.status === "booked") continue;
    const ps = w.promos[f.promo];
    if (ps.champs[f.div] === f.id || ps.interim[f.div] === f.id) continue;
    const nb = neighbourDivisions(f.div);
    const age = ageAt(f.birth, w.day);
    const cut = (f.walk - DIVISIONS[f.div].limit) / DIVISIONS[f.div].limit;
    if (nb.up && p.divisions.includes(nb.up) && cut >= 0.16 && age >= 24 && rng.chance(0.02)) {
      // A thick build on a short frame: the next weight is for longer men, so the cut gets easier another way.
      if (frameFit(f, nb.up) < TOO_SHORT) {
        trimDown(f);
        continue;
      }
      const to = nb.up;
      const from = f.div;
      shiftWeight(w, f, to);
      if (p.tier !== "local" || f.pop >= 30) addNews(w, { kind: "other", promo: f.promo, fighters: [f.id], text: `${fullName(f)} is done cutting to ${DIVISIONS[from].limit} lb: up to ${DIVISIONS[to].name.toLowerCase()} from the next fight.` });
      continue;
    }
    if (nb.down && p.divisions.includes(nb.down) && f.streak <= -2 && age <= 33 && f.walk <= DIVISIONS[nb.down].limit * 1.15 && rng.chance(0.04)) {
      const to = nb.down;
      const from = f.div;
      shiftWeight(w, f, to);
      if (p.tier !== "local" || f.pop >= 30) addNews(w, { kind: "other", promo: f.promo, fighters: [f.id], text: `After ${-f.streak} losses in a row at ${DIVISIONS[from].name.toLowerCase()}, ${fullName(f)} drops to ${DIVISIONS[to].name.toLowerCase()}.` });
    }
  }
}

/** The walking weight drifts toward the target: about 1.5 lb a month up, 2.5 down. */
export function walkMonthly(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    // A body still filling out: the frame grows a little each month into the mid-twenties.
    if (f && f.status === "active" && ageAt(f.birth, w.day) < 25) f.frame = Math.round((frameOf(f) + 0.12) * 100) / 100;
    const fc = w.career.fc[id];
    if (!f || !fc?.walkTarget) continue;
    const d = fc.walkTarget - f.walk;
    if (Math.abs(d) < 0.5) continue;
    const age = ageAt(f.birth, w.day);
    const fr = frameRange(f, age);
    // Past what the frame carries, the weight comes on slowly and the extra is mostly slow weight;
    // under it, the body is being dried out.
    const over = d > 0 && f.walk >= fr.hi;
    const under = d < 0 && f.walk <= fr.lo;
    // The nutritionist's Planning: the walking weight moves where it should, sooner.
    const step = (d > 0 ? (age > 33 ? 1 : 1.5) * (over ? 0.35 : 1) : 2.5 * (under ? 0.5 : 1)) * (1 + (staffNum(w, f, "nutrition", 1) - 10) * 0.04);
    const was = f.walk;
    f.walk = Math.round((f.walk + clamp(d, -step, step)) * 10) / 10;
    if (f.div === "HW") {
      // A heavyweight is whatever the weight makes of them: quicker and fitter on the way down,
      // stronger and heavier-handed on the way up, the same pounds either way (data/body.ts).
      for (const [k, v] of Object.entries(heavyEffects(f.walk - was)) as [AttrKey, number][]) f.attrs[k] = clamp(f.attrs[k] + v, 1, 20);
    } else {
      // Bulking adds a little strength; slimming down costs a little.
      f.attrs.strength = clamp(f.attrs.strength + (d > 0 ? (over ? 0.02 : 0.05) : under ? -0.08 : -0.04), 1, 20);
    }
    if (over) {
      f.attrs.speed = clamp(f.attrs.speed - 0.04, 1, 20);
      f.attrs.cardio = clamp(f.attrs.cardio - 0.04, 1, 20);
    }
    if (under) {
      f.attrs.chin = clamp(f.attrs.chin - 0.03, 1, 20);
      f.attrs.recovery = clamp(f.attrs.recovery - 0.03, 1, 20);
    }
  }
}

/** The walking weights the player can aim for: a heavyweight anywhere in the class, everyone else over the limit. */
export function walkRange(div: DivisionId): [number, number] {
  if (div === "HW") return bodyWalkRange(div);
  const limit = DIVISIONS[div].limit;
  return [Math.round(limit * 1.02), Math.round(limit * 1.2)];
}

export { money };
