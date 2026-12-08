// Moving camps and moving weight. Elite rooms pick who they take, moving
// costs money and a few weeks of settling in; a new weight class changes the
// cut, the strength of the opposition and the rankings.

import { clamp, money } from "../core/util";
import type { Rng } from "../core/rng";
import { ageAt, fmtDate } from "../core/time";
import { countryOf } from "../data/countries";
import { DIVISIONS, ladderOf, neighbourDivisions, typicalWalk, type DivisionId } from "../data/divisions";
import { PROMOTIONS, TIER_RANK } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Fighter, Gym, MMAEvent, World } from "../model/types";
import { boutLimit } from "./shortnotice";
import { sizeAt, walkRange as bodyWalkRange } from "../data/body";
import { addNews, coachOf, fullName, gymMembers, gymPlace, isChampion, rankOf, rosterOf, touch, withRng, touchRoster } from "../world/core";
import { vacate } from "../world/titles";
import { activityScore, updateRankings } from "../world/rankings";
import { notify } from "./inbox";
import { ledger } from "./money";
import { declineFight } from "./offers";
import { adjustRapport, rapport } from "./promoter";
import { moveStep, standingText, stepBand, stepText } from "./standing";

export function gymQuality(g: Gym): number {
  const c = g.coaches;
  return Math.round((c.head * 1.3 + c.striking + c.grappling + c.wrestling + c.sc * 0.8 + g.facilities * 0.9) / 6);
}

export function gymFee(g: Gym): number {
  if (g.owner) return 0;
  return g.rep >= 80 ? 15 : g.rep >= 70 ? 12 : 10;
}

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

export function moveCost(f: Fighter, g: Gym): number {
  const home = countryOf(f.country);
  if (g.country === f.country) return 1500;
  if (countryOf(g.country).region === home.region) return 4000;
  return 9000;
}

/** The career's own gym, for this fighter: the fighter's own, or the agency's for a client. */
function ownFor(w: World, f: Fighter, g: Gym): boolean {
  return g.owner === f.id || (g.owner === "agency" && w.career.mode === "manager" && w.career.fighters.includes(f.id));
}

