// The answers given for you: at the end of the day, whatever came in that you always answer the same way
// (career/habits.ts) is answered, and marked as such on the message.

import type { World } from "../model/types";
import { answer } from "./actions";
import { cantChoose } from "./bank";
import { habitFor, habitOf } from "./habits";

export function runHabits(w: World): void {
  if (!w.career.routine) return;
  // Only what's new: the inbox has the latest first.
  for (const m of w.inbox.slice(0, 30)) {
    if (m.done || m.past || !m.actions?.length || w.day - m.day > 2) continue;
    const h = habitFor(m);
    const way = h && habitOf(w, h.id);
    const a = way ? m.actions.find((x) => x.id === way) : undefined;
    // An answer that isn't on offer this time, or that the bank won't pay for: you're asked.
    if (!h || !a || cantChoose(w, m, a)) continue;
    answer(w, m.id, a.id);
    m.habit = h.id;
    m.read = false;
  }
}
