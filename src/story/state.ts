// Where the conversations are kept, and the small reads everybody needs (story/types.ts says what they are).

import type { Fighter, World } from "../model/types";
import { hashString } from "../core/rng";
import type { ArcState, PersonState, Talks, Who } from "./types";

/** Where a mood starts, before anything has been said. */
export const MOOD_START: Record<Who, number> = { coach: 55, staff: 50, manager: 55, matchmaker: 50, partner: 55, family: 65, reporter: 50, rival: 35, kid: 60, client: 60, agent: 40 };

/** The career's conversations; made the first time somebody asks. The first word comes after a few days. */
export function talksOf(w: World): Talks {
  return (w.career.talks ??= { open: [], past: [], people: {}, seen: {}, vows: [], arcs: [], next: w.day + 4 + (hashString(`${w.seed}:talks`) % 4), cast: {} });
}

/** Reading only: nothing is made in a world that has none yet. */
export function peekTalks(w: World): Talks | undefined {
  return w.career.talks;
}

export function stateOf(w: World, f: Fighter, key: string): PersonState {
  const t = talksOf(w);
  return (t.people[`${f.id}/${key}`] ??= { mem: [] });
}

export function peekState(w: World, f: Fighter, key: string): PersonState | undefined {
  return w.career.talks?.people[`${f.id}/${key}`];
}

/** The story line under way (or over) for a fighter. */
export function arcOf(w: World, f: Fighter, id: string): ArcState | undefined {
  return w.career.talks?.arcs.find((a) => a.id === id && a.fighter === f.id);
}
