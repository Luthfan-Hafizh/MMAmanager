// The fight seen from above: the cage, and the two fighters where the engine has them. Apart at
// the range they're fighting at, one backed onto the fence, chest to chest in the clinch, one on
// top of the other on the mat. The pair drifts round the cage as the fight goes, so it reads as
// movement; the dots glide from one spot to the next with the line on screen, and move with its
// sounds (ui/fightsound.ts Fx): the one throwing steps in, the one hit is knocked back and flashes,
// a slipped shot slides past, a knockdown drops the dot and shakes the cage, a takedown takes both
// to the mat as it lands, a stuffed shot is stopped, a tap taps. With reduced motion, the flashes only.
// Beside the scorebug, a small figure per fighter: head, body and legs coloured by the damage.

import { useEffect, useRef, type ReactNode } from "react";
import type { FightSim, Place } from "../engine/sim";
import type { Fx } from "./fightsound";

const C = 80;
const R = 66;

type Spot = [number, number];

/** Where each fighter stands, 0 the red corner and 1 the blue, in the cage's 160 × 160 box. */
function spots(at: Place, ang: number): { p: [Spot, Spot]; ground: boolean; top: 0 | 1 } {
  const u: Spot = [Math.cos(ang), Math.sin(ang)];
  const pair = (cx: number, cy: number, d: number): [Spot, Spot] => [
    [cx - (u[0] * d) / 2, cy - (u[1] * d) / 2],
    [cx + (u[0] * d) / 2, cy + (u[1] * d) / 2],
  ];
  if (at.pos === "ground") {
    // On the mat, near where they went down: the one on top over the one underneath.
    const cx = C + u[0] * 18;
    const cy = C + u[1] * 18;
    const top = at.top;
    const p: [Spot, Spot] = [[cx, cy], [cx, cy]];
    p[top] = [cx + 5, cy - 6];
    return { p, ground: true, top };
  }
  const d = at.pos === "clinch" ? 13 : [46, 30, 19][at.range] ?? 30;
  if (at.fence === 0 || at.fence === 1) {
    // One backed onto the fence: that one at the cage's edge, the other in front.
    const back = at.fence;
    const edge: Spot = [C + u[0] * (R - 11), C + u[1] * (R - 11)];
    const front: Spot = [edge[0] - u[0] * d, edge[1] - u[1] * d];
    const p: [Spot, Spot] = [edge, front];
    if (back === 1) p.reverse();
    return { p, ground: false, top: 0 };
  }
  // In open space, the middle of the cage, a little off it as they circle.
  return { p: pair(C + u[1] * 10, C - u[0] * 10, d), ground: false, top: 0 };
}

const OCT = Array.from({ length: 8 }, (_, k) => {
  const a = Math.PI / 8 + (k * Math.PI) / 4;
  return `${C + Math.cos(a) * 74},${C + Math.sin(a) * 74}`;
}).join(" ");

/** Where the dots are now, and whether they're close (the clinch, the mat): the moves are smaller there. */
interface Now {
  p: [Spot, Spot];
  close: boolean;
}

const HOME = "translate(0px, 0px)";
const other = (i: 0 | 1): 0 | 1 => (i === 0 ? 1 : 0);
const still = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function anim(el: Element | null | undefined, frames: Keyframe[], o: KeyframeAnimationOptions): void {
  try {
    el?.animate?.(frames, o);
  } catch {
    /* no Web Animations */
  }
}

/** A step of `d` from fighter i toward the other (away when negative), or `side` across. */
function step(now: Now, i: 0 | 1, d: number, side = false): string {
  const [ax, ay] = now.p[i];
  const [bx, by] = now.p[other(i)];
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  const [x, y] = side ? [-uy * d, ux * d] : [ux * d, uy * d];
  return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
}

