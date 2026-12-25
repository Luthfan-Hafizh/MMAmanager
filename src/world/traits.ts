// Fighter traits: what a fighter is known for, at a glance ("granite chin",
// "heavy hands", "big-fight fighter"). Most of them name what the attributes and
// the record already say, read from the real numbers where there are some (the
// knockout losses over a career, the knockdowns, strikes and takedowns per
// fight); a few change the fight itself: a fast starter is dangerous early and
// fades after the second round, a diesel engine gets stronger, a bleeder cuts,
// comeback heart rallies after being dropped, and the big-fight fighter (or the
// one who freezes under the lights) comes alive (or doesn't) when a belt is on it.
// A player's created fighter picks one at the start, with a trade-off; others are
// earned and lost over a career (dropped and still winning twice: comeback heart;
// two knockout losses crack a granite chin).

import { hashString } from "../core/rng";
import { DIVISIONS } from "../data/divisions";
import { ATTRS, type AttrKey } from "../model/attributes";
import type { Fighter } from "../model/types";

export type SignatureId =
  | "granite" | "glass" | "ironBody" | "bleeder"
  | "heavyHands" | "volume" | "fastStarter" | "diesel" | "cardio"
  | "tdMachine" | "subArtist" | "topGame" | "scramble"
  | "bigFight" | "freezes" | "comeback" | "wildcard" | "thinker"
  | "ironMan" | "fragile" | "hardCutter" | "gymRat";

export type SignatureGroup = "Durability" | "Power and pace" | "Grappling" | "Mind" | "Body and habits";

export interface SignatureDef {
  id: SignatureId;
  name: string;
  group: SignatureGroup;
  desc: string;
  /** A strength (shown as such) or a weakness. */
  good: boolean;
  /** What it does in the cage beyond the attributes, when it does something. */
  effect?: string;
}

const S = (id: SignatureId, name: string, group: SignatureGroup, good: boolean, desc: string, effect?: string): SignatureDef => ({ id, name, group, good, desc, effect });

export const SIGNATURES: Record<SignatureId, SignatureDef> = {
  granite: S("granite", "Granite chin", "Durability", true, "Takes the big shots and stays up: hardly ever knocked out."),
  glass: S("glass", "Glass jaw", "Durability", false, "The chin is the way to win: knocked out too often."),
  ironBody: S("ironBody", "Iron body", "Durability", true, "Body shots and knees don't fold this one."),
  bleeder: S("bleeder", "Bleeder", "Durability", false, "Cuts open easily.", "Cuts open nearly twice as often: more doctor stoppages."),
  heavyHands: S("heavyHands", "Heavy hands", "Power and pace", true, "One clean shot changes the fight."),
  volume: S("volume", "Volume machine", "Power and pace", true, "Throws all night: the strike counts pile up."),
  fastStarter: S("fastStarter", "Fast starter", "Power and pace", true, "Dangerous early, fades late.", "Sharper in the first round, a little worse from the third."),
  diesel: S("diesel", "Diesel engine", "Power and pace", true, "Slow to warm up, stronger every round.", "A little slower in the first round, better from the third: made for five rounds."),
  cardio: S("cardio", "Cardio machine", "Power and pace", true, "The pace never drops."),
  tdMachine: S("tdMachine", "Takedown machine", "Grappling", true, "Shoots and keeps shooting until it lands."),
  subArtist: S("subArtist", "Submission artist", "Grappling", true, "Any scramble can end in a tap."),
  topGame: S("topGame", "Smothering top game", "Grappling", true, "Once on top, the round is gone."),
  scramble: S("scramble", "Scramble king", "Grappling", true, "Gets up, gets out, gets the back."),
  bigFight: S("bigFight", "Big-fight fighter", "Mind", true, "Rises to the occasion.", "Better than usual in title fights."),
  freezes: S("freezes", "Freezes under the lights", "Mind", false, "Doesn't perform when the belt is on the line.", "Worse than usual in title fights."),
  comeback: S("comeback", "Comeback heart", "Mind", true, "Hurt, dropped, and still coming back.", "Recovers from a knockdown faster, and is harder to finish once hurt."),
  thinker: S("thinker", "Thinking fighter", "Mind", true, "Works the opponent out as the fight goes, and makes them pay for it.", "Reads the opponent faster: better counters and better shots each round, and a plan that changes to what works."),
  wildcard: S("wildcard", "Wild card", "Mind", false, "Brilliant one night, flat the next."),
  ironMan: S("ironMan", "Made of iron", "Body and habits", true, "Rarely injured, rarely pulls out."),
  fragile: S("fragile", "Injury-prone", "Body and habits", false, "The body keeps breaking down in camp."),
  hardCutter: S("hardCutter", "Hard cutter", "Body and habits", false, "A big cut to make weight: the scale is a risk."),
  gymRat: S("gymRat", "Gym rat", "Body and habits", true, "First in, last out: improves faster."),
};

