// What a fighter finishes fights with, by kind: the real record's finishes (src/data/real-ways.json,
// counted from public/data/history.json by scripts/build-ways.ts) and this world's own.

import type { Fighter, World } from "../model/types";
import { SUB_NAMES } from "../data/techniques";
import { PROMOTIONS } from "../data/promotions";
import { finishesOf, type BlowFamily } from "../engine/ways";
import { boutsOf, resultFor } from "./core";

/** The submission a result names, as the engine knows it; null for one it doesn't have. */
export function subOf(text: string): string | null {
  const t = text.toLowerCase();
  return /rear.?naked/.test(t) ? "rnc" : /guillotine|ninja/.test(t) ? "guillotine" : /arm.?triangle|shoulder choke|side choke/.test(t) ? "armTriangle" : /brabo|d'?arce/.test(t) ? "darce" : /anaconda/.test(t) ? "anaconda"
    : /triangle/.test(t) ? "triangle" : /armbar|armlock|arm bar/.test(t) ? "armbar" : /kimura|hammerlock|omoplata/.test(t) ? "kimura" : /keylock|key lock|americana/.test(t) ? "americana" : /heel.hook/.test(t) ? "heelHook"
    : /knee.?bar/.test(t) ? "kneebar" : /neck crank|face crank|can opener|jaw/.test(t) ? "neckCrank" : /north.?south/.test(t) ? "northSouth" : /ezekiel/.test(t) ? "ezekiel" : /von flue/.test(t) ? "vonFlue" : /twister/.test(t) ? "twister"
    : /ankle|achilles|toe ?hold|foot ?lock/.test(t) ? "ankleLock" : /calf|slicer/.test(t) ? "calfSlicer" : /necktie/.test(t) ? "peruvian" : null;
}

/** The blow a knockout was made with; null for a doctor, a corner, an injury or nothing said. */
export function blowOf(text: string): BlowFamily | null {
  const t = text.toLowerCase();
  if (!t || /doctor|corner|retire|injury|broken|cut|exhaust|submission|verbal|tap/.test(t)) return null;
  return /slam/.test(t) ? "slam" : /leg kick|calf|low kick|inside kick/.test(t) ? "legs" : /(fly|jump|switch).*knee/.test(t) ? "flyKnee" : /back ?fist|spinning (back )?elbow/.test(t) ? "spinFist" : /spinning|wheel kick|hook kick|tornado|cartwheel/.test(t) ? "spinKick"
    : /knees? to (the )?body|body knee/.test(t) ? "kneeBody" : /(punch|punches|shot) to (the )?body|body (punch|shot)|liver (punch|shot)/.test(t) ? "bodyPunch" : /body kick|kick to (the )?body|liver kick|side kick/.test(t) ? "bodyKick"
    : /head kick|front kick|high kick|question|^kick/.test(t) ? "headKick" : /^knee|knees? and|and knees?/.test(t) ? "knee" : /elbow/.test(t) ? "elbow" : /punch|strikes|ground and pound|hook|overhand|uppercut|superman/.test(t) ? "punch" : null;
}

const BLOW_NAMES: Record<BlowFamily, string> = {
  punch: "punches", elbow: "elbows", knee: "knees", flyKnee: "flying knee", kneeBody: "knees to the body", headKick: "head kick", spinKick: "spinning kick", spinFist: "spinning backfist or elbow", bodyKick: "body kick", bodyPunch: "punches to the body", legs: "leg kicks", slam: "slam",
};

export interface Finish {
  name: string;
  n: number;
  sub: boolean;
}

const sorted = (m: Map<string, Finish>) => [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
const put = (m: Map<string, Finish>, name: string, n: number, sub: boolean) => {
  const x = m.get(name);
  if (x) x.n += n;
  else m.set(name, { name, n, sub });
};

/** What the wins were finished with, the most common first: before this world, in it, and together. */
export function finishTally(w: World, f: Fighter): { real: Finish[]; here: Finish[]; all: Finish[] } {
  const real = new Map<string, Finish>();
  const here = new Map<string, Finish>();
  const known = finishesOf(f.id);
  for (const [k, n] of known.sub) put(real, SUB_NAMES[k] ?? k, n, true);
  for (const [k, n] of known.ko) put(real, BLOW_NAMES[k], n, false);
  for (const b of boutsOf(w, f)) {
    if (b.status !== "done" || !b.res || resultFor(b, f.id) !== "W" || PROMOTIONS[b.promo]?.tier === "amateur") continue;
    if (b.res.method === "SUB") {
      const k = subOf(b.res.detail);
      if (k) put(here, SUB_NAMES[k] ?? k, 1, true);
    } else if (b.res.method === "KO" || b.res.method === "TKO") {
      const k = blowOf(b.res.detail);
      if (k) put(here, BLOW_NAMES[k], 1, false);
    }
  }
  const all = new Map<string, Finish>();
  for (const x of [...real.values(), ...here.values()]) put(all, x.name, x.n, x.sub);
  return { real: sorted(real), here: sorted(here), all: sorted(all) };
}

/** "Rear-naked choke 5 · punches 3 · guillotine choke 2" */
export function finishLine(xs: Finish[], most = 4): string {
  const s = xs.slice(0, most).map((x) => `${x.name} ${x.n}`).join(" · ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
