// The fight played ahead: the two as they stand, the plan as it's written and the camp as it would
// leave the fighter on the night, 200 times over in the background, ten at a time so the page never
// stalls. How often it's won and how, and who gets the other one down. The plan page shows it beside
// the instructions, so a change of plan is answered in numbers; the camp page shows the chance.

import { useEffect, useState } from "react";
import type { Bout, Fighter, World } from "../../model/types";
import { Rng } from "../../core/rng";
import { clamp } from "../../core/util";
import { FightSim } from "../../engine/sim";
import { conditionFor, fightInputFor } from "../../world/results";
import { cutFactor } from "../../world/history";
import { cutRead } from "../../career/camp";
import { weeksToCome } from "../../career/campmix";
import { campLine, readiness } from "../../career/campline";

/** One side's totals over the fights played. */
export interface SideRead { win: number; ko: number; sub: number; dec: number; tdL: number; tdA: number; top: number; gnp: number; subA: number }
export interface FightRead { n: number; secs: number; me: SideRead; opp: SideRead }

export const FIGHTS = 200;
const SLICE = 10;
/** What's been played already, by the fight, the day, the plan and the camp: coming back to a page costs nothing. */
const reads = new Map<string, FightRead>();

const blank = (): SideRead => ({ win: 0, ko: 0, sub: 0, dec: 0, tdL: 0, tdA: 0, top: 0, gnp: 0, subA: 0 });

/** Where the camp leaves the fighter on the night, while the scale hasn't said yet: the preparation, the cut. */
function nightOf(w: World, f: Fighter, b: Bout): { prep: number; drain: number } | null {
  const fc = w.career.fc[f.id];
  if (!fc?.camp || fc.camp.bout !== b.id || fc.campPrep !== undefined) return null;
  const line = campLine(w, f, b);
  return line && { prep: readiness(w, f, b, line).night, drain: cutRead(w, f, b, weeksToCome(w.day, b.day)).drain };
}

/** The fight as it stands, played ahead. Null until it has been, and never while `on` is false. */
export function useFightRead(w: World, b: Bout, f: Fighter, on = true): { read: FightRead | null; busy: boolean } {
  const camp = w.career.fc[f.id]?.camp;
  const night = on ? nightOf(w, f, b) : null;
  const key = on ? [b.id, f.id, w.day, camp ? JSON.stringify([camp.plan, camp.pick, camp.drill]) : "", night ? `${night.prep.toFixed(2)}/${night.drain.toFixed(2)}` : ""].join("|") : "";
  const [read, setRead] = useState<FightRead | null>(() => reads.get(key) ?? null);
  const [busy, setBusy] = useState(on && !reads.has(key));
  useEffect(() => {
    if (!key) return;
    const hit = reads.get(key);
    if (hit) {
      setRead(hit);
      setBusy(false);
      return;
    }
    setBusy(true);
    const mine = b.a === f.id ? 0 : 1;
    const opp = w.fighters[mine === 0 ? b.b : b.a];
    // Its own dice, the same for every plan: a change in the numbers is the plan's doing, and the world's dice stay where they are.
    const input = fightInputFor(w, b, new Rng(`ahead:${b.id}`), 1, false);
    const cond = mine === 0 ? input.condA! : input.condB!;
    if (night) {
      cond.prep = clamp((cond.prep ?? 0) + night.prep, -1, 1);
      cond.cut = clamp((cond.cut ?? 0) + (night.drain - 0.15) * cutFactor(w, b.promo), 0, 0.9);
    }
    const acc: FightRead = { n: 0, secs: 0, me: blank(), opp: blank() };
    let timer = 0;
    const slice = () => {
      for (let j = 0; j < SLICE && acc.n < FIGHTS; j++) {
        // How the other camp went isn't known: another guess at it every time.
        const other = conditionFor(w, opp, b, new Rng(`ahead:${b.id}:${acc.n}`));
        const sim = new FightSim({ ...input, ...(mine === 0 ? { condB: other } : { condA: other }), seed: (0x2545f491 + acc.n * 7919) >>> 0, log: false });
        const r = sim.run();
        acc.n++;
        acc.secs += (r.round - 1) * input.roundSec + r.time;
        for (const [i, t] of [[mine, acc.me], [1 - mine, acc.opp]] as [0 | 1, SideRead][]) {
          const st = r.stats[i];
          t.tdL += st.tdL;
          t.tdA += st.tdA;
          t.top += sim.topSec[i];
          t.gnp += st.ground;
          t.subA += st.subA;
          if (r.winner !== (i === 0 ? "a" : "b")) continue;
          t.win++;
          if (r.method === "SUB") t.sub++;
          else if (r.method === "DEC" || r.method === "DQ") t.dec++;
          else t.ko++;
        }
      }
      if (acc.n < FIGHTS) {
        timer = window.setTimeout(slice, 0);
        return;
      }
      if (reads.size >= 40) reads.delete(reads.keys().next().value!);
      reads.set(key, acc);
      setRead(acc);
      setBusy(false);
    };
    // A short wait when there's something to look at already: a plan changes many times in a row.
    timer = window.setTimeout(slice, read ? 240 : 30);
    return () => window.clearTimeout(timer);
  }, [key]);
  return { read: on ? read : null, busy: on && busy };
}
