// Which of the moves make sense right now: read from where the fight is, how both are holding up and
// what each does well. The page puts them forward; every other move stays where it was, one press away.

import type { FightSim } from "../../engine/sim";
import type { Shout } from "../../engine/plan";

/** The moves worth a look now, the best first; six at most, one or two of a kind. */
export function goodNow(sim: FightSim, mine: 0 | 1): Shout[] {
  const me = sim.s[mine];
  const op = sim.s[(1 - mine) as 0 | 1];
  const at = sim.whereNow();
  const A = me.f.attrs;
  const B = op.f.attrs;
  const out: Shout[] = [];
  const add = (...x: Shout[]) => out.push(...x);
  const win = mine === 0 ? sim.winNow() : 1 - sim.winNow();
  const last = sim.round >= sim.rounds;
  if (me.stun > 0 || me.head < 35) add("defend", "clinch", "circle");
  if (op.stun > 0) add("finish", "power");
  if (at.pos === "ground") {
    if (at.top === mine) {
      if (A.subs >= 13 && A.subs >= B.subDef - 1) add("subs");
      add("gnp", "control");
    } else {
      add("getup");
      if (A.subs >= 14 || A.bottomGame >= 14) add("subs");
    }
  } else {
    if (at.fence === mine) add("circle");
    else if (at.fence >= 0) add("pressure");
    if (A.takedowns - B.tdd >= 1.5) add("takedown");
    else if (B.takedowns - A.tdd >= 1.5) add("stand");
    const reach = me.f.reach - op.f.reach;
    if (reach >= 2) add("jab");
    else if (reach <= -2) add("inside");
    // Where the guard leaves room; when it leaves none, everywhere in turn.
    const open = sim.openness(op);
    const best = [0, 1, 2].sort((x, y) => open[y] - open[x])[0];
    add(open[best] > 1.1 ? (["head", "body", "legs"] as const)[best] : "mix");
  }
  if (me.sta < 42) add("calm");
  else if (me.sta - op.sta > 15 || (last && win < 0.4)) add("push");
  if (last && win < 0.25) add("finish");
  return [...new Set(out)].slice(0, 6);
}
