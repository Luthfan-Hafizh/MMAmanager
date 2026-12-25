// Rank over time: the fighter's place in the rankings month by month (world/arc.ts keeps it
// for the UFC, the PFL and the player's own), title reigns marked as gold spans, a change of
// promotion as a thin line with its name. Rest the pointer on it (or touch it) for the month.

import { useState, type PointerEvent } from "react";
import { fmtMonth, ymd, dayOf } from "../core/time";
import { plural } from "../core/util";
import { PROMOTIONS, type PromoId, brandOn } from "../data/promotions";
import type { Fighter, Reign, World } from "../model/types";
import { rankArc, staysOf, type ArcPoint } from "../world/arc";
import { resultFor } from "../world/core";
import { useWidth } from "./screen";

const PAD = { l: 40, r: 10, t: 18, b: 22 };
const H = 168;

/** About how wide a promotion's name is under the line (small, bold and spaced out), never too little. */
const nameWidth = (s: string) => [...s].reduce((n, c) => n + (c === " " ? 3.8 : /[A-Z0-9]/.test(c) ? 8.6 : 6.8), 0);

/**
 * Where the promotions' names go: beside the day each stay began, a row up where a name before is in
 * the way (a short stay), and never past the chart's right edge (a new one).
 */
export function placeNames(stays: { day: number; p: PromoId }[], x: (day: number) => number, right: number): { name: string; left: number; row: number }[] {
  const ends: number[] = [];
  return stays.map((s) => {
    const name = brandOn(s.p, s.day).short;
    const left = Math.min(x(s.day) + 4, right - nameWidth(name));
    let row = 0;
    while (ends[row] !== undefined && ends[row] > left - 5) row++;
    ends[row] = left + nameWidth(name);
    return { name, left, row };
  });
}