export function gymOptions(w: World, f: Fighter): GymOption[] {
  const o = ovrOf(f.attrs);
  const tier = f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 1;
  return Object.values(w.gyms)
    .filter((g) => g.id !== f.gym && (!g.owner || ownFor(w, f, g)))
    .map((g) => {
      const own = ownFor(w, f, g);
      const members = gymMembers(w, g.id).filter((x) => x.status === "active");
      const best = members.slice().sort((a, b) => ovrOf(b.attrs) - ovrOf(a.attrs))[0] ?? null;
      const champs = members.filter((x) => isChampion(w, x)).length;
      const ranked = members.filter((x) => (x.promo === "ufc" || x.promo === "pfl" || x.promo === "one") && (rankOf(w, x) ?? 0) > 0).length;
      // Elite rooms are choosy; everyone else takes paying members.
      const bar = (g.rep - 55) * 0.9;
      const pull = (o - 50) + tier * 4 + f.pop * 0.3;
      const chance = own ? 1 : g.rep < 60 ? 0.97 : clamp(0.5 + (pull - bar) / 25, 0.03, 0.97);
      const why = own ? (g.owner === "agency" ? "Your agency's gym" : "Your own gym") : g.rep >= 75 ? (chance > 0.6 ? "Interested: your level fits the room" : "An elite room: they want proven fighters") : "Open to new members";
      return { g, quality: gymQuality(g), members: members.length, best, champs, ranked, known: gymStrength(g), chance, cost: moveCost(f, g), why };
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
  const ok = withRng(w, (rng) => rng.chance(opt.chance));
  if (!ok) return `${g.name} passed for now. Win a couple more and ask again.`;
  const old = w.gyms[f.gym];
  // Leaving a gym of two years or more is leaving people: the morale takes it.
  const years = fc.gymSince === undefined ? 3 : (w.day - fc.gymSince) / 365;
  const loyal = old && years >= 2;
  if (loyal) fc.morale = Math.max(0, (fc.morale ?? 60) - 6);
  f.gym = g.id;
  touchRoster(w, f);
  g.fee = gymFee(g);
  fc.adapt = 4;
  fc.gymSince = w.day;
  if (w.career.mode === "fighter") ledger(w, { amount: -opt.cost, what: `Moving to ${g.name}`, cat: "travel", fighter: f.id });
  else ledger(w, { amount: -Math.round(opt.cost * 0.3), what: `Share of ${fullName(f)}'s move to ${g.name}`, cat: "travel", fighter: f.id });
  notify(w, { kind: "training", fighter: f.id, from: coachOf(g), subject: `Welcome to ${g.name}`, body: `${fullName(f)} joins ${g.name} in ${gymPlace(g)}${old ? `, leaving ${old.name}` : ""}. Expect a few weeks of settling in before training runs at full speed, and about a year before the room feels like home. The gym takes ${g.fee}% of purses.${loyal ? ` Saying goodbye at ${old!.name} after ${Math.floor(years)} years is hard on everyone.` : ""}` });
  if (f.pop > 30) addNews(w, { kind: "signing", fighters: [f.id], text: `${fullName(f)} moves camps to ${g.name}.` });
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
export function frameText(height: number, walk: number, div: DivisionId, build?: Fighter["build"], age?: number): string {
  const fr = frameFor(height, walk, div, build);
  const hi = Math.round(fr * (1 + growRoom(age)));
  const reach: string[] = [];
  let d: DivisionId | undefined = neighbourDivisions(div).up;
  for (let k = 0; k < 2 && d; k++) {
    const [lo, top] = bodyWalkRange(d);
    const best = Math.min(hi, top);
    const small = best < lo || (fr < lo && best < lo + (top - lo) * 0.3);
    reach.push(`${DIVISIONS[d].name.toLowerCase()} ${small ? "would be too big for it" : k === 0 ? "is in reach" : "is in reach too: a rare frame"}`);
    if (small) break;
    d = neighbourDivisions(d).up;
  }
  return `Frame: built to walk around ${Math.round(fr)} lb, and to carry up to about ${hi} lb. ${reach.length ? reach.join("; ").replace(/^./, (c) => c.toUpperCase()) + "." : ""}`;
}

/**
 * How the fighter's size reads at a division: walking under the weight its fighters usually carry
 * (undersized), within it, or over. The pounds given away are against the division's middle.
 */
export { sizeAt };

/** What a move would do to the body: where the frame lets the walking weight go, and how big that is at the new weight. */
export function sizeOutlook(f: Fighter, to: DivisionId, age?: number): string {
  const up = DIVISIONS[to].order > DIVISIONS[f.div].order;
  const fr = frameRange(f, age);
  const at = DIVISIONS[to].name.toLowerCase();
  const [lo, hi] = bodyWalkRange(to);
  if (up && (f.walk - DIVISIONS[f.div].limit) / DIVISIONS[f.div].limit >= 0.14) return `Size: cutting ${Math.round(((f.walk - DIVISIONS[f.div].limit) / DIVISIONS[f.div].limit) * 100)}% to make ${DIVISIONS[f.div].limit} lb is draining the fighter. At ${at} the cut is easy: fresher on the night, the chin and the gas tank back. Some fighters are a different fighter for it.`;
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
  if (f.booked && w.bouts[f.booked]?.status === "booked") return { ok: false, why: "Finish the booked fight first." };
  if (f.promo && !PROMOTIONS[f.promo].divisions.includes(to)) return { ok: false, why: `${PROMOTIONS[f.promo].short} doesn't run that division.` };
  const limit = DIVISIONS[to].limit;
  if (j < i && f.walk > limit * 1.16) return { ok: false, why: `Too heavy: walking at ${f.walk} lb, the cut to ${limit} would be dangerous. Get under ${Math.floor(limit * 1.16)} lb first.` };
  return { ok: true, why: j > i ? "Bigger opponents, an easier cut." : "Smaller opponents, a harder cut.", vacates: isChampion(w, f) };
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
  if (!f.promo || !PROMOTIONS[f.promo].rankSize) return { gives, ranks: "No rankings here", first: "The matchmaker's usual pick", size };
  const n = PROMOTIONS[f.promo].rankSize;
  const st = standingFor(w, f, to);
  const xw = f.xw?.find((x) => x.promo === f.promo && x.div === to);
  const earned = !!xw && xw.score !== undefined && xw.beat.length > xw.lost;
  const ranks = starOf(w, f) ? `Ranked at ${at} straight away: a champion's name counts` : earned ? `Ranked at ${at} straight away: the win there already counts` : `Unranked at ${at} until the first fight there. Win it and you come in at the level of the one you beat`;
  const step = moveStep(st.rank, st.champ, { wins: xw?.beat.length, ...opts });
  const names = movePool(w, f, to, step).slice(0, 2).map((x) => x.surname);
  const by = st.back ? `${standingText(st.rank, st.champ, to)} from before` : standingText(st.rank, st.champ, f.div);
  return { gives, size, ranks, first: `${stepText(step, n)}${names.length ? ` (${names.join(", ")})` : ""}, matched by ${by}${opts.prove ? " and a test first" : ""}` };
}

function movePool(w: World, f: Fighter, to: DivisionId, step: number): Fighter[] {
  if (!f.promo) return [];
  const [lo, hi] = stepBand(step, PROMOTIONS[f.promo].rankSize);
  const ids = w.promos[f.promo].ranks[to] ?? [];
  if (lo === 0) return [];
  return ids.map((id, i) => ({ x: w.fighters[id], n: i + 1 })).filter((y) => y.x && y.n >= lo && y.n <= hi && y.x.status === "active").map((y) => y.x);
}

export function moveDivision(w: World, f: Fighter, to: DivisionId, opts: { prove?: boolean; forced?: boolean } = {}): string {
  const chk = canMove(w, f, to);
  if (!chk.ok) return chk.why;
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
  const out = ranked ? moveOutlook(w, f, to, opts) : null;
  if (chk.vacates) vacate(w, f, "moved");
  for (const o of w.career.fightOffers) if (o.fighter === f.id && o.status === "open") declineFight(w, o.id, true, "moved");
  if (ranked && promo) {
    // The place left behind is kept eighteen months, for a move back.
    const keep = (f.standing ?? []).filter((s) => s.div !== from && s.div !== to && w.day - s.day <= KEEP_STANDING);
    if (left.rank !== null || left.champ) keep.push({ promo, div: from, rank: left.rank !== null && left.rank > 0 ? left.rank : null, champ: left.champ || left.rank === 0, day: w.day });
    f.standing = keep.length ? keep : undefined;
    f.moved = { promo, from, day: w.day, rank: st.rank, champ: st.champ || undefined, star: star || undefined, wins: xw?.beat.length || undefined, earned: earned || undefined, prove: opts.prove || undefined, forced: opts.forced || undefined };
  } else f.moved = undefined;
  const lastMove = DIVISIONS[to].order > DIVISIONS[from].order ? moveUpKind(f, from, to) : null;
  shiftWeight(w, f, to);
  const r = rankOf(w, f);
  const at = DIVISIONS[to].name.toLowerCase();
  const rankLine = !ranked ? "" : r ? ` Ranked #${r} at ${at} straight away${star ? ": a champion's name counts" : ": the win here already counts"}.` : ` Unranked at ${at} until the first fight there: win it and the rankings take ${f.surname} in at the level of the one beaten.`;
  const firstLine = f.moved && out ? ` The first fight: ${out.first.replace(/^./, (c) => c.toLowerCase())}.` : "";
  notify(w, { kind: "info", fighter: f.id, from: "Head coach", subject: `${up ? "Up" : "Down"} to ${at}`, body: `${fullName(f)} now fights at ${at} (${DIVISIONS[to].limit} lb).${chk.vacates ? " The belt at the old weight is vacated." : ""}${rankLine}${firstLine}` });
  // The news, with the standing that comes along.
  const was = left.champ ? `${DIVISIONS[from].name.toLowerCase()} champion ` : left.rank ? `#${left.rank} ${DIVISIONS[from].name.toLowerCase()} ` : "";
  if (was || f.pop > 25 || chk.vacates) addNews(w, { kind: "other", promo: promo ?? undefined, fighters: [f.id], big: !!left.champ, text: `${was ? `${left.champ ? "The" : "Former"} ${was}` : ""}${fullName(f)} moves ${up ? "up" : "down"} to ${at}.` });
  const done = DIVISIONS[to].order > DIVISIONS[from].order ? lastMove : null;
  return `Moved to ${DIVISIONS[to].name}.${done === "freed" ? " No more brutal cuts: fresher on fight night, the chin and the gas tank back." : done === "small" ? " Small for the division: the size gap will tell against bigger opponents." : ""}`;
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
  const score = Math.round(clamp(45 + R.reduce((a, x) => a + x.d, 0), 0, 100));
  R.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  return { score, verdict: score >= 60 ? "yes" : score >= 40 ? "prove" : "no", reasons: R };
}

/** Whether the fighter can ask now, or why not. */
export function canAsk(w: World, f: Fighter, to: DivisionId): MoveCheck {
  const chk = canMove(w, f, to);
  if (!chk.ok) return chk;
  const a = w.career.fc[f.id]?.weightAsk;
  if (a && a.outcome === undefined) return { ok: false, why: `Waiting for the ${PROMOTIONS[f.promo!].short}'s answer about ${DIVISIONS[a.to].name.toLowerCase()} (by ${fmtDate(a.due)}).` };
  if (a && a.outcome === "no" && w.day < a.day + COOL_OFF) return { ok: false, why: `The ${PROMOTIONS[f.promo!].short} said no on ${fmtDate(a.day)}: ask again from ${fmtDate(a.day + COOL_OFF)}.` };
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
  return `Asked the ${PROMOTIONS[f.promo!].short} about ${DIVISIONS[to].name.toLowerCase()}: the answer comes by ${fmtDate(due)}.`;
}

/** Daily: the answers that are due. */
export function weightAskDaily(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const a = w.career.fc[id]?.weightAsk;
    if (!f || !a || a.outcome !== undefined || w.day < a.due) continue;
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
      notify(w, {
        kind: "contract",
        fighter: f.id,
        from: `${short} matchmaker`,
        subject: `No to ${at}, for now`,
        body: `The ${short} doesn't want ${f.surname} at ${at} yet. Moving anyway is possible, but the matchmaker won't forget it: the relationship takes a hit, and the first fight there is against an unranked opponent, with nothing brought along. Ask again from ${fmtDate(w.day + COOL_OFF)}.`,
        needs: true,
        actions: [
          { id: "weight:stay", label: "Stay at the weight", primary: true },
          { id: "weight:force", label: `Move to ${at} anyway`, danger: true },
        ],
        data: { to: a.to },
        facts,
      });
      continue;
    }
    const prove = c.verdict === "prove";
    const out = moveOutlook(w, f, a.to, { prove });
    moveDivision(w, f, a.to, { prove });
    notify(w, {
      kind: "contract",
      fighter: f.id,
      from: `${short} matchmaker`,
      subject: prove ? `${DIVISIONS[a.to].name}: yes, but prove it` : `${DIVISIONS[a.to].name}: yes`,
      body: prove
        ? `The ${short} agrees to the move, on one condition: a test first. The first fight at ${at} will be ${out.first.replace(/^./, (x) => x.toLowerCase())}.`
        : `The ${short} likes the move and has a first fight in mind: ${out.first.replace(/^./, (x) => x.toLowerCase())}.`,
      facts,
    });
  }
}

/** Over by more than this many pounds, or a second miss inside two years: the promotion wants the fighter a weight up. */
const MISS_BIG = 3;
const MISS_AGAIN = 730;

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
      shiftWeight(w, f, u.to);
      addNews(w, { kind: "other", promo: ev.promo, fighters: [f.id], text: `After ${u.why}, the ${p.short} moves ${fullName(f)} up to ${DIVISIONS[u.to].name.toLowerCase()}.` });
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
      const prior = (f.misses ?? []).filter((d) => w.day - d <= MISS_AGAIN && d !== b.day);
      f.misses = [...prior, b.day];
      if (!p.rankSize || (p.tier !== "major" && p.tier !== "league") || f.promo !== ev.promo) continue;
      if (over <= MISS_BIG && prior.length === 0) continue;
      const up = neighbourDivisions(f.div).up;
      if (!up || !p.divisions.includes(up)) continue;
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
          notify(w, { kind: "contract", fighter: f.id, from: `${p.short} matchmaker`, subject: `Moved up to ${at}`, body: `${why.replace(/^./, (c) => c.toUpperCase())}, after the promotion asked for a move up and ${f.surname} stayed. That was the last chance: the ${p.short} books ${f.surname} at ${at} from now on.` });
          continue;
        }
        notify(w, {
          kind: "contract",
          fighter: f.id,
          from: `${p.short} matchmaker`,
          subject: `The ${p.short} wants you at ${at}`,
          body: `${why.replace(/^./, (c) => c.toUpperCase())}. The ${p.short} has seen enough at ${DIVISIONS[f.div].name.toLowerCase()} (${DIVISIONS[f.div].limit} lb): it wants ${f.surname} at ${at} (${DIVISIONS[up].limit} lb) from the next fight. Staying is possible, but the matchmaker won't like it, and another miss means the move is made for you.`,
          needs: true,
          actions: [
            { id: "weight:up", label: `Move up to ${at}`, primary: true },
            { id: "weight:keep", label: "Stay and make weight", danger: true },
          ],
          data: { to: up },
          facts: [
            { k: "The miss", v: `${over.toFixed(1)} lb over`, tone: "bad" },
            { k: "Misses in two years", v: String(prior.length + 1), tone: prior.length ? "bad" : "warn" },
            { k: "Walking weight", v: `${Math.round(f.walk)} lb` },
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
      shiftWeight(w, f, up);
      addNews(w, { kind: "other", promo: ev.promo, fighters: [f.id], text: `After ${why}, the ${p.short} moves ${fullName(f)} up to ${at}.` });
    }
  }
}

