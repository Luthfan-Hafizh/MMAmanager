// Far-off fights (roadmap item 50): the amateur, local and regional fights far from the player's
// career get the quick model (engine/quick.ts), with the full engine's win chances and finish
// rates but none of its exchange-by-exchange work. The full engine wherever anyone looks:
//   - every fight on a card one of the player's fighters is on (an offer still waiting included);
//   - the player's promotions, in the divisions the player's fighters fight at and the ones next to them;
//   - title fights, and every bracket (the amateur championships, Road to UFC, a Grand Prix);
//   - real fighters (decided 6 Dec 2026), the player's past opponents and the player's teammates;
//   - every fight above the regional level: the Contender Series, the leagues, the UFC.

import type { Bout, MMAEvent, World } from "../model/types";
import { PROMOTIONS } from "../data/promotions";
import { neighbourDivisions } from "../data/divisions";

/** Off for the calibration (scripts/build-quick.ts) and for a comparison with the full engine everywhere. */
let quickOn = true;
export function setQuick(on: boolean): void {
  quickOn = on;
}
export function quickEnabled(): boolean {
  return quickOn;
}

/** Where the player's career is, worked out once a day: promotions with their divisions, and every past opponent. */
interface Near {
  day: number;
  n: number;
  /** `${promo}:${div}` for each promotion and division the player's fighters are in, and the divisions next to them. */
  at: Set<string>;
  met: Set<string>;
  /** The gyms the player's fighters train at: their teammates are on the gym's page. */
  gyms: Set<string>;
}
const nearMemo = new WeakMap<World, Near>();

function nearOf(w: World): Near {
  const ids = w.career.fighters;
  const c = nearMemo.get(w);
  if (c && c.day === w.day && c.n === ids.length) return c;
  const at = new Set<string>();
  const met = new Set<string>();
  const gyms = new Set<string>();
  for (const id of ids) {
    const f = w.fighters[id];
    if (!f) continue;
    if (f.gym) gyms.add(f.gym);
    if (f.promo) {
      const nb = neighbourDivisions(f.div);
      for (const d of [nb.down, f.div, nb.up]) if (d) at.add(`${f.promo}:${d}`);
    }
    for (const bid of f.bouts) {
      const b = w.bouts[bid];
      if (b) met.add(b.a === id ? b.b : b.a);
    }
  }
  const out = { day: w.day, n: ids.length, at, met, gyms };
  nearMemo.set(w, out);
  return out;
}

const QUICK_TIERS = new Set(["amateur", "local", "regional"]);

/**
 * Whether any of an event's fights can be quick: a far-off tier, and none of the player's
 * fighters on the card. Asked once a card; `farOff` then asks of each fight. The switch
 * (setQuick) is the caller's to read: the calibration asks the rule with the quick model off.
 */
export function farCard(w: World, ev: MMAEvent): boolean {
  if (!QUICK_TIERS.has(PROMOTIONS[ev.promo]?.tier ?? "")) return false;
  const mine = new Set(w.career.fighters);
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (b && (mine.has(b.a) || mine.has(b.b))) return false;
  }
  return true;
}

/** A fight on a quick card that nobody is looking at. */
export function farOff(w: World, b: Bout): boolean {
  if (b.kind === "title" || b.kind === "vacant" || b.kind === "interim" || b.kind === "bmf") return false;
  if (b.am || b.rtu || b.gp) return false;
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  if (!A || !B || A.real || B.real || A.ctrl || B.ctrl) return false;
  const near = nearOf(w);
  if (near.at.has(`${b.promo}:${b.div}`) || near.met.has(A.id) || near.met.has(B.id) || near.gyms.has(A.gym) || near.gyms.has(B.gym)) return false;
  return true;
}
