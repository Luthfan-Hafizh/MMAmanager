// The range battle on screen (engine/range.ts): where a fighter is at their best,
// two fighters face to face at each range with the numbers the fight engine uses,
// and in a live fight, where it's being fought and who lands where.

import { clamp } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import type { FightPlan } from "../engine/plan";
import {
  RANGE_DESC, RANGE_IDS, RANGE_K, RANGE_NAMES, RANGE_SHORT, STANDING, bestRange, closerWins, craftWords, dialFor, distanceScore, homeRange, jamOf,
  planRange, rangeDials, rangeEdges, rangeProfile, rangeSide, stopChance,
  type RangeId, type RangeProfile, type RangeSide,
} from "../engine/range";
import type { FightSim } from "../engine/sim";
import type { Fighter, RoundStat } from "../model/types";
import { traitsOf } from "../world/fightstyle";
import { Icons } from "./icons";

/** A 0..1 rating as five dots, the way the style picker shows fit. */
export function rangeDots(v: number): number {
  return v >= 0.75 ? 5 : v >= 0.55 ? 4 : v >= 0.35 ? 3 : v >= 0.18 ? 2 : v >= 0.06 ? 1 : 0;
}

export function Dots({ v, label }: { v: number; label?: string }) {
  const n = rangeDots(v);
  return (
    <i className="rg-dots" role="img" aria-label={`${label ? `${label}: ` : ""}${n} of 5`}>
      {[1, 2, 3, 4, 5].map((k) => <em key={k} className={k <= n ? "on" : ""} />)}
    </i>
  );
}

/** A fighter's or a style's craft at each range, the best one marked. */
export function RangeStrip({ rp, compact }: { rp: RangeProfile; compact?: boolean }) {
  const home = homeRange(rp);
  return (
    <div className={`rg-strip${compact ? " compact" : ""}`}>
      {RANGE_IDS.map((r) => (
        <div key={r} className={`rg-cell${r === home && rp[r] >= 0.18 ? " home" : ""}`} title={RANGE_DESC[r]}>
          <span>{RANGE_SHORT[r]}</span>
          <Dots v={rp[r]} label={RANGE_NAMES[r]} />
        </div>
      ))}
    </div>
  );
}

const pctText = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number) => (Math.round(Math.abs(v) * 100) === 0 ? "even" : `${v >= 0 ? "+" : "−"}${pctText(Math.abs(v))}`);
const inchText = (v: number) => `${Math.round(Math.abs(v) * 2) / 2}"`;

export { craftWords };