/** The answer to a no: stay, or move anyway. */
export function answerWeight(w: World, m: { fighter?: string; data?: Record<string, unknown> }, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : null;
  const to = m.data?.to as DivisionId | undefined;
  if (!f || !to) return "";
  if (action === "weight:stay") return `Staying at ${DIVISIONS[f.div].name.toLowerCase()}.`;
  // The promotion asked for a move up after a miss.
  if (action === "weight:keep") {
    const fc = w.career.fc[f.id];
    if (fc) fc.missWarn = w.day;
    if (f.promo) adjustRapport(w, f, f.promo, -5, `Stayed at ${DIVISIONS[f.div].name.toLowerCase()} after the promotion asked for a move up`);
    return `Staying at ${DIVISIONS[f.div].name.toLowerCase()}: the next miss and the promotion makes the move.`;
  }
  if (action === "weight:up") {
    const chk = canMove(w, f, to);
    if (!chk.ok) return chk.why;
    return moveDivision(w, f, to);
  }
  const chk = canMove(w, f, to);
  if (!chk.ok) return chk.why;
  if (f.promo) adjustRapport(w, f, f.promo, -8, `Moved to ${DIVISIONS[to].name.toLowerCase()} after the matchmaker said no`);
  return moveDivision(w, f, to, { forced: true });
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

export function shiftWeight(w: World, f: Fighter, to: DivisionId): void {
  const from = f.div;
  const up = DIVISIONS[to].order > DIVISIONS[from].order;
  const kind = up ? moveUpKind(f, from, to) : null;
  f.div = to;
  touchRoster(w, f);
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
  f.elo = Math.round(f.elo - 30);
  if (earned?.score !== undefined) f.elo = Math.max(f.elo, Math.round(earned.score - activityScore(w, f)));
  touch(w);
  if (f.promo && PROMOTIONS[f.promo].rankSize) updateRankings(w, f.promo, [from, to]);
}

/**
 * The world's fighters change weight too, the way the sport does: a big cutter drained by the
 * cut goes up (often the better for it), and a fighter on a losing run who can make the weight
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
    const step = d > 0 ? (age > 33 ? 1 : 1.5) * (over ? 0.35 : 1) : 2.5 * (under ? 0.5 : 1);
    f.walk = Math.round((f.walk + clamp(d, -step, step)) * 10) / 10;
    // Bulking adds a little strength; slimming down costs a little.
    f.attrs.strength = clamp(f.attrs.strength + (d > 0 ? (over ? 0.02 : 0.05) : under ? -0.08 : -0.04), 1, 20);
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

export function walkRange(div: DivisionId): [number, number] {
  const limit = DIVISIONS[div].limit;
  return [Math.round(limit * 1.02), Math.round(limit * (div === "HW" ? 1.05 : 1.2))];
}

export { money };
