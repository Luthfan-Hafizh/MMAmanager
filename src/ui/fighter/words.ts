// The sentence each part of a fighter's page opens with: what the scouts say of the game, how the
// fights have gone, what will be remembered. Every word of it follows from the numbers under it.

import { fogWidth } from "../../career/intel";
import { ageYears } from "../../core/time";
import { lowerStart, capital, withA } from "../../core/util";
import { FIGHT_STYLES, slotOf, type StyleKind } from "../../data/fightstyles";
import { ATTRS, ATTR_INFO, ATTR_WEIGHT, PILLARS, pillarRating, type AttrKey, type Pillar } from "../../model/attributes";
import type { Fighter, World } from "../../model/types";
import { primeText } from "../../world/development";
import { fightStyle, gameTag } from "../../world/fightstyle";

/** Each side of the game and the slot its style is in. */
export const PILLAR_KIND: Record<Pillar, StyleKind> = { striking: "strike", wrestling: "wrestle", grappling: "grapple" };

/** The style of the side the fighter is best at. */
export function mainStyle(f: Fighter) {
  const top = PILLARS.map((p) => ({ p, v: pillarRating(f.attrs, p) })).sort((a, b) => b.v - a.v)[0].p;
  return slotOf(fightStyle(f), PILLAR_KIND[top]).id;
}

const nameOf = (k: AttrKey) => lowerStart(ATTR_INFO[k].name);
/** Said with an article: an elite work rate, but elite boxing. */
const ONE = new Set<AttrKey>(["bottomGame", "chin", "fightIQ", "workRate", "heart"]);
const MANY = new Set<AttrKey>(["takedowns", "subs"]);
const level = (v: number) => (v >= 17.5 ? "elite" : v >= 15.5 ? "very good" : v >= 12.5 ? "good" : "useful");
const skill = (k: AttrKey, v: number) => (ONE.has(k) ? withA(`${level(v)} ${nameOf(k)}`) : `${level(v)} ${nameOf(k)}`);

/** A real hole, by the attribute it's in. */
function hole(k: AttrKey, f: Fighter): string {
  const her = f.sex === "F" ? "her" : "him";
  const HOLES: Partial<Record<AttrKey, string>> = {
    boxing: "The hands are the least of it.",
    kicks: "The kicks are there for show.",
    clinchStrikes: "Not much happens in the clinch.",
    groundStrikes: "The punches from on top don't do much.",
    power: "It won't put many people away.",
    counters: "Coming in costs nobody anything.",
    strikeDef: "The head is there to be hit.",
    footwork: "The feet walk onto things.",
    takedowns: "Nobody has to fear the shot.",
    tdd: `The way in is a takedown: they get ${her} down.`,
    clinchControl: "On the fence, others do the holding.",
    topControl: "Nobody stays down for long.",
    passing: "The work stops at the guard.",
    bottomGame: "On the back there's little to fear.",
    subs: "There's no finish on the floor.",
    subDef: "The neck is there to be taken.",
    scrambles: "The scrambles go the other way.",
    strength: "Stronger people move it around.",
    speed: "It's often half a step late.",
    cardio: "Take it late, and the tank runs dry.",
    chin: "The chin is the way in.",
    recovery: "Hurt once, it takes a long time to clear.",
    toughness: "The body gives before the head does.",
    fightIQ: "The same thing shows twice, and clever opponents find it.",
    composure: "Hurt or behind, the plan goes.",
    aggression: "It waits too long.",
    discipline: "The plan goes when it gets loud.",
    heart: "When it turns, it stays turned.",
    workRate: "It doesn't throw enough.",
  };
  return HOLES[k] ?? `The ${nameOf(k)} is the way in.`;
}

/** The scouts' read in three short sentences: the best of the game, the hole in it, and the age. */
export function scoutLine(w: World, f: Fighter): string {
  if (fogWidth(w, f)) return `Nobody has studied ${f.surname} closely yet. By the record, ${withA(gameTag(f).tag.toLowerCase())}: the numbers here are ranges until somebody does.`;
  const by = [...ATTRS].sort((a, b) => f.attrs[b] - f.attrs[a] || ATTR_WEIGHT[b] - ATTR_WEIGHT[a]);
  const [a, b] = by;
  const [va, vb] = [f.attrs[a], f.attrs[b]];
  // The lowest, the one that matters most first; what the fighter was born with only when it's a real hole.
  const low = [...ATTRS].sort((x, y) => Math.round(f.attrs[x]) - Math.round(f.attrs[y]) || ATTR_WEIGHT[y] - ATTR_WEIGHT[x])[0];
  const best =
    va < 12.5 ? `The ${nameOf(a)} ${MANY.has(a) ? "are" : "is"} the best of it so far, and the rest is still to come.`
    : level(va) === level(vb) && !ONE.has(b) ? `${capital(skill(a, va))} and ${nameOf(b)}.`
    : `${capital(skill(a, va))} and ${skill(b, vb)}.`;
  const vl = Math.round(f.attrs[low]);
  const worst = vl >= 15 ? "Nobody has found a hole in it yet." : vl >= 13 || va - vl < 4 ? `The ${nameOf(low)} ${MANY.has(low) ? "are" : "is"} the least of it.` : hole(low, f);
  const age = ageYears(f.birth, w.day);
  const stage = primeText(f, w.day);
  const when =
    f.status === "retired" ? ""
    : stage === "Developing" ? ` At ${age}, there's a lot of growing left.`
    : stage === "Entering the prime" ? ` At ${age}, the prime is just starting.`
    : stage === "In the prime" ? ` At ${age}, this is the prime.`
    : stage === "Past the prime" ? ` At ${age}, the prime is just behind.`
    : ` At ${age}, it runs on what's been learned.`;
  return `${best} ${worst}${when}`;
}

/** What the main style is, in its own words. */
export const styleLine = (f: Fighter): string => FIGHT_STYLES[mainStyle(f)].desc;
