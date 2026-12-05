// What the career's sounds listen for: new messages in the inbox (an offer, a sponsor, bad news,
// a milestone, a belt), and a fighter of yours moving up or down the rankings. One sound a
// Continue, the most important, so a busy week doesn't play a tune.

import type { Message, World } from "../model/types";
import { rankOf } from "../world/core";
import { chime, type ChimeKind } from "./sound";
import { getState, subscribe } from "./store";

const ORDER: ChimeKind[] = ["belt", "bad", "contract", "rankUp", "record", "offer", "sponsor", "rankDown", "message"];

const BELT = /^(Won the|Unified the titles|Undisputed champion|Interim champion|The BMF title|.* champion$)/i;
const BAD = /injur|missed weight|miss(es)? weight|failed|suspend|released|cancel|pulled out|called off|withdraw|arrest|robbed|cut from|lost the|defeat/i;

export function chimeFor(m: Message): ChimeKind {
  const s = m.subject;
  if ((m.kind === "title" || m.kind === "result") && (BELT.test(s) || m.from === "Hall of Fame")) return "belt";
  if (m.from === "Milestone") return "record";
  if (m.kind === "injury" || BAD.test(s) || (m.kind !== "result" && m.facts?.some((f) => f.tone === "bad"))) return "bad";
  if (m.kind === "contract" && /sign/i.test(s)) return "contract";
  if (m.kind === "offer" || m.kind === "contract") return "offer";
  if (m.kind === "sponsor") return "sponsor";
  if (m.kind === "ranking") return m.facts?.some((f) => f.tone === "good") ? "rankUp" : "message";
  return "message";
}

let wid: string | null = null;
let seen = new Set<string>();
let ranks = new Map<string, number | null>();

function ranksOf(w: World): Map<string, number | null> {
  const m = new Map<string, number | null>();
  for (const id of w.career?.fighters ?? []) {
    const f = w.fighters[id];
    if (f) m.set(id, rankOf(w, f));
  }
  return m;
}

function check(): void {
  const w = getState().world;
  if (!w) {
    wid = null;
    return;
  }
  // A career just opened: everything in it is old news.
  if (w.id !== wid) {
    wid = w.id;
    seen = new Set(w.inbox.map((m) => m.id));
    ranks = ranksOf(w);
    return;
  }
  const fresh = w.inbox.filter((m) => !seen.has(m.id) && !m.past);
  for (const m of fresh) seen.add(m.id);
  const kinds = fresh.map(chimeFor);
  // Up the rankings (or down) without a message: the number says it.
  const now = ranksOf(w);
  for (const [id, r] of now) {
    const was = ranks.get(id);
    if (was === undefined || r === was) continue;
    if (r !== null && r !== 0 && (was === null || r < was)) kinds.push("rankUp");
    else if (was !== null && was !== 0 && (r === null || r > was)) kinds.push("rankDown");
  }
  ranks = now;
  if (!kinds.length) return;
  const top = ORDER.find((k) => kinds.includes(k));
  if (top) chime(top);
}

export function startSoundWatch(): void {
  if (typeof window === "undefined") return;
  // After the page has drawn: the check reads the world, never in the middle of a change.
  let queued = false;
  subscribe(() => {
    if (queued) return;
    queued = true;
    window.setTimeout(() => {
      queued = false;
      check();
    }, 250);
  });
}
