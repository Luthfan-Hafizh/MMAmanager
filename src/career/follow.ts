// Fighters the player follows: a star on any fighter's page (or in the card a name shows
// when hovered). Their next fights and results show on Home, the News page has a Followed
// filter, and the summary after a skip lists how they did.

import { PROMOTIONS } from "../data/promotions";
import type { Bout, Fighter, News, World } from "../model/types";

/** At most this many: a list to keep an eye on, not a second roster. */
export const FOLLOW_MAX = 30;

export function follows(w: World, id: string): boolean {
  return !!w.career.follow?.includes(id);
}

/** Star or unstar a fighter. False when the list is full (nothing changes then). */
export function toggleFollow(w: World, id: string): boolean {
  const list = (w.career.follow ??= []);
  const i = list.indexOf(id);
  if (i >= 0) {
    list.splice(i, 1);
    return true;
  }
  if (list.length >= FOLLOW_MAX) return false;
  list.push(id);
  return true;
}

/** Whether a fighter can be followed: anyone but the player's own (they are on every page already). */
export function followable(w: World, f: Fighter): boolean {
  return !f.ctrl && !w.career.fighters.includes(f.id);
}

export function followed(w: World): Fighter[] {
  return (w.career.follow ?? []).map((id) => w.fighters[id]).filter((f): f is Fighter => !!f);
}

/** A news story about someone followed. */
export function aboutFollowed(w: World, n: News): boolean {
  const list = w.career.follow;
  return !!list?.length && !!n.fighters?.some((id) => list.includes(id));
}

/** The followed fighters' booked fights, soonest first. */
export function followedNext(w: World): { f: Fighter; b: Bout }[] {
  const out: { f: Fighter; b: Bout }[] = [];
  for (const f of followed(w)) {
    const b = f.booked ? w.bouts[f.booked] : undefined;
    if (b && b.status === "booked" && !b.pending) out.push({ f, b });
  }
  return out.sort((x, y) => x.b.day - y.b.day);
}

/** The followed fighters' fights decided after `from` up to `to`, newest first. A fight between two followed fighters shows once. */
export function followedResults(w: World, from: number, to: number): { f: Fighter; b: Bout }[] {
  const seen = new Set<string>();
  const out: { f: Fighter; b: Bout }[] = [];
  for (const f of followed(w)) {
    for (let k = f.bouts.length - 1; k >= 0; k--) {
      const b = w.bouts[f.bouts[k]];
      if (!b || b.status !== "done" || !b.res) continue;
      if (b.day <= from) break;
      if (b.day > to || seen.has(b.id)) continue;
      seen.add(b.id);
      out.push({ f, b });
    }
  }
  return out.sort((x, y) => y.b.day - x.b.day);
}

/** A fight as a followed fighter's line: "Beat Silva by KO, round 2" (or lost, or drew). */
export function followLine(w: World, f: Fighter, b: Bout): string {
  const r = b.res;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const who = opp ? `${opp.first ? `${opp.first} ` : ""}${opp.surname}` : "an opponent";
  if (!r) return `vs ${who}`;
  if (r.method === "NC") return `No contest with ${who}`;
  if (r.winner === null) return `Drew with ${who}`;
  const won = r.winner === (b.a === f.id ? "a" : "b");
  const how = r.method === "DEC" ? "on the cards" : r.method === "SUB" ? `by submission, round ${r.round}` : r.method === "DQ" ? "by disqualification" : `by ${r.method}, round ${r.round}`;
  return `${won ? "Beat" : "Lost to"} ${who} ${how}`;
}

/** Where a followed fighter fights, in short: "UFC" or the promotion's short name. */
export function followWhere(f: Fighter): string {
  return f.promo ? PROMOTIONS[f.promo].short : f.status === "retired" ? "Retired" : "Free agent";
}
