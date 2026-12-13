// The sport changes around the career. Eras (the style the champions win with, and the judges'
// taste with it), rule changes, promotions that rise and fall with their purses, the women's
// divisions growing, each year's class of prospects, the sudden shake-ups at the top, and the
// timeline of all of it that the Legacy page keeps.

import type { Rng } from "../core/rng";
import { ageAt, ymd } from "../core/time";
import { clamp } from "../core/util";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../data/promotions";
import { ovrOf, pillarRating, type Pillar } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { addNews, fullName, rankOf, touch } from "./core";
import { firstMonth, retireFighter } from "./market";
import { notify } from "../career/inbox";

export type EraId = Pillar | "complete";
export type RuleId = "damage" | "control" | "hydration";

export interface WorldRules {
  era?: { id: EraId; since: number };
  /** Rule changes in force, the day each came in. */
  rules?: Partial<Record<RuleId, number>>;
  /** Prestige gained or lost since the world began, by promotion. */
  rise?: Partial<Record<PromoId, number>>;
  /** Women's divisions added since the world began. */
  divs?: Partial<Record<PromoId, DivisionId[]>>;
  /** Each year's class of prospects. */
  classes?: Record<number, string[]>;
  /** The sport's history: one line for each moment that mattered, newest first. */
  timeline?: { day: number; text: string; kind: "era" | "rule" | "promo" | "title" | "class" | "shake" | "gp" | "record" | "debut" }[];
}

export const ERA_NAMES: Record<EraId, string> = { striking: "the strikers' era", wrestling: "the wrestlers' era", grappling: "the submission era", complete: "the era of the complete fighter" };
export const RULE_NAMES: Record<RuleId, string> = {
  damage: "Judging: damage first",
  control: "Judging: control counts",
  hydration: "Same-day weigh-ins with hydration tests",
};

const BASE = new Map<PromoId, { prestige: number; showLow: number; showHigh: number; divisions: DivisionId[] }>();
for (const id of PROMO_IDS) {
  const p = PROMOTIONS[id];
  BASE.set(id, { prestige: p.prestige, showLow: p.showLow, showHigh: p.showHigh, divisions: [...p.divisions] });
}

/** Puts this world's changes on the promotions: prestige and purses moved, divisions added. Call on creation and on load. */
export function applyWorld(w: World): void {
  const h = w.hist ?? {};
  for (const id of PROMO_IDS) {
    const b = BASE.get(id)!;
    const p = PROMOTIONS[id];
    const r = h.rise?.[id] ?? 0;
    p.prestige = b.prestige + r;
    const pay = 1 + r / 40;
    p.showLow = Math.round(b.showLow * pay);
    p.showHigh = Math.round(b.showHigh * pay);
    p.divisions = [...b.divisions, ...(h.divs?.[id] ?? []).filter((d) => !b.divisions.includes(d))];
  }
}

export function chronicle(w: World, kind: NonNullable<WorldRules["timeline"]>[number]["kind"], text: string): void {
  const h = (w.hist ??= {});
  (h.timeline ??= []).unshift({ day: w.day, text, kind });
  if (h.timeline.length > 800) h.timeline.length = 800;
}

/** How the judges lean this year: positive rewards control, negative damage. */
export function judgingLean(w: World): number {
  const h = w.hist;
  let v = 0;
  if (h?.era?.id === "wrestling") v += 0.04;
  else if (h?.era?.id === "grappling") v += 0.02;
  else if (h?.era?.id === "striking") v -= 0.03;
  if (h?.rules?.damage) v -= 0.05;
  if (h?.rules?.control) v += 0.05;
  return clamp(v, -0.08, 0.08);
}

/** Same-day weigh-ins drain less: ONE has always had them; others when the rule comes in. */
export function cutFactor(w: World, promo: PromoId): number {
  if (promo === "one") return 0.6;
  return w.hist?.rules?.hydration && PROMOTIONS[promo].tier !== "amateur" ? 0.75 : 1;
}

function topPillar(f: Fighter): Pillar {
  const r = { striking: pillarRating(f.attrs, "striking"), wrestling: pillarRating(f.attrs, "wrestling"), grappling: pillarRating(f.attrs, "grappling") };
  return (Object.keys(r) as Pillar[]).sort((a, b) => r[b] - r[a])[0];
}

/** The era, from what the UFC's champions do best. It turns when one game holds most of the belts. */
function eraOf(w: World): EraId {
  const champs = Object.values(w.promos.ufc?.champs ?? {}).filter((x): x is string => !!x).map((id) => w.fighters[id]).filter(Boolean);
  if (champs.length < 5) return "complete";
  const n: Record<Pillar, number> = { striking: 0, wrestling: 0, grappling: 0 };
  for (const f of champs) n[topPillar(f)]++;
  const best = (Object.keys(n) as Pillar[]).sort((a, b) => n[b] - n[a])[0];
  return n[best] / champs.length >= 0.5 ? best : "complete";
}

