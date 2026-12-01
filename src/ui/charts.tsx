// Charts drawn as plain SVG: the live chance to win over a fight, and a line over a
// career. Colours come from the theme's tokens, so both modes work.

import type { ReactNode } from "react";

const W = 600;

/** A fight's chance to win: red above the middle line for the red corner, blue below for the blue one. */
export function WinChart({ series, total, roundSec, names, marks = [], height = 110 }: {
  series: [number, number][];
  /** Seconds of fight the x axis covers (the scheduled rounds, or more after an extra round). */
  total: number;
  roundSec: number;
  names: [string, string];
  /** Moments to mark (knockdowns): seconds since the first bell, and for whom. */
  marks?: { at: number; side: 0 | 1; label: string }[];
  height?: number;
}) {
  if (series.length < 2) return null;
  const H = height;
  const x = (t: number) => (Math.min(t, total) / total) * W;
  const y = (p: number) => (1 - p) * (H - 16) + 8;
  const line = series.map(([t, p], i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(p).toFixed(1)}`).join("");
  const last = series[series.length - 1];
  const area = `${line}L${x(last[0]).toFixed(1)},${y(0.5)}L${x(series[0][0]).toFixed(1)},${y(0.5)}Z`;
  const rounds = Math.round(total / roundSec);
  const id = `wc${Math.round(total)}-${series.length}-${H}`;
  const p = last[1];
  return (
    <figure className="chart win-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Chance to win over the fight: ${names[0]} ${Math.round(p * 100)}%, ${names[1]} ${Math.round((1 - p) * 100)}% now`}>
        <defs>
          <clipPath id={`${id}a`}><rect x="0" y="0" width={W} height={y(0.5)} /></clipPath>
          <clipPath id={`${id}b`}><rect x="0" y={y(0.5)} width={W} height={H} /></clipPath>
        </defs>
        {Array.from({ length: rounds - 1 }, (_, k) => <line key={k} className="grid" x1={x((k + 1) * roundSec)} x2={x((k + 1) * roundSec)} y1={0} y2={H} />)}
        <line className="mid" x1={0} x2={W} y1={y(0.5)} y2={y(0.5)} />
        <path className="fill-a" d={area} clipPath={`url(#${id}a)`} />
        <path className="fill-b" d={area} clipPath={`url(#${id}b)`} />
        <path className="line" d={line} vectorEffect="non-scaling-stroke" />
        {marks.map((m, i) => <circle key={i} className={`mark s${m.side}`} cx={x(m.at)} cy={m.side === 0 ? 8 : H - 8} r={4}><title>{m.label}</title></circle>)}
      </svg>
      <figcaption>
        <span className="a">{names[0]} {Math.round(p * 100)}%</span>
        <span className="rds">{Array.from({ length: rounds }, (_, k) => <i key={k}>R{k + 1}</i>)}</span>
        <span className="b">{Math.round((1 - p) * 100)}% {names[1]}</span>
      </figcaption>
    </figure>
  );
}

/** A value over time, oldest first, with an optional second line; `invert` puts the smaller numbers at the top (rankings). */
export function LineChart({ points, second, min, max, invert, height = 120, label, format = (v) => String(Math.round(v)), xLabels }: {
  points: [number, number][];
  second?: [number, number][];
  min?: number;
  max?: number;
  invert?: boolean;
  height?: number;
  label: string;
  format?: (v: number) => string;
  /** Labels under the x axis: [x, text]. */
  xLabels?: [number, string][];
}): ReactNode {
  if (points.length < 2) return null;
  const all = [...points, ...(second ?? [])];
  const xs = all.map((p) => p[0]);
  const vs = all.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs, x0 + 1);
  let lo = min ?? Math.min(...vs);
  let hi = max ?? Math.max(...vs);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.08;
  lo -= min === undefined ? pad : 0;
  hi += max === undefined ? pad : 0;
  const H = height;
  const x = (v: number) => ((v - x0) / (x1 - x0)) * W;
  const y = (v: number) => {
    const f = (v - lo) / (hi - lo);
    return (invert ? f : 1 - f) * (H - 12) + 6;
  };
  const path = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? "L" : "M"}${x(a).toFixed(1)},${y(b).toFixed(1)}`).join("");
  const first = points[0][1];
  const last = points[points.length - 1][1];
  return (
    <figure className="chart line-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${label}: from ${format(first)} to ${format(last)}`}>
        <line className="grid" x1={0} x2={W} y1={y(lo + (hi - lo) / 2)} y2={y(lo + (hi - lo) / 2)} />
        {second && second.length > 1 && <path className="line second" d={path(second)} vectorEffect="non-scaling-stroke" />}
        <path className="line" d={path(points)} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption>
        <span>{format(first)}</span>
        <span className="rds">{(xLabels ?? []).map(([, t], i) => <i key={i}>{t}</i>)}</span>
        <span><b>{format(last)}</b></span>
      </figcaption>
    </figure>
  );
}
