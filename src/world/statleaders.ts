// Statistics leaders, the way UFC.com lists them: the totals, the rates per minute and
// the percentages, each with a minimum so a single fight can't top a list. Two scopes:
// everything fought in this world (every fighter's career totals since day one), and
// the official UFC career numbers each real fighter brought into it (the snapshot's
// UFC.com statistics, for fighters with five UFC fights or more).

import { clock } from "../core/time";
import type { DivisionId } from "../data/divisions";
import type { PromoId } from "../data/promotions";
import type { CareerTotals, Fighter, World } from "../model/types";

export type LeaderScope = "world" | "official";

export interface LeaderRow {
  f: Fighter;
  v: number;
  text: string;
  /** The sample behind it: "12 fights, 140 minutes". */
  sub: string;
}

/** The side of the game a board measures. */
export type LeaderSide = "striking" | "wrestling" | "grappling";

export interface LeaderList {
  id: string;
  side: LeaderSide;
  label: string;
  /** What counts, and the minimum. */
  hint: string;
  rows: LeaderRow[];
}

/** The minimums: fights for any rate, then enough attempts for a percentage. */
export const LEADER_MIN = { fights: 3, minutes: 15, strikes: 150, takedowns: 12, officialFights: 5 };

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const num = (v: number) => v.toLocaleString("en-US");

export interface LeaderFilter {
  promo: PromoId | "all";
  div: DivisionId | "all";
  scope: LeaderScope;
  /** Rows a list keeps (10). */
  n?: number;
}

/** Who a list may name: on the promotion's roster (or anyone), at the weight, still active. */
function poolOf(w: World, o: LeaderFilter): Fighter[] {
  return Object.values(w.fighters).filter(
    (f) => f.status === "active" && !f.amateur && (o.promo === "all" || f.promo === o.promo) && (o.div === "all" || f.div === o.div),
  );
}

/** Which side each board measures: the feet, the wrestling (getting it down, keeping it there) or the grappling (the submissions and the ground strikes). */
const SIDE: Record<string, LeaderSide> = {
  tdL: "wrestling", td15: "wrestling", td: "wrestling", tdAcc: "wrestling", tdDef: "wrestling", ctrl: "wrestling",
  subA: "grappling", sub15: "grappling", sub: "grappling", subW: "grappling", gnd: "grappling", groundShare: "grappling",
};