function eraYearly(w: World): void {
  const h = (w.hist ??= {});
  const now = eraOf(w);
  if (!h.era) {
    h.era = { id: now, since: w.day };
    return;
  }
  if (h.era.id === now) return;
  const was = h.era.id;
  h.era = { id: now, since: w.day };
  const why = now === "complete" ? "no one game holds most of the belts" : `most of the UFC's champions now win with ${now}`;
  const text = `The end of ${ERA_NAMES[was]}: ${why}. Welcome to ${ERA_NAMES[now]}. ${now === "wrestling" ? "Judges reward control more than they did." : now === "striking" ? "Judges look for damage first." : now === "grappling" ? "Scrambles, back takes and submissions are what win." : "Judges score the whole fight."}`;
  addNews(w, { kind: "other", big: true, text });
  chronicle(w, "era", text);
}

const RULE_TEXT: Record<RuleId, string> = {
  damage: "The athletic commissions tell judges to score damage first: control without damage wins fewer rounds.",
  control: "The judging criteria are rewritten: effective grappling and control are weighed as heavily as damage.",
  hydration: "Same-day weigh-ins with hydration tests come in across pro MMA: the big weight cuts are over, and so is the drain on fight night.",
};

function ruleYearly(w: World, rng: Rng): void {
  const h = (w.hist ??= {});
  const r = (h.rules ??= {});
  const last = Math.max(0, ...Object.values(r).map((x) => x ?? 0));
  if (w.day - last < 900 || w.day - w.start < 500 || !rng.chance(0.45)) return;
  const options: RuleId[] = [];
  if (!r.damage && !r.control) options.push("damage", "control");
  else options.push(r.damage ? "control" : "damage");
  if (!r.hydration) options.push("hydration");
  const pick = rng.pick(options);
  if (pick === "damage") delete r.control;
  if (pick === "control") delete r.damage;
  r[pick] = w.day;
  const text = `Rule change: ${RULE_TEXT[pick]}`;
  addNews(w, { kind: "other", big: true, text });
  chronicle(w, "rule", text);
  for (const id of w.career.fighters) notify(w, { kind: "news", fighter: id, from: "The team", subject: RULE_NAMES[pick], body: `${RULE_TEXT[pick]} ${pick === "hydration" ? "Less to cut on fight week means more left in the tank." : "Plan the fights for how they will be scored."}` });
}

/** Each January: the leagues and the regional shows gain or lose standing, and the purses follow. */
function riseYearly(w: World, rng: Rng): void {
  const h = (w.hist ??= {});
  const rise = (h.rise ??= {});
  for (const id of PROMO_IDS) {
    const p = PROMOTIONS[id];
    if (id === "ufc" || !(p.tier === "league" || p.tier === "regional")) continue;
    const was = rise[id] ?? 0;
    const step = Math.round(rng.normal(0, p.tier === "league" ? 2.6 : 2));
    const now = clamp(was + step - Math.sign(was) * (Math.abs(was) > 8 ? 1 : 0), -12, 12);
    rise[id] = now;
    if (Math.abs(now - was) >= 3 && (p.tier === "league" || p.prestige >= 45)) {
      const up = now > was;
      const text = up
        ? `${p.short} lands a bigger broadcast deal: purses go up about ${Math.round(((now - was) / 40) * 100)}%, and fighters are calling it a real alternative now.`
        : `${p.short} loses its broadcast deal and cuts back: purses fall, and some of its best are looking elsewhere.`;
      addNews(w, { kind: "other", promo: id, big: p.tier === "league", text });
      if (p.tier === "league") chronicle(w, "promo", text);
    }
  }
  applyWorld(w);
}

