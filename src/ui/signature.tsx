// A made-up signature for everyone who signs: the same person always signs the same way. The
// hand (font), the slant, the size, how much of the name is written and the flourish under it
// all come from a seed (the fighter's id), so no two fighters sign alike.

import { Rng } from "../core/rng";

/** Handwriting faces, a Windows one and a Mac one together, so every computer has some of each. */
const HANDS = [
  '"Segoe Script", "Snell Roundhand", cursive',
  '"Lucida Handwriting", "Apple Chancery", cursive',
  '"Ink Free", "Bradley Hand", cursive',
  '"Brush Script MT", "Brush Script Std", "Snell Roundhand", cursive',
  '"Gabriola", "Zapfino", "Apple Chancery", cursive',
  '"Segoe Print", "Chalkboard SE", "Bradley Hand", cursive',
];

type Form = "full" | "initial" | "surname" | "initials";

export interface SigLook {
  text: string;
  hand: string;
  slant: number;
  tilt: number;
  size: number;
  width: number;
  weight: number;
  flourish: string;
  dot: [number, number] | null;
}

/** How a person signs, from their name and a seed. */
export function sigLook(name: string, seed: string, form?: Form): SigLook {
  const rng = new Rng(`sig:${seed}`);
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "";
  const last = parts.slice(1).join(" ") || first;
  const pick = form ?? (["full", "full", "initial", "initial", "surname", "initials"] as Form[])[rng.int(0, 5)];
  const text =
    pick === "full" ? `${first} ${last}`.trim()
    : pick === "initial" ? `${first.charAt(0)}. ${last}`
    : pick === "surname" ? last
    : `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  const short = pick === "initials";
  // The written name fills a width set by its length: the flourish knows where the name ends.
  const width = short ? rng.range(70, 110) : Math.min(250, 70 + text.length * rng.range(10, 14));
  const x0 = 14;
  const x1 = x0 + width;
  const base = 54;
  // The flourish: a sweep under the name, sometimes a loop back through it, sometimes a double stroke.
  const kind = rng.int(0, 3);
  const y = () => base + rng.range(4, 16);
  let flourish: string;
  if (kind === 0) flourish = `M ${x0 + rng.range(0, 20)} ${y()} C ${x0 + width * 0.3} ${base + 22}, ${x1 - width * 0.3} ${base + rng.range(2, 14)}, ${x1 + rng.range(10, 40)} ${base - rng.range(0, 10)}`;
  else if (kind === 1) flourish = `M ${x1 - rng.range(10, 30)} ${base - 18} C ${x1 + 30} ${base + 30}, ${x0 - 10} ${base + 26}, ${x0 + rng.range(0, 30)} ${y()} S ${x1 + 10} ${base + 4}, ${x1 + rng.range(30, 50)} ${base - 6}`;
  else if (kind === 2) flourish = `M ${x0 + 4} ${y()} Q ${x0 + width / 2} ${base + 26}, ${x1 + 20} ${base + 6} M ${x0 + 20} ${base + 18} L ${x1 - 10} ${base + 14}`;
  else flourish = `M ${x0 - 6} ${base + 8} C ${x0 + width * 0.2} ${base - 4}, ${x0 + width * 0.5} ${base + 30}, ${x1} ${base + 10} C ${x1 + 16} ${base + 4}, ${x1 + 10} ${base - 10}, ${x1 - 4} ${base - 4}`;
  return {
    text,
    hand: HANDS[rng.int(0, HANDS.length - 1)],
    slant: -rng.range(6, 20),
    tilt: -rng.range(1, 6),
    size: short ? rng.range(40, 50) : rng.range(30, 38),
    width,
    weight: rng.chance(0.3) ? 600 : 400,
    flourish,
    // An i-dot or a full stop flicked after the name, for some.
    dot: rng.chance(0.35) ? [x1 + rng.range(6, 18), base - rng.range(14, 26)] : null,
  };
}

/** The signature itself. `writing` draws it in: the name first, then the flourish. */
export function Signature({ name, seed, form, writing, className, ink = "var(--sig-ink, #1d2a4a)" }: { name: string; seed: string; form?: Form; writing?: boolean; className?: string; ink?: string }) {
  const s = sigLook(name, seed, form);
  return (
    <svg className={`sig${writing ? " writing" : ""}${className ? ` ${className}` : ""}`} viewBox="0 0 320 84" role="img" aria-label={`Signed: ${name}`}>
      <g transform={`rotate(${s.tilt.toFixed(1)} 14 54)`} fill="none" stroke={ink} strokeLinecap="round" strokeLinejoin="round">
        <text
          className="sig-name"
          x={14}
          y={54}
          textLength={s.width}
          lengthAdjust="spacingAndGlyphs"
          transform={`translate(14 54) skewX(${s.slant.toFixed(1)}) translate(-14 -54)`}
          style={{ fontFamily: s.hand, fontSize: s.size, fontWeight: s.weight }}
          fill={ink}
          stroke="none"
        >
          {s.text}
        </text>
        <path className="sig-flourish" d={s.flourish} strokeWidth={1.8} pathLength={1} />
        {s.dot && <circle className="sig-dot" cx={s.dot[0]} cy={s.dot[1]} r={1.8} fill={ink} stroke="none" />}
      </g>
    </svg>
  );
}