/** One sound's move on the octagon: `body` moves a fighter's dot, `ring` flashes round it, `cage` shakes the lot. */
function move(e: Fx, now: Now, body: (SVGGElement | null)[], ring: (SVGCircleElement | null)[], cage: SVGGElement | null): void {
  const calm = still();
  const flash = (i: 0 | 1, o: number, size: number, ms: number, delay = 0) =>
    anim(ring[i], calm ? [{ opacity: o }, { opacity: 0 }] : [{ opacity: o, transform: "scale(0.9)" }, { opacity: 0, transform: `scale(${size})` }], { duration: ms, delay, easing: "ease-out" });
  const shift = (i: 0 | 1, d: number, ms: number, side = false) => {
    if (!calm) anim(body[i], [{ transform: HOME }, { transform: step(now, i, d, side), offset: 0.35 }, { transform: HOME }], { duration: ms, easing: "ease-out" });
  };
  const shake = (d: number) => {
    if (!calm)
      anim(cage, [{ transform: HOME }, { transform: `translate(${-d}px, ${d * 0.6}px)` }, { transform: `translate(${d}px, ${-d * 0.5}px)` }, { transform: `translate(${-d * 0.5}px, ${d * 0.3}px)` }, { transform: HOME }], { duration: 280, easing: "linear" });
  };
  const near = now.close ? 0.55 : 1;
  switch (e.k) {
    case "hit":
      // In with the shot; the one hit goes back with it and flashes, harder shots further and brighter.
      shift(e.by, (3 + 3 * e.p) * near, 200);
      shift(other(e.by), -(1 + 2.5 * e.p) * near, 260);
      flash(other(e.by), 0.35 + 0.6 * e.p, 1.5 + 0.9 * e.p, 300 + 250 * e.p);
      break;
    case "miss":
      shift(e.by, 3 * near, 200);
      if (e.how === "block" || e.how === "check") flash(other(e.by), 0.3, 1.25, 220);
      else if (e.how === "air") shift(other(e.by), 2.2 * near, 260, true);
      break;
    case "slam": {
      // Both are on the mat by now (the line moved them): the one taken down lands.
      const down = other(e.by);
      flash(down, e.lift ? 1 : 0.6, e.lift ? 2.4 : 1.8, e.lift ? 650 : 450);
      if (!calm) anim(body[down], [{ transform: "scale(1)" }, { transform: "scale(0.8)", offset: 0.3 }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
      if (e.lift) shake(1.6);
      break;
    }
    case "sprawl":
      // The shot comes in and stops on the one who stuffed it.
      shift(other(e.by), 6 * near, 300);
      flash(e.by, 0.3, 1.3, 260);
      break;
    case "fall":
      flash(e.who, 1, 2.6, 700);
      if (!calm)
        anim(
          body[e.who],
          e.ko
            ? [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(0.6)", opacity: 0.55, offset: 0.35 }, { transform: "scale(0.7)", opacity: 0.6 }]
            : [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(0.6)", opacity: 0.55, offset: 0.25 }, { transform: "scale(0.72)", opacity: 0.7, offset: 0.6 }, { transform: "scale(1)", opacity: 1 }],
          { duration: e.ko ? 700 : 1200, easing: "ease-out", fill: e.ko ? "forwards" : "auto" },
        );
      shake(e.ko ? 2.2 : 1.6);
      break;
    case "rock":
      if (!calm)
        anim(body[e.who], [{ transform: HOME }, { transform: "translate(-1.6px, 0.4px)" }, { transform: "translate(1.6px, -0.4px)" }, { transform: "translate(-1.1px, 0.3px)" }, { transform: "translate(0.8px, 0px)" }, { transform: HOME }], { duration: 480, easing: "ease-in-out" });
      flash(e.who, 0.7, 1.9, 500);
      break;
    case "tap":
      for (let k = 0; k < 3; k++) flash(e.who, 0.9, 1.5, 140, k * 150);
      break;
  }
}

/**
 * place: where the line on screen left the fight (the engine's now if none); n: the lines on screen,
 * for the drift; listen: the sounds as they play (useFightSound), for the moves.
 */
export function Octagon({ sim, label, place, n, listen, marks, children }: { sim: FightSim; /** Whose dot is whose: the two surnames (their first letters, or the corners' when they're the same). */ marks?: [string, string]; label: string; place?: Place; n?: number; listen?: (fn: (e: Fx) => void) => () => void; /** What they are doing there, under where it is. */ children?: ReactNode }) {
  const at = place ?? sim.whereNow();
  const lines = n ?? sim.log.length;
  // The angle the pair faces drifts a little with every new line, and turns more on the feet.
  const st = useRef({ ang: Math.random() * Math.PI * 2, n: -1 });
  const s = st.current;
  if (s.n !== lines) {
    if (s.n >= 0) s.ang += (Math.random() - 0.5) * (at.pos === "dist" ? 0.9 : 0.35);
    s.n = lines;
  }
  // Taken down: the dots drop to the mat fast, landing with the slam.
  const was = useRef(at.pos);
  const drop = at.pos === "ground" && was.current !== "ground";
  useEffect(() => {
    was.current = at.pos;
  });
  const { p, ground, top } = spots(at, s.ang);
  const now = useRef<Now>({ p, close: ground });
  now.current = { p, close: ground || at.pos === "clinch" };
  const body = useRef<(SVGGElement | null)[]>([null, null]);
  const ring = useRef<(SVGCircleElement | null)[]>([null, null]);
  const cage = useRef<SVGGElement | null>(null);
  useEffect(() => {
    if (!listen) return;
    return listen((e) => move(e, now.current, body.current, ring.current, cage.current));
  }, [listen]);
  const dot = (i: 0 | 1) => {
    const [x, y] = p[i];
    const under = ground && i !== top;
    return (
      <g key={i} className={`oc-f c${i}${under ? " under" : ""}${ground && i === top ? " top" : ""}${drop ? " drop" : ""}`} style={{ transform: `translate(${x}px, ${y}px)` }}>
        <g className="oc-b" ref={(el) => void (body.current[i] = el)}>
          {under ? <ellipse rx="11" ry="7" transform={`rotate(${(s.ang * 180) / Math.PI})`} /> : <circle r="9" />}
          <circle className="oc-ring" r="10" ref={(el) => void (ring.current[i] = el)} />
          <text y="3.5" textAnchor="middle">{marks && marks[0][0] !== marks[1][0] ? marks[i][0] : i === 0 ? "R" : "B"}</text>
        </g>
      </g>
    );
  };
  // The one on top drawn last, over the one underneath.
  const order: (0 | 1)[] = ground ? [top === 0 ? 1 : 0, top] : [0, 1];
  return (
    <figure className="octagon" aria-label={`Where the fight is: ${label}`}>
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <g ref={cage}>
          <polygon points={OCT} className="oc-cage" />
          <circle cx={C} cy={C} r="20" className="oc-logo" />
          <line x1={C - 74} y1={C} x2={C + 74} y2={C} className="oc-line" />
          {order.map(dot)}
        </g>
      </svg>
      <figcaption>{label}{children && <small>{children}</small>}</figcaption>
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
