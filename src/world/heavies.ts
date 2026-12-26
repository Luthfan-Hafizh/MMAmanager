// Heavyweights with weights of their own. Up to version 5.0 every heavyweight walked near 248 lb, and
// a player who touched the walking weight could only aim for 270 or more: everybody came in alike. A
// save from then is put right once when it's opened: each heavyweight gets a weight as a new world
// gives it (the real ones theirs, data/heavyweights.json), and the attributes that go with it, at the
// same overall. The player's own keep the weight they made; only the aim they never chose is let go.

import { Rng, hashString } from "../core/rng";
import { clamp } from "../core/util";
import { heavyEffects, heavyWalk } from "../data/body";
import { ovrOf, type AttrKey } from "../model/attributes";
import type { World } from "../model/types";
import { REAL_HEAVY, realHeavyWalk } from "./real";
import { fitOvr } from "./shape";

export function spreadHeavies(w: World): number {
  const mine = new Set(w.career?.fighters ?? []);
  let n = 0;
  for (const f of Object.values(w.fighters)) {
    if (f.div !== "HW") continue;
    if (f.ctrl || mine.has(f.id)) {
      const fc = w.career?.fc[f.id];
      if (fc?.walkTarget !== undefined && fc.walkTarget >= 270 && f.walk < 270) fc.walkTarget = Math.round(f.walk);
      continue;
    }
    if (f.status === "retired") continue;
    const to = f.real ? realHeavyWalk({ id: f.id, ht: f.height }, w.seed ?? 0) : heavyWalk(f.height, new Rng(hashString(`${f.id}:lb`) ^ (w.seed ?? 0)).normal(0, 1));
    const level = ovrOf(f.attrs);
    // What the old weight had already done for the strength comes off; what the new one does goes on.
    f.attrs.strength = clamp(f.attrs.strength - (f.real ? 0 : (f.walk - 248) / 7.95), 1, 20);
    for (const [k, v] of Object.entries(heavyEffects(to - 245)) as [AttrKey, number][]) f.attrs[k] = clamp(f.attrs[k] + v * (f.real ? REAL_HEAVY : 1), 1, 20);
    fitOvr(f.attrs, level);
    for (const k of Object.keys(f.attrs) as AttrKey[]) f.attrs[k] = Math.round(f.attrs[k] * 10) / 10;
    f.walk = to;
    delete f.frame;
    n++;
  }
  return n;
}
