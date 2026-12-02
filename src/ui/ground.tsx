// The ground battle on the Next fight page, under the range battle. The range battle can be
// worked out on paper; the mat can't, so this one plays the fight: 60 quick simulations with
// the plans as they stand, ten at a time so the page never stalls, kept for the plan and the
// day. For each side, the takedowns landed, the time on top and how often it ends with the
// other one tapping, under the wrestling and grappling styles behind them. Change the plan
// and the numbers follow.

import { useEffect, useState } from "react";
import { Rng } from "../core/rng";
import { clock } from "../core/time";
import { FIGHT_STYLES } from "../data/fightstyles";
import { FightSim } from "../engine/sim";
import { BOTTOM_TEXT, type FightPlan } from "../engine/plan";
import type { Bout, Fighter, World } from "../model/types";
import { fightStyle } from "../world/fightstyle";
import { fightInputFor } from "../world/results";
import { Icons } from "./icons";

/** One side's totals over the simulated fights. */
interface Tally { tdL: number; tdA: number; top: number; gnp: number; subA: number; subW: number }
interface GroundRead { n: number; secs: number; me: Tally; opp: Tally }

export const GROUND_FIGHTS = 60;
const SLICE = 10;
/** Reads already played, by bout, fighter, day and plan: coming back to the page costs nothing. */
const reads = new Map<string, GroundRead>();

const blank = (): Tally => ({ tdL: 0, tdA: 0, top: 0, gnp: 0, subA: 0, subW: 0 });

/** Play the matchup with the plans as they stand, a slice at a time, after a short wait (a dragged slider changes the plan many times). */
function useGroundRead(w: World, b: Bout, f: Fighter, plan?: FightPlan): { read: GroundRead | null; busy: boolean } {
  const key = `${b.id}|${f.id}|${w.day}|${plan ? JSON.stringify(plan) : ""}`;
  const [read, setRead] = useState<GroundRead | null>(() => reads.get(key) ?? null);
  const [busy, setBusy] = useState(!reads.has(key));
  useEffect(() => {
    const hit = reads.get(key);
    if (hit) {
      setRead(hit);
      setBusy(false);
      return;
    }
    setBusy(true);
    const mine = b.a === f.id ? 0 : 1;
    // A fixed seed: the same plan on the same day always reads the same, and the world's own dice are left alone.
    const input = fightInputFor(w, b, new Rng(`ground:${b.id}`), 1, false);
    const acc: GroundRead = { n: 0, secs: 0, me: blank(), opp: blank() };
    let timer = 0;
    const slice = () => {
      for (let j = 0; j < SLICE && acc.n < GROUND_FIGHTS; j++) {
        const sim = new FightSim({ ...input, seed: (0x2545f491 + acc.n * 7919) >>> 0, log: false });
        const r = sim.run();
        acc.n++;
        acc.secs += (r.round - 1) * input.roundSec + r.time;
        for (const [i, t] of [[mine, acc.me], [1 - mine, acc.opp]] as [0 | 1, Tally][]) {
          const st = r.stats[i];
          t.tdL += st.tdL;
          t.tdA += st.tdA;
          t.top += sim.topSec[i];
          t.gnp += st.ground;
          t.subA += st.subA;
          if (r.method === "SUB" && r.winner === (i === 0 ? "a" : "b")) t.subW++;
        }
      }
      if (acc.n < GROUND_FIGHTS) {
        timer = window.setTimeout(slice, 0);
        return;
      }
      if (reads.size >= 40) reads.delete(reads.keys().next().value!);
      reads.set(key, acc);
      setRead(acc);
      setBusy(false);
    };
    timer = window.setTimeout(slice, read ? 260 : 30);
    return () => window.clearTimeout(timer);
  }, [key]);
  return { read, busy };
}

const pctOf = (v: number) => `${Math.round(v * 100)}%`;
const strikes = (v: number) => (Math.round(v) === 1 ? "1 ground strike" : `${Math.round(v)} ground strikes`);
/** A style's name without its gloss: "Dirty boxer", not "Dirty boxer (clinch)". */
const short = (id: string) => FIGHT_STYLES[id as keyof typeof FIGHT_STYLES].name.replace(/\s*\(.*\)$/, "");

/**
 * Who gets it down, who stays on top, who taps: 60 fights with the plans as they stand.
 * `plan` is the player's: the numbers follow it.
 */