const listText = (xs: string[]) => (xs.length <= 1 ? xs[0] ?? "" : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** A fighter's range section on the profile: the craft at each range and what the reach does. */
export function FighterRange({ f }: { f: Fighter }) {
  const rp = rangeProfile(f);
  const div = DIVISIONS[f.div];
  const gap = f.reach - div.reach;
  const me = rangeSide(f, rp);
  const usual: RangeSide = { rp, reach: div.reach, height: div.height };
  const jamRaw = clamp(gap, 0, 8) * (0.45 * RANGE_K.jamShort + 0.55 * RANGE_K.jamLong);
  const jam = jamOf(me, usual);
  const home = homeRange(rp);
  const words = craftWords(f, home);
  const he = f.sex === "F" ? "she" : "he";
  const closeIn = rp.close >= 0.3;
  const keepOut = rp.keep >= 0.3;
  return (
    <div className="panel rg-panel">
      <div className="panel-b">
        <div className="rg-head">
          <div>
            <div className="label">Range</div>
            <div className="rg-best">{rp[home] >= 0.18 ? `Best ${home === "inside" ? "inside" : home === "clinch" ? "in the clinch" : `at ${RANGE_NAMES[home].toLowerCase()}`}` : "No home range yet"}</div>
          </div>
          <RangeStrip rp={rp} />
        </div>
        <p className="small" style={{ marginTop: 8 }}>
          {rp[home] >= 0.18 ? `${words.length ? `${listText(words).replace(/^./, (c) => c.toUpperCase())}: ` : ""}the styles at their current mastery make this ${RANGE_NAMES[home].toLowerCase()} fighter's craft. ` : "The styles don't favour any range yet: mastery brings it. "}
          {closeIn && keepOut ? `Comfortable keeping it long or bringing it in.` : closeIn ? `Good at getting inside: cutting off the cage, slipping the jab.` : keepOut ? `Good at keeping opponents on the outside: the jab, the teep, the footwork.` : ""}
        </p>
        <div className="fx-chips">
          {Math.abs(gap) >= 1 ? (
            <>
              <span className={`fx ${gap > 0 ? "gain" : "cost"}`}>{inchText(gap)} {gap > 0 ? "longer" : "shorter"} than the usual {div.name.toLowerCase()} reach</span>
              <span className={`fx ${gap > 0 ? "gain" : "cost"}`}>Long range {gap > 0 ? "+" : "−"}{(Math.min(8, Math.abs(gap)) * RANGE_K.reachLong * 100).toFixed(1)}%</span>
              {gap > 0 && <span className={`fx ${jam > 0.005 ? "cost" : ""}`}>Inside −{(jam * 100).toFixed(1)}%{jamRaw - jam > 0.004 ? `: the style takes back ${((jamRaw - jam) * 100).toFixed(1)}` : ": long arms jammed"}</span>}
              {gap < 0 && <span className="fx gain">Inside: the longer arms are the other one's problem</span>}
            </>
          ) : (
            <span className="fx">An average reach for the weight: no edge at range, nothing jammed inside</span>
          )}
        </div>
        <p className="tiny dim" style={{ marginTop: 8 }}>
          Ratings come from the fighting styles at {f.sex === "F" ? "her" : "his"} mastery and the techniques {he} knows. Elbows and knees need no reach: a fighter built for close range folds long arms and loses little of {f.sex === "F" ? "her" : "his"} edge inside.
        </p>
      </div>
    </div>
  );
}

/** Two fighters at each range, the edge in accuracy, and who's likelier to get the fight where they want it. */
export function RangeBattle({ me, opp, plan, onPlan, am }: { me: Fighter; opp: Fighter; plan?: FightPlan; onPlan?: (p: FightPlan) => void; am?: boolean }) {
  const rpM = rangeProfile(me, traitsOf(me), am);
  const rpO = rangeProfile(opp, traitsOf(opp), am);
  const M = rangeSide(me, rpM);
  const O = rangeSide(opp, rpO);
  const eM = rangeEdges(M, O);
  const eO = rangeEdges(O, M);
  const bestM = bestRange(eM);
  const bestO = bestRange(eO);
  const reach = me.reach - opp.reach;
  const height = me.height - opp.height;
  const him = opp.sex === "F" ? "her" : "him";
  const his = opp.sex === "F" ? "her" : "his";
  // Why one side has the edge at a range: the reach or the height, and the craft.
  const why = (r: RangeId, mine: boolean): string => {
    const f = mine ? me : opp;
    const o = mine ? opp : me;
    const out: string[] = [];
    const gap = mine ? reach : -reach;
    const hgap = mine ? height : -height;
    if (r === "long" && gap >= 1) out.push(`${inchText(gap)} more reach`);
    if (r === "inside") {
      const jam = jamOf(mine ? O : M, mine ? M : O);
      if (jam >= 0.01) out.push(`${o.surname}'s long arms jammed (−${pctText(jam)})`);
    }
    if (r === "clinch" && hgap >= 1) out.push(`${inchText(hgap)} taller: the knees`);
    out.push(...craftWords(f, r, 2, am));
    return out.slice(0, 3).join(" · ");
  };
  // The fight for the distance: when they want different ranges, whoever wants it closer has to get past the other.
  const idx = (r: RangeId) => STANDING.indexOf(r);
  const split = bestM !== bestO;
  const closerIsMe = idx(bestM) > idx(bestO);
  const C = closerIsMe ? M : O;
  const K = closerIsMe ? O : M;
  const fw = (f: Fighter) => (f.attrs.footwork - 1) / 19;
  const hold = (closerIsMe ? bestO : bestM) === "long" ? "long" : "mid";
  const pc = closerWins(distanceScore(fw(closerIsMe ? me : opp), fw(closerIsMe ? opp : me), C, K, hold));
  const stop = stopChance(C, K);
  const keeper = closerIsMe ? opp : me;
  const tool = traitsOf(keeper).teep > 0.3 && (keeper.tech.teep ?? 0) > 0 ? "a teep" : traitsOf(keeper).counter > 0.4 ? "a counter" : "the jab";
  const planAt = plan ? planRange(plan.range, reach, !!plan.inside) : null;
  const fix = plan && onPlan && planAt !== bestM && Math.abs(eM[bestM] - eM[planAt!]) >= 0.03;
  const where = (r: RangeId) => (r === "inside" ? "inside" : r === "mid" ? "at boxing range" : "at long range");
  return (
    <div className="rg-battle">
      <div className="rg-row rg-top" aria-hidden="true">
        <span />
        <span className="a">{me.surname}</span>
        <span className="m">Edge</span>
        <span className="b">{opp.surname}</span>
      </div>
      {RANGE_IDS.map((r) => {
        const mine = eM[r] >= 0;
        const v = mine ? eM[r] : eO[r];
        const even = Math.abs(v) < 0.02;
        return (
          <div key={r} className={`rg-row${r === bestM ? " want-a" : ""}${r === bestO ? " want-b" : ""}`}>
            <span className="rg-k" title={RANGE_DESC[r]}>
              {RANGE_NAMES[r]}
              {(r === bestM || r === bestO) && (
                <small className="rg-want">
                  {r === bestM && <i className="a">You</i>}
                  {r === bestO && <i className="b">{opp.surname}</i>}
                  <span>{r === bestM && r === bestO ? "both want it here" : r === bestM ? "want it here" : "wants it here"}</span>
                </small>
              )}
            </span>
            <span className="a"><Dots v={rpM[r]} label={`${me.surname}, ${RANGE_NAMES[r]}`} /></span>
            <span className={`m rg-edge${even ? "" : mine ? " me" : " them"}`}>{even ? "Even" : `+${pctText(v)} ${mine ? "you" : opp.surname}`}</span>
            <span className="b"><Dots v={rpO[r]} label={`${opp.surname}, ${RANGE_NAMES[r]}`} /></span>
            {!even && <span className="rg-why">{why(r, mine)}</span>}
          </div>
        );
      })}
      <div className="rg-verdict">
        <p className="small">
          <b>{bestM === bestO ? `You both want it ${where(bestM)}.` : `You want it ${where(bestM)}; ${opp.surname} wants it ${where(bestO)}.`}</b>{" "}
          {split
            ? closerIsMe
              ? `Getting in past ${him}: you win about ${pctText(pc)} of those moments, and ${pctText(stop)} of the entries meet ${tool}.`
              : `${opp.surname} has to get past you: ${opp.sex === "F" ? "she" : "he"} wins about ${pctText(pc)} of those moments, and ${pctText(stop)} of ${his} entries meet ${tool}.`
            : eM[bestM] >= 0.02
              ? `The edge there is yours: ${pctText(eM[bestM])} more accurate.`
              : eO[bestO] >= 0.02
                ? `The edge there is ${his}: stay off ${his} strengths and make it ugly.`
                : "Little to choose between them anywhere: it comes down to the attributes."}
        </p>
        {plan && planAt && (
          <p className={`small rg-check ${fix ? "warn" : "good"}`}>
            <span className="note-i">{fix ? <Icons.alert /> : <Icons.check />}</span>
            <span>
              {fix ? `The game plan fights ${where(planAt)}, where you're ${signed(eM[planAt])}; ${where(bestM)} you're ${signed(eM[bestM])}.` : `The game plan fights ${where(planAt)}.`}
              {fix && (
                <button
                  className="btn sm"
                  style={{ marginLeft: 8 }}
                  onClick={() => {
                    const d = rangeDials(eM, plan.range, plan.clinch);
                    onPlan!({ ...plan, range: dialFor(bestM, reach), clinch: d.clinch });
                  }}
                >
                  Fight it {bestM === "inside" ? "inside" : bestM === "mid" ? "at boxing range" : "long"}
                </button>
              )}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

/** In a live fight: where it's been fought, and what each side landed at each range. */
export function RangeLive({ sim, round, a, b }: { sim: FightSim; round?: number; a: RoundStat; b: RoundStat }) {
  const place = sim.placeOf(round);
  const total = place.reduce((x, y) => x + y, 0);
  if (total < 5) return null;
  const A = sim.landedAt(0, round);
  const B = sim.landedAt(1, round);
  const names = ["Long", "Boxing", "Inside", "Clinch", "Ground"];
  const rows: [string, number, number][] = [
    ["At long range", A[0], B[0]],
    ["At boxing range", A[1], B[1]],
    ["Inside", A[2], B[2]],
    ["In the clinch", a.clinch, b.clinch],
  ];
  return (
    <div className="rg-live">
      <div className="label">Where it's fought</div>
      <div className="rg-bar" role="img" aria-label={names.map((n, k) => `${n} ${Math.round((place[k] / total) * 100)}%`).join(", ")}>
        {place.map((v, k) => (v > 0 ? <i key={k} className={`p${k}`} style={{ flexGrow: v }} title={`${names[k]}: ${Math.round((v / total) * 100)}%`} /> : null))}
      </div>
      <div className="rg-legend">
        {names.map((n, k) => (place[k] > 0 ? <span key={n}><i className={`p${k}`} />{n} {Math.round((place[k] / total) * 100)}%</span> : null))}
      </div>
      <div className="fr-stats" style={{ marginTop: 6 }}>
        {rows.map(([k, x, y]) => (
          <div key={k} className="fr-row sub">
            <div className="v a">{x}</div>
            <div className="k">{k}</div>
            <div className="v b">{y}</div>
            <div className="bars"><i className="a" style={{ width: `${(x / (x + y || 1)) * 100}%` }} /><i className="b" style={{ width: `${(y / (x + y || 1)) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Whether a style has a range it is built for: the plain striker and most of the floor styles have none. */
export function clearRange(rp: RangeProfile): boolean {
  return rp[homeRange(rp)] >= 0.18;
}

/** A style's range ratings in words, for a tile's title. */
export function styleRangeLine(rp: RangeProfile): string {
  const home = homeRange(rp);
  return clearRange(rp) ? `Best ${home === "inside" ? "inside" : home === "clinch" ? "in the clinch" : `at ${RANGE_NAMES[home].toLowerCase()}`}` : "No range of its own";
}

