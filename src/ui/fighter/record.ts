// Every fight of a career in one list: this world's, and the real ones before it began.

import { dayOf } from "../../core/time";
import type { Bout, Fighter, World } from "../../model/types";
import type { FighterHistory } from "../../state/history";
import { PROMOTIONS } from "../../data/promotions";
import { methodText } from "../../engine/sim";
import { beltNote, isBeltFight, stakeLabel } from "../../world/belts";
import { boutsOf, fullName, resultFor } from "../../world/core";

export interface PastFight {
  key: string;
  day: number;
  /** A real one with no date on record: it keeps its place in the list, not on a timeline. */
  undated?: boolean;
  r: "W" | "L" | "D" | "NC";
  opp: string;
  oid?: string;
  how: string;
  /** Won or lost before the judges. */
  fin: boolean;
  round?: number;
  /** Seconds, or as the record writes it. */
  time?: number | string;
  ev: string;
  /** The card, in this world. */
  to?: string;
  /** What was at stake: a belt, an eliminator, a final. */
  stake?: string;
  belt: boolean;
  note?: string;
  real: boolean;
  amateur: boolean;
  b?: Bout;
}

/** Day number of an ISO date. */
export function dayFrom(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return dayOf(y, (m || 1) - 1, d || 1);
}

/** The fights of this world, the latest first. */
export function worldFights(w: World, f: Fighter): PastFight[] {
  return boutsOf(w, f)
    .filter((b) => b.status === "done" && b.res)
    .map((b) => {
      const opp = w.fighters[b.a === f.id ? b.b : b.a];
      const m = b.res!.method;
      return {
        key: b.id, day: b.day, r: resultFor(b, f.id) ?? "D", opp: opp ? fullName(opp) : "?", oid: opp?.id,
        how: methodText(m, b.res!.detail), fin: m !== "DEC" && m !== "DRAW" && m !== "NC", round: b.res!.round, time: b.res!.time,
        ev: w.events[b.ev]?.name ?? "", to: `/event/${b.ev}`, stake: stakeLabel(b) ?? undefined, belt: isBeltFight(b), note: beltNote(b, f.id) ?? undefined,
        real: false, amateur: PROMOTIONS[b.promo]?.tier === "amateur", b,
      } satisfies PastFight;
    })
    .reverse();
}

/** The real ones before the world began, the latest first. */
export function realFights(hist: FighterHistory | null | undefined): PastFight[] {
  return (hist?.rows ?? []).map((r, i) => ({
    key: `r${i}`, day: r.date ? dayFrom(r.date) : 0, undated: !r.date, r: r.r, opp: r.opp, oid: r.oid,
    how: r.method, fin: !/^(?:decision|draw|no contest|nc\b)/i.test(r.method), round: r.round || undefined, time: r.time && r.time !== "N/A" ? r.time : undefined,
    ev: r.event, belt: /\b(?:championship|title)\b/i.test(r.notes ?? ""), note: r.notes, real: true, amateur: false,
  }));
}

/** The professional ones, this world's and the real, the latest first. */
export const everyFight = (w: World, f: Fighter, hist: FighterHistory | null | undefined): PastFight[] =>
  [...worldFights(w, f).filter((x) => f.amateur || !x.amateur), ...realFights(hist)];

/** How many in a row, won or lost, up to now. */
export function runOf(fights: PastFight[]): { r: "W" | "L"; n: number } | null {
  const r = fights[0]?.r;
  if (r !== "W" && r !== "L") return null;
  let n = 0;
  while (fights[n]?.r === r) n++;
  return { r, n };
}
