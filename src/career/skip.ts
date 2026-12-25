// Skipping ahead: the calendar runs on until a fight, a decision or the time asked for, and a
// summary says what happened meanwhile, so a month in one click doesn't lose the story.

import { fmtDate } from "../core/time";
import { money, plural } from "../core/util";
import { ovrOf } from "../model/attributes";
import type { World } from "../model/types";
import { fullName, rankOf, recordText } from "../world/core";
import { notify } from "./inbox";

export interface SkipSnap {
  day: number;
  money: number;
  news: Set<string>;
  inbox: Set<string>;
  f: Record<string, { rec: string; rank: number | null; ovr: number; pop: number }>;
}

/** What the summary page (#/away/<message>) reads: the fighters before and after, the money. */
export interface AwayData {
  from: number;
  to: number;
  why: string;
  money: [number, number];
  f: { id: string; was: SkipSnap["f"][string]; now: SkipSnap["f"][string] }[];
  msgs: number;
}

export function readAway(data: Record<string, string | number> | undefined): AwayData | null {
  if (!data?.away) return null;
  try {
    return JSON.parse(String(data.away)) as AwayData;
  } catch {
    return null;
  }
}

export function snapshot(w: World): SkipSnap {
  const f: SkipSnap["f"] = {};
  for (const id of w.career.fighters) {
    const x = w.fighters[id];
    if (x) f[id] = { rec: recordText(x), rank: rankOf(w, x), ovr: ovrOf(x.attrs), pop: x.pop };
  }
  return { day: w.day, money: w.career.money, news: new Set(w.news.map((n) => n.id)), inbox: new Set(w.inbox.map((m) => m.id)), f };
}

/** The summary of the time skipped, as one message in the inbox. */
export function summarize(w: World, s: SkipSnap, why: string): string | null {
  const days = w.day - s.day;
  if (days < 8) return null;
  const lines: string[] = [];
  const fs: AwayData["f"] = [];
  for (const [id, was] of Object.entries(s.f)) {
    const x = w.fighters[id];
    if (!x) continue;
    const now = { rec: recordText(x), rank: rankOf(w, x), ovr: ovrOf(x.attrs), pop: x.pop };
    fs.push({ id, was, now });
    const bits: string[] = [];
    if (now.rec !== was.rec) bits.push(`${was.rec} → ${now.rec}`);
    if (now.rank !== was.rank) bits.push(now.rank === null ? "out of the rankings" : was.rank === null ? `ranked #${now.rank}` : now.rank === 0 ? "champion" : `#${was.rank} → #${now.rank}`);
    const d = now.ovr - was.ovr;
    if (Math.abs(d) >= 0.3) bits.push(`overall ${d > 0 ? "+" : ""}${d.toFixed(1)}`);
    if (Math.round(now.pop - was.pop) !== 0) bits.push(`popularity ${now.pop > was.pop ? "+" : ""}${Math.round(now.pop - was.pop)}`);
    lines.push(`${fullName(x)}: ${bits.length ? bits.join(", ") : "nothing new"}.`);
  }
  const dm = w.career.money - s.money;
  lines.push(`Money: ${dm >= 0 ? "+" : "−"}${money(Math.abs(dm))} (now ${money(w.career.money)}).`);
  const mine = new Set(w.career.fighters);
  const news = w.news.filter((n) => !s.news.has(n.id) && (n.big || n.fighters?.some((id) => mine.has(id)))).slice(0, 6);
  if (news.length) lines.push(`Headlines: ${news.map((n) => n.text).join(" · ")}`);
  const msgs = w.inbox.filter((m) => !s.inbox.has(m.id)).length;
  if (msgs) lines.push(`${msgs} new message${msgs === 1 ? "" : "s"}.`);
  const away: AwayData = { from: s.day, to: w.day, why, money: [s.money, w.career.money], f: fs, msgs };
  const m = notify(w, { kind: "info", from: "Your team", subject: `${plural(days, "day")} on: ${why}`, body: `From ${fmtDate(s.day)} to ${fmtDate(w.day)}. ${lines.join(" ")}`, read: false, data: { away: JSON.stringify(away) } });
  return m.id;
}