/** The order a profile shows them in: the most telling first. */
const ORDER: SignatureId[] = ["granite", "glass", "heavyHands", "bigFight", "freezes", "comeback", "thinker", "fastStarter", "diesel", "tdMachine", "subArtist", "volume", "topGame", "scramble", "cardio", "ironBody", "bleeder", "wildcard", "ironMan", "fragile", "hardCutter", "gymRat"];

/** Pairs that can't both hold: a picked or earned one wins over the read. */
const OPPOSITE: Partial<Record<SignatureId, SignatureId>> = { granite: "glass", glass: "granite", bigFight: "freezes", freezes: "bigFight", fastStarter: "diesel", diesel: "fastStarter", ironMan: "fragile", fragile: "ironMan" };

/**
 * The traits the record and the attributes show (no world needed: the fight engine
 * reads them too). Judged against the fighter's own level, so a regional fighter's
 * standout chin counts and a low one at that level doesn't make a glass jaw; the
 * official numbers count once there are enough fights behind them.
 */
function read(f: Fighter): Set<SignatureId> {
  const a = f.attrs;
  const r = f.rec;
  const fights = r.w + r.l + r.d;
  const o = f.official;
  const avg = ATTRS.reduce((x, k) => x + a[k], 0) / ATTRS.length;
  // A standout: well above the fighter's own level (at the very top, simply elite).
  const stands = (v: number) => v >= Math.max(16.5, Math.min(avg + 2.5, 18.3));
  const out = new Set<SignatureId>();
  // The chin: a granite chin cracks after the second knockout loss.
  if (a.chin >= Math.max(16.5, Math.min(avg + 1, 18.3)) && chinKOs(f) <= (fights >= 30 ? 2 : 1)) out.add("granite");
  else if ((chinKOs(f) >= 3 && chinKOs(f) >= fights * 0.2) || (a.chin <= avg - 5 && a.chin <= 11)) out.add("glass");
  if (stands(a.toughness)) out.add("ironBody");
  if (hashString(`${f.id}:bleeder`) % 100 < 7) out.add("bleeder");
  if (stands(a.power) || (o && o.kd >= 1 && fights >= 10)) out.add("heavyHands");
  if (stands(a.workRate) || (o && o.slpm >= 6 && fights >= 8)) out.add("volume");
  if (a.aggression >= avg + 2.5 && a.cardio <= avg - 0.5) out.add("fastStarter");
  else if (a.cardio >= avg + 2 && a.recovery >= avg + 1 && a.aggression <= avg + 0.5) out.add("diesel");
  if (stands(a.cardio)) out.add("cardio");
  if (stands(a.takedowns) || (o && o.td >= 4 && fights >= 8)) out.add("tdMachine");
  if (stands(a.subs) || (o && o.sub >= 1.5 && fights >= 8) || (r.subW >= 8 && r.subW >= r.w * 0.45)) out.add("subArtist");
  if (stands(a.topControl) || stands(a.passing)) out.add("topGame");
  if (stands(a.scrambles)) out.add("scramble");
  if (f.hid.bigFight >= 16) out.add("bigFight");
  else if (f.hid.bigFight <= 5) out.add("freezes");
  if (a.heart >= Math.max(16, Math.min(avg + 2, 18)) && a.composure >= avg - 1) out.add("comeback");
  if (f.hid.consistency <= 5) out.add("wildcard");
  if (stands(a.fightIQ) || (a.fightIQ >= avg + 2 && a.fightIQ >= 14 && a.composure >= avg)) out.add("thinker");
  if (f.hid.injuryProne <= 3) out.add("ironMan");
  else if (f.hid.injuryProne >= 14) out.add("fragile");
  if (f.div !== "HW" && f.walk / DIVISIONS[f.div].limit >= 1.17) out.add("hardCutter");
  if (f.pers.professionalism >= 17) out.add("gymRat");
  return out;
}

