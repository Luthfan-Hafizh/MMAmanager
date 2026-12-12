// Trust and morale (roadmap item 40, team-and-camp.md stage 5). Morale is one number, the
// fighter's, with the reasons it moved kept beside it; trust runs between the fighter and each
// person on the team, with its reasons too. Personality plays out here: a fiery temper takes things
// harder both ways; loyalty decides how long someone works unpaid (career/staff.ts) and how easily
// another camp takes them (career/circle.ts); ego, how they take being overruled (career/coachread.ts).
//
// What they do: morale moves training a little (career/training.ts); the head coach's trust settles
// the fighter in the corner's minute (world/results.ts); trust that runs out ends with a resignation.

import type { Fighter, FighterCareer, StaffMember, TeamRole, TrustNote, World } from "../model/types";
import { clamp } from "../core/util";

export const trustOf = (p: StaffMember): number => p.trust ?? 50;

export function trustWord(t: number): string {
  return t >= 75 ? "Solid" : t >= 55 ? "Good" : t >= 35 ? "Shaky" : "Low";
}

export function moraleWord(m: number): string {
  return m >= 75 ? "High" : m >= 55 ? "Good" : m >= 35 ? "Low" : "Very low";
}

/** A note on the log: the same reason twice in a row adds up in one line. */
function noted(log: TrustNote[] | undefined, day: number, d: number, why: string, keep: number): TrustNote[] {
  const out = [...(log ?? [])];
  const last = out[out.length - 1];
  if (last && last.why === why) out[out.length - 1] = { day, d: last.d + d, why };
  else out.push({ day, d, why });
  return out.slice(-keep);
}

/** Trust moves, with its reason. A fiery temper takes it harder, the good and the bad. */
export function trustShift(w: World, p: StaffMember, d: number, why: string): number {
  const v = Math.round(d * (p.temper === "fiery" ? 1.4 : 1));
  if (!v) return 0;
  const before = trustOf(p);
  p.trust = clamp(before + v, 0, 100);
  const moved = p.trust - before;
  if (moved) p.trustLog = noted(p.trustLog, w.day, moved, why, 6);
  return moved;
}

/** Everyone on the fighter's own team, but one role if given. */
export function teamOf(w: World, f: Fighter, except?: TeamRole): StaffMember[] {
  const fc = w.career.fc[f.id];
  if (!fc?.team || !fc.staff) return [];
  return (Object.keys(fc.team) as TeamRole[]).filter((r) => r !== except && fc.team![r]).map((r) => fc.staff![r]).filter((p): p is StaffMember => !!p);
}

export function teamTrust(w: World, f: Fighter, d: number, why: string, except?: TeamRole): void {
  for (const p of teamOf(w, f, except)) trustShift(w, p, d, why);
}

/**
 * Morale moves, with its reason: one number, the fighter's (the career's copy follows it, for
 * the agency's clients). A reason given again in a row adds up in one line.
 */
export function moraleShift(w: World, f: Fighter, d: number, why: string): void {
  today = w.day;
  const v = Math.round(d);
  if (!v) return;
  const before = f.morale;
  f.morale = clamp(before + v, 0, 100);
  const fc = w.career.fc[f.id];
  if (!fc) return;
  fc.morale = f.morale;
  const moved = f.morale - before;
  if (moved) fc.moraleLog = noted(fc.moraleLog, w.day, moved, why, 8);
}

// Events move morale through their own small helpers (career/life.ts, twists.ts, eventstory.ts):
// the reason is the decision being answered when there is one (career/actions.ts sets it), and the
// day is the game's day as the last day was played (sim/advance.ts sets it).
let today = 0;
let because: string | null = null;

export function moraleDay(day: number): void {
  today = day;
}

/** While a decision is answered, the morale it moves is put down to it. */
export function withMoraleWhy<T>(why: string, run: () => T): T {
  const was = because;
  because = why;
  try {
    return run();
  } finally {
    because = was;
  }
}

/** Morale moved by an event's own helper, with the event's reason when one is under way. */
export function moraleBump(f: Fighter, fc: FighterCareer | undefined, d: number): void {
  const v = Math.round(d);
  if (!v) return;
  const before = f.morale;
  f.morale = clamp(before + v, 0, 100);
  if (!fc) return;
  fc.morale = f.morale;
  const moved = f.morale - before;
  if (moved) fc.moraleLog = noted(fc.moraleLog, today, moved, because ?? "Life outside the gym", 8);
}

/** The pronouns for a person on the team (old saves have no sex on record: "he"). */
export const heOf = (p: { sex?: "M" | "F" }) => (p.sex === "F" ? "she" : "he");
export const hisOf = (p: { sex?: "M" | "F" }) => (p.sex === "F" ? "her" : "his");
export const himOf = (p: { sex?: "M" | "F" }) => (p.sex === "F" ? "her" : "him");
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** How many weeks unpaid someone stands before leaving: the loyal stay longest. */
export function unpaidStands(p: StaffMember): number {
  return p.loyalty >= 14 ? 3 : p.loyalty >= 8 ? 2 : 1;
}
