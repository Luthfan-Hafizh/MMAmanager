// A teammate on the same card. The head coach corners both, as coaches do; when the teammate
// fights just before, the assistant takes the warm-up while the coach is out in the other corner.
// The teammate's result reaches the locker room before the walk, and how the fighter takes it
// moves the preparation on the night a little (world/results.ts conditionFor reads lockerPrep).

import type { Bout, Fighter, World } from "../model/types";
import { fullName } from "../world/core";

export type LockerTake = "feed" | "block" | "fuel";

export interface LockerNews {
  mate: Fighter;
  /** The teammate's fight tonight. */
  mb: Bout;
  /** Won (true), lost (false), or neither (a draw, a no contest), once it's decided; undefined while it waits. */
  won?: boolean | null;
  /** The teammate's fight is the one right before this one: the assistant warmed this fighter up. */
  just: boolean;
}

/** A teammate (the same gym) fighting earlier on this fighter's card: the one nearest before, decided or not. */
export function lockerNews(w: World, b: Bout, f: Fighter): LockerNews | null {
  const ev = w.events[b.ev];
  if (!ev || !f.gym) return null;
  let best: Bout | null = null;
  let mate: Fighter | null = null;
  for (const id of ev.bouts) {
    const x = w.bouts[id];
    if (!x || x.id === b.id || x.status === "cancelled" || x.order <= b.order) continue;
    for (const side of ["a", "b"] as const) {
      const m = w.fighters[x[side]];
      const o = w.fighters[x[side === "a" ? "b" : "a"]];
      if (!m || m.id === f.id || m.gym !== f.gym || (o && o.gym === f.gym)) continue;
      if (!best || x.order < best.order) {
        best = x;
        mate = m;
      }
    }
  }
  if (!best || !mate) return null;
  const r = best.res;
  const won = best.status !== "done" || !r ? undefined : r.method === "NC" || r.winner === null ? null : r.winner === (best.a === mate.id ? "a" : "b");
  return { mate, mb: best, won, just: best.order === b.order + 1 };
}

/** How the fighter took the teammate's result, for the preparation (none chosen: it lands as it lands). */
export function lockerPrep(w: World, b: Bout, side: "a" | "b"): number {
  const f = w.fighters[b[side]];
  if (!f || !w.career.fighters.includes(f.id)) return 0;
  const n = lockerNews(w, b, f);
  if (!n) return 0;
  // The coach was out in the other corner: the assistant warmed this one up.
  let p = n.just ? -0.015 : 0;
  const take = b.lock?.[side];
  if (n.won === true) p += take === "feed" ? 0.04 : take === "block" ? 0.01 : 0.02;
  else if (n.won === false) p += take === "fuel" ? (f.pers.temperament >= 12 ? 0.04 : -0.03) : take === "block" ? -0.01 : -0.03;
  return p;
}

/** The choices when the teammate's result comes in, by how it went. */
export function lockerChoices(n: LockerNews): { v: LockerTake; label: string; what: string }[] {
  const who = n.mate.first || n.mate.surname;
  if (n.won === true)
    return [
      { v: "feed", label: "Feed off it", what: `${who} did it; now it's your turn. The room is loud and you go out on the wave.` },
      { v: "block", label: "Block it out", what: "Headphones back on. Their night is theirs; yours hasn't started." },
    ];
  if (n.won === false)
    return [
      { v: "fuel", label: "Use it", what: `Win this one for ${who}. It lifts a fighter who keeps a cool head; it eats at one who doesn't.` },
      { v: "block", label: "Block it out", what: "Nothing to do about it now. Mostly, it stays outside the door." },
    ];
  return [];
}

export function lockerLine(n: LockerNews): string {
  const who = fullName(n.mate);
  const r = n.mb.res;
  if (n.won === undefined) return `${who} fights earlier tonight${n.just ? ", right before you: the coach works that corner, and the assistant warms you up" : ""}.`;
  if (!r) return "";
  const how = r.method === "DEC" ? "on the cards" : r.method === "SUB" ? `by submission in round ${r.round}` : `by ${r.method} in round ${r.round}`;
  if (n.won === true) return `${who} won ${how}. The noise from the cage comes down the corridor.`;
  if (n.won === false) return `${who} lost ${how}. The coach comes back down the corridor quieter than before.`;
  return `${who}'s fight ended without a winner. A strange mood in the corridor.`;
}
