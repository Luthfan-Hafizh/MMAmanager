// The inbox: messages to the player, some of them decisions that hold the calendar.

import type { Message, World } from "../model/types";
import { nextId } from "../world/core";
import { tidyText } from "../core/util";
import { moreScene, whyNow } from "./eventtext";

export function notify(w: World, m: Omit<Message, "id" | "day" | "read"> & { day?: number; read?: boolean }): Message {
  const msg: Message = { id: nextId(w, "m"), day: m.day ?? w.day, read: m.read ?? false, ...m, subject: tidyText(m.subject), body: tidyText(m.body) };
  dress(w, msg);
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

export function closeMessages(w: World, ref: string, done: string): void {
  for (const m of w.inbox) if (m.ref === ref && !m.done) {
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
