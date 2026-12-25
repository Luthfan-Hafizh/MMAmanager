// The career's shape on the fighter page: this fighter's growth, prime and fade against an
// ordinary fighter of the same division (the heavier divisions peak and fade later).

import type { Fighter } from "../model/types";
import { DIVISIONS } from "../data/divisions";
import { careerCurve, divisionCurve, earlyDeveloper, primeWindow } from "../world/development";
import { useWidth } from "./screen";

const H = 150;
// Room above the curve for the "now" label: the prime is a flat top now, and the label sat on it.
const PAD = { l: 26, r: 8, t: 18, b: 22 };
const FROM = 18;
const TO = 42;

export function PrimeChart({ f, age }: { f: Fighter; age: number }) {
  const [box, width] = useWidth<HTMLElement>();
  const W = Math.max(240, width || 420);
  const mine = careerCurve(f, FROM, TO);
  const div = divisionCurve(f.div, FROM, TO);
  const lo = Math.min(...mine.map((p) => p.v), ...div.map((p) => p.v), 60);
  const x = (a: number) => PAD.l + ((a - FROM) / (TO - FROM)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((100 - v) / (100 - lo)) * (H - PAD.t - PAD.b);
  const path = (pts: { age: number; v: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.age).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const [p0, p1] = primeWindow(f);
  const now = Math.min(TO, Math.max(FROM, age));
  // Past about 41 there's no room right of the line: the label goes on its left.
  const left = x(now) + 30 > W;
  const early = earlyDeveloper(f);
  return (
    <figure ref={box} className="prime-chart" aria-label={`Career shape: prime about ${p0} to ${p1}`}>
      <svg width={W} height={H} role="img">
        <rect x={x(p0)} y={PAD.t} width={x(p1) - x(p0)} height={H - PAD.t - PAD.b} className="pc-prime" />
        {[20, 25, 30, 35, 40].map((a) => (
          <g key={a}>
            <line x1={x(a)} x2={x(a)} y1={PAD.t} y2={H - PAD.b} className="pc-grid" />
            <text x={x(a)} y={H - 7} textAnchor="middle" className="pc-axis">{a}</text>
          </g>
        ))}
        <path d={path(div)} className="pc-div" />
        <path d={path(mine)} className="pc-me" />
        <line x1={x(now)} x2={x(now)} y1={PAD.t - 6} y2={H - PAD.b} className="pc-now" />
        <text x={left ? x(now) - 3 : x(now) + 3} y={PAD.t - 7} textAnchor={left ? "end" : undefined} className="pc-axis">now</text>
      </svg>
      <figcaption className="tiny dim">
        <span className="pc-key me" /> This fighter{early ? ", an early developer" : ""} · <span className="pc-key div" /> An ordinary {DIVISIONS[f.div].name.toLowerCase()} · shaded: the prime, about {p0} to {p1}
      </figcaption>
    </figure>
  );
}