/** Knockout losses the chin remembers: not the stoppages by injury, a cut, the corner, the body or the legs. */
export function chinKOs(f: Fighter): number {
  return Math.max(0, f.rec.koL - (f.softKo ?? 0));
}

/** Every trait a fighter has: picked and earned ones first, then what the record and the attributes show. */
export function signaturesOf(f: Fighter): SignatureId[] {
  const own = (f.traits ?? []).filter((t): t is SignatureId => t in SIGNATURES);
  const all = new Set<SignatureId>(own);
  for (const t of read(f)) if (!all.has(t) && !(OPPOSITE[t] && all.has(OPPOSITE[t]!))) all.add(t);
  // A granite chin cracks: two knockout losses (three over a long career) take it, picked or not.
  const fights = f.rec.w + f.rec.l + f.rec.d;
  if (all.has("granite") && chinKOs(f) > (fights >= 30 ? 2 : 1)) all.delete("granite");
  return [...all].sort((x, y) => (own.includes(x) ? -1 : 0) - (own.includes(y) ? -1 : 0) || ORDER.indexOf(x) - ORDER.indexOf(y));
}

/** The few that show on a profile's hero, the most telling first. */
export function topSignatures(f: Fighter, n = 4): SignatureDef[] {
  return signaturesOf(f).slice(0, n).map((id) => SIGNATURES[id]);
}

/** What the fight engine needs from the traits. */
export interface SignatureFlags {
  fast: boolean;
  diesel: boolean;
  bleeder: boolean;
  comeback: boolean;
  /** A thinking fighter: the reads come faster. */
  thinker: boolean;
  /** Form in a title fight: 1.03 for a big-fight fighter, 0.97 for one who freezes. */
  big: number;
}

export function signatureFlags(f: Fighter): SignatureFlags {
  const s = new Set(signaturesOf(f));
  return { fast: s.has("fastStarter"), diesel: s.has("diesel"), bleeder: s.has("bleeder"), comeback: s.has("comeback"), thinker: s.has("thinker"), big: s.has("bigFight") ? 1.03 : s.has("freezes") ? 0.97 : 1 };
}

/** A created fighter's pick at the start, and what it costs: the overall stays the same. */
export interface SignaturePick {
  id: SignatureId;
  gives: Partial<Record<AttrKey, number>>;
  costs: Partial<Record<AttrKey, number>>;
  costText: string;
}

export const SIGNATURE_PICKS: SignaturePick[] = [
  { id: "granite", gives: { chin: 2 }, costs: { speed: -1, footwork: -1 }, costText: "a step slower" },
  { id: "heavyHands", gives: { power: 2 }, costs: { cardio: -1, workRate: -1 }, costText: "less in the tank" },
  { id: "cardio", gives: { cardio: 2 }, costs: { power: -1, strength: -1 }, costText: "lighter shots" },
  { id: "fastStarter", gives: { aggression: 1, speed: 1 }, costs: { recovery: -1, discipline: -1 }, costText: "fades from the third round" },
  { id: "diesel", gives: { recovery: 1, cardio: 1 }, costs: { speed: -1, aggression: -1 }, costText: "slow in the first round" },
  { id: "comeback", gives: { heart: 2 }, costs: { strikeDef: -1, footwork: -1 }, costText: "gets hit more" },
  { id: "thinker", gives: { fightIQ: 2 }, costs: { power: -1, aggression: -1 }, costText: "less in the shots" },
  { id: "ironMan", gives: {}, costs: { speed: -1 }, costText: "a little slower" },
];

/** Give a created fighter the trait picked at the start: the attributes move, the overall stays. */
export function applyPick(f: Fighter, id: SignatureId): void {
  const p = SIGNATURE_PICKS.find((x) => x.id === id);
  if (!p) return;
  for (const [k, v] of Object.entries(p.gives) as [AttrKey, number][]) f.attrs[k] = Math.min(20, f.attrs[k] + v);
  for (const [k, v] of Object.entries(p.costs) as [AttrKey, number][]) f.attrs[k] = Math.max(1, f.attrs[k] + v);
  if (id === "ironMan") f.hid.injuryProne = Math.min(f.hid.injuryProne, 4);
  f.traits = [...new Set([...(f.traits ?? []), id])];
}

/** Earn a trait (the inbox says so); true if it's new. */
export function earnSignature(f: Fighter, id: SignatureId): boolean {
  if ((f.traits ?? []).includes(id)) return false;
  f.traits = [...(f.traits ?? []).filter((t) => t !== OPPOSITE[id]), id];
  return true;
}
