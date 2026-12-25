// What a camp's choices come to when they change on the way: the partners, the place, the partners
// who copy the opponent, the cut. Each week counts for what was chosen that week, so a change with
// three weeks left brings three weeks' worth. A camp whose choices never change reads exactly as
// its choices.

import { nextDow } from "../core/time";
import type { Camp, CampMix, CampSite, Drill } from "../model/types";

/** The Mondays still to come before a fight: a change to the camp counts for those weeks. */
export function weeksToCome(day: number, fight: number): number {
  const first = nextDow(day + 1, 0);
  return first < fight ? Math.ceil((fight - first) / 7) : 0;
}

/** What a whole camp with these partners adds to the preparation: the gym's own, brought-in, elite. */
const PARTNERS = [0, 0.12, 0.22];

export function partnerPrep(c: Pick<Camp, "sparring">): number {
  return PARTNERS[c.sparring];
}

/** What a whole camp away adds: altitude for the gas tank, a top gym for its room. */
export function sitePrep(c: { site?: CampSite } | null | undefined): number {
  return c?.site === "altitude" ? 0.07 : c?.site === "topgym" ? 0.05 : 0;
}

/** The weeks so far. A camp under way in an older save counts the weeks it has logged at the choices it has. */
export function mixOf(c: Camp): CampMix {
  if (c.mix) return c.mix;
  const n = c.log?.length ?? 0;
  return { n, partners: n * partnerPrep(c), site: n * sitePrep(c), early: c.cut === "early" ? n : 0, drill: c.drill && n ? { [c.drill]: n } : {} };
}

/** A week of the camp done, with the choices as they stand. */
export function mixWeek(c: Camp): void {
  const m = mixOf(c);
  c.mix = {
    n: m.n + 1,
    partners: m.partners + partnerPrep(c),
    site: m.site + sitePrep(c),
    early: m.early + (c.cut === "early" ? 1 : 0),
    drill: c.drill ? { ...m.drill, [c.drill]: (m.drill[c.drill] ?? 0) + 1 } : m.drill,
  };
}

/** A choice over the whole camp: the weeks done as they went, the weeks left as it stands now. */
function across(c: Camp, done: number, now: number, left: number): number {
  const n = mixOf(c).n;
  return n + left > 0 ? Math.round(((done + now * left) / (n + left)) * 1e6) / 1e6 : now;
}

export function partnersOver(c: Camp, left: number): number {
  return across(c, mixOf(c).partners, partnerPrep(c), left);
}

export function siteOver(c: Camp, left: number): number {
  return across(c, mixOf(c).site, sitePrep(c), left);
}

/** How much of the camp the diet came down early, 0..1. */
export function earlyOver(c: Camp, left: number): number {
  return across(c, mixOf(c).early, c.cut === "early" ? 1 : 0, left);
}

/**
 * What the way of cutting brings into the cage, on the engine's size scale (-1..1). Water taken out
 * late goes back in overnight: bigger and stronger in the grips, for a harder cut and a heavier
 * drain. Weight dieted off early stays off: fresher, and a little smaller. In full at a 9% cut.
 * Measured over 3,600 pairs: with the drain counted, dieting early is worth about half a point of
 * wins, the late cut costs about half a point, and pays for a fighter who lives in the clinch.
 */
const BACK_LATE = 0.35;
const BACK_EARLY = -0.15;

export function sizeBack(c: Camp, pct: number, left = 0): number {
  const full = Math.min(1, Math.max(0, pct) / 0.09);
  return ((c.cut === "late" ? BACK_LATE : 0) + BACK_EARLY * earlyOver(c, left)) * full;
}

/** The partners who copied the opponent: which part of his game, and over how much of the camp. */
export function drillOver(c: Camp, left = 0): { k: Drill; share: number } | null {
  const m = mixOf(c);
  const of = (k: Drill) => across(c, m.drill[k] ?? 0, c.drill === k ? 1 : 0, left);
  const strike = of("strike");
  const grapple = of("grapple");
  const k: Drill = strike > grapple || (strike === grapple && c.drill !== "grapple") ? "strike" : "grapple";
  const share = Math.max(strike, grapple);
  return share > 0 ? { k, share } : null;
}
