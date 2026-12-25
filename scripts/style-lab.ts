// The style lab: test fighters who differ only in their styles, the fights between them, and
// the round robin that says how strong each style is against the others of its kind. Shared
// by the style check (check-styles.ts) and the balance tuner (tune-styles.ts).
import { Rng } from "../src/core/rng";
import { ATTRS, type AttrKey } from "../src/model/attributes";
import { FightSim } from "../src/engine/sim";
import { generateFighter } from "../src/world/generate";
import { grantStyleTech } from "../src/world/fightstyle";
import { FIGHT_STYLES, type StyleId, type StyleKind } from "../src/data/fightstyles";
import type { Fighter } from "../src/model/types";

const base = generateFighter(new Rng(7), { id: "base", region: "na", div: "LW", ovr: 70, age: 28, day: 0, art: "mma" });

export type Kit = [StyleId, StyleId, StyleId];
/** The plain styles: what the others are measured against. */
export const REF: Kit = ["basic", "functional", "positional"];
/** The grappling styles only show on the mat: they're measured with a chain wrestler's takedowns on both sides. */
export const GROUND_REST: Kit = ["basic", "chain", "positional"];
export const restFor = (id: StyleId): Kit => (FIGHT_STYLES[id].kind === "grapple" ? GROUND_REST : REF);

/** One fighter, every attribute 12 unless told otherwise, the same body: only the styles differ. */
export function make(id: string, kit: Kit, m: [number, number, number] = [70, 70, 70], over: Partial<Record<AttrKey, number>> = {}, level = 12): Fighter {
  const f = structuredClone(base) as Fighter;
  f.id = id;
  f.first = id;
  f.surname = id;
  for (const k of ATTRS) f.attrs[k] = level;
  Object.assign(f.attrs, over);
  f.reach = 72;
  f.height = 70;
  f.stance = "orthodox";
  f.style = { s: kit[0] as never, sm: m[0], w: kit[1] as never, wm: m[1], g: kit[2] as never, gm: m[2] };
  f.tech = {};
  f.traits = [];
  f.dmg = 0;
  grantStyleTech(f);
  return f;
}

export interface Agg { n: number; win: number; ko: number; sub: number; koL: number; subL: number; place: number[]; sigL: number; head: number; body: number; leg: number; tdA: number; tdL: number; subA: number; mins: number }

/** n fights, sides alternating, three five-minute rounds at lightweight. */
export function fights(me: Fighter, opp: Fighter, n: number, seed: number): Agg {
  const rng = new Rng(seed);
  const a: Agg = { n, win: 0, ko: 0, sub: 0, koL: 0, subL: 0, place: [0, 0, 0, 0, 0], sigL: 0, head: 0, body: 0, leg: 0, tdA: 0, tdL: 0, subA: 0, mins: 0 };
  for (let k = 0; k < n; k++) {
    const meA = k % 2 === 0;
    const sim = new FightSim({ a: meA ? me : opp, b: meA ? opp : me, rounds: 3, roundSec: 300, div: "LW", seed: rng.int(1, 2 ** 31), tier: 5 });
    const out = sim.run();
    const mine = meA ? "a" : "b";
    const fin = out.method === "KO" || out.method === "TKO" ? "ko" : out.method === "SUB" ? "sub" : "dec";
    if (out.winner === mine) {
      a.win++;
      if (fin === "ko") a.ko++;
      else if (fin === "sub") a.sub++;
    } else if (out.winner === null) a.win += 0.5;
    else if (fin === "ko") a.koL++;
    else if (fin === "sub") a.subL++;
    sim.placeOf().forEach((v, i) => (a.place[i] += v));
    const s = out.stats[meA ? 0 : 1];
    a.sigL += s.sigL;
    a.head += s.head;
    a.body += s.body;
    a.leg += s.leg;
    a.tdA += s.tdA;
    a.tdL += s.tdL;
    a.subA += s.subA;
    a.mins += ((out.round - 1) * 300 + (out.time ?? 300)) / 60;
  }
  return a;
}

