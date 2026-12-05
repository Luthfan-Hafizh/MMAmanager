// The pace of the unexpected. Three systems send surprises (career/life.ts, career/twists.ts and
// the temptations and other sports' invitations in career/brand.ts and career/xsport.ts): on
// their own each is rare, together they could land three on the first morning of a career.
// So they share one clock: a quiet first four weeks, three weeks between any two surprises,
// and never a new one while another still waits for an answer.

import type { Fighter, FighterCareer, World } from "../model/types";

/** No surprises in a career's first days: time to meet the gym and take a first fight. */
export const QUIET_START = 28;
/** The fewest days between two surprises, whichever system sends them. */
export const SURPRISE_GAP = 21;

/** A surprise for this fighter still waiting for an answer. */
export function surprisePending(w: World, f: Fighter): boolean {
  return w.inbox.some((m) => m.fighter === f.id && m.needs && !m.done && (m.kind === "life" || typeof m.data?.xs === "string"));
}

/** Whether a surprise may come now: not in the quiet start, not too soon after the last, not on top of one unanswered. */
export function surpriseOk(w: World, f: Fighter, fc: FighterCareer, gap = SURPRISE_GAP): boolean {
  if (w.day - w.start < QUIET_START) return false;
  if (w.day - (fc.surprise ?? -9999) < gap) return false;
  return !surprisePending(w, f);
}

/** A surprise was sent: the clock starts again. */
export function surpriseSent(w: World, fc: FighterCareer): void {
  fc.surprise = w.day;
}