/** Every other January a women's division is added somewhere, until each league has them. */
function womenYearly(w: World, rng: Rng): void {
  if (ymd(w.day).y % 2 === 1) return;
  if (w.day - w.start < 300) return;
  const h = (w.hist ??= {});
  const divs = (h.divs ??= {});
  const women: DivisionId[] = ["WSW", "WFLY", "WBW"];
  const options: { promo: PromoId; d: DivisionId }[] = [];
  for (const id of PROMO_IDS) {
    const p = PROMOTIONS[id];
    if (!(p.tier === "league" || p.tier === "regional")) continue;
    for (const d of women) if (!p.divisions.includes(d) && DIVISIONS[d]) options.push({ promo: id, d });
  }
  if (!options.length) return;
  const leagues = options.filter((o) => PROMOTIONS[o.promo].tier === "league");
  const pick = leagues.length && rng.chance(0.6) ? rng.pick(leagues) : rng.pick(options);
  (divs[pick.promo] ??= []).push(pick.d);
  applyWorld(w);
  const p = PROMOTIONS[pick.promo];
  const text = `${p.short} adds a women's ${DIVISIONS[pick.d].name.replace(/^Women's /, "").toLowerCase()} division: the women's game keeps growing, and the first champion will be crowned within the year.`;
  addNews(w, { kind: "other", promo: pick.promo, big: p.tier === "league", text });
  chronicle(w, "promo", text);
  touch(w);
}

/** Each January: the year's class of prospects, the five young fighters everyone is watching. */
function classYearly(w: World): void {
  const h = (w.hist ??= {});
  const year = ymd(w.day).y;
  if (h.classes?.[year]) return;
  const named = new Set(Object.values(h.classes ?? {}).flat());
  const list = Object.values(w.fighters)
    .filter((f) => !named.has(f.id) && f.status === "active" && f.promo && PROMOTIONS[f.promo].tier !== "amateur" && ageAt(f.birth, w.day) <= 24 && f.rec.w >= 3 && f.rec.w >= f.rec.l * 2)
    .map((f) => ({ f, s: f.hid.pot + ovrOf(f.attrs) * 0.5 + f.streak * 1.5 + f.pop * 0.2 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 5)
    .map((x) => x.f);
  if (list.length < 5) return;
  (h.classes ??= {})[year] = list.map((f) => f.id);
  const text = `The class of ${year}: ${list.map((f) => `${fullName(f)} (${f.rec.w}-${f.rec.l})`).join(", ")}. Five names under 25 the scouts agree on.`;
  addNews(w, { kind: "other", fighters: list.map((f) => f.id), big: true, text });
  chronicle(w, "class", text);
  for (const f of list) {
    if (!f.ctrl) {
      f.pop = Math.min(100, f.pop + 3);
      continue;
    }
    f.pop = Math.min(100, f.pop + 5);
    notify(w, { kind: "news", fighter: f.id, from: "The press", subject: `The class of ${year}`, body: `${fullName(f)} is named in the class of ${year}: the five prospects the sport is watching. The attention brings fans, and expectations with them.`, facts: [{ k: "Popularity", v: "+5", tone: "good" }] });
  }
}

/** A shake-up at the top: now and then a champion walks away without warning, never in a new world's first month. */
function shakeMonthly(w: World, rng: Rng): void {
  if (firstMonth(w) || !rng.chance(1 / 20)) return;
  const champs: { f: Fighter; promo: PromoId; d: DivisionId }[] = [];
  for (const promo of ["ufc", "pfl", "one"] as PromoId[]) {
    for (const [d, id] of Object.entries(w.promos[promo]?.champs ?? {})) {
      const f = id ? w.fighters[id] : null;
      if (f && !f.ctrl && !f.booked && f.status === "active" && ageAt(f.birth, w.day) >= 31) champs.push({ f, promo, d: d as DivisionId });
    }
  }
  if (!champs.length) return;
  const c = rng.pick(champs);
  const why = rng.pick(["a sudden retirement, for the family", "walking away on top", "the body has had enough"]);
  retireFighter(w, c.f, why);
  const text = `${fullName(c.f)} retires as ${PROMOTIONS[c.promo].short} ${DIVISIONS[c.d].name.toLowerCase()} champion: ${why}. The belt is vacant and the division is wide open.`;
  addNews(w, { kind: "title", promo: c.promo, fighters: [c.f.id], big: true, text });
  chronicle(w, "shake", text);
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const r = f ? rankOf(w, f) : null;
    if (f && f.promo === c.promo && f.div === c.d && r !== null && r <= 10) notify(w, { kind: "ranking", fighter: f.id, from: "The team", subject: "The belt is vacant", body: `${fullName(c.f)} has retired and the ${DIVISIONS[c.d].name.toLowerCase()} title is vacant. At #${r}, ${w.career.mode === "manager" ? "the fighter is" : "you're"} in the conversation for it: a win or two now matters more than ever.` });
  }
}

export function historyMonthly(w: World, rng: Rng): void {
  const t = ymd(w.day);
  if (t.m === 0) {
    eraYearly(w);
    riseYearly(w, rng);
    womenYearly(w, rng);
    classYearly(w);
  }
  if (t.m === 6) ruleYearly(w, rng);
  shakeMonthly(w, rng);
}
