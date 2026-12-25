// Job security: how safe a fighter's place on a roster is. Not "two losses and you're
// warned" but the whole picture, as a promotion weighs it: the ranking, who the losses
// came against and how, whether the fights are worth watching, the name, the history
// with the promotion, what the contract costs, how crowded the division is and who is
// waiting for the spot, the age, and the conduct. A score from 0 to 100 and three
// levels: safe, warned ("we need a win") and last chance ("lose and you're done").
// The AI's rosters are cut by the same score (world/market.ts); the player's side is
// in career/job.ts.

import { ageAt } from "../core/time";
import { clamp, plural } from "../core/util";
import { PROMOTIONS } from "../data/promotions";
import type { Fighter, World } from "../model/types";
import { rankOf, rosterOf, stageFights } from "./core";
import { rapport } from "../career/promoter";

export type JobLevel = "safe" | "warned" | "last";

export interface JobReason {
  text: string;
  /** What it adds to the score, or takes off. */
  d: number;
}

export interface JobSecurity {
  score: number;
  level: JobLevel;
  /** Biggest first. */
  reasons: JobReason[];
}

export const JOB_NAMES: Record<JobLevel, string> = { safe: "Safe", warned: "Warned", last: "Last chance" };

/** Where the levels start. */
const WARNED_BELOW = 50;
const LAST_BELOW = 35;

export function levelOf(score: number): JobLevel {
  return score < LAST_BELOW ? "last" : score < WARNED_BELOW ? "warned" : "safe";
}

/** How safe the fighter's place is at their promotion, or null where nobody is cut (amateurs, free agents). */
export function jobSecurity(w: World, f: Fighter): JobSecurity | null {
  const promo = f.promo;
  if (!promo) return null;
  const p = PROMOTIONS[promo];
  if (p.tier === "amateur") return null;
  const ps = w.promos[promo];
  if (ps.champs[f.div] === f.id || ps.interim[f.div] === f.id) return { score: 100, level: "safe", reasons: [{ text: "Champion", d: 0 }] };
  const R: JobReason[] = [];
  const add = (d: number, text: string) => {
    const v = Math.round(d);
    if (v) R.push({ text, d: v });
  };

  // The run of results.
  if (f.streak < 0) add(f.streak * 12, `${-f.streak} loss${f.streak === -1 ? "" : "es"} in a row`);
  else if (f.streak > 0) add(Math.min(f.streak, 4) * 5, `${f.streak} win${f.streak === 1 ? "" : "s"} in a row`);

  // The last five fights here: who the losses came against, and how; bonuses; the scale.
  const recent = f.bouts
    .slice(-10)
    .map((id) => w.bouts[id])
    .filter((b) => b?.status === "done" && b.res && b.promo === promo)
    .slice(-5);
  let elite = 0;
  let ranked = 0;
  let below = 0;
  let close = 0;
  let bonus = 0;
  let missed = 0;
  for (const b of recent) {
    const side = b.a === f.id ? "a" : "b";
    const r = b.res!;
    const oppRank = side === "a" ? b.rankB : b.rankA;
    if (r.winner && r.winner !== side) {
      if (oppRank === 0 || (oppRank != null && oppRank <= 5)) elite++;
      else if (oppRank != null) ranked++;
      else below++;
      if (r.verdict === "split" || r.verdict === "majority") close++;
    }
    if (r.bonus?.some((x) => x === "fotn" || x === `potn-${side}`)) bonus++;
    if (b.weighIn && (side === "a" ? b.weighIn.missA : b.weighIn.missB)) missed++;
  }
  if (elite) add(elite * 6, `Lost to the division's best (${elite})`);
  if (ranked) add(ranked * 3, `Lost to ranked opponents (${ranked})`);
  if (below) add(-below * 4, `Lost to unranked opponents (${below})`);
  if (close) add(close * 3, `Close decisions (${close})`);
  if (bonus) add(bonus * 4, `Bonus-winning fights (${bonus})`);
  if (missed) add(-missed * 6, `Missed weight (${missed})`);

  // The ranking: a top-ten fighter is almost never cut.
  const rank = rankOf(w, f);
  if (rank !== null && rank > 0) add(rank <= 10 ? 45 - rank * 1.5 : 22 - (rank - 10) * 2, `Ranked #${rank}`);

  // The name, and the history.
  add((f.pop - 30) * 0.4, f.pop >= 30 ? "A name that sells" : "Not much of a draw yet");
  if (f.reigns > 0 || ps.reigns.some((r) => r.fighter === f.id)) add(15, "A former champion");
  const here = stageFights(w, f, promo);
  if (here >= 10) add(6, `${plural(here, "fight")} with the promotion`);

  // What it costs: an expensive deal on a losing run is money the promotion would rather save.
  const show = f.contract?.promo === promo ? f.contract.show : 0;
  if (f.streak < 0 && p.showLow > 0 && show > p.showLow * 4) add(-Math.min(10, (show / p.showLow - 4) * 1.5), "An expensive contract");

  // The division: crowded or thin, and the prospects waiting for a spot.
  const sizes = p.divisions.map((d) => rosterOf(w, promo, d).length).filter((n) => n > 0);
  const avg = sizes.reduce((a, n) => a + n, 0) / Math.max(1, sizes.length);
  const mates = rosterOf(w, promo, f.div);
  const ratio = mates.length / Math.max(1, avg);
  if (ratio > 1.15) add(-6, "A crowded division");
  else if (ratio < 0.85) add(5, "A thin division");
  const waiting = mates.filter((x) => x.id !== f.id && x.status === "active" && x.streak >= 2 && ageAt(x.birth, w.day) < 27 && rankOf(w, x) === null).length;
  if (waiting >= 2) add(-Math.min(6, waiting * 1.5), `Prospects waiting for a spot (${waiting})`);

  // Age on a losing run.
  const age = ageAt(f.birth, w.day);
  if (age >= 35 && f.streak < 0) add(-(age - 34) * 2, `${Math.floor(age)} and losing`);

  // Conduct.
  if (f.suspWhy === "a failed drug test" && f.susp > w.day - 730) add(-10, "A failed drug test");
  if (f.ctrl) {
    const rp = rapport(w, f.id, promo);
    if (Math.abs(rp - 50) >= 5) add((rp - 50) * 0.2, rp > 50 ? "A good relationship with the promotion" : "A poor relationship with the promotion");
  }

  const score = Math.round(clamp(70 + R.reduce((a, x) => a + x.d, 0), 0, 100));
  // A fighter on a winning run isn't on the bubble, whatever the rest says.
  const level = f.streak > 0 ? "safe" : levelOf(score);
  R.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  return { score, level, reasons: R };
}