export function RankOverTime({ w, f }: { w: World; f: Fighter }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const arc = rankArc(w, f);
  const ranked = arc.filter((p) => p.rank !== null);
  if (arc.length < 3 || ranked.length === 0) return null;
  const reigns: Reign[] = Object.values(w.promos).flatMap((ps) => ps.reigns.filter((r) => r.fighter === f.id));
  const worst = Math.max(...ranked.map((p) => p.rank!));
  const size = Math.max(f.promo ? PROMOTIONS[f.promo].rankSize || 15 : 15, worst);
  const nr = size + 1.6;
  const x0 = arc[0].day;
  const x1 = Math.max(arc[arc.length - 1].day, x0 + 30);
  const pw = Math.max(1, width - PAD.l - PAD.r);
  const ph = H - PAD.t - PAD.b;
  const x = (d: number) => PAD.l + ((d - x0) / (x1 - x0)) * pw;
  const y = (r: number | null) => PAD.t + ((r === null ? nr : r) / nr) * ph;

  // The line holds a place through the month and steps at the next.
  let path = "";
  arc.forEach((p, i) => {
    const px = x(p.day);
    const py = y(p.rank);
    path += i === 0 ? `M${px.toFixed(1)},${py.toFixed(1)}` : `H${px.toFixed(1)}V${py.toFixed(1)}`;
  });

  // The span of each reign the chart covers.
  const spans = reigns
    .map((r) => ({ r, a: Math.max(r.won, x0), b: Math.min(r.lost ?? x1, x1) }))
    .filter((s) => s.b > s.a);
  // Where the promotion changes.
  const promos = staysOf(w, f, x0).filter((s) => s.day <= x1);
  const atPromo = (day: number) => promos.filter((s) => s.day <= day).pop()?.p ?? null;
  const names = placeNames(promos, x, PAD.l + pw);
  // The years under the axis, thinned to fit.
  const years: number[] = [];
  for (let yr = ymd(x0).y + 1; dayOf(yr, 0, 1) <= x1; yr++) years.push(yr);
  const every = Math.max(1, Math.ceil((years.length * 44) / Math.max(1, pw)));
  const ticks = [0, 5, 10, 15, 20, 25, 30].filter((t) => t <= size);

  const best = Math.min(...ranked.map((p) => p.rank!));
  const now = arc[arc.length - 1].rank;
  const months = Math.round(spans.reduce((a, s) => a + s.b - s.a, 0) / 30.4);
  const word = (r: number | null) => (r === null ? "Unranked" : r === 0 ? "Belt" : `#${r}`);
  const label = `Rank over time: best ${word(best)}, now ${word(now)}${spans.length ? `, ${plural(Math.max(1, months), "month")} with a belt` : ""}`;

  const pick = (e: PointerEvent<HTMLElement>) => {
    const at = x0 + ((e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.l) / pw) * (x1 - x0);
    let k = 0;
    for (let i = 0; i < arc.length; i++) if (Math.abs(arc[i].day - at) < Math.abs(arc[k].day - at)) k = i;
    setHover(k);
  };
  const hp = hover !== null ? arc[hover] : null;
  const tip = hp && hover !== null ? tipFor(w, f, arc, hover, reigns, atPromo(hp.day)) : null;

  return (
    <div className="rank-time" ref={box} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={H} role="img" aria-label={label}>
          {spans.map((s, i) => (
            <g key={i} className="rt-reign">
              <rect x={x(s.a)} y={PAD.t - 14} width={Math.max(2, x(s.b) - x(s.a))} height={ph + 14} />
              {x(s.b) - x(s.a) > 58 && <text x={x(s.a) + 4} y={PAD.t - 4}>{s.r.interim ? "Interim" : "Champion"}</text>}
            </g>
          ))}
          {ticks.map((t) => (
            <g key={t}>
              <line className="rt-grid" x1={PAD.l} x2={PAD.l + pw} y1={y(t)} y2={y(t)} />
              <text className="rt-y" x={PAD.l - 6} y={y(t) + 4}>{t === 0 ? "Belt" : `#${t}`}</text>
            </g>
          ))}
          <line className="rt-grid nr" x1={PAD.l} x2={PAD.l + pw} y1={y(null)} y2={y(null)} />
          <text className="rt-y" x={PAD.l - 6} y={y(null) + 4}>NR</text>
          {promos.length > 1 &&
            promos.map((p, i) => (
              <g key={i} className="rt-promo">
                {i > 0 && <line x1={x(p.day)} x2={x(p.day)} y1={PAD.t} y2={PAD.t + ph} />}
                {names[i].row < 5 && <text x={names[i].left} y={PAD.t + ph - 4 - names[i].row * 12}>{names[i].name}</text>}
              </g>
            ))}
          {years.map((yr, i) =>
            i % every === 0 ? (
              <text key={yr} className="rt-x" x={x(dayOf(yr, 0, 1))} y={H - 6}>{yr}</text>
            ) : null,
          )}
          <path className="rt-line" d={path} />
          <circle className="rt-now" cx={x(arc[arc.length - 1].day)} cy={y(now)} r={4} />
          {hp && (
            <g className="rt-hover">
              <line x1={x(hp.day)} x2={x(hp.day)} y1={PAD.t} y2={PAD.t + ph} />
              <circle cx={x(hp.day)} cy={y(hp.rank)} r={4.5} />
            </g>
          )}
        </svg>
      )}
      {hp && tip && (
        <div className="rt-tip" style={{ left: Math.min(Math.max(x(hp.day) - 90, 0), Math.max(0, width - 180)) }}>
          <b>{fmtMonth(hp.day)}</b>
          <span>{tip}</span>
        </div>
      )}
    </div>
  );
}

/** The month under the pointer: the place, the belt held, the fight that month. */
function tipFor(w: World, f: Fighter, arc: ArcPoint[], k: number, reigns: Reign[], promo: PromoId | null): string {
  const p = arc[k];
  const from = k > 0 ? arc[k - 1].day : p.day - 31;
  const reign = reigns.find((r) => r.won <= p.day && (r.lost ?? Infinity) > p.day);
  const where = promo ? ` (${brandOn(promo, p.day).short})` : "";
  let place = p.rank === null ? "Unranked" : p.rank === 0 ? (reign?.interim ? "Interim champion" : "Champion") : `Ranked #${p.rank}`;
  place += where;
  let fight = "";
  for (let i = f.bouts.length - 1; i >= 0; i--) {
    const b = w.bouts[f.bouts[i]];
    if (!b || b.status !== "done" || b.day > p.day) continue;
    if (b.day <= from) break;
    const opp = w.fighters[b.a === f.id ? b.b : b.a];
    const r = resultFor(b, f.id);
    fight = `${r === "W" ? "Beat" : r === "L" ? "Lost to" : r === "D" ? "Drew with" : "No contest with"} ${opp?.surname ?? "?"}`;
    break;
  }
  return fight ? `${place} · ${fight}` : place;
}
