// The market as a comparison (roadmap item 3): what each candidate adds over whoever does the job
// now, what they cost, and the coach's pick. The numbers read are the ones the player can see: on
// Hard a stranger's are ranges, and the pick reads their middles, never the truth behind them.

import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, TIER_RANK } from "../data/promotions";
import type { Fighter, SessionId, StaffMember, TeamRole, World } from "../model/types";
import { coachQuality, SESSIONS } from "./training";
import { oneOnOne, wageOf } from "./staff";
import { hireBlock, qualityOf, shownNums, specFits } from "./people";
import { slotOf } from "../data/fightstyles";
import { fightStyle } from "../world/fightstyle";
import { levers } from "./difficulty";
import { scoutHit, scoutOf } from "./scout";

/** A person's quality as the player can read it: the true one, or from the middle of the ranges. */
export function seenQ(w: World, p: StaffMember): number {
  const s = shownNums(w, p);
  if (!s.some(Array.isArray)) return p.q;
  return qualityOf(s.map((v) => (Array.isArray(v) ? (v[0] + v[1]) / 2 : v)) as [number, number, number]);
}

/** The middle of a number as shown: itself, or the middle of its range. */
export function seenNum(v: number | [number, number]): number {
  return Array.isArray(v) ? (v[0] + v[1]) / 2 : v;
}

/** The role's sessions now: the gym's coach, or the one of your own already hired. */
export function roleNow(w: World, f: Fighter, role: TeamRole): number {
  const fc = w.career.fc[f.id];
  if (role === "nutrition" || role === "pr") return fc?.team?.[role] ?? 0;
  // The report's odds of a right line, in percent: your scout's, the gym's analyst's, or your own read.
  if (role === "scout") return Math.round(scoutHit(scoutOf(w, f).n) * 100);
  const g = w.gyms[f.gym];
  // A head coach of your own runs the week in place of the gym's (career/staff.ts coachFor).
  if (role === "head") return fc?.team?.head ?? coachQuality(g, "head");
  const own = fc?.team?.[role];
  const gq = coachQuality(g, role as "striking");
  return own ? Math.max(gq, own) + oneOnOne(own) : gq;
}

/** The role's sessions with this person in it. */
function roleWith(w: World, f: Fighter, p: StaffMember): number {
  const q = seenQ(w, p);
  if (p.role === "scout") return Math.round(scoutHit(shownNums(w, p).map(seenNum) as [number, number, number]) * 100);
  if (p.role === "nutrition" || p.role === "pr" || p.role === "head") return q;
  return Math.max(coachQuality(w.gyms[f.gym], p.role as "striking"), q) + oneOnOne(q);
}

/** What the role's sessions gain, in percent of their growth: below zero, a step down. */
export function addsPct(w: World, f: Fighter, p: StaffMember): number {
  if (p.role === "nutrition" || p.role === "pr") return 0;
  // A scout: the points of a line's odds gained.
  if (p.role === "scout") return roleWith(w, f, p) - roleNow(w, f, "scout");
  const now = roleNow(w, f, p.role);
  const next = roleWith(w, f, p);
  return Math.round(((0.55 + next / 110) / (0.55 + now / 110) - 1) * 1000) / 10;
}

/** A coach whose specialty is the style the fighter fights in: teaches it 30% faster. */
export function yourStyle(f: Fighter, p: StaffMember): boolean {
  const kind = p.role === "striking" ? "strike" : p.role === "wrestling" ? "wrestle" : p.role === "grappling" ? "grapple" : null;
  return !!kind && specFits(p.spec, slotOf(fightStyle(f), kind).id);
}

/** Whether the bank carries half a year of this person's wages (a head coach is paid from purses). */
export function affordable(w: World, p: StaffMember): boolean {
  // A scout: four camps' fees.
  if (p.role === "scout") return (p.fee ?? 0) * 4 <= Math.max(0, w.career.money);
  return p.role === "head" || wageOf(p.q, p) * levers(w).cost * 26 <= Math.max(0, w.career.money);
}

/**
 * The coach's pick: the most added for what the bank can carry, a near tie going to the cheaper
 * one. Nobody when nobody adds anything, or nobody would take the fighter on.
 */
export function coachPick(w: World, f: Fighter, role: TeamRole, list: StaffMember[]): StaffMember | null {
  const fc = w.career.fc[f.id];
  let best: StaffMember | null = null;
  let top = -Infinity;
  for (const p of list) {
    if (p.role !== role || hireBlock(w, f, p) || !affordable(w, p)) continue;
    const gain = role === "nutrition" || role === "pr" ? seenQ(w, p) - (fc?.team?.[role] ?? 0) : addsPct(w, f, p) * (yourStyle(f, p) ? 1.3 : 1);
    if (gain <= 0) continue;
    // A point of gain is worth about $400 a week; a head coach's share, half a point a percent.
    const score = gain - (role === "head" ? (p.cut ?? 10) * 0.5 : role === "scout" ? (p.fee ?? 0) / 600 : wageOf(p.q, p) / 400);
    if (score > top) {
      top = score;
      best = p;
    }
  }
  return best;
}

export interface BestHire {
  role: TeamRole;
  p: StaffMember;
  /** What the role's sessions gain (addsPct), and how many of the week's ten they are. */
  adds: number;
  n: number;
}

/**
 * The hire that would help most now, over the whole of the week's work: a coach for the side the
 * week trains comes before one whose sessions it skips. A nutritionist when the cuts are hard, a
 * scout from the regional stage on, a publicist for a name worth selling. Null when nobody would
 * add enough to matter.
 */
export function bestHire(w: World, f: Fighter, week: SessionId[]): BestHire | null {
  const pool = w.career.staffMarket?.pool ?? [];
  const own = w.career.fc[f.id]?.team;
  const tier = f.promo ? TIER_RANK[PROMOTIONS[f.promo].tier] : 0;
  const cut = ((f.walk - DIVISIONS[f.div].limit) / f.walk) * 100;
  let best: BestHire | null = null;
  let top = 0.6;
  for (const role of ["head", "striking", "wrestling", "grappling", "sc", "nutrition", "scout", "pr"] as TeamRole[]) {
    const p = coachPick(w, f, role, pool);
    if (!p) continue;
    const n = week.filter((s) => SESSIONS[s].area === role).length;
    const adds = addsPct(w, f, p);
    // In percent of the week's growth; the others weighed to stand beside it.
    const v = role === "nutrition" ? (own?.nutrition ? 0 : Math.max(0, cut - 6.5) * 0.7)
      : role === "scout" ? (tier >= 2 ? adds * (f.booked ? 0.12 : 0.07) : 0)
      : role === "pr" ? (own?.pr || tier < 3 ? 0 : f.pop * 0.02)
      : (adds * n) / 10;
    if (v > top) {
      top = v;
      best = { role, p, adds, n };
    }
  }
  return best;
}
