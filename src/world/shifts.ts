// The sport moves under the fighters' feet. Every January the promotions may
// change how they run things: the UFC raises its bonuses now and then, and the anti-doping programmes test more
// or less often. And the smaller promotions rise and fall with their money: a
// new backer pays better for a while, money troubles pay worse. None of it draws
// from the world's own random numbers, so the fights stay as they were.

import { Rng } from "../core/rng";
import { money } from "../core/util";
import { ymd } from "../core/time";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../data/promotions";
import type { World } from "../model/types";
import { notify } from "../career/inbox";
import { UFC_BONUS } from "../career/money";
import { addNews } from "./core";

/** The UFC's Fight and Performance of the Night bonus, as it stands. */
export function ufcBonus(w: World): number {
  return w.rules?.bonus ?? UFC_BONUS;
}

/** How hard the UFC and PFL test: 1 is the usual programme. */
export function testingRate(w: World): number {
  return w.rules?.testing ?? 1;
}

/** What a promotion's backer does to its pay: 1 is the usual. With a contract, only a raise counts. */
export function backerMul(w: World, promo: PromoId, contracted: boolean): number {
  const bk = w.promos[promo]?.backer;
  if (!bk || bk.until <= w.day) return 1;
  return contracted && bk.mul < 1 ? 1 : bk.mul;
}

function tellPlayers(w: World, promos: PromoId[], from: string, subject: string, body: string): void {
  const mine = w.career.fighters.map((id) => w.fighters[id]).find((f) => f && f.status === "active" && f.promo && promos.includes(f.promo));
  if (mine) notify(w, { kind: "news", fighter: mine.id, from, subject, body });
}

/** January: the year's rule changes, if any. */
function rulesYearly(w: World, rng: Rng, year: number): void {
  const r = (w.rules = w.rules ?? { year });
  if (r.year >= year) return;
  r.year = year;
  // A bonus raise: rare, and $25,000 at a time, up to $200,000.
  const bonus = ufcBonus(w);
  if (rng.chance(0.12) && bonus < 200000) {
    r.bonus = bonus + 25000;
    const text = `The UFC raises its Fight of the Night and Performance of the Night bonuses to ${money(r.bonus)}, from ${money(bonus)}.`;
    addNews(w, { kind: "bonus", promo: "ufc", big: true, text });
    tellPlayers(w, ["ufc"], "UFC", "Bigger bonuses", `${text} It starts with the next card.`);
  }
  // The testing programme: more tests after a bad year, fewer when the budget is cut.
  const t = testingRate(w);
  if (rng.chance(0.2)) {
    const up = t <= 1 ? rng.chance(0.65) : rng.chance(0.35);
    const next = Math.round(Math.min(1.6, Math.max(0.6, t + (up ? 0.3 : -0.3))) * 10) / 10;
    if (next !== t) {
      r.testing = next;
      const text = up
        ? "The UFC and the PFL step up their anti-doping programmes: more random tests out of competition this year."
        : "The UFC and the PFL cut back their anti-doping budgets: fewer random tests out of competition this year.";
      addNews(w, { kind: "other", promo: "ufc", text });
      tellPlayers(w, ["ufc", "pfl"], "Anti-doping agency", up ? "More random tests this year" : "Fewer random tests this year", `${text} Your fighter is tested the same way as everyone else on the roster.`);
    }
  }
}

/** Monthly: a smaller promotion finds a backer, or runs short of money. */
function backersMonthly(w: World, rng: Rng): void {
  for (const id of PROMO_IDS) {
    const p = PROMOTIONS[id];
    if (id === "ufc" || (p.tier !== "league" && p.tier !== "regional")) continue;
    const ps = w.promos[id];
    if (!ps) continue;
    if (ps.backer && ps.backer.until <= w.day) {
      const was = ps.backer.mul;
      ps.backer = undefined;
      tellPlayers(w, [id], p.short, was > 1 ? `${p.short}'s backer pulls out` : `${p.short} is back on its feet`, was > 1 ? `The money that came in has gone back out: ${p.short}'s purses are back to their old level.` : `${p.short} has paid its debts, and its fight offers are back to their usual level.`);
      continue;
    }
    if (ps.backer || !rng.chance(1 / 72)) continue;
    const good = rng.chance(0.55);
    const mul = good ? 1.2 : 0.8;
    ps.backer = { mul, until: w.day + (good ? 730 : 365) };
    const text = good
      ? `${p.short} has a new investor: bigger venues, a new broadcast deal and, for the next two years, about 20% more in every fight offer.`
      : `${p.short} is short of money: smaller venues for now, and fight offers about 20% lower for a year. Signed contracts are honoured.`;
    addNews(w, { kind: "other", promo: id, text });
    tellPlayers(w, [id], p.short, good ? `Money comes into ${p.short}` : `${p.short} is in trouble`, text);
  }
}

/** On the first of each month. */
export function shiftsMonthly(w: World): void {
  const { y, m } = ymd(w.day);
  const rng = new Rng((w.seed ^ 0x5f1f7) + y * 12 + m);
  if (m === 0) rulesYearly(w, rng, y);
  backersMonthly(w, rng);
}
