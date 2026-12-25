// A fighter in the making: everything New career's screens, the talk at the gym door
// (career/door.ts) and Quick start read off the choices so far, before there is a world.
// No page and no dice here, except for the quick start's own.

import { Rng } from "../core/rng";
import { lowerStart, clamp } from "../core/util";
import { COUNTRY_LIST, countryOf } from "../data/countries";
import { bodyEffects, defaultWalk, walkRange, type Build } from "../data/body";
import { DIVISIONS, DIVISION_IDS, type DivisionId, type Sex } from "../data/divisions";
import { FIGHT_STYLES, STYLE_KINDS, USUAL_STYLES, styleFit, stylesForArt, type GrappleStyle, type StrikeStyle, type StyleId, type StyleKind, type WrestleStyle } from "../data/fightstyles";
import { WEAK_WORD } from "../data/matchups";
import { makeName } from "../data/names";
import { PROMOTIONS, promoWith, type PromoDef } from "../data/promotions";
import { ARTS, COUNTRY_ARTS, DEFAULT_ARTS, type BaseArt } from "../data/styles";
import { ATTRS, type AttrKey } from "../model/attributes";
import type { CreatedFighter, StartLevel, Talent } from "../world/create";
import { GROUP_BIAS } from "../world/generate";

/** Where New career's own screens begin: a blank name and a lightweight wrestler of twenty. */
export function blankFighter(country = "US"): CreatedFighter {
  return { first: "", surname: "", nick: "", sex: "M", country, div: "LW", age: 20, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "prospect", start: "debut" };
}

/** Quick start: a random 21-year-old prospect from a fighting country, ready for a pro debut. */
export function randomCreated(seed = Math.floor(Math.random() * 2 ** 31)): CreatedFighter {
  const rng = new Rng(`quick-${seed}`);
  const lands = COUNTRY_LIST.filter((c) => c.talent >= 1);
  const c = rng.weighted(lands, (x) => x.talent);
  const sex: Sex = rng.chance(0.16) ? "F" : "M";
  const divs = DIVISION_IDS.filter((d) => DIVISIONS[d].sex === sex && d !== "HW");
  const div = divs[rng.int(0, divs.length - 1)];
  const nm = makeName(rng, c.culture, sex);
  const arts = COUNTRY_ARTS[c.code] ?? DEFAULT_ARTS;
  const art = rng.weighted(arts, (a) => a[1])[0];
  const height = Math.round(DIVISIONS[div].height + rng.normal(0, 1.4));
  return {
    first: nm.first,
    surname: nm.last,
    nick: "",
    sex,
    country: c.code,
    hometown: c.cities[rng.int(0, Math.min(3, c.cities.length - 1))],
    div,
    age: rng.int(20, 23),
    height,
    reach: Math.round(height + rng.normal(1.5, 1.5)),
    stance: rng.chance(0.24) ? "southpaw" : "orthodox",
    art,
    talent: "prospect",
    start: "debut",
  };
}

/** The walking weight the fighter will have: the one chosen, or the build's usual at the division. */
export function bodyWalk(cf: CreatedFighter): number {
  const [lo, hi] = walkRange(cf.div);
  return clamp(cf.walk ?? defaultWalk(cf.div, cf.build ?? "athletic"), lo, hi);
}

/** Roughly how a background and a body shape the attributes, at an even level: for the style fit. */
export function previewAttrs(art: BaseArt, div: DivisionId, height: number, walk: number, build: Build): Record<AttrKey, number> {
  const fx = bodyEffects(div, height, walk, build);
  return Object.fromEntries(ATTRS.map((k) => [k, 11 + (ARTS[art].mods[k] ?? 0) * 0.85 + (GROUP_BIAS[k] ?? 0) + (fx[k] ?? 0)])) as Record<AttrKey, number>;
}
export const previewOf = (cf: CreatedFighter): Record<AttrKey, number> => previewAttrs(cf.art, cf.div, cf.height, bodyWalk(cf), cf.build ?? "athletic");

