// What a fighter knows (data/techniques.ts). The sheet a fighter is drawn with has the base art's
// moves and a few more, about nine of the forty for a UFC fighter, and for years nobody but the
// player's own fighter ever learned another: three years into a career theirs knew four times what
// anyone across the cage did, and finished fights nobody else would have. A professional goes on
// learning: this is how much one knows for the level they fight at and the fights behind them, which
// moves those are, and the month they pick up the next.
//
// Nothing here uses the world's random numbers: what each fighter leans to is fixed by who they are.

import { hashString } from "../core/rng";
import { clamp } from "../core/util";
import { ARTS } from "../data/styles";
import { FIGHT_STYLES } from "../data/fightstyles";
import { TECH_IDS, TECHNIQUES, type TechId } from "../data/techniques";
import { ovrOf } from "../model/attributes";
import type { Fighter } from "../model/types";
import { fightStyle } from "./fightstyle";

/** The most levels anyone in the world knows (there are 120: forty moves, three levels each). */
const MOST = 46;

/** How readily a gym teaches a move: the everyday ones first, the rare ones to those they suit. */
const EVERYDAY: Partial<Record<TechId, number>> = {
  jab: 1.2, sprawl: 1.2, legKick: 1, gnp: 1, rnc: 1, checkKicks: 0.9, wallWalk: 0.9, doubleLeg: 0.9, singleLeg: 0.9, overhand: 0.9, cageWrestling: 0.8,
  uppercut: 0.7, calfKick: 0.7, bodyKick: 0.7, guillotine: 0.7, elbows: 0.6, counterRight: 0.5, bodyLock: 0.5, liverShot: 0.4, plumKnees: 0.4, backTake: 0.4,
  checkHook: 0.3, trip: 0.3, legRide: 0.3, armTriangle: 0.3, headKick: 0.2, bodyTriangle: 0.2, judoThrow: -0.4,
};
/** What the next level asks for: the first is a new move, the third takes years. */
const STEP = [0, 1.1, 2.6];

/** How many technique levels a fighter knows, for the level they fight at and the fights behind them. */
export function knowHow(f: Fighter): number {
  const fights = f.rec.w + f.rec.l + f.rec.d;
  const own = 0.85 + (0.3 * (hashString(`${f.id}:knows`) % 1000)) / 1000;
  return Math.round(clamp((4 + Math.max(0, ovrOf(f.attrs) - 45) * 0.62 + Math.min(30, fights) * 0.2) * own, 4, MOST));
}

/** The levels a fighter has. */
export function knownLevels(f: Fighter): number {
  let n = 0;
  for (const t in f.tech) n += f.tech[t as TechId] ?? 0;
  return n;
}

/**
 * Bring a fighter's techniques up to what they would know, at most `max` levels at a time: the
 * moves of their own styles and base, the ones their attributes suit, the everyday ones. A rare
 * move (a spinning kick, a heel hook) is never picked up this way, nor a submission by a real
 * fighter who has not used it: how they really finish fights comes from the record (real.ts).
 */
export function learnMoves(f: Fighter, max = MOST): number {
  let left = Math.min(max, knowHow(f) - knownLevels(f));
  if (left <= 0) return 0;
  const st = fightStyle(f);
  const sig = new Set<TechId>([...FIGHT_STYLES[st.s].tech, ...FIGHT_STYLES[st.w].tech, ...FIGHT_STYLES[st.g].tech]);
  const base = ARTS[f.base]?.tech ?? {};
  let mean = 0;
  for (const v of Object.values(f.attrs)) mean += v;
  mean /= Object.keys(f.attrs).length;
  const h = hashString(`${f.id}:learns`);
  const pull = TECH_IDS.map((t, i) => {
    const d = TECHNIQUES[t];
    const has = f.tech[t] ?? 0;
    if (!has && (d.exclusive || (f.real && d.group === "Submissions"))) return -99;
    let fit = 0;
    for (const k of d.uses) fit += f.attrs[k];
    const own = (Math.imul(h ^ Math.imul(i + 1, 0x9e3779b1), 0x85ebca6b) >>> 8) / 0xffffff;
    return 0.35 * (fit / d.uses.length - mean) + (EVERYDAY[t] ?? 0) + (sig.has(t) ? 1.5 : 0) + (base[t] ? 1 : 0) + 2.2 * own;
  });
  let done = 0;
  while (left-- > 0) {
    let at = -1;
    let most = -50;
    TECH_IDS.forEach((t, i) => {
      const has = f.tech[t] ?? 0;
      if (has >= 3) return;
      const s = pull[i] - STEP[has];
      if (s > most) {
        most = s;
        at = i;
      }
    });
    if (at < 0) break;
    f.tech[TECH_IDS[at]] = (f.tech[TECH_IDS[at]] ?? 0) + 1;
    done++;
  }
  return done;
}
