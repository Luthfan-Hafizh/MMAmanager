// What the agency keeps of a client's purses: the cut agreed when they signed. What the office asks of
// new clients (agency.cut) is another number: moving it changes nobody's contract. A client's own can
// be talked about again, twice a year at most: down is a thank-you, up has to have been earned.

import type { Rng } from "../core/rng";
import { fmtDate } from "../core/time";
import { clamp, plural } from "../core/util";
import type { Fighter, World } from "../model/types";
import { fullName, touch } from "../world/core";
import { edgeOf } from "../story/standing";
import { moraleShift } from "./trust";

export const SHARE_LOW = 8;
export const SHARE_HIGH = 25;
/** Days before the same client's cut can be talked about again. */
const WAIT = 180;

/** A client's cut, in percent of the purse. */
export function cutOf(w: World, id: string | undefined): number {
  const own = id ? w.career.fc[id]?.share : undefined;
  return own ?? w.career.agency?.cut ?? 15;
}

/** What the clients on the books pay, in a word: "15%", or "12 to 18%". With nobody signed, what the office asks. */
export function cutsText(w: World): string {
  const all = w.career.fighters.map((id) => cutOf(w, id));
  const [low, high] = all.length ? [Math.min(...all), Math.max(...all)] : [cutOf(w, undefined), cutOf(w, undefined)];
  return low === high ? `${low}%` : `${low} to ${high}%`;
}

/** Everybody on the books has a cut of their own (careers from before it had one keep what they paid). */
export function settleShares(w: World): void {
  const a = w.career?.agency;
  if (!a || w.career.mode !== "manager") return;
  for (const id of w.career.fighters) {
    const fc = w.career.fc[id];
    if (fc && fc.share === undefined) fc.share = a.cut;
  }
}

/** Why it can't be talked about now, or null. */
export function cantAskShare(w: World, f: Fighter): string | null {
  const at = w.career.fc[f.id]?.shareAt;
  return at !== undefined && w.day - at < WAIT ? `Talked about on ${fmtDate(at)}. Not again before ${fmtDate(at + WAIT)}.` : null;
}

/** The chance a client agrees to another cut, with the reasons. Down is always agreed. */
export function shareOdds(w: World, f: Fighter, to: number): { p: number; why: { text: string; good: boolean }[] } {
  const now = cutOf(w, f.id);
  if (to <= now) return { p: 1, why: [] };
  const why: { text: string; good: boolean }[] = [];
  let p = 0.62;
  const add = (d: number, good: string, bad: string) => {
    p += d;
    if (Math.abs(d) >= 0.04) why.push(d > 0 ? { text: good, good: true } : { text: bad, good: false });
  };
  add(-(to - now) * 0.07, "", `${plural(to - now, "point")} more, every time they're paid`);
  add(edgeOf(w, f, `client:${f.id}`) * 0.3, "Trusts the office", "Doesn't trust the office much");
  add((f.morale - 55) / 160, "In good spirits", "Not in the mood for it");
  add(clamp(f.streak, -3, 4) * 0.04, "Winning, with you beside them", "Losing lately");
  const kept = (w.career.promises ?? []).filter((x) => x.fighter === f.id);
  const n = kept.filter((x) => x.state === "kept").length - 2 * kept.filter((x) => x.state === "broken").length;
  if (n) add(clamp(n * 0.09, -0.27, 0.2), "You keep your promises", "A promise was broken");
  add(-(f.pers.greed - 10) * 0.018, "Not one to count every dollar", "Counts every dollar");
  if (to > 20) add(-0.15, "", "Hardly anybody pays more than 20%");
  return { p: clamp(p, 0.03, 0.95), why };
}

/** Ask for it. */
export function askShare(w: World, rng: Rng, f: Fighter, to: number): string {
  const fc = w.career.fc[f.id];
  const now = cutOf(w, f.id);
  const next = clamp(Math.round(to), SHARE_LOW, SHARE_HIGH);
  if (!fc || next === now) return "";
  const no = cantAskShare(w, f);
  if (no) return no;
  fc.shareAt = w.day;
  if (next < now) {
    fc.share = next;
    moraleShift(w, f, Math.min(8, 2 * (now - next)), "The agency takes less");
    touch(w);
    return `${fullName(f)} pays ${next}% from now on, and won't forget who offered.`;
  }
  const { p } = shareOdds(w, f, next);
  if (rng.chance(p)) {
    fc.share = next;
    moraleShift(w, f, -2, "The agency takes more");
    touch(w);
    return `${fullName(f)} agrees: ${next}% from now on.`;
  }
  moraleShift(w, f, -7, "The agency asked for more");
  touch(w);
  return `${fullName(f)} says no, and wonders out loud what the ${now}% was for.`;
}
