/**
 * Trouble outside the cage, around the world: now and then a fighter at one of
 * the big promotions is arrested. Rare (a couple a year across a promotion's
 * roster), likelier for the loud ones. A fighter booked against one of the
 * player's fighters is left to the player's own twists (career/twists.ts), so
 * this never takes the player's opponent. Only the world's made-up fighters:
 * a real fighter is never given an arrest that did not happen.
 */
import type { Rng } from "../core/rng";
import { PROMOTIONS } from "../data/promotions";
import type { World } from "../model/types";
import { addNews, fullName } from "./core";
import { withdraw } from "./matchmaking";

const CHARGES = [
  "a bar fight",
  "a road-rage incident",
  "a fight outside a nightclub",
  "driving under the influence",
  "a scuffle with security at an airport",
  "a brawl at a wedding",
];

/** Monthly: the chance that a fighter at a big promotion ends up in a cell. */
export function incidentsMonthly(w: World, rng: Rng): void {
  for (const f of Object.values(w.fighters)) {
    if (f.ctrl || f.real || f.status !== "active" || !f.promo) continue;
    const p = PROMOTIONS[f.promo];
    if (p.tier !== "major" && p.tier !== "league") continue;
    const b = f.booked ? w.bouts[f.booked] : undefined;
    const booked = b && b.status === "booked" ? b : undefined;
    if (booked) {
      const opp = w.fighters[booked.a === f.id ? booked.b : booked.a];
      if (opp?.ctrl) continue;
    }
    const chance = 0.0006 * (0.4 + (f.pers?.controversy ?? 10) / 10);
    if (!rng.chance(chance)) continue;
    const charge = rng.pick(CHARGES);
    const days = rng.int(30, 120);
    f.susp = Math.max(f.susp || 0, w.day + days);
    f.suspWhy = "an arrest";
    const big = p.tier === "major";
    if (booked) {
      const ev = w.events[booked.ev];
      addNews(w, { kind: "booking", promo: f.promo, ev: booked.ev, fighters: [f.id], big, text: `${fullName(f)} is arrested after ${charge} and is out of ${ev?.name ?? "the card"}.` });
      withdraw(w, rng, booked, f.id, "arrested", { quiet: true });
    } else {
      addNews(w, { kind: "booking", promo: f.promo, fighters: [f.id], big, text: `${fullName(f)} is arrested after ${charge}. ${f.surname} is off ${p.short} cards for now.` });
    }
  }
}
