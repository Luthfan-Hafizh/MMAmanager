// What an answer would do, worked out before it's given: the engine's own reply() runs on a copy of the
// world (core/overlay.ts), and what it left behind is read there. So what a button promises is what it
// does, and nothing has happened yet.

import type { Fact, World } from "../model/types";
import { INTENSITY_NAMES } from "../career/training";
import { FOCUS_NAMES } from "../career/coachweek";
import { overlay } from "../core/overlay";
import { guard } from "../core/faults";
import { shareIndex } from "../world/core";
import { reply, sceneById } from "./engine";

/** One thing an answer does: "Trust" with arrows, or in words ("Fatigue −3", "Bank −$200", a promise). */
export interface Effect {
  k: string;
  /** Up or down, 1 a little to 3 a lot; none for what has its own words. */
  arrows?: number;
  v?: string;
  tone?: "good" | "bad" | "vow";
}

const num = (v: string): number | null => (/^[+−]\d/.test(v) ? Number(v.replace("−", "-").replace(/[^-\d.]/g, "")) : null);
/** What's told in arrows, and how much of it is one. */
const STEPS: [RegExp, string | null, number][] = [
  [/'s trust$|^The matchmaker$/, "Trust", 2.5],
  [/morale$/i, null, 2.5],
  [/^Popularity$/, null, 0.6],
  [/^Legacy$/, null, 1.5],
  [/^Heat with /, null, 5],
];

function told(k: string, d: number, tone: Fact["tone"]): Effect {
  for (const [re, name, step] of STEPS) if (re.test(k)) return { k: name ?? k.replace(/ with .*/, ""), arrows: Math.sign(d) * Math.min(3, Math.max(1, Math.round(Math.abs(d) / step))), tone: /^Heat/.test(k) ? undefined : d > 0 ? "good" : "bad" };
  return { k, v: `${d > 0 ? "+" : "−"}${Math.abs(Number.isInteger(d) ? d : Math.round(d * 10) / 10)}`, tone: tone === "warn" ? undefined : tone };
}

/** What changed between two readings of a scene's "So far". */
export function effectsOf(was: Fact[], now: Fact[]): Effect[] {
  const at = new Map(was.map((x) => [x.k, x.v]));
  const out: Effect[] = [];
  for (const x of now) {
    const v0 = at.get(x.k);
    if (v0 === x.v) continue;
    const a = num(x.v);
    const b = v0 === undefined ? 0 : num(v0);
    if (x.k === "You said you would") out.push({ k: "Your word", v: x.v, tone: "vow" });
    else if (a !== null && b !== null) out.push(told(x.k, a - b, x.tone));
    else out.push({ k: x.k, v: x.v, tone: x.tone === "warn" ? undefined : x.tone });
  }
  return out;
}

/** What answer `i` of a scene would do now. Nothing for one that can go two ways: its odds are on it. */
export function lookAhead(w: World, id: string, i: number): Effect[] {
  return (
    guard(w, "what an answer would do", () => {
      const s = sceneById(w, id);
      if (!s || s.done || s.replies.find((r) => r.i === i)?.risk) return [];
      const was = s.facts.map((x) => ({ ...x }));
      const plan = w.career.fc[s.fighter]?.plan;
      const o = overlay(w);
      shareIndex(w, o);
      const after = reply(o, id, i);
      if (!after) return [];
      const out = effectsOf(was, after.facts);
      const now = o.career.fc[s.fighter]?.plan;
      if (plan && now) {
        if (now.intensity !== plan.intensity && !out.some((x) => x.k === "Training")) out.push({ k: "Training", v: INTENSITY_NAMES[now.intensity].toLowerCase() });
        if (now.focus !== plan.focus && now.focus && !out.some((x) => x.k === "Training")) out.push({ k: "Focus", v: FOCUS_NAMES[now.focus].toLowerCase() });
      }
      return out.slice(0, 5);
    }) ?? []
  );
}
