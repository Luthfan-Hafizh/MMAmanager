// How new a fighter finds the other one: a rare style they have never seen, and a stance they
// have rarely faced. Most of the world fights a handful of styles, and every fighter has seen
// them a hundred times; an unorthodox striker or a crucifix specialist is another matter, the
// first time. It fades with what the fighter has seen: opponents who fought like that, partners
// in camp who copied it (the drill), the tape (the camp's study) and a fight between the two.

import { clamp } from "../core/util";
import type { Bout, Fighter, World } from "../model/types";
import type { Fam } from "../engine/sim";
import type { StyleId } from "../data/fightstyles";
import { drillOver, weeksToCome } from "../career/campmix";
import { fightStyle } from "./fightstyle";
import { activeFighters } from "./core";

/** Each style's share of the world's active fighters, worked out once a day. */
const shares = new WeakMap<World, { day: number; n: number; by: Partial<Record<StyleId, number>>; stance: Record<string, number> }>();

function census(w: World) {
  const c = shares.get(w);
  if (c && c.day === w.day) return c;
  const by: Partial<Record<StyleId, number>> = {};
  const stance: Record<string, number> = {};
  let n = 0;
  for (const f of activeFighters(w)) {
    const st = f.style;
    if (!st) continue;
    n++;
    by[st.s] = (by[st.s] ?? 0) + 1;
    by[st.w] = (by[st.w] ?? 0) + 1;
    by[st.g] = (by[st.g] ?? 0) + 1;
    stance[f.stance] = (stance[f.stance] ?? 0) + 1;
  }
  const out = { day: w.day, n: Math.max(1, n), by, stance };
  shares.set(w, out);
  return out;
}

/** How rare a style is, 0 common .. 1 one in a hundred or fewer. */
export function rarity(w: World, id: StyleId): number {
  const c = census(w);
  return clamp(1 - ((c.by[id] ?? 0) / c.n - 0.01) / 0.03, 0, 1);
}

/** The opponents a fighter has met, most recent first (up to twenty). */
function pastOpponents(w: World, x: Fighter, b: Bout): Fighter[] {
  const out: Fighter[] = [];
  for (let k = x.bouts.length - 1; k >= 0 && out.length < 20; k--) {
    const p = w.bouts[x.bouts[k]];
    if (!p || p.id === b.id || !p.res || p.day > b.day) continue;
    const o = w.fighters[p.a === x.id ? p.b : p.a];
    if (o) out.push(o);
  }
  return out;
}

/** How new y's styles and stance are to x. */
export function familiarity(w: World, x: Fighter, y: Fighter, b: Bout, met: number): Fam {
  const past = pastOpponents(w, x, b);
  const sy = fightStyle(y);
  const sx = fightStyle(x);
  // What the camp did about it: partners who copied the opponent, the tape.
  const camp = w.career.fc[x.id]?.camp;
  const prepared = camp?.bout === b.id ? 0.35 * (drillOver(camp, weeksToCome(w.day, b.day))?.share ?? 0) + 0.35 * clamp(camp.study ?? 0, 0, 1) : 0;
  let style = 0;
  for (const id of [sy.s, sy.w, sy.g]) {
    const r = rarity(w, id);
    if (r <= 0 || id === sx.s || id === sx.w || id === sx.g) continue;
    const seen = past.filter((o) => {
      const so = fightStyle(o);
      return so.s === id || so.w === id || so.g === id;
    }).length;
    style = Math.max(style, r * clamp(1 - 0.45 * seen - prepared - 0.5 * met, 0, 1));
  }
  // The stance: most fighters are orthodox and see southpaws now and then; a switch-hitter is new to most.
  let stance = 0;
  if (y.stance !== "orthodox" && y.stance !== x.stance) {
    const c = census(w);
    const share = (c.stance[y.stance] ?? 0) / c.n;
    const seen = past.filter((o) => o.stance === y.stance).length;
    stance = clamp((y.stance === "switch" ? 0.8 : 0.5) * (1 - share * 2) * (1 - 0.3 * seen) - prepared * 0.5 - 0.5 * met, 0, 1);
  }
  return { style: Math.round(style * 100) / 100, stance: Math.round(stance * 100) / 100 };
}
