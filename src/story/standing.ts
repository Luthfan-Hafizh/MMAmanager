// What a relationship is worth when nobody is talking: small, steady, and said in a line under the
// person (standingLine), so a mood is never only a number on a page. The people the game keeps a
// number for already (a private coach's trust, the matchmaker's terms, the heat with a rival) work
// through that number elsewhere; these are the others.
//
// Read by the career's own code, so it leans on nothing but the moods (story/state.ts).

import type { Fighter, World } from "../model/types";
import { clamp } from "../core/util";
import type { Person, Who } from "./types";
import { MOOD_START, peekState } from "./state";

/** How someone stands with you against where you began: 1 as good as it gets, -1 as bad, 0 before anything was said. */
export function edgeOf(w: World, f: Fighter, key: string): number {
  const m = peekState(w, f, key)?.mood;
  if (m === undefined) return 0;
  const from = MOOD_START[key.split(":")[0] as Who] ?? 50;
  return m >= from ? (m - from) / (100 - from) : (m - from) / from;
}

/** A manager who believes in you gets a little more out of the same phone call: up to eight points either way. */
const TABLE = 8;
export function managerQuality(w: World, f: Fighter): number {
  const m = w.career.fc[f.id]?.manager;
  return m ? clamp(m.quality + Math.round(TABLE * edgeOf(w, f, "manager")), 5, 99) : 0;
}

/** What a week in the gym gives, with the coach and the main partner as they stand with you: up to 6% either way. */
const GYM = { coach: 0.03, partner: 0.03 };
export function gymMood(w: World, f: Fighter): number {
  return 1 + GYM.coach * edgeOf(w, f, "coach") + GYM.partner * edgeOf(w, f, "partner");
}

/** Home on a Monday: a word that lifts a low morale by one, or a silence that costs one. Null when it does neither. */
export function homeWeek(w: World, f: Fighter): { d: 1 | -1; why: string } | null {
  const e = edgeOf(w, f, "family");
  if (e >= 0.25 && f.morale < 60) return { d: 1, why: "A call from home" };
  if (e <= -0.4 && f.morale > 40) return { d: -1, why: "Nobody at home is ringing" };
  return null;
}

/** What the reporter who follows you makes of a win: up to half a point of popularity either way, before the size of the stage. */
const STORY = 0.5;
export const pressAfterWin = (w: World, f: Fighter): number => STORY * edgeOf(w, f, "reporter");

/** How much likelier an unhappy client is to go (or less): a client who trusts the office waits a bad year out. */
export const clientPull = (w: World, f: Fighter): number => 1 - 0.7 * edgeOf(w, f, `client:${f.id}`);

/** What it comes to now, in a line for the person's card. Empty when it does nothing yet. */
export function standingLine(w: World, f: Fighter, p: Person): string {
  const e = edgeOf(w, f, p.key);
  if (Math.abs(e) < 0.12) return "";
  const pc = (v: number) => `${v > 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1).replace(/\.0$/, "")}%`;
  switch (p.who) {
    case "manager": {
      const d = Math.round(TABLE * e);
      return d ? `At the table for you: ${d > 0 ? "+" : "−"}${Math.abs(d)} of 100` : "";
    }
    case "coach":
      // Your own head coach's trust works through the staff's books (career/trust.ts).
      return w.career.fc[f.id]?.team?.head ? "" : `Your weeks in the gym: ${pc(GYM.coach * e)}`;
    case "partner":
      return `Your weeks in the gym: ${pc(GYM.partner * e)}`;
    case "family": {
      const h = homeWeek(w, f);
      return h ? (h.d > 0 ? "Morale up a point every Monday, while it's low" : "Morale down a point every Monday") : e >= 0.25 ? "There when your morale is low" : "";
    }
    case "reporter":
      return e > 0 ? "A little more popularity from your wins" : "A little less popularity from your wins";
    case "client":
      return e > 0 ? "Would wait out a bad year with you" : "Would leave sooner after a bad run";
    default:
      return "";
  }
}
