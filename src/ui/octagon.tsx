// The fight seen from above: the cage, and the two fighters where the engine has them. Apart at
// the range they're fighting at, one backed onto the fence, chest to chest in the clinch, one on
// top of the other on the mat. The pair drifts round the cage as the fight goes, so it reads as
// movement; the dots glide from one spot to the next with the line on screen (and its sound).
// Beside the scorebug, a small figure per fighter: head, body and legs coloured by the damage.

import { useRef } from "react";
import type { FightSim } from "../engine/sim";

const C = 80;
const R = 66;

/** Where each fighter stands, 0 the red corner and 1 the blue, in the cage's 160 × 160 box. */
function spots(sim: FightSim, ang: number): { p: [[number, number], [number, number]]; ground: boolean; top: 0 | 1 } {
  const u: [number, number] = [Math.cos(ang), Math.sin(ang)];
  const at = (cx: number, cy: number, d: number): [[number, number], [number, number]] => [
    [cx - (u[0] * d) / 2, cy - (u[1] * d) / 2],
    [cx + (u[0] * d) / 2, cy + (u[1] * d) / 2],
  ];
  if (sim.pos === "ground") {
    // On the mat, near where they went down: the one on top over the one underneath.
    const cx = C + u[0] * 18;
    const cy = C + u[1] * 18;
    const top = sim.top;
    const p: [[number, number], [number, number]] = [[cx, cy], [cx, cy]];
    p[top] = [cx + 5, cy - 6];
    return { p, ground: true, top };
  }
  const d = sim.pos === "clinch" ? 13 : [46, 30, 19][sim.range] ?? 30;
  if (sim.fence === 0 || sim.fence === 1) {
    // One backed onto the fence: that one at the cage's edge, the other in front.
    const back = sim.fence as 0 | 1;
    const edge: [number, number] = [C + u[0] * (R - 11), C + u[1] * (R - 11)];
    const front: [number, number] = [edge[0] - u[0] * d, edge[1] - u[1] * d];
    const p: [[number, number], [number, number]] = [edge, front];
    if (back === 1) p.reverse();
    return { p, ground: false, top: 0 };
  }
  // In open space, the middle of the cage, a little off it as they circle.
  return { p: at(C + u[1] * 10, C - u[0] * 10, d), ground: false, top: 0 };
}

const OCT = Array.from({ length: 8 }, (_, k) => {
  const a = Math.PI / 8 + (k * Math.PI) / 4;
  return `${C + Math.cos(a) * 74},${C + Math.sin(a) * 74}`;
}).join(" ");

export function Octagon({ sim, label }: { sim: FightSim; label: string }) {
  // The angle the pair faces drifts a little with every new line, and turns more on the feet.
  const st = useRef({ ang: Math.random() * Math.PI * 2, n: -1 });
  const s = st.current;
  if (s.n !== sim.log.length) {
    if (s.n >= 0) s.ang += (Math.random() - 0.5) * (sim.pos === "dist" ? 0.9 : 0.35);
    s.n = sim.log.length;
  }
  const { p, ground, top } = spots(sim, s.ang);
  const dot = (i: 0 | 1) => {
    const [x, y] = p[i];
    const under = ground && i !== top;
    return (
      <g key={i} className={`oc-f c${i}${under ? " under" : ""}${ground && i === top ? " top" : ""}`} style={{ transform: `translate(${x}px, ${y}px)` }}>
        {under ? <ellipse rx="11" ry="7" transform={`rotate(${(s.ang * 180) / Math.PI})`} /> : <circle r="9" />}
        <text y="3.5" textAnchor="middle">{i === 0 ? "R" : "B"}</text>
      </g>
    );
  };
  // The one on top drawn last, over the one underneath.
  const order: (0 | 1)[] = ground ? [top === 0 ? 1 : 0, top] : [0, 1];
  return (
    <figure className="octagon" aria-label={`Where the fight is: ${label}`}>
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <polygon points={OCT} className="oc-cage" />
        <circle cx={C} cy={C} r="20" className="oc-logo" />
        <line x1={C - 74} y1={C} x2={C + 74} y2={C} className="oc-line" />
        {order.map(dot)}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

/** A fighter's condition as a small figure: head, body and legs, each coloured by how much is left. */
export function BodyFig({ head, body, legs, flip }: { head: number; body: number; legs: number; flip?: boolean }) {
  const tone = (v: number) => (v >= 70 ? "ok" : v >= 45 ? "warn" : "bad");
  return (
    <svg className={`bodyfig${flip ? " flip" : ""}`} viewBox="0 0 30 56" role="img" aria-label={`Head ${Math.round(head)}, body ${Math.round(body)}, legs ${Math.round(legs)}`}>
      <circle cx="15" cy="7" r="6" className={tone(head)} />
      <rect x="8" y="15" width="14" height="19" rx="4" className={tone(body)} />
      <rect x="2.5" y="16" width="4" height="15" rx="2" className="arm" />
      <rect x="23.5" y="16" width="4" height="15" rx="2" className="arm" />
      <rect x="8.5" y="35" width="5.5" height="20" rx="2.5" className={tone(legs)} />
      <rect x="16" y="35" width="5.5" height="20" rx="2.5" className={tone(legs)} />
    </svg>
  );
}