export function GroundBattle({ w, b, me, opp, plan }: { w: World; b: Bout; me: Fighter; opp: Fighter; plan?: FightPlan }) {
  const { read, busy } = useGroundRead(w, b, me, plan);
  const stM = fightStyle(me);
  const stO = fightStyle(opp);
  const him = opp.sex === "F" ? "her" : "him";
  const his = opp.sex === "F" ? "her" : "his";
  const styles = (
    <div className="rg-row gb-styles">
      <span className="rg-k">Styles</span>
      <span className="a">{short(stM.w)}<br />{short(stM.g)}</span>
      <span className="m" />
      <span className="b">{short(stO.w)}<br />{short(stO.g)}</span>
    </div>
  );
  const head = (
    <div className="rg-row rg-top" aria-hidden="true">
      <span />
      <span className="a">{me.surname}</span>
      <span className="m">Edge</span>
      <span className="b">{opp.surname}</span>
    </div>
  );
  if (!read) {
    return (
      <div className="rg-battle gb gb-wait" aria-busy="true">
        {head}
        {styles}
        <p className="small dim gb-status">Playing the fight {GROUND_FIGHTS} times…</p>
      </div>
    );
  }
  const n = read.n;
  const M = read.me;
  const O = read.opp;
  // The edge column: who's ahead, by how much, or even.
  const edge = (d: number, even: number, fmt: (v: number) => string) =>
    Math.abs(d) < even ? { t: "Even", c: "" } : { t: `+${fmt(Math.abs(d))} ${d > 0 ? "you" : opp.surname}`, c: d > 0 ? " me" : " them" };
  const rows: { k: string; title: string; a: [string, string]; b: [string, string]; e: { t: string; c: string } }[] = [
    {
      k: "Takedowns",
      title: "Takedowns landed a fight, of the shots taken",
      a: [(M.tdL / n).toFixed(1), M.tdA ? `of ${(M.tdA / n).toFixed(1)} shots` : "no shots"],
      b: [(O.tdL / n).toFixed(1), O.tdA ? `of ${(O.tdA / n).toFixed(1)} shots` : "no shots"],
      e: edge((M.tdL - O.tdL) / n, 0.3, (v) => v.toFixed(1)),
    },
    {
      k: "Top time",
      title: "Time on top on the mat, a fight, and the strikes landed there",
      a: [clock(M.top / n), strikes(M.gnp / n)],
      b: [clock(O.top / n), strikes(O.gnp / n)],
      e: edge((M.top - O.top) / n, 20, clock),
    },
    {
      k: "Wins by sub",
      title: "How often the fight ends with the other one tapping, and the submission attempts a fight",
      a: [pctOf(M.subW / n), `${(M.subA / n).toFixed(1)} attempts`],
      b: [pctOf(O.subW / n), `${(O.subA / n).toFixed(1)} attempts`],
      e: edge((M.subW - O.subW) / n, 0.03, pctOf),
    },
  ];
  // The verdict: where the fight goes, who owns the mat, who's in danger there.
  const mat = (M.top + O.top) / Math.max(1, read.secs);
  const topM = M.top / n;
  const topO = O.top / n;
  const where =
    mat < 0.1
      ? `This one stays on the feet: ${pctOf(mat)} of it on the mat.`
      : topM >= topO * 1.6 && topM >= 45
        ? `When it hits the mat it's yours: ${clock(topM)} on top a fight, ${pctOf(mat)} of it down there.`
        : topO >= topM * 1.6 && topO >= 45
          ? `When it hits the mat it's ${his}: ${clock(topO)} on top of you a fight, ${pctOf(mat)} of it down there.`
          : `A fight for the top: ${pctOf(mat)} of it on the mat, and neither keeps it.`;
  const dM = M.subW / n;
  const dO = O.subW / n;
  // Even on the row (within 3%) and both a real threat: the sentence says so too, instead of naming one side.
  const danger =
    dO >= 0.1 && dM >= 0.1 && Math.abs(dM - dO) < 0.03
      ? `Submissions cut both ways: ${pctOf(dM)} of these fights end with ${him} tapping, ${pctOf(dO)} with you.`
      : dO >= 0.1 && dO >= dM
        ? `The danger is ${his} submissions: ${pctOf(dO)} of these fights end with you tapping.`
        : dM >= 0.1
          ? `Your submissions are the threat: ${pctOf(dM)} end with ${him} tapping.`
          : dO + dM < 0.04
            ? "Neither is likely to tap."
            : `Submissions are the outside chance: ${pctOf(dM)} for you, ${pctOf(dO)} for ${him}.`;
  // A word on the plan underneath when the danger is on your back; the numbers show whether a change helps.
  const under = plan && dO >= 0.1 && topO >= 45;
  return (
    <div className={`rg-battle gb${busy ? " stale" : ""}`} aria-busy={busy}>
      {head}
      {styles}
      {rows.map((r) => (
        <div key={r.k} className="rg-row">
          <span className="rg-k" title={r.title}>{r.k}</span>
          <span className="a"><b className="gb-n">{r.a[0]}</b><small>{r.a[1]}</small></span>
          <span className={`m rg-edge${r.e.c}`}>{r.e.t}</span>
          <span className="b"><b className="gb-n">{r.b[0]}</b><small>{r.b[1]}</small></span>
        </div>
      ))}
      <div className="rg-verdict">
        <p className="small"><b>{where}</b> {danger}</p>
        {under && (
          <p className={`small rg-check ${plan!.bottom === "getup" ? "good" : "warn"}`}>
            <span className="note-i">{plan!.bottom === "getup" ? <Icons.check /> : <Icons.alert />}</span>
            <span>
              {plan!.bottom === "getup"
                ? `Underneath, the plan gets up at once: the numbers above are with it.`
                : `Underneath, the plan says “${BOTTOM_TEXT[plan!.bottom].toLowerCase()}” against ${opp.surname}, a ${short(stO.g).toLowerCase()} on top. Try “get up at once” in the game plan and watch the numbers.`}
            </span>
          </p>
        )}
        <p className="tiny dim gb-status">{busy ? "Playing it again with the new plan…" : `${n} simulated fights with the plans as they stand.`}</p>
      </div>
    </div>
  );
}
