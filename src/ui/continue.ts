// What Continue does, the same from the bar and from Home: to the fight night waiting, else to the
// decision that runs out soonest, else the days go on until something stops them.

import { decisions } from "../career/waiting";
import { fightNight } from "../sim/advance";
import { continueGame, getState } from "../state/store";
import { pointAt } from "./findable";
import { go } from "./router";

export async function continueOn(): Promise<void> {
  const w = getState().world;
  if (!w) return;
  if (fightNight(w)) return go("/fightnight");
  const d = decisions(w)[0];
  if (d) {
    // Already on it: its answers are what the button is asking for.
    const answers = window.location.hash === `#/inbox/${d.id}` ? document.querySelector<HTMLElement>("main .rps") : null;
    if (!answers) return go(`/inbox/${d.id}`);
    pointAt(answers, "center");
    answers.querySelector<HTMLElement>("button:not([disabled])")?.focus({ preventScroll: true });
    return;
  }
  const stop = (await continueGame(7))?.stop;
  if (!stop) return;
  if (stop.kind === "fight") go("/fightnight");
  else if ((stop.kind === "decision" || stop.kind === "message") && stop.ref) go(`/inbox/${stop.ref}`);
  // A week went by and nothing stopped it: an old message or a talk that's over makes way for the new day.
  else if (stop.kind === "week" && /^#\/(inbox\/|talk\/|media\/session\/|away\/)/.test(window.location.hash)) go("/");
}