/** The styles a background offers first: its own, then the common ones. */
function styleChoices(art: BaseArt, kind: StyleKind): StyleId[] {
  const own = stylesForArt(art, kind);
  const common: StyleId[] = kind === "strike" ? ["volume", "pressure", "counter", "basic"] : kind === "wrestle" ? ["scrambler", "functional", "chain", "sprawl", "escape"] : ["backTaker", "positional", "getup", "subHunter", "standup"];
  return [...new Set([...own, ...common])].slice(0, 5);
}

/** A slot's style: the one picked, or until then the background's usual one. */
export function chosenStyle(cf: CreatedFighter, kind: StyleKind): StyleId {
  const picked = cf[kind];
  if (picked) return picked;
  const usual = USUAL_STYLES[cf.art]?.[kind];
  const own = stylesForArt(cf.art, kind);
  if (usual && own.includes(usual)) return usual;
  // A background without a usual road here: its own style that suits the body best.
  const attrs = previewOf(cf);
  return [...(own.length ? own : styleChoices(cf.art, kind))].sort((a, b) => styleFit(attrs, b) - styleFit(attrs, a))[0];
}

/** The three styles as a line: "Counter-puncher, chain wrestler, positional grappler". */
export function stylesLine(cf: CreatedFighter): string {
  return STYLE_KINDS.map((k, i) => (i ? lowerStart(FIGHT_STYLES[chosenStyle(cf, k)].name) : FIGHT_STYLES[chosenStyle(cf, k)].name)).join(", ");
}

/** The home town as it will be saved: what was chosen or typed, or the country's first city. */
export function townOf(cf: CreatedFighter): string {
  return cf.hometown?.replace(/\s+/g, " ").trim() || countryOf(cf.country).cities[0];
}

/** The fighter as made on the screens, ready for the world: the styles picked, the name trimmed. */
export function finishCreated(cf: CreatedFighter): CreatedFighter {
  const strike = chosenStyle(cf, "strike") as StrikeStyle;
  const wrestle = chosenStyle(cf, "wrestle") as WrestleStyle;
  const grapple = chosenStyle(cf, "grapple") as GrappleStyle;
  return { ...cf, strike, wrestle, grapple, build: cf.build ?? "athletic", walk: bodyWalk(cf), first: cf.first.trim(), surname: cf.surname.trim(), nick: cf.nick?.trim() || undefined, hometown: townOf(cf) };
}

export const TALENT: { v: Talent; label: string; pot: number; desc: string }[] = [
  { v: "average", label: "Hard worker", pot: 72, desc: "A limited ceiling and a grinder's career." },
  { v: "prospect", label: "Prospect", pot: 82, desc: "Real talent: a UFC fighter if it goes right." },
  { v: "phenom", label: "Phenom", pot: 90, desc: "Once in a generation: built to be champion." },
];
export const START: { v: StartLevel; label: string; record: string; desc: string }[] = [
  { v: "amateur", label: "Amateur", record: "0-0", desc: "0-0 on your region's IMMAF circuit. No purses; turn pro when a promoter calls." },
  { v: "debut", label: "Pro debut", record: "0-0", desc: "0-0 as a pro at your region's local show, after a 4-1 amateur career." },
  { v: "regional", label: "Regional prospect", record: "5-1", desc: "5-1 and signed to your region's regional promotion." },
];

/** Where a created fighter starts: the region's amateur circuit, local show or regional promotion, or the nearest one that runs the weight. */
export function startPromo(cf: CreatedFighter, start: StartLevel = cf.start): PromoDef {
  return promoWith(countryOf(cf.country).region, start === "amateur" ? "amateur" : start === "debut" ? "local" : "regional", cf.div) ?? PROMOTIONS.cffc;
}

/** Inches, with the half when there is one: 84.5". */
export const inches = (x: number): string => `${Number.isInteger(x) ? x : x.toFixed(1)}"`;

