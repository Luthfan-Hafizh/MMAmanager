/**
 * The world's own surprises, in the news: a clip that goes everywhere, a sponsor, a move to a
 * better gym, a missed media obligation, a car crash in fight week. Only the world's made-up
 * fighters: a real fighter is never given a scandal, an accident or a deal that did not happen
 * (world/incidents.ts keeps the same rule for arrests). A fighter booked against one of the
 * player's fighters is left to the player's own twists (career/twists.ts). The rolls come from
 * the module's own named stream, so the rest of the world's draws stay as they were.
 */
import type { Rng } from "../core/rng";
import { clamp, plural } from "../core/util";
import { PROMOTIONS, the } from "../data/promotions";
import type { Fighter, World } from "../model/types";
import { addNews, fullName, touch, touchRoster } from "./core";
import { withdraw } from "./matchmaking";

const BRANDS = ["Kinetic Gear", "Bluefin Nutrition", "Ironclad Gloves", "Northline Apparel", "Ridgeback Energy", "Summit Recovery", "Vanta Mouthguards", "Coreline Supplements"];
const CLIPS = ["a spinning back kick on the pads", "a no-look takedown in sparring", "a wheel kick at an open workout", "a 30-second rope-climb", "a flying knee on the bags", "a backflip off the cage"];

type Kind = "viral" | "sponsor" | "gym" | "noshow" | "crash";

/** Who can be in the news: a made-up fighter at a promotion that makes news, free of the player's fights. */
function eligible(w: World, f: Fighter): boolean {
  if (f.ctrl || f.real || f.status !== "active" || !f.promo || w.career.fighters.includes(f.id)) return false;
  const t = PROMOTIONS[f.promo].tier;
  if (t !== "major" && t !== "league" && t !== "regional") return false;
  const b = f.booked ? w.bouts[f.booked] : undefined;
  if (b && b.status === "booked" && (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl)) return false;
  return true;
}

/** Monthly: a few made-up fighters make the news. */
export function surprisesMonthly(w: World, rng: Rng): void {
  for (const f of Object.values(w.fighters)) {
    if (!eligible(w, f)) continue;
    const loud = (f.pers?.controversy ?? 10) / 10;
    if (!rng.chance(0.0022 * (0.6 + 0.4 * loud))) continue;
    const kinds: { k: Kind; wt: number }[] = [
      { k: "viral", wt: 3 },
      { k: "sponsor", wt: f.pop >= 20 ? 2.5 : 0.5 },
      { k: "gym", wt: 2 },
      { k: "noshow", wt: 1.2 * loud },
      { k: "crash", wt: 0.6 },
    ];
    happen(w, rng, f, rng.weighted(kinds, (x) => x.wt).k);
  }
}

function happen(w: World, rng: Rng, f: Fighter, k: Kind): void {
  const p = f.promo!;
  const big = PROMOTIONS[p].tier === "major";
  const name = fullName(f);
  if (k === "viral") {
    const views = rng.int(2, 18);
    f.pop = clamp(f.pop + rng.range(2, 4), 0, 100);
    addNews(w, { kind: "other", promo: p, fighters: [f.id], text: `A clip of ${name} landing ${rng.pick(CLIPS)} goes everywhere: ${views} million views in a weekend.` });
  } else if (k === "sponsor") {
    f.pop = clamp(f.pop + rng.range(1, 2), 0, 100);
    addNews(w, { kind: "other", promo: p, fighters: [f.id], text: `${name} signs a sponsorship deal with ${rng.pick(BRANDS)}.` });
  } else if (k === "gym") {
    const here = w.gyms[f.gym];
    const better = Object.values(w.gyms)
      .filter((g) => g.id !== f.gym && !g.garage && g.country === (here?.country ?? f.country) && g.rep > (here?.rep ?? 0) + 5)
      .sort((a, b) => b.rep - a.rep)
      .slice(0, 4);
    if (!better.length) return;
    const to = rng.pick(better);
    const was = here?.name;
    f.gym = to.id;
    touchRoster(w);
    addNews(w, { kind: "other", promo: p, fighters: [f.id], text: `${name} leaves ${was ?? "the old gym"} for ${to.name}${to.city ? ` in ${to.city}` : ""}.` });
  } else if (k === "noshow") {
    f.pop = clamp(f.pop - rng.range(1, 2.5), 0, 100);
    addNews(w, { kind: "other", promo: p, fighters: [f.id], text: `${name} misses a promotional appearance without a word, and ${the(p)} is not pleased.` });
  } else {
    // A car crash: shaken up, out for a few weeks, and out of a fight that's coming.
    const weeks = rng.int(4, 10);
    f.injury = { name: "Injuries from a car crash", area: rng.pick(["back", "shoulder", "knee"] as const), until: w.day + weeks * 7, severity: 2, from: "training", start: w.day };
    const b = f.booked ? w.bouts[f.booked] : undefined;
    if (b && b.status === "booked" && b.day < w.day + weeks * 7) withdraw(w, rng, b, f.id, "injured in a car crash", { quiet: true });
    addNews(w, { kind: "injury", promo: p, fighters: [f.id], big, text: `${name} is hurt in a car crash: nothing life-threatening, but out for about ${plural(weeks, "week")}.` });
  }
  touch(w);
}
