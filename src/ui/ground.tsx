// The ground battle on the game plan page, beside its instructions. The range battle can be worked out
// on paper; the mat can't, so it's read off the fights played with this plan (fight/read.ts): for each
// side, the takedowns landed, the time on top and how often it ends with the other one tapping, under
// the wrestling and grappling styles behind them. Change the plan and the numbers follow.

import { clock } from "../core/time";
import { withA } from "../core/util";
import { FIGHT_STYLES } from "../data/fightstyles";
import { BOTTOM_TEXT, type FightPlan } from "../engine/plan";
import type { Fighter } from "../model/types";
import { fightStyle } from "../world/fightstyle";
import type { FightRead } from "./fight/read";
import { Icons } from "./icons";

const pctOf = (v: number) => `${Math.round(v * 100)}%`;
const strikes = (v: number) => (Math.round(v) === 1 ? "1 ground strike" : `${Math.round(v)} ground strikes`);
/** A style's name without its gloss: "Dirty boxer", not "Dirty boxer (clinch)". */
const short = (id: string) => FIGHT_STYLES[id as keyof typeof FIGHT_STYLES].name.replace(/\s*\(.*\)$/, "");

/** Who gets it down, who stays on top, who taps, with the plans as they stand. */
export function GroundBattle({ me, opp, plan, read, busy }: { me: Fighter; opp: Fighter; plan: FightPlan; read: FightRead | null; busy: boolean }) {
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
        <p className="small dim gb-status">Playing the fight…</p>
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
      a: [pctOf(M.sub / n), `${(M.subA / n).toFixed(1)} attempts`],
      b: [pctOf(O.sub / n), `${(O.subA / n).toFixed(1)} attempts`],
      e: edge((M.sub - O.sub) / n, 0.03, pctOf),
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
  const dM = M.sub / n;
  const dO = O.sub / n;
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
  const under = dO >= 0.1 && topO >= 45;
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
          <p className={`small rg-check ${plan.bottom === "getup" ? "good" : "warn"}`}>
            <span className="note-i">{plan.bottom === "getup" ? <Icons.check /> : <Icons.alert />}</span>
            <span>
              {plan.bottom === "getup"
                ? `Underneath, the plan gets up at once: the numbers above are with it.`
                : `Underneath, the plan says “${BOTTOM_TEXT[plan.bottom].toLowerCase()}” against ${opp.surname}, ${withA(short(stO.g).toLowerCase())} on top. Try “get up at once” and watch the numbers.`}
            </span>
          </p>
        )}
        {busy && <p className="tiny dim gb-status">Playing it again with the new plan…</p>}
      </div>
    </div>
  );
}
