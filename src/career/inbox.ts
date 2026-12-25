// The inbox: messages to the player, some of them decisions that hold the calendar.

import type { Message, World } from "../model/types";
import { nextId } from "../world/core";
import { tidyText } from "../core/util";
import { moreScene, whyNow } from "./eventtext";
import { forReader } from "./clientwords";

export function notify(w: World, m: Omit<Message, "id" | "day" | "read"> & { day?: number; read?: boolean }): Message {
  const msg: Message = { id: nextId(w, "m"), day: m.day ?? w.day, read: m.read ?? false, ...m, subject: tidyText(m.subject), body: tidyText(m.body), ...(m.actions ? { actions: m.actions.map((a) => (a.hint ? { ...a, hint: tidyText(a.hint) } : a)) } : {}) };
  dress(w, msg);
  forReader(w, msg);
  w.inbox.unshift(msg);
  pruneInbox(w);
  if (w.inbox.length > 400) {
    // Drop the oldest messages that need nothing.
    for (let k = w.inbox.length - 1; k >= 0 && w.inbox.length > 360; k--) {
      if (!w.inbox[k].needs || w.inbox[k].done) w.inbox.splice(k, 1);
    }
  }
  return msg;
}

/** How long a read message that asks for nothing stays: a year. */
const KEEP_DAYS = 365;

/**
 * Old read messages leave the inbox, and the save: a year on, a message read and asking for
 * nothing has done its work. Fight results and belts stay until the inbox is full; an unread
 * message stays until it's read.
 */
export function pruneInbox(w: World): void {
  for (let k = w.inbox.length - 1; k >= 0; k--) {
    const m = w.inbox[k];
    if (w.day - m.day <= KEEP_DAYS || !m.read || (m.needs && !m.done)) continue;
    if (m.kind === "title" || (m.kind === "result" && m.ref)) continue;
    w.inbox.splice(k, 1);
  }
}

/** An unexpected event's decision: why now, and a line more of scene for this fighter (career/eventtext.ts). */
function dress(w: World, msg: Message): void {
  const id = String(msg.data?.ev ?? msg.data?.tw ?? "");
  if (msg.kind !== "life" || !msg.needs || !id || !msg.fighter || msg.data?.why) return;
  const f = w.fighters[msg.fighter];
  const fc = w.career.fc[msg.fighter];
  if (!f || !fc) return;
  const why = whyNow(w, f, fc, id);
  const more = moreScene(w, f, fc, id);
  if (why) msg.data = { ...msg.data, why };
  if (more) msg.body = `${msg.body} ${tidyText(more)}`;
}

export function blocking(w: World): Message[] {
  return w.inbox.filter((m) => m.needs && !m.done);
}

export function unread(w: World): number {
  return w.inbox.reduce((n, m) => n + (m.read ? 0 : 1), 0);
}

/**
 * An invitation doesn't hold the calendar, and it doesn't wait for ever either: the cage empties,
 * the press goes home, the gap before the next fight closes. The "no" of each kind, and the days it
 * waits for another answer. (Two gym mates on one ladder have no last day: that question stands
 * while they share the gym and the weight.)
 */
const NO_AFTER: Record<string, number> = {
  "callout:none": 7,
  "press:skip": 7,
  "verdict:move": 14,
  "charity:keep": 14,
  "trip:no": 21,
  "brain:on": 30,
  "coach:stay": 30,
  "exh:no": 30,
  "home:no": 30,
  "gym:stay": 45,
  "reinvent:no": 60,
};

/** An open invitation's own "no", if it is one. */
export function noOf(m: Message): string | undefined {
  return m.done || m.needs || m.past ? undefined : m.actions?.find((a) => a.id in NO_AFTER)?.id;
}

/** The last day an open invitation can be answered. */
export function lastDay(m: Message): number | undefined {
  const no = noOf(m);
  return no === undefined ? undefined : m.day + NO_AFTER[no];
}

export function closeMessages(w: World, ref: string, done: string): void {
  for (const m of w.inbox) if (m.ref === ref && !m.done) {
    m.done = done;
    m.needs = false;
    m.read = true;
  }
}

/** What was still being asked of a fighter about a fight that's off, or somebody else's by now: it no longer holds the calendar. */
export function dropFight(w: World, bout: string, fighter: string, done: string): void {
  for (const m of w.inbox) if (m.ref === bout && m.fighter === fighter && !m.done && (m.needs || m.actions?.length)) {
    m.done = done;
    m.needs = false;
    m.read = true;
  }
}

/** A fighter's open questions, with nobody left to answer them for (retired, or no longer a client). */
export function dropQuestions(w: World, fighter: string, done: string): void {
  for (const m of w.inbox) if (m.fighter === fighter && !m.done && (m.needs || m.actions?.length)) {
    m.done = done;
    m.needs = false;
    m.read = true;
  }
}

/** Every message in the inbox goes into the earlier careers' file: read, and nothing left to decide. */
export function fileAway(w: World, label: string): void {
  for (const m of w.inbox) {
    if (m.past) continue;
    m.past = label;
    m.read = true;
    if (m.needs && !m.done) {
      m.needs = false;
      m.done = "Filed with the earlier career";
    }
  }
}
