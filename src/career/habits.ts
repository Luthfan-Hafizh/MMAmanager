// What you'd answer the same way every time. Tickets to sell, media day, the face-off, the microphone
// after a win, an invitation to a grappling bracket: they come back every camp, and by the fifth one the
// answer isn't a decision any more. Say "the same from now on" once and it's given for you the day the
// question comes (career/routine.ts); the message says so, and asks you again when you want it to.
// Settings lists them all. Nothing with a name, a contract or a doctor in it can be answered this way.

import type { Message, MessageAction, World } from "../model/types";

export type HabitId = "media" | "faceoff" | "tickets" | "mic" | "press" | "matches";

export interface Habit {
  id: HabitId;
  name: string;
  /** When it comes up, for the list in Settings. */
  when: string;
  is: (m: Message) => boolean;
  /** The answers that can be given every time: the ids they have on the message, and what they're called. */
  can: { v: string; label: string }[];
}

const has = (m: Message, id: string) => !!m.actions?.some((a) => a.id === id);

export const HABITS: Habit[] = [
  {
    id: "media",
    name: "Media day",
    when: "Three days before every fight",
    is: (m) => m.kind === "media" && m.data?.kind === "mediaday",
    can: [
      { v: "team", label: "The team takes the questions" },
      { v: "media:respect", label: "Show respect" },
      { v: "media:confident", label: "Confident" },
      { v: "media:trash", label: "Trash talk" },
      { v: "media:skip", label: "Skip it, and pay the fine" },
    ],
  },
  {
    id: "faceoff",
    name: "The face-off",
    when: "On the scale, the day before",
    is: (m) => m.kind === "weighin" && m.data?.step === "faceoff",
    can: [
      { v: "team", label: "The team keeps it simple" },
      { v: "faceoff:stare", label: "Stare them down" },
      { v: "faceoff:respect", label: "Shake hands" },
      { v: "faceoff:talk", label: "Talk in their ear" },
    ],
  },
  {
    id: "mic",
    name: "The microphone",
    when: "In the cage, after a win",
    is: (m) => has(m, "callout:none"),
    can: [{ v: "callout:none", label: "Thank the fans" }],
  },
  {
    id: "press",
    name: "The press after a fight",
    when: "The same night",
    is: (m) => m.data?.kind === "postfight",
    can: [{ v: "press:skip", label: "Skip it" }],
  },
  {
    id: "tickets",
    name: "Tickets for a small show",
    when: "When a fight near home is signed",
    is: (m) => has(m, "tix:sell"),
    can: [
      { v: "tix:sell", label: "Sell them" },
      { v: "tix:skip", label: "Train instead" },
    ],
  },
  {
    id: "matches",
    name: "Grappling and boxing matches",
    when: "When a tournament asks for you",
    is: (m) => has(m, "xs:no") && (has(m, "xs:go") || has(m, "xs:ask")),
    can: [{ v: "xs:no", label: "Decline them all" }],
  },
];

/** The recurring question a message asks, if it's one of these. */
export const habitFor = (m: Message): Habit | undefined => HABITS.find((h) => h.is(m));

/** How it's answered from now on; nothing when it's asked every time. */
export function habitOf(w: World, id: HabitId): string | undefined {
  const own = w.career.routine?.[id];
  // Before version 6 one switch gave the team both the questions and the face-off.
  return own ?? (w.career.teamMedia && (id === "media" || id === "faceoff") ? "team" : undefined);
}

/** From now on it's answered like this; `null` asks every time again. */
export function setHabit(w: World, id: HabitId, way: string | null): void {
  const r = { ...(w.career.routine ?? {}) };
  if (w.career.teamMedia) {
    r.media ??= "team";
    r.faceoff ??= "team";
    w.career.teamMedia = undefined;
  }
  if (way) r[id] = way;
  else delete r[id];
  w.career.routine = Object.keys(r).length ? r : undefined;
}

/** Whether this answer is one that can be given every time. */
export const canRepeat = (m: Message, a: MessageAction): boolean => !!habitFor(m)?.can.some((x) => x.v === a.id);