export const winOf = (a: Agg) => a.win / a.n;
export const byKind = (k: StyleKind) => Object.values(FIGHT_STYLES).filter((s) => s.kind === k).map((s) => s.id);
/** A kit with one style swapped into its slot, the rest as given (plain by default). */
export function kitWith(id: StyleId, rest: Kit = REF): Kit {
  const k = FIGHT_STYLES[id].kind;
  return k === "strike" ? [id, rest[1], rest[2]] : k === "wrestle" ? [rest[0], id, rest[2]] : [rest[0], rest[1], id];
}

/** The styles of a kind in the round robin: every one but the plain striking style (the plain wrestling and grappling ones play, as a yardstick). */
export const ladderIds = (kind: StyleKind): StyleId[] => byKind(kind).filter((id) => !REF.includes(id) || kind !== "strike");

export interface Ladder {
  ids: StyleId[];
  /** Each style's chance against an average one of its kind. */
  strength: Record<string, number>;
  /** Every pairing: the first style's chance. */
  win: Record<string, Record<string, number>>;
  /** How far the results stray from what the strengths alone predict (matchups beyond the ladder). */
  beyond: number;
}

/** One thread's share of a round robin: the pairings whose number leaves `part` when divided by `of`. */
export interface LadderPart { kind: StyleKind; n: number; seed: number; ids: StyleId[]; part: number; of: number }

/** Every pairing of the list, in order; its place in it gives its fights their own seed. */
function pairings(ids: StyleId[]): [StyleId, StyleId][] {
  const out: [StyleId, StyleId][] = [];
  for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) out.push([ids[x], ids[y]]);
  return out;
}

/** The first style's chance in every pairing of this part. */
export function ladderPart(p: LadderPart): number[] {
  const rest = p.kind === "grapple" ? GROUND_REST : REF;
  const out: number[] = [];
  pairings(p.ids).forEach(([a, b], k) => {
    if (k % p.of === p.part) out.push(winOf(fights(make("A", kitWith(a, rest)), make("B", kitWith(b, rest)), p.n, p.seed + k)));
  });
  return out;
}

/** The parts of a round robin, for as many threads. */
export const ladderParts = (kind: StyleKind, n: number, seed: number, of: number, ids: StyleId[] = ladderIds(kind)): LadderPart[] =>
  Array.from({ length: of }, (_, part) => ({ kind, n, seed, ids, part, of }));

/**
 * Every style of a kind against every other, n fights a pairing, and a Bradley-Terry fit of the
 * results. The tuner and the check leave the plain striker out (ladderIds); the matrix the screens
 * show plays every style, so the default striking style has numbers too.
 */
export function ladder(kind: StyleKind, n: number, seed: number, ids: StyleId[] = ladderIds(kind)): Ladder {
  const parts = ladderParts(kind, n, seed, 1, ids);
  return ladderFrom(parts, parts.map(ladderPart));
}

/** The round robin put together from its parts' results. */
export function ladderFrom(parts: LadderPart[], results: number[][]): Ladder {
  const ids = parts[0].ids;
  const win: Record<string, Record<string, number>> = {};
  for (const i of ids) win[i] = {};
  pairings(ids).forEach(([a, b], k) => {
    const p = results[k % parts.length][Math.floor(k / parts.length)];
    win[a][b] = p;
    win[b][a] = 1 - p;
  });
  const logit = (p: number) => Math.log(Math.max(0.01, Math.min(0.99, p)) / (1 - Math.max(0.01, Math.min(0.99, p))));
  let r: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
  for (let it = 0; it < 200; it++) {
    const nr: Record<string, number> = {};
    for (const i of ids) {
      let s = 0;
      for (const j of ids) if (i !== j) s += logit(win[i][j]) - (r[i] - r[j]);
      nr[i] = r[i] + (s / (ids.length - 1)) * 0.5;
    }
    const mean = Object.values(nr).reduce((p, q) => p + q, 0) / ids.length;
    for (const i of ids) nr[i] -= mean;
    r = nr;
  }
  let ss = 0;
  let cnt = 0;
  for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
    const pred = 1 / (1 + Math.exp(-(r[ids[x]] - r[ids[y]])));
    ss += (win[ids[x]][ids[y]] - pred) ** 2;
    cnt++;
  }
  const strength = Object.fromEntries(ids.map((i) => [i, 1 / (1 + Math.exp(-r[i]))]));
  return { ids, strength, win, beyond: Math.sqrt(ss / cnt) };
}
