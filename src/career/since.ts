// What happened while the days passed. Continue marks where you stood (markSince); Today reads what's
// new since then: the messages, the week's work, a place gained or lost, how the people you follow and
// the top of your division got on, the money. Nothing here is new to the world: it's all read from it.

import type { Fighter, World } from "../model/types";
import { fmtDate } from "../core/time";
import { lowerStart, money } from "../core/util";
import { ATTR_INFO, ovrOf, type AttrKey } from "../model/attributes";
import { DIVISIONS } from "../data/divisions";
import { rankOf } from "../world/core";
import { topicOf, type Topic } from "./agenda";
import { followedResults, followLine } from "./follow";

export interface Since {
  day: number;
  money: number;
  f: Record<string, { rank: number | null; ovr: number; fatigue: number }>;
  /** Read on Today: the next Continue starts a new list. */
  seen?: boolean;
}

export interface SinceItem {
  key: string;
  topic: Topic;
  text: string;
  note?: string;
  to?: string;
  tone?: "good" | "bad";
}

/** Before the days pass: where you stood. A list not read yet goes on growing, for two weeks at most. */
export function markSince(w: World): void {
  const s = w.career.since;
  if (s && !s.seen && w.day - s.day < 14 && s.day <= w.day) return;
  w.career.since = {
    day: w.day,
    money: w.career.money,
    f: Object.fromEntries(w.career.fighters.map((id) => [id, w.fighters[id]] as const).filter(([, f]) => !!f).map(([id, f]) => [id, { rank: rankOf(w, f), ovr: ovrOf(f.attrs), fatigue: Math.round(f.fatigue) }])),
  };
}

const place = (r: number | null): string => (r === null ? "unranked" : r === 0 ? "champion" : `#${r}`);

/** The week the gym ran, if one ran since: what grew most, and what it cost. */
function trained(w: World, f: Fighter, s: Since, many: boolean): SinceItem | null {
  const wk = w.career.fc[f.id]?.week;
  if (!wk?.ran || wk.day === undefined || wk.day <= s.day) return null;
  const up = (Object.entries(wk.growth) as [AttrKey, number][]).filter(([, v]) => v > 0.004).sort((a, b) => b[1] - a[1]);
  const sum = up.reduce((t, [, v]) => t + v, 0);
  const was = s.f[f.id]?.fatigue;
  const now = Math.round(f.fatigue);
  const best = up.slice(0, 2).map(([k]) => lowerStart(ATTR_INFO[k].name));
  return { key: `week:${f.id}`, topic: "camp", text: `${many ? `${f.surname}: ` : ""}${sum >= 0.05 ? `A good week for the ${best.join(" and the ")}` : up.length ? `The ${best[0]} moved a little` : "A week that held what you have"}`, note: was !== undefined && was !== now ? `fatigue ${was} to ${now}` : undefined, to: many ? `/training/${f.id}` : "/training" };
}

/** What's new since the last Continue, the closest to you first; null when no days have passed. */
export function sinceItems(w: World): { from: number; items: SinceItem[] } | null {
  const s = w.career.since;
  if (!s || s.day >= w.day) return null;
  const items: SinceItem[] = [];
  const many = w.career.fighters.length > 1;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const was = s.f[id];
    if (!f || !was) continue;
    const now = rankOf(w, f);
    if (now !== was.rank) {
      const up = (now ?? 99) < (was.rank ?? 99);
      items.push({ key: `rank:${id}`, topic: "fight", text: `${many ? `${f.surname}: ` : ""}${place(was.rank)[0].toUpperCase()}${place(was.rank).slice(1)} to ${place(now)} at ${DIVISIONS[f.div].name.toLowerCase()}`, to: `/rankings/${f.promo ?? "ufc"}`, tone: up ? "good" : "bad" });
    }
  }
  for (const m of w.inbox) {
    if (m.day <= s.day) break;
    if (m.past || (m.needs && !m.done) || m.data?.away) continue;
    items.push({ key: m.id, topic: topicOf(m), text: m.subject, note: m.from, to: `/inbox/${m.id}` });
  }
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const t = f ? trained(w, f, s, many) : null;
    if (t) items.push(t);
  }
  const told = new Set<string>();
  for (const { f, b } of followedResults(w, s.day, w.day)) {
    if (told.has(b.id)) continue;
    told.add(b.id);
    items.push({ key: b.id, topic: "sport", text: followLine(w, f, b), note: w.events[b.ev]?.name, to: `/event/${b.ev}` });
  }
  // The division you're in: what its top did.
  const near = new Set<string>();
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const ps = f?.promo ? w.promos[f.promo] : undefined;
    if (f && ps) for (const x of [ps.champs[f.div], ...(ps.ranks[f.div] ?? []).slice(0, 6)]) if (x && x !== id) near.add(x);
  }
  const news = w.news.filter((n) => n.day > s.day && !n.fighters?.some((id) => w.career.fighters.includes(id)) && !(n.ev && [...told].some((b) => w.bouts[b]?.ev === n.ev)));
  for (const n of [...news.filter((x) => x.fighters?.some((id) => near.has(id))).slice(0, 2), ...news.filter((x) => x.big && !x.fighters?.some((id) => near.has(id))).slice(0, 1)]) items.push({ key: n.id, topic: "sport", text: n.text, note: fmtDate(n.day, { year: false }), to: n.ev && w.events[n.ev] ? `/event/${n.ev}` : "/news" });
  const dm = Math.round(w.career.money - s.money);
  if (Math.abs(dm) >= 50) items.push({ key: "money", topic: "money", text: `${dm > 0 ? "+" : "−"}${money(Math.abs(dm))} in the bank`, note: `now ${money(w.career.money)}`, to: "/finances", tone: dm > 0 ? "good" : "bad" });
  return { from: s.day, items };
}