export function statLeaders(w: World, o: LeaderFilter): LeaderList[] {
  const n = o.n ?? 10;
  const pool = poolOf(w, o);
  const list = (id: string, label: string, hint: string, rows: { f: Fighter; v: number; text: string; sub: string }[], low = false): LeaderList => ({
    id,
    side: SIDE[id] ?? "striking",
    label,
    hint,
    rows: rows.filter((r) => Number.isFinite(r.v)).sort((a, b) => (low ? a.v - b.v : b.v - a.v) || a.f.surname.localeCompare(b.f.surname)).slice(0, n),
  });
  if (o.scope === "official") {
    const real = pool.filter((f) => f.official && f.prior?.promo === "ufc" && f.prior.n >= LEADER_MIN.officialFights);
    const sub = (f: Fighter) => `${f.prior?.n ?? 0} UFC fights`;
    const of = (k: (f: Fighter) => number, text: (v: number) => string) => real.map((f) => ({ f, v: k(f), text: text(k(f)), sub: sub(f) }));
    const min = `At least ${LEADER_MIN.officialFights} UFC fights`;
    return [
      list("slpm", "Strikes landed per minute", `Significant strikes, ${min}`, of((f) => f.official!.slpm, (v) => v.toFixed(2))),
      list("acc", "Striking accuracy", `Significant strikes landed of those thrown, ${min}`, of((f) => f.official!.acc / 100, pct)),
      list("sapm", "Fewest strikes absorbed per minute", `Significant strikes taken, ${min}`, of((f) => f.official!.sapm, (v) => v.toFixed(2)), true),
      list("def", "Striking defence", `Significant strikes avoided, ${min}`, of((f) => f.official!.def / 100, pct)),
      list("td", "Takedowns per 15 minutes", min, of((f) => f.official!.td, (v) => v.toFixed(2))),
      list("tdDef", "Takedown defence", `Takedowns stopped, ${min}`, of((f) => f.official!.tdDef / 100, pct)),
      list("sub", "Submission attempts per 15 minutes", min, of((f) => f.official!.sub, (v) => v.toFixed(2))),
      list("kd", "Knockdowns per 15 minutes", min, of((f) => f.official!.kd, (v) => v.toFixed(2))),
      list("groundShare", "Strikes landed on the ground", `Share of significant strikes, ${min}`, real.filter((f) => f.official!.ground !== undefined).map((f) => ({ f, v: f.official!.ground! / 100, text: pct(f.official!.ground! / 100), sub: sub(f) }))),
    ].filter((l) => l.rows.length > 0);
  }
  const has = (f: Fighter) => f.stats.fights > 0;
  const mins = (s: CareerTotals) => s.secs / 60;
  const sub = (f: Fighter) => `${f.stats.fights} fight${f.stats.fights === 1 ? "" : "s"}, ${Math.round(mins(f.stats))} min`;
  const rated = pool.filter((f) => f.stats.fights >= LEADER_MIN.fights && mins(f.stats) >= LEADER_MIN.minutes);
  const row = (f: Fighter, v: number, text: string) => ({ f, v, text, sub: sub(f) });
  const min = `At least ${LEADER_MIN.fights} fights`;
  return [
    list("sigL", "Significant strikes landed", "Every fight in this world", pool.filter(has).map((f) => row(f, f.stats.sigL, num(f.stats.sigL)))),
    list("slpm", "Strikes landed per minute", min, rated.map((f) => row(f, f.stats.sigL / mins(f.stats), (f.stats.sigL / mins(f.stats)).toFixed(2)))),
    list("acc", "Striking accuracy", `${min} and ${LEADER_MIN.strikes} strikes thrown`, rated.filter((f) => f.stats.sigA >= LEADER_MIN.strikes).map((f) => row(f, f.stats.sigL / f.stats.sigA, pct(f.stats.sigL / f.stats.sigA)))),
    list("sapm", "Fewest strikes absorbed per minute", min, rated.map((f) => row(f, f.stats.sigAbs / mins(f.stats), (f.stats.sigAbs / mins(f.stats)).toFixed(2))), true),
    list("def", "Striking defence", `${min} and ${LEADER_MIN.strikes} strikes thrown at them`, rated.filter((f) => f.stats.sigAbsA >= LEADER_MIN.strikes).map((f) => row(f, 1 - f.stats.sigAbs / f.stats.sigAbsA, pct(1 - f.stats.sigAbs / f.stats.sigAbsA)))),
    list("kd", "Knockdowns", "Every fight in this world", pool.filter((f) => f.stats.kd > 0).map((f) => row(f, f.stats.kd, num(f.stats.kd)))),
    list("tdL", "Takedowns landed", "Every fight in this world", pool.filter((f) => f.stats.tdL > 0).map((f) => row(f, f.stats.tdL, num(f.stats.tdL)))),
    list("td15", "Takedowns per 15 minutes", min, rated.filter((f) => f.stats.tdL > 0).map((f) => row(f, f.stats.tdL / (mins(f.stats) / 15), (f.stats.tdL / (mins(f.stats) / 15)).toFixed(2)))),
    list("tdAcc", "Takedown accuracy", `${min} and ${LEADER_MIN.takedowns} attempts`, rated.filter((f) => f.stats.tdA >= LEADER_MIN.takedowns).map((f) => row(f, f.stats.tdL / f.stats.tdA, pct(f.stats.tdL / f.stats.tdA)))),
    list("tdDef", "Takedown defence", `${min} and ${LEADER_MIN.takedowns} attempts against`, rated.filter((f) => f.stats.tdAbsA >= LEADER_MIN.takedowns).map((f) => row(f, 1 - f.stats.tdAbs / f.stats.tdAbsA, pct(1 - f.stats.tdAbs / f.stats.tdAbsA)))),
    list("subA", "Submission attempts", "Every fight in this world", pool.filter((f) => f.stats.subA > 0).map((f) => row(f, f.stats.subA, num(f.stats.subA)))),
    list("sub15", "Submission attempts per 15 minutes", min, rated.filter((f) => f.stats.subA > 0).map((f) => row(f, f.stats.subA / (mins(f.stats) / 15), (f.stats.subA / (mins(f.stats) / 15)).toFixed(2)))),
    list("subW", "Wins by submission", "Career record, the real fights before this world included", pool.filter((f) => f.rec.subW > 0).map((f) => ({ f, v: f.rec.subW, text: num(f.rec.subW), sub: `of ${f.rec.w} win${f.rec.w === 1 ? "" : "s"}` }))),
    list("gnd", "Ground strikes landed", "Significant strikes on the mat, every fight in this world", pool.filter((f) => f.stats.ground > 0).map((f) => row(f, f.stats.ground, num(f.stats.ground)))),
    list("ctrl", "Control time", "On top or holding the clinch", pool.filter((f) => f.stats.ctrl > 0).map((f) => row(f, f.stats.ctrl, clock(f.stats.ctrl)))),
  ].filter((l) => l.rows.length > 0);
}
