// Two fighters side by side in one compact sheet: the body, the record and the numbers that decide
// fights, the better side marked on each row, and the biggest edges either way in words. A fight
// offer shows it so the decision can be made without leaving the message; the Next Fight page
// opens with it. On Very hard, the other fighter's numbers are ranges until they're studied.

import { ageAt } from "../core/time";
import { heightText, pct } from "../core/util";
import { ATTR_INFO, GROUP_NAMES, PILLARS, ovr, pillarRating, type AttrKey } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import type { PromoId } from "../data/promotions";
import { attrRange, fogWidth } from "../career/intel";
import { cardStanding } from "../world/amateur";
import { fullName } from "../world/core";
import { Flag } from "./components";
import { Link } from "./router";
import { MatchupLine } from "./stylematch";

interface Row {
  k: string;
  a: number;
  b: number;
  /** What's shown: a number, a range, a height. */
  fa?: string;
  fb?: string;
  /** Which way is better: more, less, or neither (a height, a stance). */
  better?: "more" | "less" | "none";
  /** How big a gap counts as an edge worth marking. */
  min?: number;
}

/** The numbers that matter most in a fight, for the edges line: the gap counts from 1.5 points. */
const EDGE_KEYS: AttrKey[] = ["boxing", "kicks", "power", "chin", "speed", "cardio", "takedowns", "tdd", "subs", "subDef", "topControl", "bottomGame", "clinchControl", "strikeDef", "footwork", "fightIQ"];

export function QuickTape({ w, me, opp, promo, day, title = true }: { w: World; me: Fighter; opp: Fighter; promo?: PromoId; day?: number; title?: boolean }) {
  const at = day ?? w.day;
  const fog = fogWidth(w, opp);
  const their = (k: AttrKey) => {
    const [lo, hi] = attrRange(w, opp, k, fog);
    return { v: fog ? (lo + hi) / 2 : opp.attrs[k], t: fog ? `${lo}–${hi}` : undefined };
  };
  const sa = cardStanding(w, me, promo);
  const sb = cardStanding(w, opp, promo);
  const fin = (x: Fighter) => (x.rec.w ? (x.rec.koW + x.rec.subW) / x.rec.w : 0);
  const rows: Row[] = [
    { k: "Overall", a: ovr(me.attrs), b: ovr(opp.attrs), fb: fog ? `~${ovr(opp.attrs)}` : undefined, min: 2 },
    { k: "Age", a: ageAt(me.birth, at), b: ageAt(opp.birth, at), better: "none" },
    { k: "Height", a: me.height, b: opp.height, fa: heightText(me.height), fb: heightText(opp.height), better: "none" },
    { k: "Reach", a: me.reach, b: opp.reach, fa: `${me.reach}"`, fb: `${opp.reach}"`, min: 2 },
    { k: "Finish rate", a: fin(me), b: fin(opp), fa: me.rec.w ? pct(fin(me)) : "–", fb: opp.rec.w ? pct(fin(opp)) : "–", min: 0.15 },
    ...PILLARS.map((p) => ({ k: GROUP_NAMES[p], a: pillarRating(me.attrs, p), b: pillarRating(opp.attrs, p), fb: fog ? `~${pillarRating(opp.attrs, p)}` : undefined, min: 3 })),
    ...(["power", "chin", "cardio", "tdd"] as AttrKey[]).map((k) => {
      const t = their(k);
      return { k: ATTR_INFO[k].name, a: me.attrs[k], b: t.v, fa: String(Math.round(me.attrs[k])), fb: t.t ?? String(Math.round(t.v)), min: 1.5 };
    }),
  ];
  // The biggest edges either way, among the numbers that decide fights.
  const gaps = EDGE_KEYS.map((k) => ({ k, d: me.attrs[k] - their(k).v })).filter((x) => Math.abs(x.d) >= (fog ? 2.5 : 1.5));
  const mine = gaps.filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 3);
  const theirs = gaps.filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 3);
  return (
    <div className="qt">
      {title && (
        <div className="qt-head">
          <div className="qt-who">
            <Flag code={me.country} />
            <b>{fullName(me)}</b>
            <span>{sa.rec}{sa.am ? " am." : ""} · {sa.rank}</span>
          </div>
          <div className="qt-vs">vs</div>
          <div className="qt-who r">
            <Flag code={opp.country} />
            <b><Link to={`/fighter/${opp.id}`}>{fullName(opp)}</Link></b>
            <span>{sb.rec}{sb.am ? " am." : ""} · {sb.rank}</span>
          </div>
        </div>
      )}
      <div className="qt-rows">
        {rows.map((r) => {
          const better = r.better ?? "more";
          const d = better === "none" ? 0 : (better === "more" ? r.a - r.b : r.b - r.a);
          const edge = Math.abs(d) >= (r.min ?? 1) ? Math.sign(d) : 0;
          const tot = Math.abs(r.a) + Math.abs(r.b) || 1;
          return (
            <div key={r.k} className="qt-row">
              <span className={`qt-a${edge > 0 ? " up" : ""}`}>{r.fa ?? Math.round(r.a)}</span>
              <span className="qt-k">{r.k}</span>
              <span className={`qt-b${edge < 0 ? " up" : ""}`}>{r.fb ?? Math.round(r.b)}</span>
              {better !== "none" && (
                <span className="qt-bar" aria-hidden="true">
                  <i className={`a${edge > 0 ? " up" : ""}`} style={{ width: `${(Math.abs(r.a) / tot) * 100}%` }} />
                  <i className={`b${edge < 0 ? " up" : ""}`} style={{ width: `${(Math.abs(r.b) / tot) * 100}%` }} />
                </span>
              )}
            </div>
          );
        })}
      </div>
      {(mine.length > 0 || theirs.length > 0) && (
        <div className="qt-edges">
          <div><span className="label good">Your edges</span>{mine.length ? mine.map((x) => ATTR_INFO[x.k].name.toLowerCase()).join(", ") : <span className="dim">none clear</span>}</div>
          <div><span className="label bad">Their edges</span>{theirs.length ? theirs.map((x) => ATTR_INFO[x.k].name.toLowerCase()).join(", ") : <span className="dim">none clear</span>}</div>
        </div>
      )}
      <MatchupLine w={w} me={me} opp={opp} />
      {fog > 0 && <p className="tiny dim qt-fog">Their numbers are estimates until the camp studies them.</p>}
    </div>
  );
}