/** A new height keeps the arms: the reach moves with it. */
export const withHeight = (cf: CreatedFighter, h: number): CreatedFighter => ({ ...cf, height: h, reach: clamp(h + (cf.reach - cf.height), h - 5, h + 9) });

/** Another weight class: its usual body, in the build picked. */
export const withDivision = (cf: CreatedFighter, div: DivisionId): CreatedFighter => ({ ...cf, div, height: Math.round(DIVISIONS[div].height), reach: Math.round(DIVISIONS[div].reach), walk: defaultWalk(div, cf.build ?? "athletic") });

/** The women's or the men's classes: lightweight, or flyweight for the women, to start from. */
export function withSex(cf: CreatedFighter, sex: Sex): CreatedFighter {
  return cf.sex === sex ? cf : withDivision({ ...cf, sex }, sex === "F" ? "WFLY" : "LW");
}

/** An age under 18 is the amateur circuit only: the start follows the age. */
export const withAge = (cf: CreatedFighter, age: number): CreatedFighter => ({ ...cf, age, start: age < 18 ? "amateur" : cf.start });

/** Another background starts the three styles from its own usual ones again. */
export const withArt = (cf: CreatedFighter, art: BaseArt): CreatedFighter => ({ ...cf, art, strike: undefined, wrestle: undefined, grapple: undefined });

// ---------- what a background gives ----------

/** Which attribute points count toward each phase of the fight, for a background's profile. */
const PHASE_KEYS: Record<StyleKind, AttrKey[]> = {
  strike: ["boxing", "kicks", "clinchStrikes", "footwork", "strikeDef", "counters", "power", "speed"],
  wrestle: ["takedowns", "tdd", "clinchControl", "topControl", "scrambles", "groundStrikes"],
  grapple: ["subs", "bottomGame", "passing", "subDef"],
};

/** How much a background gives each phase, one to five, three being where an untrained fighter sits. */
export function artProfile(art: BaseArt): Record<StyleKind, number> {
  const m = ARTS[art].mods;
  const lv = (k: StyleKind) => clamp(Math.round(3 + PHASE_KEYS[k].reduce((a, x) => a + (m[x] ?? 0), 0) / 4), 1, 5);
  return { strike: lv("strike"), wrestle: lv("wrestle"), grapple: lv("grapple") };
}

/** What each background builds, in a few words (read from its attribute points). */
export const ART_LEAN: Record<BaseArt, string> = {
  wrestling: "Wrestling",
  greco: "Wrestling, clinch",
  sambo: "Wrestling, grappling",
  judo: "Wrestling, throws",
  bjj: "Grappling",
  mma: "All-round",
  boxing: "Striking, hands",
  kickboxing: "Striking, kicks",
  muaythai: "Striking, clinch",
  karate: "Striking, range",
  taekwondo: "Striking, kicks",
  brawler: "Power and chin",
};

/** The defences a hole in hurts most: a weak one is what other styles hunt first. */
const DEFENSIVE = new Set<AttrKey>(["tdd", "bottomGame", "subDef", "strikeDef", "chin", "footwork", "cardio", "toughness", "clinchControl", "scrambles"]);

/** What a background leaves open: its biggest minuses among the attributes other styles hunt, the defences first. */
export function leavesOpen(art: BaseArt): AttrKey[] {
  return (Object.entries(ARTS[art].mods) as [AttrKey, number][])
    .filter(([k, v]) => v <= -1 && WEAK_WORD[k] !== undefined)
    .sort((a, b) => a[1] * (DEFENSIVE.has(a[0]) ? 1.5 : 1) - b[1] * (DEFENSIVE.has(b[0]) ? 1.5 : 1))
    .slice(0, 3)
    .map(([k]) => k);
}

/** "poor takedown defence and a poor bottom game", for a line of text. */
export function openWords(ks: AttrKey[]): string {
  const w = ks.map((k) => WEAK_WORD[k]!);
  return w.length > 1 ? `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}` : w[0] ?? "";
}
