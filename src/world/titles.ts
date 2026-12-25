// Giving up belts: a champion who leaves, retires or moves on vacates the title,
// and an interim champion is promoted.

import { DIVISIONS, type DivisionId } from "../data/divisions";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import type { Fighter, Reign, World } from "../model/types";
import { notify } from "../career/inbox";
import { promoteInterim, refreshDivision } from "./belts";
import { beltsOf, touchRoster } from "./core";
import { updateRankings } from "./rankings";

const ENDED: Record<string, string> = { lost: "Lost it", vacated: "Vacated", stripped: "Stripped", retired: "Retired", moved: "Left the promotion", unified: "Unified", injury: "Vacated (injury)", weight: "Changed weight" };

/** How a reign ended, in words: "Lost it", "Moved up to featherweight". */
export function reignOver(ended: string | undefined, from?: DivisionId, to?: DivisionId): string {
  if (ended === "weight" && from && to) return `Moved ${DIVISIONS[to].order > DIVISIONS[from].order ? "up" : "down"} to ${DIVISIONS[to].name.toLowerCase()}`;
  return ENDED[ended ?? ""] ?? ended ?? "";
}

/**
 * Reigns from before a change of weight had an ending of its own: they read as a champion who left
 * the promotion. A fighter whose next fight after it was for the same promotion at another weight
 * (or who is there now, waiting for that fight) only changed weight.
 */
export function refitReigns(w: World): void {
  for (const ps of Object.values(w.promos)) {
    for (const r of ps.reigns) {
      if (r.ended !== "moved" || r.lost === undefined) continue;
      const f = w.fighters[r.fighter];
      if (!f) continue;
      const next = f.bouts.map((id) => w.bouts[id]).find((b) => b && b.status === "done" && b.day > r.lost! && b.res);
      const to = next ? (next.promo === r.promo ? next.div : null) : f.promo === r.promo ? f.div : null;
      if (!to || to === r.div) continue;
      r.ended = "weight";
      r.to = to;
    }
  }
}

/** Take the interim belt from its holder and close the reign. */
export function dropInterim(w: World, promo: PromoId, d: DivisionId, ended: NonNullable<Reign["ended"]>, to?: DivisionId): void {
  const ps = w.promos[promo];
  const id = ps.interim[d];
  if (!id) return;
  ps.interim[d] = null;
  const r = [...ps.reigns].reverse().find((x) => x.fighter === id && x.div === d && x.interim && x.lost === undefined);
  if (r) {
    r.lost = w.day;
    r.ended = ended;
    if (to) r.to = to;
  }
}

type Vacated = "vacated" | "retired" | "moved" | "injury" | "weight";

/** Give up every belt held at the promotion; `to`, the new weight when that is why (a belt held there stays). */
export function vacate(w: World, f: Fighter, why: Vacated, to?: DivisionId): void {
  if (!f.promo) return;
  const ps = w.promos[f.promo];
  for (const d of new Set([...Object.keys(ps.champs), ...Object.keys(ps.interim)]) as Set<DivisionId>) if (d !== to) vacateOne(w, f, f.promo, d, why, to);
}

/** "Which belt do you keep?" is no question any more with fewer than two of them. */
function noChoiceLeft(w: World, f: Fighter): void {
  if (!f.ctrl || beltsOf(w, f).length > 1) return;
  for (const m of w.inbox) if (m.fighter === f.id && m.data?.kind === "twobelts" && !m.done) {
    m.done = "No second belt any more";
    m.needs = false;
  }
}

/**
 * A champion fights where the belt is. One won at another weight (`won`: a vacant title a division up,
 * after a win there) brings the fighter along, and so does the one left to a champion of two weights
 * who loses the belt at their own. With a belt at their own weight they stay: a double champion keeps
 * both until one is given up.
 */
export function followTheBelt(w: World, f: Fighter, promo: PromoId, won?: DivisionId): void {
  const ps = w.promos[promo];
  if (!ps || f.promo !== promo) return;
  noChoiceLeft(w, f);
  const from = f.div;
  if (ps.champs[from] === f.id || ps.interim[from] === f.id) return;
  const held = (belts: Partial<Record<DivisionId, string | null>>) => (Object.keys(belts) as DivisionId[]).find((d) => belts[d] === f.id);
  const full = held(ps.champs);
  const d = full ?? held(ps.interim);
  if (!d) return;
  if (DIVISIONS[d].order > DIVISIONS[from].order) f.home ??= from;
  f.div = d;
  touchRoster(w, f);
  if (f.xw) f.xw = f.xw.filter((x) => x.div !== d);
  updateRankings(w, promo, [from, d]);
  if (!f.ctrl) return;
  const at = DIVISIONS[d].name.toLowerCase();
  const as = full ? "" : "interim ";
  notify(w, {
    kind: "info",
    fighter: f.id,
    from: `${PROMOTIONS[promo].short} matchmaker`,
    subject: won === d ? `Champion at ${at}` : `Still the ${as}${at} champion`,
    body: `${won === d ? `You won the belt at ${at}, and you fight there now` : `You keep the ${as}belt at ${at}, and you fight there from now on`}: the defences are at ${DIVISIONS[d].limit} lb, and the rankings at ${DIVISIONS[from].name.toLowerCase()} let go. Set the walking weight in Training, under Body and weight, for the new limit.`,
    facts: [
      { k: "Now fights at", v: DIVISIONS[d].name, tone: "good" },
      { k: "Limit", v: `${DIVISIONS[d].limit} lb` },
    ],
  });
}

/**
 * Older saves: a belt kept at a weight its holder wasn't at. A champion of two weights who had lost
 * the one at their own goes to where the other is; a fighter who had left the weight (an interim
 * champion moved up after missing weight) gives the belt up. A champion of both weights keeps them.
 */
export function tidyBelts(w: World): void {
  for (const promo of Object.keys(w.promos) as PromoId[]) {
    const ps = w.promos[promo];
    for (const d of new Set([...Object.keys(ps.champs), ...Object.keys(ps.interim)]) as Set<DivisionId>) {
      for (const id of [ps.champs[d], ps.interim[d]]) {
        const f = id ? w.fighters[id] : undefined;
        if (!f || f.div === d || ps.champs[f.div] === f.id || ps.interim[f.div] === f.id) continue;
        const since = ps.reigns.find((r) => r.fighter === f.id && r.div === d && r.lost === undefined)?.won ?? w.day;
        const both = ps.reigns.some((r) => r.fighter === f.id && r.div === f.div && r.lost !== undefined && r.lost > since);
        if (both) followTheBelt(w, f, promo);
        else vacateOne(w, f, promo, d, "weight", f.div);
      }
    }
  }
}

/** Give up the belts held at one weight (a double champion keeping the other). */
export function vacateOne(w: World, f: Fighter, promo: PromoId, d: DivisionId, why: Vacated, to?: DivisionId): void {
  const ps = w.promos[promo];
  if (!ps) return;
  const held = ps.champs[d] === f.id || ps.interim[d] === f.id;
  if (ps.champs[d] === f.id) {
    ps.champs[d] = null;
    const r = [...ps.reigns].reverse().find((x) => x.fighter === f.id && x.div === d && x.lost === undefined);
    if (r) {
      r.lost = w.day;
      r.ended = why;
      if (to) r.to = to;
    }
    promoteInterim(w, promo, d);
  }
  if (ps.interim[d] === f.id) dropInterim(w, promo, d, why, to);
  if (ps.contender[d] === f.id) ps.contender[d] = null;
  if (!held) return;
  refreshDivision(w, promo, d);
  noChoiceLeft(w, f);
}
