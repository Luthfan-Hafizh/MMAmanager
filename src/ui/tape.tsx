// Two fighters side by side in one compact sheet: the body, the record and the numbers that decide
// fights, the better side marked on each row, and the biggest edges either way in words. A fight
// offer shows it so the decision can be made without leaving the message; the Next Fight page
// opens with it. On Very hard, the other fighter's numbers are ranges until they're studied.

import { ageYears } from "../core/time";
import { heightText, pct, reachText } from "../core/util";
import { ATTR_INFO, GROUP_NAMES, PILLARS, ovr, pillarRating, type AttrKey } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import type { PromoId } from "../data/promotions";
import { attrRange, fogWidth } from "../career/intel";
import { cardStanding } from "../world/amateur";
import { fullName } from "../world/core";
import { Flag, TapeRow } from "./components";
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
  /** How the gap reads beside the better number ("+2\"", "+9%"). */
  gap?: (n: number) => string;
  /** The group the row sits in. */
  g: "Body" | "Game" | "Key numbers";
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
  const num = (n: number) => String(Math.round(n));
  const inch = (n: number) => `${Math.round(n)}"`;
  const rows: Row[] = [
    { g: "Body", k: "Age", a: ageYears(me.birth, at), b: ageYears(opp.birth, at), better: "none" },
    { g: "Body", k: "Height", a: me.height, b: opp.height, fa: heightText(me.height), fb: heightText(opp.height), better: "none" },
    { g: "Body", k: "Reach", a: me.reach, b: opp.reach, fa: reachText(me), fb: reachText(opp), min: 2, gap: inch },
    { g: "Game", k: "Overall", a: ovr(me.attrs), b: ovr(opp.attrs), fb: fog ? `~${ovr(opp.attrs)}` : undefined, min: 2, gap: num },
    ...PILLARS.map((p) => ({ g: "Game" as const, k: GROUP_NAMES[p], a: pillarRating(me.attrs, p), b: pillarRating(opp.attrs, p), fb: fog ? `~${pillarRating(opp.attrs, p)}` : undefined, min: 3, gap: num })),
    { g: "Game", k: "Finish rate", a: fin(me), b: fin(opp), fa: me.rec.w ? pct(fin(me)) : "–", fb: opp.rec.w ? pct(fin(opp)) : "–", better: me.rec.w && opp.rec.w ? "more" : "none", min: 0.15, gap: (n) => `${Math.round(n * 100)}%` },
    ...(["power", "chin", "cardio", "tdd"] as AttrKey[]).map((k) => {
      const t = their(k);
      return { g: "Key numbers" as const, k: ATTR_INFO[k].name, a: me.attrs[k], b: t.v, fa: String(Math.round(me.attrs[k])), fb: t.t ?? String(Math.round(t.v)), min: 1.5, gap: fog ? undefined : num };
    }),
  ];
  // The biggest edges either way, among the numbers that decide fights.
  const gaps = EDGE_KEYS.map((k) => ({ k, d: me.attrs[k] - their(k).v })).filter((x) => Math.abs(x.d) >= (fog ? 2.5 : 1.5));
  const mine = gaps.filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 3);
  const theirs = gaps.filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 3);
  const groups = ["Body", "Game", "Key numbers"] as const;
  return (
    <div className="qt">
      {title && (
        <div className="qt-head">
          <div className="qt-who a">
            <Flag code={me.country} />
            <b>{fullName(me)}</b>
            <span>{sa.rec}{sa.am ? " am." : ""} · {sa.rank}</span>
          </div>
          <div className="qt-vs">vs</div>
          <div className="qt-who b r">
            <Flag code={opp.country} />
            <b><Link to={`/fighter/${opp.id}`}>{fullName(opp)}</Link></b>
            <span>{sb.rec}{sb.am ? " am." : ""} · {sb.rank}</span>
          </div>
        </div>
      )}
      <div className="tt qt-tape">
        {!title && (
          <div className="tt-row head">
            <div className="v a"><b className="qt-n a">{me.surname}</b></div>
            <div className="k" />
            <div className="v b"><b className="qt-n b">{opp.surname}</b></div>
          </div>
        )}
        {groups.map((g) => (
          <div key={g} className="qt-group">
            <div className="qt-g">{g}</div>
            {rows.filter((r) => r.g === g).map((r) => {
              const better = r.better ?? "more";
              const d = better === "none" ? 0 : better === "more" ? r.a - r.b : r.b - r.a;
              const edge = Math.abs(d) >= (r.min ?? 1) ? d : 0;
              return <TapeRow key={r.k} label={r.k} a={r.fa ?? Math.round(r.a)} b={r.fb ?? Math.round(r.b)} d={edge} gap={r.gap} />;
            })}
          </div>
        ))}
      </div>
      {(mine.length > 0 || theirs.length > 0) && (
        <div className="qt-edges">
          <div className="a">
            <span className="label">Your edges</span>
            <div className="qt-chips">{mine.length ? mine.map((x) => <span key={x.k} className="qt-chip" title={`${Math.round(me.attrs[x.k])} against ${Math.round(their(x.k).v)}`}>{ATTR_INFO[x.k].name} <b>+{Math.round(x.d)}</b></span>) : <span className="dim small">none clear</span>}</div>
          </div>
          <div className="b">
            <span className="label">Their edges</span>
            <div className="qt-chips">{theirs.length ? theirs.map((x) => <span key={x.k} className="qt-chip" title={`${Math.round(their(x.k).v)} against ${Math.round(me.attrs[x.k])}`}>{ATTR_INFO[x.k].name} <b>+{Math.round(-x.d)}</b></span>) : <span className="dim small">none clear</span>}</div>
          </div>
        </div>
      )}
      <MatchupLine w={w} me={me} opp={opp} />
      {fog > 0 && <p className="tiny dim qt-fog">Their numbers are estimates until the camp studies them.</p>}
    </div>
  );
}
