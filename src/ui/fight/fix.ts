// What the team's warnings can do about themselves (career/campline.ts): the diet, the flight, the
// weeks handed back, or the page where it's put right. Today's beats and the camp page both ask it.

import type { Fighter, World } from "../../model/types";
import type { FixAct } from "../../career/campline";
import { templatePlan } from "../../career/training";
import { lookAgain } from "../../career/injury";
import { bestFly, chooseFly, tripOf } from "../../career/trip";
import { changed, toast } from "../../state/store";
import { withRng } from "../../world/core";
import { go } from "../router";

export const trainingPath = (w: World, f: Fighter) => (w.career.fighters.length > 1 ? `/training/${f.id}` : "/training");

/** The weeks written by hand, from a set week: the camp's, or the taper. */
export function setWeeks(w: World, f: Fighter, t: "camp" | "taper"): void {
  const fc = w.career.fc[f.id];
  const p = templatePlan(t);
  fc.plan = { ...fc.plan, week: p.week, intensity: p.intensity, template: "custom", custom: true };
  changed();
}

export function toCoach(w: World, f: Fighter): void {
  const fc = w.career.fc[f.id];
  fc.plan = { ...fc.plan, custom: false };
  changed();
}

/** A warning's fix, made on the spot, or the page that makes it; `tape` is the opponent's, by the one who asks. */
export function fixWarning(w: World, f: Fighter, act: FixAct, onTape: () => void): void {
  const camp = w.career.fc[f.id]?.camp;
  if (act === "early") {
    if (camp) camp.cut = "early";
    changed();
  } else if (act === "coach") toCoach(w, f);
  else if (act === "fly") {
    // The early flight the warning names (career/trip.ts).
    const b = camp ? w.bouts[camp.bout] : undefined;
    const t = b ? tripOf(w, f, b) : null;
    if (b && t) toast(chooseFly(w, f, b, bestFly(t, b.day - w.day)), "good");
    changed();
  } else if (act === "campweek") setWeeks(w, f, "camp");
  else if (act === "train") go(trainingPath(w, f));
  else if (act === "team") go("/team");
  else if (act === "hurt") {
    // The doctor's question once more: through it, a later date, or out (career/injury.ts).
    const m = withRng(w, (rng) => lookAgain(w, rng, f));
    changed();
    if (m) go(`/inbox/${m.id}`);
  }
  else onTape();
}
